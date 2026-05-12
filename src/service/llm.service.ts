import { Provide, Inject } from '@midwayjs/core';
import type { Context } from '@midwayjs/koa';
import { LLMFactory } from '@/infra/factory/llm.factory';
import type { BaseLLM, LLMOptions } from '@/infra/interfaces/llm.interface';
import type { UIMessage } from 'ai';

@Provide()
export class LLMService {
  @Inject()
  ctx!: Context;

  createInstance(options: Partial<LLMOptions> = {}): BaseLLM {
    return LLMFactory.create(options);
  }

  async chat(messages: UIMessage[], options: Partial<LLMOptions> = {}) {
    const instance = this.createInstance(options);
    return await instance.chat(messages);
  }

  async streamChat(messages: UIMessage[], options: Partial<LLMOptions> = {}) {
    const instance = this.createInstance(options);
    return await instance.streamChat(messages);
  }
}
