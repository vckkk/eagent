import { BaseCallbackHandler } from '@langchain/core/callbacks/base';
import { LLMResult } from '@langchain/core/outputs';

export interface LLMUsageInfo {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export class LLMetricsCallbackHandler extends BaseCallbackHandler {
  name = 'llm-metrics-callback';
  lc_serializable = false;

  private usageInfo: LLMUsageInfo = {
    promptTokens: 0,
    completionTokens: 0,
    totalTokens: 0,
  };

  async handleLLMEnd(output: LLMResult, _runId: string): Promise<void> {
    for (const generation of output.generations) {
      for (const gen of generation) {
        if ('usage_metadata' in gen && gen.usage_metadata) {
          const usage = gen.usage_metadata as {
            input_tokens?: number;
            output_tokens?: number;
            total_tokens?: number;
          };
          this.usageInfo.promptTokens += usage.input_tokens || 0;
          this.usageInfo.completionTokens += usage.output_tokens || 0;
          this.usageInfo.totalTokens += usage.total_tokens || 0;
        }
      }
    }
  }

  getUsageInfo(): LLMUsageInfo {
    return { ...this.usageInfo };
  }

  resetUsage(): void {
    this.usageInfo = {
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
    };
  }
}
