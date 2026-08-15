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
// import { pipReadableStreamToResponse } from '@/utils/pipReadableStreamToResponse';
import { AgentService } from '@/agent/agent.service';

@Controller('/api')
export class ChatController {
  @Inject()
  ctx!: Context;
  @Inject()
  chatService!: ChatService;
  @Inject()
  agentService!: AgentService;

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
    const sseStream = new HttpServerResponse(this.ctx).sse();
    sseStream.pipe(this.ctx.res);

    // 用 AbortController 串联"客户端断连 → LangChain 中止"
    const abortController = new AbortController();
    let streamCompleted = false;
    // 单独跟踪客户端是否主动断开，用于解决竞态：
    // 若 LangChain 恰好在 close 事件前完成，streamCompleted 已为 true，
    // abort 不会被触发，但 clientDisconnected 仍可在 finally 中判断
    let clientDisconnected = false;

    this.ctx.res.once('close', () => {
      clientDisconnected = true;
      if (!streamCompleted) {
        abortController.abort();
      }
    });

    const {
      stream,
      callbackHandler,
      startTime,
      traceId,
      provider,
      model,
      options,
    } = await this.chatService.streamChat(body, abortController.signal);

    let fullAnswer = '';
    let aborted = false;
    let error: Error | undefined;

    try {
      for await (const chunk of stream as AsyncIterable<any>) {
        // 每次迭代前检查信号，处理 LangChain 先于 close 事件完成时的竞态
        if (abortController.signal.aborted) {
          aborted = true;
          break;
        }
        console.log('in controller chunk:', chunk);
        if (chunk.type === 'text-delta') {
          fullAnswer += chunk?.delta || '';
        }
        sseStream.send({ data: chunk });
      }
      if (!aborted) streamCompleted = true;
    } catch (e) {
      const err = e instanceof Error ? e : new Error(String(e));
      // AbortError = 用户主动停止，不是真正的错误
      if (err.name === 'AbortError') {
        aborted = true;
        streamCompleted = true;
      } else {
        error = err;
        throw error;
      }
    } finally {
      // 兜底：客户端在流结束前已断开但 AbortError 未抛出（竞态），也标记为中断
      if (!aborted && clientDisconnected && !streamCompleted) {
        aborted = true;
      }
      sseStream.sendEnd({ data: 'end' });
      await this.chatService.recordStreamChatMetrics(
        callbackHandler,
        startTime,
        traceId,
        provider,
        model,
        options,
        fullAnswer, // 中断处之前已生成的内容
        error,
        aborted // 告知 service 层是否为主动中断
      );
    }
  }

  @Post('/agentChat')
  async agentChat(
    @Body() body: ChatMessageDTO & { knowledgeBaseIds?: string[] }
  ) {
    this.ctx.response.status = 200;
    const sseStream = new HttpServerResponse(this.ctx).sse();
    sseStream.pipe(this.ctx.res);

    const abortController = new AbortController();
    let streamCompleted = false;
    let clientDisconnected = false;

    this.ctx.res.once('close', () => {
      clientDisconnected = true;
      if (!streamCompleted) abortController.abort();
    });

    const {
      stream,
      callbackHandler,
      startTime,
      traceId,
      provider,
      model,
      options,
      state,
    } = await this.agentService.streamChat(
      body,
      body.knowledgeBaseIds,
      abortController.signal
    );

    let fullAnswer = '';
    let aborted = false;
    let error: Error | undefined;
    let firstChunkLogged = false;

    try {
      for await (const chunk of stream as AsyncIterable<any>) {
        if (abortController.signal.aborted) {
          aborted = true;
          break;
        }
        if (!firstChunkLogged) {
          console.log(
            `[AGENT-STREAM] 第一个chunk，距请求开始=${Date.now() - startTime}ms`
          );
          firstChunkLogged = true;
        }
        if (chunk.type === 'text-delta') fullAnswer += chunk?.delta || '';
        sseStream.send({ data: chunk });
      }
      if (!aborted) streamCompleted = true;
    } catch (e) {
      const err = e instanceof Error ? e : new Error(String(e));
      if (err.name === 'AbortError') {
        aborted = true;
        streamCompleted = true;
      } else {
        error = err;
        throw error;
      }
    } finally {
      if (!aborted && clientDisconnected && !streamCompleted) aborted = true;
      sseStream.sendEnd({
        data: JSON.stringify({
          type: 'end',
          intentType: state.intentType,
          chunksCount: state.chunks.length,
          sources: state.sources,
        }),
      });
      await this.agentService.recordStreamChatMetrics(
        callbackHandler,
        startTime,
        traceId,
        provider,
        model,
        options,
        fullAnswer,
        error,
        aborted
      );
    }
  }
}
