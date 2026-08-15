import { Provide, Inject, Config, Logger } from '@midwayjs/core';
import type { Context } from '@midwayjs/koa';
import { Repository } from 'typeorm';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { nanoid } from 'nanoid';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import OSS from 'ali-oss';
import { OpenAIEmbeddings } from '@langchain/openai';
import { DocumentEntity } from '@/entity/document.entity';
import { TaskEntity } from '@/entity/task.entity';
import { ChunkEntity } from '@/entity/chunk.entity';
import { ChunkService } from '@/service/chunk.service';
import { MilvusService } from '@/service/milvus.service';
import { FileService } from '@/service/file.service';
import { KnowledgeBaseService } from '@/service/knowledge-base.service';
import { PermissionService } from '@/service/permission.service';
import type { StructuredChunk } from '@/interfaces/chunk.interface';
import type { ILogger } from '@midwayjs/logger';

@Provide()
export class DocumentService {
  @Inject()
  ctx!: Context;

  @InjectEntityModel(DocumentEntity)
  documentRepository!: Repository<DocumentEntity>;

  @InjectEntityModel(TaskEntity)
  taskRepository!: Repository<TaskEntity>;

  @InjectEntityModel(ChunkEntity)
  chunkRepository!: Repository<ChunkEntity>;

  @Inject()
  chunkService!: ChunkService;

  @Inject()
  milvusService!: MilvusService;

  @Inject()
  fileService!: FileService;

  @Inject()
  knowledgeBaseService!: KnowledgeBaseService;

  @Inject()
  permissionService!: PermissionService;

  @Config('oss')
  ossConfig!: {
    region: string;
    accessKeyId: string;
    accessKeySecret: string;
    bucket: string;
  };

  @Logger()
  logger!: ILogger;

  async uploadDocument(file: {
    data: Buffer;
    filename: string;
    mimeType: string;
    fieldName: string;
    knowledgeBaseId: string;
  }): Promise<DocumentEntity> {
    const userId = (this.ctx as any).user?.uid;
    if (!userId) throw new Error('User not authenticated');
    const teamId = (this.ctx as any).teamId;
    if (!teamId) throw new Error('未选择团队，请先切换团队');
    console.log(file, '=== in document service');
    await this.permissionService.assertKbPermission(
      userId,
      teamId,
      file.knowledgeBaseId,
      'write'
    );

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
      userId,
      knowledgeBaseId: file.knowledgeBaseId,
    });

    await this.documentRepository.save(document);
    await this.knowledgeBaseService.incrementDocumentCount(
      file.knowledgeBaseId
    );

    return document;
  }

  async createSplitTask(documentId: string): Promise<TaskEntity> {
    const document = await this.documentRepository.findOneBy({
      id: documentId,
    });
    if (!document) throw new Error('文档不存在');

    // 清除旧 chunks（MySQL），每次重新拆分都从干净状态开始
    await this.chunkRepository
      .createQueryBuilder()
      .delete()
      .where('documentId = :documentId', { documentId })
      .execute();

    // 清除旧 chunks（Milvus）
    await this.milvusService.deleteByDocumentId(document.id);

    const task = this.taskRepository.create({
      id: nanoid(),
      documentId,
      status: 'pending',
      progress: 0,
      userId: (this.ctx as any).user?.uid,
      knowledgeBaseId: document.knowledgeBaseId,
    });

    await this.taskRepository.save(task);

    // fire-and-forget — client polls for status
    this.processSplitTask(task.id).catch(() => {});

    return task;
  }

  public async processSplitTask(taskId: string) {
    const task = await this.taskRepository.findOneBy({ id: taskId });
    if (!task) return;

    try {
      task.status = 'processing';
      task.progress = 10;
      await this.taskRepository.save(task);

      const document = await this.documentRepository.findOneBy({
        id: task.documentId,
      });
      if (!document) throw new Error('文档不存在');

      const content = await this.extractTextFromDocument(document);

      task.progress = 30;
      await this.taskRepository.save(task);

      const chunks = await this.chunkService.splitDocument(
        content,
        document.name
      );

      task.progress = 60;
      await this.taskRepository.save(task);

      const chunksWithVectors = await this.generateVectors(
        chunks,
        document.knowledgeBaseId,
        document.id
      );

      task.progress = 80;
      await this.taskRepository.save(task);

      // save to MySQL first, then Milvus — on Milvus failure we mark failed so re-run is possible
      await this.saveChunksToDB(
        chunksWithVectors,
        document.id,
        document.knowledgeBaseId
      );
      await this.milvusService.insertChunks(chunksWithVectors);

      task.progress = 100;
      task.status = 'completed';
      await this.taskRepository.save(task);

      document.status = 'completed';
      document.chunkCount = chunks.length;
      await this.documentRepository.save(document);
    } catch (error) {
      task.status = 'failed';
      task.errorMessage = error instanceof Error ? error.message : '处理失败';
      await this.taskRepository.save(task);
    }
  }

  private async extractTextFromDocument(
    document: DocumentEntity
  ): Promise<string> {
    const ext = path.extname(document.name).toLowerCase();

    // .doc (old binary Word) is not supported
    if (ext === '.doc') {
      throw new Error('暂不支持 .doc 格式，请转换为 .docx 后重新上传');
    }

    const tmpPath = path.join(os.tmpdir(), `eagent_${nanoid(8)}${ext}`);

    try {
      // download from OSS to temp file
      const ossClient = new OSS({
        region: this.ossConfig.region,
        accessKeyId: this.ossConfig.accessKeyId,
        accessKeySecret: this.ossConfig.accessKeySecret,
        bucket: this.ossConfig.bucket,
      });

      const ossKey = document.name;
      const result = await ossClient.get(ossKey);
      fs.writeFileSync(tmpPath, result.content as Buffer);

      let rawText = '';

      if (ext === '.pdf') {
        const { PDFLoader } =
          await import('@langchain/community/document_loaders/fs/pdf');
        const loader = new PDFLoader(tmpPath, { splitPages: false });
        const docs = await loader.load();
        rawText = docs.map(d => d.pageContent).join('\n');
      } else if (ext === '.docx') {
        const { DocxLoader } =
          await import('@langchain/community/document_loaders/fs/docx');
        const loader = new DocxLoader(tmpPath);
        const docs = await loader.load();
        rawText = docs.map(d => d.pageContent).join('\n');
      } else {
        // .txt and other plain text formats — read directly
        rawText = fs.readFileSync(tmpPath, 'utf-8');
      }

      return this.cleanText(rawText);
    } finally {
      // always delete temp file
      if (fs.existsSync(tmpPath)) {
        fs.unlinkSync(tmpPath);
      }
    }
  }

  private cleanText(text: string): string {
    return (
      text
        .replace(/\r\n/g, '\n')
        .replace(/\r/g, '\n')
        // collapse runs of blank lines to a single newline
        .replace(/\n{3,}/g, '\n\n')
        // remove zero-width and other invisible characters
        .replace(/[​-‍﻿­]/g, '')
        // collapse excessive whitespace within a line
        .replace(/[ \t]{2,}/g, ' ')
        .trim()
    );
  }

  private async generateVectors(
    chunks: StructuredChunk[],
    knowledgeBaseId?: string,
    documentId?: string
  ): Promise<StructuredChunk[]> {
    const embeddings = new OpenAIEmbeddings({
      model: process.env.EMBEDDING_MODEL_NAME,
      apiKey: process.env.EMBEDDING_API_KEY,
      configuration: {
        baseURL: process.env.EMBEDDING_BASE_URL,
      },
    });

    const EMPTY_TEXT = ' ';

    const contentTexts = chunks.map(c => c.content || EMPTY_TEXT);
    const summaryTexts = chunks.map(c => c.summary || EMPTY_TEXT);
    const questionTexts = chunks.map(c => c.question || EMPTY_TEXT);

    this.logger.info(
      `[DocumentService] 开始生成向量，chunks数量: ${chunks.length}`
    );
    this.logger.info(
      `[DocumentService] contentTexts: ${contentTexts.length} 条，空值数量: ${contentTexts.filter(t => t === EMPTY_TEXT).length}`
    );
    this.logger.info(
      `[DocumentService] summaryTexts: ${summaryTexts.length} 条，空值数量: ${summaryTexts.filter(t => t === EMPTY_TEXT).length}`
    );
    this.logger.info(
      `[DocumentService] questionTexts: ${questionTexts.length} 条，空值数量: ${questionTexts.filter(t => t === EMPTY_TEXT).length}`
    );

    const [contentVectors, summaryVectors, questionVectors] = await Promise.all(
      [
        embeddings.embedDocuments(contentTexts),
        embeddings.embedDocuments(summaryTexts),
        embeddings.embedDocuments(questionTexts),
      ]
    );

    this.logger.info(
      `[DocumentService] 向量生成完成，content:${contentVectors.length} summary:${summaryVectors.length} question:${questionVectors.length}`
    );

    if (
      contentVectors.length !== chunks.length ||
      summaryVectors.length !== chunks.length ||
      questionVectors.length !== chunks.length
    ) {
      throw new Error(
        `向量生成数量不匹配！期望 ${chunks.length} 条，实际 content:${contentVectors.length} summary:${summaryVectors.length} question:${questionVectors.length}`
      );
    }

    // 检查每个向量是否存在且不为空
    for (let i = 0; i < chunks.length; i++) {
      if (!contentVectors[i] || contentVectors[i].length === 0) {
        throw new Error(`第 ${i} 个 chunk 的 contentVector 为空或未定义`);
      }
      if (!summaryVectors[i] || summaryVectors[i].length === 0) {
        throw new Error(`第 ${i} 个 chunk 的 summaryVector 为空或未定义`);
      }
      if (!questionVectors[i] || questionVectors[i].length === 0) {
        throw new Error(`第 ${i} 个 chunk 的 questionVector 为空或未定义`);
      }
      this.logger.debug(
        `[DocumentService] chunk ${i}: contentVec=${contentVectors[i].length}, summaryVec=${summaryVectors[i].length}, questionVec=${questionVectors[i].length}`
      );
    }

    const result = chunks.map((chunk, i) => ({
      ...chunk,
      knowledgeBaseId: chunk.knowledgeBaseId || knowledgeBaseId,
      documentId: chunk.documentId || documentId,
      contentVector: contentVectors[i],
      summaryVector: summaryVectors[i],
      questionVector: questionVectors[i],
    }));

    this.logger.info(
      `[DocumentService] 向量赋值完成，结果数量: ${result.length}`
    );

    return result;
  }

  private async saveChunksToDB(
    chunks: StructuredChunk[],
    documentId: string,
    knowledgeBaseId?: string
  ): Promise<void> {
    const entities = chunks.map(chunk =>
      this.chunkRepository.create({
        id: chunk.id,
        metadata: chunk.metadata,
        keywords: chunk.keywords,
        summary: chunk.summary,
        question: chunk.question,
        content: chunk.content,
        contentVector: JSON.stringify(chunk.contentVector || []),
        summaryVector: JSON.stringify(chunk.summaryVector || []),
        questionVector: JSON.stringify(chunk.questionVector || []),
        documentId,
        knowledgeBaseId,
      })
    );
    await this.chunkRepository.save(entities);
  }

  async getDocuments(
    userId: string,
    page: number = 1,
    pageSize: number = 10,
    status?: string,
    knowledgeBaseId?: string
  ): Promise<{ list: DocumentEntity[]; total: number }> {
    const queryBuilder = this.documentRepository.createQueryBuilder('document');
    queryBuilder.where('document.userId = :userId', { userId });

    if (status) {
      queryBuilder.andWhere('document.status = :status', { status });
    }
    if (knowledgeBaseId) {
      queryBuilder.andWhere('document.knowledgeBaseId = :knowledgeBaseId', {
        knowledgeBaseId,
      });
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
  ): Promise<{ list: ChunkEntity[]; total: number }> {
    const [list, total] = await this.chunkRepository
      .createQueryBuilder('chunk')
      .where('chunk.documentId = :documentId', { documentId })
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
    const userId = (this.ctx as any).user?.uid;
    if (!userId) throw new Error('User not authenticated');
    const teamId = (this.ctx as any).teamId;
    if (!teamId) throw new Error('未选择团队，请先切换团队');

    const document = await this.documentRepository.findOneBy({ id });
    if (!document) throw new Error('文档不存在');

    await this.permissionService.assertKbPermission(
      userId,
      teamId,
      document.knowledgeBaseId!,
      'admin'
    );

    await this.chunkRepository
      .createQueryBuilder()
      .delete()
      .where('documentId = :documentId', { documentId: document.id })
      .execute();

    await this.milvusService.deleteByDocumentId(document.id);
    await this.documentRepository.delete(id);

    if (document.knowledgeBaseId) {
      await this.knowledgeBaseService.decrementDocumentCount(
        document.knowledgeBaseId
      );
    }
  }
}
