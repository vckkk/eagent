import { MidwayConfig } from '@midwayjs/core';
import joi from '@midwayjs/validation-joi';
import { uploadWhiteList } from '@midwayjs/upload';
import 'dotenv/config';
// console.log(process.env.JWT_SECRET, __dirname);

const corsOrigins = (process.env.CORS_ORIGIN || 'http://localhost:5174,http://localhost:3000')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

export default {
  keys: process.env.COOKIE_SIGN_KEY,
  koa: {
    port: 7001,
  },
  cors: {
    origin: (ctx: any) => {
      const origin = ctx.get('Origin');
      return corsOrigins.includes(origin) ? origin : false;
    },
    credentials: true,
    allowMethods: [
      'POST',
      'GET',
      'OPTIONS',
      'PUT',
      'DELETE',
      'HEAD',
      'PATCH',
      'CONNECT',
    ],
    allowHeaders: ['Content-Type', '*'],
  },
  validation: {
    validators: {
      joi,
    },
  },
  joi: {
    allowUnknown: true,
  },
  upload: {
    whitelist: [...uploadWhiteList, '.docx'],
  },
  typeorm: {
    dataSource: {
      default: {
        type: 'mysql',
        host: process.env.DB_HOST,
        port: parseInt(process.env.DB_PORT || '3306'),
        username: process.env.DB_USERNAME,
        password: process.env.DB_PASSWORD,
        database: process.env.DB_DATABASE,
        logging: false,
        synchronize: process.env.NODE_ENV !== 'production',
        dateStrings: true,
        entities: ['entity', '**/*.entity{.ts,.js}'],
      },
    },
  },
  jwt: {
    secret: process.env.JWT_SECRET,
    expiresIn: process.env.JWT_EXPIRES_IN,
  },
  redis: {
    client: {
      host: process.env.REDIS_HOST,
      port: Number(process.env.REDIS_PORT),
    },
  },
  oss: {
    region: process.env.OSS_REGION,
    accessKeyId: process.env.OSS_ACCESS_KEY_ID,
    accessKeySecret: process.env.OSS_ACCESS_KEY_SECRET,
    bucket: process.env.OSS_BUCKET,
  },
  milvus: {
    host: process.env.MILVUS_HOST,
    port: Number(process.env.MILVUS_PORT),
    collectionName: process.env.MILVUS_COLLECTION_NAME,
    dimension: 1536,
  },
} as MidwayConfig;
