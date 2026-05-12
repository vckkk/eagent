import { Controller, Post, Inject, File, Body } from '@midwayjs/core';
import type { Context } from '@midwayjs/koa';
import { DocumentService } from '@/service/document.service';
import { Result } from '@/utils/result';

@Controller('/api')
export class DocumentController {
  @Inject()
  ctx!: Context;

  @Inject()
  documentService: DocumentService;

  @Post('/document/upload')
  async upload(
    @File()
    file: {
      data: Buffer;
      filename: string;
      mimeType: string;
      fieldName: string;
    }
  ) {
    const document = await this.documentService.uploadDocument(file);
    return Result.success(document);
  }

  @Post('/document/split')
  async createSplitTask(@Body() body: { documentId: string }) {
    if (!body.documentId) {
      return Result.error('documentId is required');
    }
    const task = await this.documentService.createSplitTask(body.documentId);
    return Result.success(task);
  }

  @Post('/document/list')
  async list(
    @Body() body: { page?: number; pageSize?: number; status?: string }
  ) {
    const result = await this.documentService.getDocuments(
      body.page || 1,
      body.pageSize || 10,
      body.status
    );
    return Result.success({
      list: result.list,
      pagination: {
        page: body.page || 1,
        pageSize: body.pageSize || 10,
        total: result.total,
      },
    });
  }

  @Post('/document/detail')
  async detail(@Body() body: { id: string }) {
    if (!body.id) {
      return Result.error('id is required');
    }
    const document = await this.documentService.getDocumentById(body.id);
    if (!document) {
      return Result.error('文档不存在');
    }
    return Result.success(document);
  }

  @Post('/document/chunks')
  async chunks(
    @Body() body: { documentId: string; page?: number; pageSize?: number }
  ) {
    if (!body.documentId) {
      return Result.error('documentId is required');
    }
    const result = await this.documentService.getDocumentChunks(
      body.documentId,
      body.page || 1,
      body.pageSize || 20
    );
    return Result.success({
      list: result.list,
      pagination: {
        page: body.page || 1,
        pageSize: body.pageSize || 20,
        total: result.total,
      },
    });
  }

  @Post('/document/task/detail')
  async taskDetail(@Body() body: { taskId: string }) {
    if (!body.taskId) {
      return Result.error('taskId is required');
    }
    const task = await this.documentService.getTaskById(body.taskId);
    if (!task) {
      return Result.error('任务不存在');
    }
    return Result.success(task);
  }

  @Post('/document/delete')
  async delete(@Body() body: { id: string }) {
    if (!body.id) {
      return Result.error('id is required');
    }
    await this.documentService.deleteDocument(body.id);
    return Result.success(null, '删除成功');
  }
}
