import type { LLMOptions } from '@/infra/interfaces/llm.interface';

export const llmConfig: LLMOptions = {
  modelType: process.env.LLM_MODEL_TYPE as 'qwen' | 'deepseek' | undefined,
  modelName: process.env.LLM_MODEL_NAME,
  temperature: Number(process.env.LLM_TEMPERATURE),
  apiKey: process.env.LLM_API_KEY,
  baseURL: process.env.LLM_BASE_URL,
  deepThinking: process.env.LLM_DEEP_THINKING === 'true',
  topK: Number(process.env.LLM_TOP_K),
  topP: Number(process.env.LLM_TOP_P),
};
