import { Controller, Inject, Post, Body } from '@midwayjs/core';
import { ConversationService } from '@/service/conversation.service';
import type { Context } from '@midwayjs/koa';
import { Result } from '@/utils/result';

@Controller('/api')
export class ConversationController {
  @Inject()
  ctx!: Context;

  @Inject()
  conversationService!: ConversationService;

  private getUserId(): string {
    // @ts-ignore ctx.user 是在中间件中添加的
    return this.ctx.user?.userId || this.ctx.user?.id || '';
  }

  @Post('/createConversation')
  async createConversation(@Body() body: { title?: string }) {
    const userId = this.getUserId();
    if (!userId) {
      return Result.error('User not authenticated');
    }

    const conversation = await this.conversationService.createConversation({
      userId,
      title: body.title,
    });

    return Result.success(conversation);
  }

  @Post('/getConversationList')
  async getConversationList(
    @Body() body: { page?: number; pageSize?: number }
  ) {
    const userId = this.getUserId();
    if (!userId) {
      return Result.error('User not authenticated');
    }

    const conversationList = await this.conversationService.getConversationList(
      {
        userId,
        page: body.page,
        pageSize: body.pageSize,
      }
    );
    return Result.success(conversationList);
  }

  @Post('/getConversationDetail')
  async getConversationDetail(@Body() body: { conversationId: string }) {
    const userId = this.getUserId();
    if (!userId) {
      return Result.error('User not authenticated');
    }
    if (!body.conversationId) {
      return Result.error('conversationId is required');
    }

    const conversationDetail =
      await this.conversationService.getConversationDetail({
        conversationId: body.conversationId,
        userId,
      });
    if (!conversationDetail) {
      return Result.error('Conversation not found');
    }
    return Result.success(conversationDetail);
  }

  @Post('/deleteConversation')
  async deleteConversation(@Body() body: { conversationId: string }) {
    const userId = this.getUserId();
    if (!userId) {
      return Result.error('User not authenticated');
    }
    if (!body.conversationId) {
      return Result.error('conversationId is required');
    }

    const result = await this.conversationService.deleteConversation({
      conversationId: body.conversationId,
      userId,
    });
    if (!result.success) {
      return Result.error('Delete conversation failed');
    }
    return Result.success(result);
  }

  @Post('/renameConversation')
  async renameConversation(
    @Body() body: { conversationId: string; title: string }
  ) {
    const userId = this.getUserId();
    if (!userId) {
      return Result.error('User not authenticated');
    }
    if (!body.conversationId) {
      return Result.error('conversationId is required');
    }
    if (!body.title) {
      return Result.error('title is required');
    }

    const result = await this.conversationService.renameConversation({
      conversationId: body.conversationId,
      userId,
      title: body.title,
    });
    if (!result) {
      return Result.error('Rename conversation failed');
    }
    return Result.success(result);
  }
}
