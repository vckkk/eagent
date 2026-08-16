import { Controller, Post, Get, Body, Inject, Param, Query } from '@midwayjs/core';
import { Validate } from '@midwayjs/validation';
import { IntentService } from '@/service/intent.service';
import {
  DomainDTO,
  CategoryDTO,
  TopicDTO,
} from '@/validation/intent.validation';
import { Result } from '@/utils/result';

@Controller('/api/intent')
export class IntentController {
  @Inject()
  intentService!: IntentService;

  @Post('/createDomain')
  @Validate()
  async createDomain(@Body() dto: DomainDTO) {
    const result = await this.intentService.createDomain(dto);
    return Result.success(result);
  }

  @Post('/updateDomain')
  @Validate()
  async updateDomain(@Body() body: { id: string; dto: DomainDTO }) {
    const result = await this.intentService.updateDomain(body.id, body.dto);
    if (!result) return Result.error(404, '域不存在');
    return Result.success(result);
  }

  @Post('/deleteDomain')
  async deleteDomain(@Body() body: { id: string }) {
    const success = await this.intentService.deleteDomain(body.id);
    if (!success) return Result.error(404, '域不存在');
    return Result.success(null, '删除成功');
  }

  @Post('/getDomain')
  async getDomain(@Body() body: { id: string }) {
    const result = await this.intentService.getDomain(body.id);
    if (!result) return Result.error(404, '域不存在');
    return Result.success(result);
  }

  @Post('/listDomains')
  async listDomains() {
    const result = await this.intentService.listDomains();
    return Result.success(result);
  }

  @Post('/createCategory')
  @Validate()
  async createCategory(@Body() dto: CategoryDTO) {
    const result = await this.intentService.createCategory(dto);
    if (!result) return Result.error(400, '域不存在');
    return Result.success(result);
  }

  @Post('/updateCategory')
  @Validate()
  async updateCategory(@Body() body: { id: string; dto: CategoryDTO }) {
    const result = await this.intentService.updateCategory(body.id, body.dto);
    if (!result) return Result.error(404, '类不存在');
    return Result.success(result);
  }

  @Post('/deleteCategory')
  async deleteCategory(@Body() body: { id: string }) {
    const success = await this.intentService.deleteCategory(body.id);
    if (!success) return Result.error(404, '类不存在');
    return Result.success(null, '删除成功');
  }

  @Post('/getCategory')
  async getCategory(@Body() body: { id: string }) {
    const result = await this.intentService.getCategory(body.id);
    if (!result) return Result.error(404, '类不存在');
    return Result.success(result);
  }

  @Post('/listCategories')
  async listCategories(@Body() body?: { domainId?: string }) {
    const result = await this.intentService.listCategories(body?.domainId);
    return Result.success(result);
  }

  @Post('/createTopic')
  @Validate()
  async createTopic(@Body() dto: TopicDTO) {
    const result = await this.intentService.createTopic(dto);
    if (!result) return Result.error(400, '类不存在');
    return Result.success(result);
  }

  @Post('/updateTopic')
  @Validate()
  async updateTopic(@Body() body: { id: string; dto: TopicDTO }) {
    const result = await this.intentService.updateTopic(body.id, body.dto);
    if (!result) return Result.error(404, '主题不存在');
    return Result.success(result);
  }

  @Post('/deleteTopic')
  async deleteTopic(@Body() body: { id: string }) {
    const success = await this.intentService.deleteTopic(body.id);
    if (!success) return Result.error(404, '主题不存在');
    return Result.success(null, '删除成功');
  }

  @Post('/getTopic')
  async getTopic(@Body() body: { id: string }) {
    const result = await this.intentService.getTopic(body.id);
    if (!result) return Result.error(404, '主题不存在');
    return Result.success(result);
  }

  @Post('/listTopics')
  async listTopics(@Body() body?: { categoryId?: string }) {
    const result = await this.intentService.listTopics(body?.categoryId);
    return Result.success(result);
  }

  @Post('/getTree')
  async getIntentTree() {
    const result = await this.intentService.getIntentTree();
    return Result.success(result);
  }

  @Post('/:intentId/knowledge-bases/bind')
  async bindKnowledgeBases(
    @Param('intentId') intentId: string,
    @Body() body: { intentType: 'domain' | 'category' | 'topic'; kbIds: string[] }
  ) {
    try {
      await this.intentService.bindKnowledgeBases(
        intentId,
        body.intentType,
        body.kbIds
      );
      return Result.success(null, '绑定成功');
    } catch (e: any) {
      return Result.error(400, e.message);
    }
  }

  @Get('/:intentId/knowledge-bases')
  async getKnowledgeBases(
    @Param('intentId') intentId: string,
    @Query('intentType') intentType: 'domain' | 'category' | 'topic'
  ) {
    const result = await this.intentService.getIntentKnowledgeBases(
      intentId,
      intentType
    );
    return Result.success(result);
  }
}
