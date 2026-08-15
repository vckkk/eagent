import { Controller, Post, Inject, Body } from '@midwayjs/core';
import { KnowledgeBaseService } from '@/service/knowledge-base.service';
import { Result } from '@/utils/result';

@Controller('/api')
export class KnowledgeBaseController {
  @Inject()
  knowledgeBaseService!: KnowledgeBaseService;

  @Post('/knowledge-base/create')
  async create(@Body() body: { name: string; description?: string }) {
    if (!body.name) return Result.error('name is required');
    const knowledgeBase = await this.knowledgeBaseService.createKnowledgeBase({
      name: body.name,
      description: body.description,
    });
    return Result.success(knowledgeBase);
  }

  @Post('/knowledge-base/update')
  async update(@Body() body: { id: string; name?: string; description?: string; status?: 'active' | 'inactive'; intentTags?: string[] }) {
    if (!body.id) return Result.error('id is required');
    const knowledgeBase = await this.knowledgeBaseService.updateKnowledgeBase(body.id, {
      name: body.name, description: body.description, status: body.status, intentTags: body.intentTags,
    });
    return Result.success(knowledgeBase);
  }

  @Post('/knowledge-base/delete')
  async delete(@Body() body: { id: string }) {
    if (!body.id) return Result.error('id is required');
    await this.knowledgeBaseService.deleteKnowledgeBase(body.id);
    return Result.success(null, '删除成功');
  }

  @Post('/knowledge-base/detail')
  async detail(@Body() body: { id: string }) {
    if (!body.id) return Result.error('id is required');
    const knowledgeBase = await this.knowledgeBaseService.getKnowledgeBaseById(body.id);
    if (!knowledgeBase) return Result.error('知识库不存在');
    return Result.success(knowledgeBase);
  }

  @Post('/knowledge-base/list')
  async list(@Body() body: { page?: number; pageSize?: number; status?: string; name?: string }) {
    const result = await this.knowledgeBaseService.getKnowledgeBases(
      body.page || 1, body.pageSize || 10, body.status, body.name
    );
    return Result.success({ list: result.list, page: body.page || 1, pageSize: body.pageSize || 10, total: result.total });
  }

  @Post('/knowledge-base/add-intent-tags')
  async addIntentTags(@Body() body: { id: string; tags: string[] }) {
    if (!body.id) return Result.error('id is required');
    if (!Array.isArray(body.tags)) return Result.error('tags must be an array');
    const knowledgeBase = await this.knowledgeBaseService.addIntentTags(body.id, body.tags);
    return Result.success(knowledgeBase);
  }

  @Post('/knowledge-base/remove-intent-tags')
  async removeIntentTags(@Body() body: { id: string; tags: string[] }) {
    if (!body.id) return Result.error('id is required');
    if (!Array.isArray(body.tags)) return Result.error('tags must be an array');
    const knowledgeBase = await this.knowledgeBaseService.removeIntentTags(body.id, body.tags);
    return Result.success(knowledgeBase);
  }
}
