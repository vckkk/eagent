import { createAgent } from 'langchain';
import { toUIMessageStream, toBaseMessages } from '@ai-sdk/langchain';
import weatherToolsClient from '@/mcp/weather.mcp';
import type { UIMessage } from 'ai';
import { getSlidingWindowMessages } from '@/utils/memory';
import type { BaseLLM } from './llm.interface';
import type { BaseCallbackHandler } from '@langchain/core/callbacks/base';

export abstract class BaseLLMAdapter implements BaseLLM {
  protected abstract getLLM(): any;
  private agent: ReturnType<typeof createAgent> | null = null;

  private async initAgent() {
    if (!this.agent) {
      const weatherTools = await weatherToolsClient;
      this.agent = createAgent({
        model: this.getLLM(),
        tools: [...weatherTools],
      });
    }
  }

  async chat(messages: UIMessage[], callbacks?: BaseCallbackHandler[]) {
    await this.initAgent();
    const lcMessages = await toBaseMessages(messages);
    const result = await this.agent!.invoke(
      {
        messages: lcMessages,
      },
      { callbacks: callbacks || [] }
    );
    return { result: result.messages.at(-1).content ?? '' };
  }

  async streamChat(messages: UIMessage[], callbacks?: BaseCallbackHandler[]) {
    await this.initAgent();
    const slidingWindowMessages = getSlidingWindowMessages(messages);
    const lcMessages = await toBaseMessages(slidingWindowMessages);
    console.log(lcMessages);
    const stream = await this.agent!.stream(
      {
        messages: lcMessages,
      },
      {
        streamMode: ['messages'],
        callbacks: callbacks || [],
      }
    );
    return toUIMessageStream(stream);
  }
}
