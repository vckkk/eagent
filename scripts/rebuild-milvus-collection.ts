// 独立脚本：drop + 重建 collection（开发阶段数据可丢失）
// 字段列表必须与 src/service/milvus.service.ts 中 ensureCollection() 完全一致，
// 否则重建出的 collection 应用无法写入/检索。
import {
  MilvusClient,
  DataType,
  IndexType,
  MetricType,
} from '@zilliz/milvus2-sdk-node';
import * as dotenv from 'dotenv';
dotenv.config();

async function main() {
  const client = new MilvusClient({
    address: `${process.env.MILVUS_HOST || 'localhost'}:${process.env.MILVUS_PORT || '19530'}`,
    username: process.env.MILVUS_USERNAME,
    password: process.env.MILVUS_PASSWORD,
  });
  const collectionName = process.env.MILVUS_COLLECTION_NAME || 'knowledge_base';
  const dimension = Number(process.env.MILVUS_DIMENSION || 1536);

  const has = await client.hasCollection({ collection_name: collectionName });
  if (has.value) {
    await client.dropCollection({ collection_name: collectionName });
    console.log(`[rebuild] dropped ${collectionName}`);
  }

  await client.createCollection({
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
        dim: dimension,
      },
    ],
  });

  await client.createIndex({
    collection_name: collectionName,
    field_name: 'vector',
    index_type: IndexType.IVF_FLAT,
    metric_type: MetricType.COSINE,
    params: { nlist: 1024 },
  });

  await client.loadCollection({ collection_name: collectionName });
  console.log(`[rebuild] created ${collectionName} with dim=${dimension}`);
}

main().catch(e => {
  console.error(e);
  process.exit(1);
});
