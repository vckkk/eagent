import { Provide, Inject } from '@midwayjs/core';
import { Repository } from 'typeorm';
import { nanoid } from 'nanoid';
import { DocumentEntity } from '@/entity/document.entity';
import { TaskEntity } from '@/entity/task.entity';
import { ChunkEntity } from '@/entity/chunk.entity';
import { ChunkService } from '@/service/chunk.service';
import { MilvusService } from '@/service/milvus.service';
import { FileService } from '@/service/file.service';
import type { StructuredChunk } from '@/interfaces/chunk.interface';

@Provide()
export class DocumentService {
  @Inject('repository.document')
  documentRepository!: Repository<DocumentEntity>;

  @Inject('repository.task')
  taskRepository!: Repository<TaskEntity>;

  @Inject('repository.chunk')
  chunkRepository!: Repository<ChunkEntity>;

  @Inject()
  chunkService!: ChunkService;

  @Inject()
  milvusService!: MilvusService;

  @Inject()
  fileService!: FileService;

  async uploadDocument(file: {
    data: Buffer;
    filename: string;
    mimeType: string;
    fieldName: string;
    userId?: string;
  }): Promise<DocumentEntity> {
    const uploadResult = await this.fileService.uploadFile(file);

    if (!uploadResult.success) {
      throw new Error(uploadResult.error || '文件上传失败');
    }

    const document = this.documentRepository.create({
      id: nanoid(),
      name: file.filename,
      url: uploadResult.fileUrl,
      mimeType: file.mimeType,
      size: file.data.length,
      status: 'uploaded',
      userId: file.userId,
    });

    await this.documentRepository.save(document);
    return document;
  }

  async createSplitTask(documentId: string): Promise<TaskEntity> {
    const document = await this.documentRepository.findOneBy({
      id: documentId,
    });
    if (!document) {
      throw new Error('文档不存在');
    }

    const task = this.taskRepository.create({
      id: nanoid(),
      documentId,
      status: 'pending',
      progress: 0,
    });

    await this.taskRepository.save(task);

    document.taskId = task.id;
    document.status = 'processing';
    await this.documentRepository.save(document);

    await this.processSplitTask(task.id);

    return task;
  }

  private async processSplitTask(taskId: string) {
    const task = await this.taskRepository.findOneBy({ id: taskId });
    if (!task) return;

    try {
      task.status = 'processing';
      task.progress = 10;
      await this.taskRepository.save(task);

      const document = await this.documentRepository.findOneBy({
        id: task.documentId,
      });
      if (!document) {
        throw new Error('文档不存在');
      }

      const content = await this.extractTextFromDocument(document);

      task.progress = 30;
      await this.taskRepository.save(task);

      const chunks = await this.chunkService.splitDocument(
        content,
        document.name
      );

      task.progress = 60;

      const chunksWithVectors = await this.generateVectors(chunks);

      task.progress = 80;
      await this.taskRepository.save(task);

      await this.saveChunksToDB(chunksWithVectors);
      await this.milvusService.insertChunks(chunksWithVectors);

      task.progress = 100;
      task.status = 'completed';
      await this.taskRepository.save(task);

      document.status = 'completed';
      document.chunkCount = chunks.length;
      await this.documentRepository.save(document);

      // this.logger.info(
      //   `Document ${document.id} split completed, ${chunks.length} chunks created`
      // );
    } catch (error) {
      task.status = 'failed';
      task.errorMessage = error instanceof Error ? error.message : '处理失败';
      await this.taskRepository.save(task);

      const document = await this.documentRepository.findOneBy({
        id: task.documentId,
      });
      if (document) {
        document.status = 'failed';
        document.errorMessage = task.errorMessage;
        await this.documentRepository.save(document);
      }

      // this.logger.error(`Document split task ${taskId} failed:`, error);
    }
  }

  private async extractTextFromDocument(
    document: DocumentEntity
  ): Promise<string> {
    return '这是文档的文本内容示例。实际应用中需要根据文档类型（PDF/DOCX/TXT等）使用相应的解析库提取文本。';
  }

  private async generateVectors(
    chunks: StructuredChunk[]
  ): Promise<StructuredChunk[]> {
    for (const chunk of chunks) {
      chunk.contentVector = Array(1536)
        .fill(0)
        .map(() => Math.random());
      chunk.summaryVector = Array(1536)
        .fill(0)
        .map(() => Math.random());
      chunk.questionVector = Array(1536)
        .fill(0)
        .map(() => Math.random());
    }
    return chunks;
  }

  private async saveChunksToDB(chunks: StructuredChunk[]): Promise<void> {
    const entities = chunks.map(chunk => {
      const entity = this.chunkRepository.create({
        id: chunk.id,
        metadata: chunk.metadata,
        keywords: chunk.keywords,
        summary: chunk.summary,
        question: chunk.question,
        content: chunk.content,
        contentVector: JSON.stringify(chunk.contentVector || []),
        summaryVector: JSON.stringify(chunk.summaryVector || []),
        questionVector: JSON.stringify(chunk.questionVector || []),
      });
      return entity;
    });
    await this.chunkRepository.save(entities);
  }

  async getDocuments(
    page: number = 1,
    pageSize: number = 10,
    status?: string
  ): Promise<{
    list: DocumentEntity[];
    total: number;
  }> {
    const queryBuilder = this.documentRepository.createQueryBuilder('document');

    if (status) {
      queryBuilder.where('document.status = :status', { status });
    }

    queryBuilder.orderBy('document.createdAt', 'DESC');

    const [list, total] = await queryBuilder
      .skip((page - 1) * pageSize)
      .take(pageSize)
      .getManyAndCount();

    return { list, total };
  }

  async getDocumentById(id: string): Promise<DocumentEntity | null> {
    return this.documentRepository.findOneBy({ id });
  }

  async getDocumentChunks(
    documentId: string,
    page: number = 1,
    pageSize: number = 20
  ): Promise<{
    list: ChunkEntity[];
    total: number;
  }> {
    const document = await this.documentRepository.findOneBy({
      id: documentId,
    });
    if (!document) {
      throw new Error('文档不存在');
    }

    const [list, total] = await this.chunkRepository
      .createQueryBuilder('chunk')
      .where('JSON_EXTRACT(chunk.metadata, "$.source") = :source', {
        source: document.name,
      })
      .orderBy('chunk.createdAt', 'ASC')
      .skip((page - 1) * pageSize)
      .take(pageSize)
      .getManyAndCount();

    return { list, total };
  }

  async getTaskById(taskId: string): Promise<TaskEntity | null> {
    return this.taskRepository.findOneBy({ id: taskId });
  }

  async deleteDocument(id: string): Promise<void> {
    const document = await this.documentRepository.findOneBy({ id });
    if (!document) {
      throw new Error('文档不存在');
    }

    await this.chunkRepository
      .createQueryBuilder()
      .delete()
      .where('JSON_EXTRACT(metadata, "$.source") = :source', {
        source: document.name,
      })
      .execute();

    await this.milvusService.deleteBySource(document.name);

    await this.documentRepository.delete(id);
  }
}
