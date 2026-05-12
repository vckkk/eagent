import { ChatOpenAI } from '@langchain/openai';
import type { LLMOptions } from '@/infra/interfaces/llm.interface';
import { BaseLLMAdapter } from '@/infra/interfaces/base.llm';

export class OpenAIAdapter extends BaseLLMAdapter {
  private llm: ChatOpenAI;

  constructor(options: LLMOptions) {
    super();
    const { modelName, temperature = 0, apiKey, baseURL } = options;

    this.llm = new ChatOpenAI({
      apiKey,
      modelName,
      temperature,
      configuration: {
        baseURL,
      },
    });
  }

  protected getLLM() {
    return this.llm;
  }
}
