import { Controller, Get, Post, Body, Query, Inject } from '@midwayjs/core';
import type { Context } from '@midwayjs/koa';
import { FeedbackService } from '@/service/feedback.service';
import { Result } from '@/utils/result';

@Controller('/api')
export class FeedbackController {
  @Inject()
  ctx!: Context;

  @Inject()
  feedbackService!: FeedbackService;

  private getUserId(): string {
    // @ts-ignore ctx.user 是在中间件中添加的
    return (this.ctx as any).user?.uid || '';
  }

  @Post('/feedback')
  async submit(
    @Body() body: {
      conversationId: string;
      messageId?: string;
      rating: number;
      comment?: string;
    }
  ) {
    try {
      await this.feedbackService.submit({
        conversationId: body.conversationId,
        messageId: body.messageId,
        userId: this.getUserId(),
        rating: body.rating,
        comment: body.comment,
      });
      return Result.success(null, '提交成功');
    } catch (e: any) {
      return Result.error(400, e.message);
    }
  }

  @Get('/feedback')
  async list(
    @Query('page') page?: number,
    @Query('pageSize') pageSize?: number
  ) {
    const result = await this.feedbackService.list({ page, pageSize });
    return Result.success(result);
  }
}
