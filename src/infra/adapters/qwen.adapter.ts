import { ChatOpenAI } from '@langchain/openai';
import type { LLMOptions } from '@/infra/interfaces/llm.interface';
import { BaseLLMAdapter } from '@/infra/interfaces/base.llm';

export class QwenAdapter extends BaseLLMAdapter {
  private llm: ChatOpenAI;

  constructor(options: LLMOptions) {
    super();
    const { modelName, temperature = 0, apiKey, baseURL, topK, topP } = options;

    const modelKwargs: any = {};
    if (topK) {
      modelKwargs.top_k = topK;
    }
    if (topP) {
      modelKwargs.top_p = topP;
    }

    this.llm = new ChatOpenAI({
      apiKey,
      modelName,
      temperature,
      configuration: {
        baseURL,
      },
      enable_search: true,
      ...modelKwargs,
    });
  }

  protected getLLM() {
    return this.llm;
  }
}
