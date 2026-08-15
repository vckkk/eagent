import { Init, Provide } from '@midwayjs/core';
import { OpenAIEmbeddings } from '@langchain/openai';

@Provide()
export class EmbeddingService {
  private embeddingInstance!: OpenAIEmbeddings;

  @Init()
  init() {
    this.embeddingInstance = new OpenAIEmbeddings({
      model: process.env.EMBEDDING_MODEL_NAME,
      apiKey: process.env.EMBEDDING_API_KEY,
      configuration: { baseURL: process.env.EMBEDDING_BASE_URL },
    });
  }

  getInstance(): OpenAIEmbeddings {
    return this.embeddingInstance;
  }

  async embedQuery(text: string): Promise<number[]> {
    return this.embeddingInstance.embedQuery(text);
  }

  async embedDocuments(texts: string[]): Promise<number[][]> {
    return this.embeddingInstance.embedDocuments(texts);
  }
}
