import { Provide } from '@midwayjs/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { ApiMetric } from '@/entity/api-metric.entity';
import { LLMTrace } from '@/entity/llm-trace.entity';
import { ConversationMetric } from '@/entity/conversation-metric.entity';
import { nanoid } from 'nanoid';

@Provide()
export class MetricService {
  @InjectEntityModel(ApiMetric)
  apiMetricRepo!: Repository<ApiMetric>;

  @InjectEntityModel(LLMTrace)
  llmTraceRepo!: Repository<LLMTrace>;

  @InjectEntityModel(ConversationMetric)
  conversationMetricRepo!: Repository<ConversationMetric>;

  async recordApiMetric(params: {
    user_id?: string;
    path: string;
    method: string;
    status_code: number;
    duration: number;
    success: boolean;
    error_message?: string;
  }) {
    try {
      const metric = new ApiMetric();
      metric.id = nanoid(20);
      metric.user_id = params.user_id;
      metric.path = params.path;
      metric.method = params.method;
      metric.status_code = params.status_code;
      metric.duration = params.duration;
      metric.success = params.success ? 1 : 0;
      metric.error_message = params.error_message;
      await this.apiMetricRepo.save(metric);
    } catch (error) {
      console.error('Failed to record api metric:', error);
    }
  }

  async recordLLMTrace(params: {
    conversation_id?: string;
    user_id?: string;
    provider: string;
    model: string;
    operation: string;
    prompt_tokens?: number;
    completion_tokens?: number;
    duration: number;
    success: boolean;
    error_message?: string;
    trace_id?: string;
  }) {
    try {
      const trace = new LLMTrace();
      trace.id = nanoid(20);
      trace.conversation_id = params.conversation_id;
      trace.user_id = params.user_id;
      trace.provider = params.provider;
      trace.model = params.model;
      trace.operation = params.operation;
      trace.prompt_tokens = params.prompt_tokens || 0;
      trace.completion_tokens = params.completion_tokens || 0;
      trace.total_tokens = trace.prompt_tokens + trace.completion_tokens;
      trace.duration = params.duration;
      trace.success = params.success ? 1 : 0;
      trace.error_message = params.error_message;
      trace.trace_id = params.trace_id || nanoid(16);
      await this.llmTraceRepo.save(trace);
    } catch (error) {
      console.error('Failed to record LLM trace:', error);
    }
  }

  async recordConversationMetric(params: {
    metric_date: string;
    new_conversations?: number;
    total_messages?: number;
    user_messages?: number;
    assistant_messages?: number;
    active_users?: number;
    api_calls?: number;
    llm_calls?: number;
  }) {
    try {
      let metric = await this.conversationMetricRepo.findOne({
        where: { metric_date: params.metric_date },
      });

      if (metric) {
        if (params.new_conversations !== undefined) {
          metric.new_conversations += params.new_conversations;
        }
        if (params.total_messages !== undefined) {
          metric.total_messages += params.total_messages;
        }
        if (params.user_messages !== undefined) {
          metric.user_messages += params.user_messages;
        }
        if (params.assistant_messages !== undefined) {
          metric.assistant_messages += params.assistant_messages;
        }
        if (params.api_calls !== undefined) {
          metric.api_calls += params.api_calls;
        }
        if (params.llm_calls !== undefined) {
          metric.llm_calls += params.llm_calls;
        }
      } else {
        metric = new ConversationMetric();
        metric.id = nanoid(20);
        metric.metric_date = params.metric_date;
        metric.new_conversations = params.new_conversations || 0;
        metric.total_messages = params.total_messages || 0;
        metric.user_messages = params.user_messages || 0;
        metric.assistant_messages = params.assistant_messages || 0;
        metric.active_users = params.active_users || 0;
        metric.api_calls = params.api_calls || 0;
        metric.llm_calls = params.llm_calls || 0;
      }

      await this.conversationMetricRepo.save(metric);
    } catch (error) {
      console.error('Failed to record conversation metric:', error);
    }
  }

  async getApiMetrics(params: {
    path?: string;
    start_date?: string;
    end_date?: string;
    limit?: number;
  }) {
    const qb = this.apiMetricRepo.createQueryBuilder('m');
    if (params.path) {
      qb.andWhere('m.path = :path', { path: params.path });
    }
    if (params.start_date) {
      qb.andWhere('m.created_at >= :start_date', {
        start_date: params.start_date,
      });
    }
    if (params.end_date) {
      qb.andWhere('m.created_at <= :end_date', { end_date: params.end_date });
    }
    qb.orderBy('m.created_at', 'DESC');
    if (params.limit) {
      qb.limit(params.limit);
    }
    return qb.getMany();
  }

  async getLLMTraces(params: {
    conversation_id?: string;
    model?: string;
    start_date?: string;
    end_date?: string;
    limit?: number;
  }) {
    const qb = this.llmTraceRepo.createQueryBuilder('t');
    if (params.conversation_id) {
      qb.andWhere('t.conversation_id = :conversation_id', {
        conversation_id: params.conversation_id,
      });
    }
    if (params.model) {
      qb.andWhere('t.model = :model', { model: params.model });
    }
    if (params.start_date) {
      qb.andWhere('t.created_at >= :start_date', {
        start_date: params.start_date,
      });
    }
    if (params.end_date) {
      qb.andWhere('t.created_at <= :end_date', { end_date: params.end_date });
    }
    qb.orderBy('t.created_at', 'DESC');
    if (params.limit) {
      qb.limit(params.limit);
    }
    return qb.getMany();
  }

  async getConversationMetrics(params: {
    start_date: string;
    end_date: string;
  }) {
    return this.conversationMetricRepo
      .createQueryBuilder('m')
      .where('m.metric_date >= :start_date', { start_date: params.start_date })
      .andWhere('m.metric_date <= :end_date', { end_date: params.end_date })
      .orderBy('m.metric_date', 'ASC')
      .getMany();
  }
}
