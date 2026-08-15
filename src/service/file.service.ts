import { Provide, Singleton, Config } from '@midwayjs/core';
import OSS from 'ali-oss';
import { nanoid } from 'nanoid';

export interface UploadFileResult {
  fileId: string;
  fileName: string;
  fileUrl: string;
  fileSize: number;
  mimeType: string;
  success: boolean;
  error?: string;
}

export interface BatchUploadResult {
  success: boolean;
  total: number;
  successCount: number;
  failCount: number;
  results: UploadFileResult[];
}

@Provide()
@Singleton()
export class FileService {
  @Config('oss')
  ossConfig!: {
    region: string;
    accessKeyId: string;
    accessKeySecret: string;
    bucket: string;
  };

  private client!: OSS;
  private readonly allowedMimeTypes = [
    'image/jpeg',
    'image/png',
    'image/gif',
    'image/webp',
    'application/pdf',
    'text/plain',
    'application/json',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ];
  private readonly maxFileSize = 10 * 1024 * 1024;
  private async ensureClient(): Promise<void> {
    if (!this.client) {
      this.client = new OSS({
        region: this.ossConfig.region,
        accessKeyId: this.ossConfig.accessKeyId,
        accessKeySecret: this.ossConfig.accessKeySecret,
        bucket: this.ossConfig.bucket,
      });
    }
  }

  private generateFilePath(fileName: string): string {
    const now = new Date();
    const dir = `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, '0')}/${String(now.getDate()).padStart(2, '0')}`;
    return `uploads/${dir}/${nanoid(8)}-${fileName}`;
  }

  private validateFile(file: { mimeType: string; data: Buffer }): void {
    if (!this.allowedMimeTypes.includes(file.mimeType)) {
      throw new Error(`文件类型不支持: ${file.mimeType}`);
    }

    if (file.data.length > this.maxFileSize) {
      throw new Error(`文件大小超过限制: ${this.maxFileSize / 1024 / 1024}MB`);
    }
  }

  async uploadFile(file: {
    data: Buffer;
    filename: string;
    mimeType: string;
    fieldName: string;
  }): Promise<UploadFileResult> {
    try {
      await this.ensureClient();
      this.validateFile(file);
      console.log(file, '=== in file');
      const filePath = this.generateFilePath(file.filename);
      const result = await this.client.put(filePath, file.data);

      return {
        fileId: nanoid(),
        fileName: file.filename,
        fileUrl: result.url,
        fileSize: file.data.length,
        mimeType: file.mimeType,
        success: true,
      };
    } catch (error) {
      return {
        fileId: '',
        fileName: file.filename,
        fileUrl: '',
        fileSize: 0,
        mimeType: file.mimeType,
        success: false,
        error: error instanceof Error ? error.message : '上传失败',
      };
    }
  }

  async batchUpload(
    files: Array<{
      data: Buffer;
      filename: string;
      mimeType: string;
      fieldName: string;
    }>
  ): Promise<BatchUploadResult> {
    const results: UploadFileResult[] = [];

    for (const file of files) {
      const result = await this.uploadFile(file);
      results.push(result);
    }

    const successCount = results.filter(r => r.success).length;
    const failCount = results.filter(r => !r.success).length;

    return {
      success: failCount === 0,
      total: files.length,
      successCount,
      failCount,
      results,
    };
  }
}
