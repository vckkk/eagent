import { Controller, Post, Inject, File, Files } from '@midwayjs/core';
import type { Context } from '@midwayjs/koa';
import { FileService } from '@/service/file.service';

@Controller('/api')
export class FileController {
  @Inject()
  ctx!: Context;
  @Inject()
  fileService!: FileService;

  @Post('/upload')
  async uploadFile(
    @File()
    file: {
      data: Buffer;
      filename: string;
      mimeType: string;
      fieldName: string;
    }
  ) {
    const result = await this.fileService.uploadFile(file);
    return result;
  }

  @Post('/upload/batch')
  async batchUpload(
    @Files()
    files: Array<{
      data: Buffer;
      filename: string;
      mimeType: string;
      fieldName: string;
    }>
  ) {
    const result = await this.fileService.batchUpload(files);
    return result;
  }
}
