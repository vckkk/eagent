import type { UIMessage } from 'ai';
import type { BaseCallbackHandler } from '@langchain/core/callbacks/base';

export interface BaseLLM {
  chat(
    messages: UIMessage[],
    callbacks?: BaseCallbackHandler[]
  ): Promise<{ result: string }>;
  streamChat(
    messages: UIMessage[],
    callbacks?: BaseCallbackHandler[]
  ): Promise<any>;
}

export type ModelType = 'openai' | 'deepseek' | 'qwen' | 'doubao' | 'ollama';

export interface LLMOptions {
  modelType?: ModelType;
  modelName?: string;
  temperature?: number;
  apiKey?: string;
  baseURL?: string;

  // DeepSeek 特定参数
  deepThinking?: boolean;
  topK?: number;
  topP?: number;

  // 追踪上下文
  conversationId?: string;
  userId?: string;

  // 其他模型特定参数
  [key: string]: any;
}
