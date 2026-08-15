import { MidwayConfig } from '@midwayjs/core';

export default {
  typeorm: {
    synchronize: false,
  },
  milvus: {
    dimension: 1536,
  },
} as MidwayConfig;
