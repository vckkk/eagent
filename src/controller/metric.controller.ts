import { Controller, Get, Inject, Query } from '@midwayjs/core';
import { MetricService } from '@/service/metric.service';
import { Result } from '@/utils/result';

@Controller('/api/metric')
export class MetricController {
  @Inject()
  metricService!: MetricService;

  @Get('/overview')
  async overview() {
    return Result.success(await this.metricService.getOverview());
  }

  @Get('/llm-traces')
  async llmTraces(@Query('limit') limit?: string) {
    return Result.success(
      await this.metricService.getLLMTraces({
        limit: limit ? Number(limit) : 20,
      })
    );
  }

  @Get('/conversations')
  async conversations(
    @Query('start_date') startDate?: string,
    @Query('end_date') endDate?: string
  ) {
    const end = endDate || new Date().toISOString().split('T')[0];
    const start =
      startDate || new Date(Date.now() - 6 * 86400000).toISOString().split('T')[0];
    return Result.success(
      await this.metricService.getConversationMetrics({
        start_date: start,
        end_date: end,
      })
    );
  }
}
