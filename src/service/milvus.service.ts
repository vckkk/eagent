import { Provide, Config, Logger } from '@midwayjs/core';
import { MilvusClient, DataType } from '@zilliz/milvus2-sdk-node';
import type {
  StructuredChunk,
  ChunkQueryResult,
} from '@/interfaces/chunk.interface';

export interface MilvusConfig {
  host: string;
  port: number;
  collectionName: string;
  dimension: number;
}

@Provide()
export class MilvusService {
  @Config('milvus')
  milvusConfig: MilvusConfig;

  @Logger()
  logger;

  private client: MilvusClient;
  private readonly VECTOR_DIMENSION = 1536;

  async onReady() {
    this.client = new MilvusClient({
      address: `${this.milvusConfig.host}:${this.milvusConfig.port}`,
    });
    await this.ensureCollection();
  }

  private async ensureCollection() {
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
          index_type: 'IVF_FLAT',
          metric_type: 'L2',
          params: { nlist: 1024 },
        });

        await this.client.loadCollection({ collection_name: collectionName });
        this.logger.info(
          `Milvus collection ${collectionName} created successfully`
        );
      }
    } catch (error) {
      this.logger.error('Failed to ensure Milvus collection:', error);
    }
  }

  async insertChunks(chunks: StructuredChunk[]) {
    const collectionName = this.milvusConfig.collectionName;
    const entities: any[] = [];

    for (const chunk of chunks) {
      if (chunk.contentVector) {
        entities.push({
          chunk_id: `${chunk.id}-content`,
          vector_type: 'content',
          source: chunk.metadata.source,
          page: chunk.metadata.page || 0,
          chapter: chunk.metadata.chapter || '',
          keywords: chunk.keywords.join(','),
          summary: chunk.summary,
          question: chunk.question,
          content: chunk.content,
          vector: chunk.contentVector,
        });
      }

      if (chunk.summaryVector) {
        entities.push({
          chunk_id: `${chunk.id}-summary`,
          vector_type: 'summary',
          source: chunk.metadata.source,
          page: chunk.metadata.page || 0,
          chapter: chunk.metadata.chapter || '',
          keywords: chunk.keywords.join(','),
          summary: chunk.summary,
          question: chunk.question,
          content: chunk.content,
          vector: chunk.summaryVector,
        });
      }

      if (chunk.questionVector) {
        entities.push({
          chunk_id: `${chunk.id}-question`,
          vector_type: 'question',
          source: chunk.metadata.source,
          page: chunk.metadata.page || 0,
          chapter: chunk.metadata.chapter || '',
          keywords: chunk.keywords.join(','),
          summary: chunk.summary,
          question: chunk.question,
          content: chunk.content,
          vector: chunk.questionVector,
        });
      }
    }

    if (entities.length === 0) return;

    await this.client.insert({
      collection_name: collectionName,
      fields_data: entities,
    });
  }

  async search(
    queryVector: number[],
    topK: number = 10,
    filters?: { source?: string; chapter?: string }
  ): Promise<ChunkQueryResult[]> {
    const collectionName = this.milvusConfig.collectionName;

    const searchReq: any = {
      collection_name: collectionName,
      vectors: [queryVector],
      topk: topK * 3,
      output_fields: [
        'chunk_id',
        'vector_type',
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
      if (filters.source) exprParts.push(`source == "${filters.source}"`);
      if (filters.chapter) exprParts.push(`chapter == "${filters.chapter}"`);
      if (exprParts.length > 0) {
        searchReq.filter = exprParts.join(' && ');
      }
    }

    const results = await this.client.search(searchReq);
    const hits = (results as any).results?.[0]?.hits || [];

    return hits.map((hit: any) => ({
      chunk: {
        id: hit.entity.chunk_id.replace(/-content|-summary|-question$/, ''),
        metadata: {
          source: hit.entity.source,
          page: hit.entity.page,
          chapter: hit.entity.chapter,
        },
        keywords: hit.entity.keywords?.split(',') || [],
        summary: hit.entity.summary,
        question: hit.entity.question,
        content: hit.entity.content,
      },
      score: hit.score,
      vectorType: hit.entity.vector_type as 'content' | 'summary' | 'question',
    }));
  }

  async deleteBySource(source: string): Promise<void> {
    const collectionName = this.milvusConfig.collectionName;
    await this.client.delete({
      collection_name: collectionName,
      filter: `source == "${source}"`,
    });
  }

  async getCollectionStats(): Promise<any> {
    const collectionName = this.milvusConfig.collectionName;
    return this.client.getCollectionStatistics({
      collection_name: collectionName,
    });
  }
}
