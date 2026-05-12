import {
  Controller,
  Post,
  Body,
  Inject,
  HttpServerResponse,
  // sleep,
} from '@midwayjs/core';
import type { Context } from '@midwayjs/koa';
import { ChatMessageDTO } from '@/validation/chat.validation';
import { Validate } from '@midwayjs/validation';
import { ChatService } from '@/service/chat.service';
// import { pipeUIMessageStreamToResponse } from 'ai';
import { LLMService } from '@/service/llm.service';
// import { pipReadableStreamToResponse } from '@/utils/pipReadableStreamToResponse';

@Controller('/api')
export class ChatController {
  @Inject()
  ctx!: Context;
  @Inject()
  chatService!: ChatService;
  @Inject()
  llmService!: LLMService;

  @Post('/chat')
  @Validate()
  async createChat(
    @Body()
    body: ChatMessageDTO
  ) {
    return this.chatService.chat(body);
  }

  @Post('/streamChat')
  // @Validate()
  async streamChat(
    @Body()
    body: ChatMessageDTO
  ) {
    this.ctx.response.status = 200;
    const stream = new HttpServerResponse(this.ctx).sse();
    stream.pipe(this.ctx.res);
    const chunks = await this.chatService.streamChat(body);
    for await (const chunk of chunks as unknown as AsyncIterable<string>) {
      stream.send({
        data: chunk,
      });
    }
    stream.sendEnd({
      data: 'end',
    });
    // return { result: 'end' };
  }
}
