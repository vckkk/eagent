// Mock the SDK: importing the real @zilliz/milvus2-sdk-node pulls in its
// parquetjs bulkwriter which requires `ws` (peer dep of isomorphic-ws) that is
// not installed in this environment. We only need the named exports the
// service references at runtime.
jest.mock('@zilliz/milvus2-sdk-node', () => ({
  MilvusClient: jest.fn(),
  DataType: { VarChar: 'VarChar', Int64: 'Int64', FloatVector: 'FloatVector' },
  IndexType: { IVF_FLAT: 'IVF_FLAT' },
  MetricType: { COSINE: 'COSINE' },
}));

import { MilvusService } from '../../src/service/milvus.service';

describe('MilvusService 维度', () => {
  it('ensureCollection 使用配置维度 1536 而非硬编码 1024', async () => {
    const service = new MilvusService() as any;
    service.milvusConfig = {
      host: 'localhost',
      port: 19530,
      collectionName: 'knowledge_base',
      dimension: 1536,
    };
    const createCollection = jest.fn().mockResolvedValue({});
    service.client = {
      listCollections: jest.fn().mockResolvedValue({ data: [] }),
      createCollection,
      createIndex: jest.fn().mockResolvedValue({}),
      loadCollection: jest.fn().mockResolvedValue({}),
    };
    await service.ensureCollection();
    const args = createCollection.mock.calls[0][0];
    const vectorField = args.fields.find((f: any) => f.name === 'vector');
    expect(vectorField.dim).toBe(1536);
  });
});
