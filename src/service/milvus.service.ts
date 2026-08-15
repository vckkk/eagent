import { Provide, Config, Logger, Scope, ScopeEnum, Init } from '@midwayjs/core';
import {
  MilvusClient,
  DataType,
  MetricType,
  IndexType,
} from '@zilliz/milvus2-sdk-node';
import type {
  StructuredChunk,
  ChunkQueryResult,
} from '@/interfaces/chunk.interface';
import type { ILogger } from '@midwayjs/logger';
import { escapeMilvusValue } from '@/utils/milvus-escaper';

export interface MilvusConfig {
  host: string;
  port: number;
  collectionName: string;
  dimension: number;
}

@Provide()
@Scope(ScopeEnum.Singleton)
export class MilvusService {
  @Config('milvus')
  milvusConfig!: MilvusConfig;

  @Logger()
  logger!: ILogger;

  private client: MilvusClient | null = null;
  private get VECTOR_DIMENSION(): number {
    return this.milvusConfig.dimension;
  }

  @Init()
  async onReady() {
    try {
      this.logger.info('[MilvusService] 开始初始化 Milvus 客户端...');
      this.logger.info(
        `[MilvusService] 连接地址: ${this.milvusConfig.host}:${this.milvusConfig.port}`
      );
      this.logger.info(
        `[MilvusService] Collection 名称: ${this.milvusConfig.collectionName}`
      );

      this.client = new MilvusClient({
        address: `${this.milvusConfig.host}:${this.milvusConfig.port}`,
      });

      this.logger.info(
        '[MilvusService] Milvus 客户端创建成功，开始检查 Collection...'
      );
      await this.ensureCollection();
      this.logger.info('[MilvusService] Milvus 初始化完成');
    } catch (error) {
      this.logger.error('[MilvusService] Milvus 初始化失败:', error);
      this.client = null;
    }
  }

  private async ensureClient(): Promise<MilvusClient> {
    if (!this.client) {
      this.logger.warn('[MilvusService] 客户端未初始化，尝试重新初始化...');
      await this.onReady();
      if (!this.client) {
        throw new Error(
          '[MilvusService] Milvus 客户端初始化失败，请检查 Milvus 服务是否正常运行'
        );
      }
    }
    return this.client;
  }

  private async ensureCollection() {
    if (!this.client) {
      this.logger.error('[MilvusService] ensureCollection: 客户端未初始化');
      return;
    }
    const collectionName = this.milvusConfig.collectionName;

    try {
      const collections = await this.client.listCollections();
      const collectionList = (collections as any).data || [];
      const exists = collectionList.some(
        (col: any) => col.name === collectionName
      );

      if (!exists) {
        await this.client.createCollection({
          collection_name: collectionName,
          fields: [
            {
              name: 'chunk_id',
              data_type: DataType.VarChar,
              is_primary_key: true,
              max_length: 64,
            },
            {
              name: 'vector_type',
              data_type: DataType.VarChar,
              max_length: 16,
            },
            {
              name: 'knowledge_base_id',
              data_type: DataType.VarChar,
              max_length: 32,
            },
            {
              name: 'document_id',
              data_type: DataType.VarChar,
              max_length: 32,
            },
            {
              name: 'source',
              data_type: DataType.VarChar,
              max_length: 512,
            },
            {
              name: 'page',
              data_type: DataType.Int64,
            },
            {
              name: 'chapter',
              data_type: DataType.VarChar,
              max_length: 256,
            },
            {
              name: 'keywords',
              data_type: DataType.VarChar,
              max_length: 512,
            },
            {
              name: 'summary',
              data_type: DataType.VarChar,
              max_length: 1024,
            },
            {
              name: 'question',
              data_type: DataType.VarChar,
              max_length: 1024,
            },
            {
              name: 'content',
              data_type: DataType.VarChar,
              max_length: 4096,
            },
            {
              name: 'vector',
              data_type: DataType.FloatVector,
              dim: this.VECTOR_DIMENSION,
            },
          ],
        });

        await this.client.createIndex({
          collection_name: collectionName,
          field_name: 'vector',
          index_type: IndexType.IVF_FLAT,
          metric_type: MetricType.COSINE,
          params: { nlist: 1024 },
        });

        await this.client.loadCollection({ collection_name: collectionName });
      }
    } catch (error) {
      this.logger.error('[MilvusService] ensureCollection 失败:', error);
      throw error;
    }
  }

  async insertChunks(chunks: StructuredChunk[]) {
    const client = await this.ensureClient();
    const collectionName = this.milvusConfig.collectionName;
    const entities: any[] = [];

    this.logger.info(
      `[MilvusService] 开始构建插入实体，chunks数量: ${chunks.length}`
    );

    for (const chunk of chunks) {
      const contentVecLen = chunk.contentVector?.length || 0;
      const summaryVecLen = chunk.summaryVector?.length || 0;
      const questionVecLen = chunk.questionVector?.length || 0;

      this.logger.debug(
        `[MilvusService] chunk ${chunk.id}: contentVec=${contentVecLen}, summaryVec=${summaryVecLen}, questionVec=${questionVecLen}`
      );

      if (chunk.contentVector && contentVecLen > 0) {
        entities.push({
          chunk_id: `${chunk.id}-content`,
          vector_type: 'content',
          knowledge_base_id: chunk.knowledgeBaseId || '',
          document_id: chunk.documentId || '',
          source: chunk.metadata.source,
          page: chunk.metadata.page || 0,
          chapter: chunk.metadata.chapter || '',
          keywords: chunk.keywords.join(','),
          summary: chunk.summary,
          question: chunk.question,
          content: chunk.content,
          vector: chunk.contentVector,
        });
      } else if (chunk.contentVector) {
        this.logger.warn(
          `[MilvusService] chunk ${chunk.id} 的 contentVector 为空数组，跳过`
        );
      }

      if (chunk.summaryVector && summaryVecLen > 0) {
        entities.push({
          chunk_id: `${chunk.id}-summary`,
          vector_type: 'summary',
          knowledge_base_id: chunk.knowledgeBaseId || '',
          document_id: chunk.documentId || '',
          source: chunk.metadata.source,
          page: chunk.metadata.page || 0,
          chapter: chunk.metadata.chapter || '',
          keywords: chunk.keywords.join(','),
          summary: chunk.summary,
          question: chunk.question,
          content: chunk.content,
          vector: chunk.summaryVector,
        });
      } else if (chunk.summaryVector) {
        this.logger.warn(
          `[MilvusService] chunk ${chunk.id} 的 summaryVector 为空数组，跳过`
        );
      }

      if (chunk.questionVector && questionVecLen > 0) {
        entities.push({
          chunk_id: `${chunk.id}-question`,
          vector_type: 'question',
          knowledge_base_id: chunk.knowledgeBaseId || '',
          document_id: chunk.documentId || '',
          source: chunk.metadata.source,
          page: chunk.metadata.page || 0,
          chapter: chunk.metadata.chapter || '',
          keywords: chunk.keywords.join(','),
          summary: chunk.summary,
          question: chunk.question,
          content: chunk.content,
          vector: chunk.questionVector,
        });
      } else if (chunk.questionVector) {
        this.logger.warn(
          `[MilvusService] chunk ${chunk.id} 的 questionVector 为空数组，跳过`
        );
      }
    }

    if (entities.length === 0) {
      this.logger.warn('[MilvusService] 没有要插入的向量数据');
      return;
    }

    this.logger.info(`[MilvusService] 构建完成，共 ${entities.length} 个实体`);

    // 检查每个实体的所有字段
    for (let i = 0; i < entities.length; i++) {
      const entity = entities[i];
      const vecLength = entity.vector?.length || 0;

      if (!entity.chunk_id) {
        this.logger.error(`[MilvusService] 实体 ${i} 的 chunk_id 为空`);
      }
      if (!entity.vector_type) {
        this.logger.error(`[MilvusService] 实体 ${i} 的 vector_type 为空`);
      }
      if (!entity.source) {
        this.logger.error(`[MilvusService] 实体 ${i} 的 source 为空`);
      }
      if (!entity.content) {
        this.logger.warn(`[MilvusService] 实体 ${i} 的 content 为空`);
      }
      if (!entity.vector || vecLength === 0) {
        this.logger.error(
          `[MilvusService] 实体 ${i} 的 vector 为空或长度为0，chunk_id: ${entity.chunk_id}`
        );
      }
    }

    // 检查向量维度
    for (const entity of entities) {
      const vecLength = entity.vector?.length || 0;
      if (vecLength !== this.VECTOR_DIMENSION) {
        this.logger.error(
          `[MilvusService] 向量维度不匹配！期望 ${this.VECTOR_DIMENSION}，实际 ${vecLength}，chunk_id: ${entity.chunk_id}`
        );
        throw new Error(
          `向量维度不匹配: 期望 ${this.VECTOR_DIMENSION}，实际 ${vecLength}`
        );
      }
    }

    this.logger.info(
      `[MilvusService] 准备插入 ${entities.length} 条向量数据...`
    );
    try {
      const result = await client.insert({
        collection_name: collectionName,
        fields_data: entities,
      });
      this.logger.info(`[MilvusService] 插入结果: ${JSON.stringify(result)}`);
      this.logger.info(
        `[MilvusService] 成功插入 ${entities.length} 条向量数据`
      );

      // 检查是否有错误
      if (
        (result as any).error_code !== undefined &&
        (result as any).error_code !== 0
      ) {
        this.logger.error(
          `[MilvusService] Milvus 插入失败: ${(result as any).reason || JSON.stringify(result)}`
        );
        throw new Error(`Milvus 插入失败: ${(result as any).reason}`);
      }
    } catch (error) {
      this.logger.error('[MilvusService] 插入向量数据失败:', error);
      throw error;
    }
  }

  async search(
    queryVector: number[],
    topK: number = 10,
    filters?: {
      source?: string;
      chapter?: string;
      vectorType?: 'content' | 'summary' | 'question';
      knowledgeBaseIds?: string[];
      documentIds?: string[];
    }
  ): Promise<ChunkQueryResult[]> {
    const client = await this.ensureClient();
    const collectionName = this.milvusConfig.collectionName;

    const searchReq: any = {
      collection_name: collectionName,
      data: [queryVector],
      limit: topK * 3,
      output_fields: [
        'chunk_id',
        'vector_type',
        'knowledge_base_id',
        'document_id',
        'source',
        'page',
        'chapter',
        'keywords',
        'summary',
        'question',
        'content',
      ],
      params: { nprobe: 10 },
    };

    if (filters) {
      const exprParts: string[] = [];
      if (filters.source)
        exprParts.push(`source == "${escapeMilvusValue(filters.source)}"`);
      if (filters.chapter)
        exprParts.push(`chapter == "${escapeMilvusValue(filters.chapter)}"`);
      if (filters.vectorType)
        exprParts.push(
          `vector_type == "${escapeMilvusValue(filters.vectorType)}"`
        );
      if (filters.knowledgeBaseIds && filters.knowledgeBaseIds.length > 0) {
        const kbIdConditions = filters.knowledgeBaseIds
          .map(kbId => `knowledge_base_id == "${escapeMilvusValue(kbId)}"`)
          .join(' || ');
        exprParts.push(`(${kbIdConditions})`);
      }
      if (filters.documentIds && filters.documentIds.length > 0) {
        const docIdConditions = filters.documentIds
          .map(docId => `document_id == "${escapeMilvusValue(docId)}"`)
          .join(' || ');
        exprParts.push(`(${docIdConditions})`);
      }
      if (exprParts.length > 0) {
        searchReq.filter = exprParts.join(' && ');
      }
    }
    // this.logger.info(`[MilvusService] 搜索请求: ${JSON.stringify(searchReq)}`);
    const results = await client.search(searchReq);
    const hits = (results as any).results || [];

    return hits.map((hit: any) => ({
      chunk: {
        id: hit.chunk_id.replace(/-content|-summary|-question$/, ''),
        knowledgeBaseId: hit.knowledge_base_id,
        documentId: hit.document_id,
        metadata: {
          source: hit.source,
          page: hit.page,
          chapter: hit.chapter,
        },
        keywords: hit.keywords?.split(',') || [],
        summary: hit.summary,
        question: hit.question,
        content: hit.content,
      },
      score: hit.score,
      vectorType: hit.vector_type as 'content' | 'summary' | 'question',
    }));
  }

  async deleteBySource(source: string): Promise<void> {
    const client = await this.ensureClient();
    const collectionName = this.milvusConfig.collectionName;
    await client.delete({
      collection_name: collectionName,
      filter: `source == "${escapeMilvusValue(source)}"`,
    });
  }

  async deleteByDocumentId(documentId: string): Promise<void> {
    const client = await this.ensureClient();
    const collectionName = this.milvusConfig.collectionName;
    await client.delete({
      collection_name: collectionName,
      filter: `document_id == "${escapeMilvusValue(documentId)}"`,
    });
  }

  async getCollectionStats(): Promise<any> {
    const client = await this.ensureClient();
    const collectionName = this.milvusConfig.collectionName;
    return client.getCollectionStatistics({
      collection_name: collectionName,
    });
  }

  /**
   * 多路召回搜索 - 同时从 content、summary、question 三种向量中检索
   * @param queryVector 查询向量
   * @param topK 每种类型返回的数量
   * @param filters 过滤条件
   * @returns 合并后的结果（已去重，保留最高得分）
   */
  async multiSearch(
    queryVector: number[],
    topK: number = 10,
    filters?: {
      source?: string;
      chapter?: string;
      knowledgeBaseIds?: string[];
      documentIds?: string[];
    }
  ): Promise<ChunkQueryResult[]> {
    this.logger.info(`[MilvusService] 开始多路召回搜索，topK=${topK}`);

    // 并行执行三路搜索
    const [contentResults, summaryResults, questionResults] = await Promise.all(
      [
        this.search(queryVector, topK, { ...filters, vectorType: 'content' }),
        this.search(queryVector, topK, { ...filters, vectorType: 'summary' }),
        this.search(queryVector, topK, { ...filters, vectorType: 'question' }),
      ]
    );

    this.logger.info(
      `[MilvusService] 三路搜索完成 - content: ${contentResults.length}, summary: ${summaryResults.length}, question: ${questionResults.length}`
    );

    // 合并结果并去重（保留同一chunk的最高得分）
    const mergedMap = new Map<string, ChunkQueryResult>();

    const allResults = [
      ...contentResults,
      ...summaryResults,
      ...questionResults,
    ];

    for (const result of allResults) {
      const existing = mergedMap.get(result.chunk.id);
      if (!existing || result.score > existing.score) {
        mergedMap.set(result.chunk.id, result);
      }
    }

    // 按得分排序
    const finalResults = Array.from(mergedMap.values())
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);

    this.logger.info(
      `[MilvusService] 多路召回完成，最终返回 ${finalResults.length} 条结果`
    );
    return finalResults;
  }
}
