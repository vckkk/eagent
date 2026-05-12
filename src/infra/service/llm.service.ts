import { Provide, Inject } from '@midwayjs/core';
import type { Context } from '@midwayjs/koa';
import { LLMFactory } from '@/infra/factory/llm.factory';
import type { BaseLLM, LLMOptions } from '@/infra/interfaces/llm.interface';
import type { UIMessage } from 'ai';
import { MetricService } from '@/service/metric.service';
import { LLMetricsCallbackHandler } from '@/infra/observability/llm-callback';
import { nanoid } from 'nanoid';

@Provide()
export class LLMService {
  @Inject()
  ctx!: Context;

  @Inject()
  metricService!: MetricService;

  createInstance(options: Partial<LLMOptions> = {}): BaseLLM {
    return LLMFactory.create(options);
  }

  async chat(messages: UIMessage[], options: Partial<LLMOptions> = {}) {
    const instance = this.createInstance(options);
    const provider =
      options.modelType || process.env.LLM_MODEL_TYPE || 'unknown';
    const model = options.modelName || process.env.LLM_MODEL_NAME || 'unknown';
    const traceId = nanoid(16);
    const startTime = Date.now();
    let success = true;
    let errorMessage: string | undefined;
    const callbackHandler = new LLMetricsCallbackHandler();

    try {
      const result = await instance.chat(messages, [callbackHandler]);
      return result;
    } catch (error) {
      success = false;
      errorMessage = error instanceof Error ? error.message : String(error);
      throw error;
    } finally {
      const duration = Date.now() - startTime;
      const usageInfo = callbackHandler.getUsageInfo();

      await this.metricService.recordLLMTrace({
        conversation_id: options.conversationId,
        user_id: options.userId,
        provider,
        model,
        operation: 'chat',
        prompt_tokens: usageInfo.promptTokens,
        completion_tokens: usageInfo.completionTokens,
        duration,
        success,
        error_message: errorMessage,
        trace_id: traceId,
      });

      await this.metricService.recordConversationMetric({
        metric_date: new Date().toISOString().split('T')[0],
        llm_calls: 1,
      });
    }
  }

  async streamChat(messages: UIMessage[], options: Partial<LLMOptions> = {}) {
    const instance = this.createInstance(options);
    const provider =
      options.modelType || process.env.LLM_MODEL_TYPE || 'unknown';
    const model = options.modelName || process.env.LLM_MODEL_NAME || 'unknown';
    const traceId = nanoid(16);
    const startTime = Date.now();
    let success = true;
    let errorMessage: string | undefined;
    const callbackHandler = new LLMetricsCallbackHandler();

    try {
      const stream = await instance.streamChat(messages, [callbackHandler]);
      return stream;
    } catch (error) {
      success = false;
      errorMessage = error instanceof Error ? error.message : String(error);
      throw error;
    } finally {
      const duration = Date.now() - startTime;
      const usageInfo = callbackHandler.getUsageInfo();

      await this.metricService.recordLLMTrace({
        conversation_id: (this.ctx as any).conversationId,
        user_id: (this.ctx as any).userId,
        provider,
        model,
        operation: 'streamChat',
        prompt_tokens: usageInfo.promptTokens,
        completion_tokens: usageInfo.completionTokens,
        duration,
        success,
        error_message: errorMessage,
        trace_id: traceId,
      });

      await this.metricService.recordConversationMetric({
        metric_date: new Date().toISOString().split('T')[0],
        llm_calls: 1,
      });
    }
  }
}
