import { OpenAIAdapter } from '@/infra/adapters/openai.adapter';
import { DeepSeekAdapter } from '@/infra/adapters/deepseek.adapter';
import { QwenAdapter } from '@/infra/adapters/qwen.adapter';
import { DoubaoAdapter } from '@/infra/adapters/doubao.adapter';
import { OllamaAdapter } from '@/infra/adapters/ollama.adapter';
import type { BaseLLM, LLMOptions } from '@/infra/interfaces/llm.interface';
import { llmConfig } from '@/infra/config/llm.config';

export class LLMFactory {
  static create(options: Partial<LLMOptions> = {}): BaseLLM {
    // 合并全局配置和传入的配置
    const mergedOptions = { ...llmConfig, ...options };

    switch (mergedOptions.modelType) {
      case 'openai':
        return new OpenAIAdapter(mergedOptions);
      case 'deepseek':
        return new DeepSeekAdapter(mergedOptions);
      case 'qwen':
        return new QwenAdapter(mergedOptions);
      case 'doubao':
        return new DoubaoAdapter(mergedOptions);
      case 'ollama':
        return new OllamaAdapter(mergedOptions);
      default:
        throw new Error(`Unsupported model type: ${mergedOptions.modelType}`);
    }
  }
}
