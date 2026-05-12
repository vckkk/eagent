import { ChatOpenAI } from '@langchain/openai';
import type { LLMOptions } from '@/infra/interfaces/llm.interface';
import { BaseLLMAdapter } from '@/infra/interfaces/base.llm';

export class OllamaAdapter extends BaseLLMAdapter {
  private llm: ChatOpenAI;

  constructor(options: LLMOptions) {
    super();
    const {
      modelName,
      temperature = 0,
      baseURL = 'http://localhost:11434/v1',
      num_predict,
      topK,
      topP,
    } = options;

    const modelKwargs: any = {};
    if (num_predict) {
      modelKwargs.num_predict = num_predict;
    }
    if (topK) {
      modelKwargs.topK = topK;
    }
    if (topP) {
      modelKwargs.topP = topP;
    }

    this.llm = new ChatOpenAI({
      modelName,
      temperature,
      configuration: {
        baseURL,
      },
      modelKwargs,
    });
  }

  protected getLLM() {
    return this.llm;
  }
}
