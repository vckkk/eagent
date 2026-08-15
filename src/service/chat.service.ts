import { Provide, Inject, Logger } from '@midwayjs/core';
import type { Context } from '@midwayjs/koa';
import type { UIMessage } from 'ai';
import { ChatMessageDTO } from '@/validation/chat.validation';
import { LLMService } from '@/infra/service/llm.service';
import type { ILogger } from '@midwayjs/logger';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Conversation } from '@/entity/conversation.entity';
import { MoreThan, Repository } from 'typeorm';
import { Message } from '@/entity/message.entity';
import { MetricService } from '@/service/metric.service';
import { getSlidingWindowMessages } from '@/utils/memory';

/** DB Message → AI SDK UIMessage */

function toUIMessage(m: Message): UIMessage {
  // 有存储 parts 时直接用，否则从 content 降级构造
  const parts = m.parts?.length
    ? (m.parts as UIMessage['parts'])
    : [{ type: 'text' as const, text: m.content }];

  return {
    id: m.id,
    role: m.role as UIMessage['role'],
    // content 字段已从 UIMessage 类型中移除，parts 已包含完整内容
    parts,
  };
}

@Provide()
export class ChatService {
  @Inject()
  ctx!: Context;

  @Inject()
  llmService!: LLMService;

  @Inject()
  metricService!: MetricService;

  @Logger()
  logger!: ILogger;

  @InjectEntityModel(Conversation)
  conversationRepository!: Repository<Conversation>;

  @InjectEntityModel(Message)
  messageRepository!: Repository<Message>;

  private getTodayDate() {
    return new Date().toISOString().split('T')[0];
  }

  private async ensureConversation(conversationId: string, userId: string) {
    const conversation = await this.conversationRepository.findOne({
      where: { cid: conversationId, user_id: userId },
    });
    if (!conversation) {
      const newConversation = new Conversation();
      newConversation.cid = conversationId;
      newConversation.user_id = userId;
      newConversation.title = '未命名会话';
      await this.conversationRepository.save(newConversation);

      await this.metricService.recordConversationMetric({
        metric_date: this.getTodayDate(),
        new_conversations: 1,
      });
    }
  }

  /**
   * 保存消息到 DB
   * @param parts 结构化 parts（传 undefined 时自动从 content 构造 text part）
   */
  private async saveMessage(
    conversationId: string,
    userId: string,
    role: string,
    content: string,
    isComplete = true,
    parts?: UIMessage['parts']
  ) {
    const message = new Message();
    message.conversation_id = conversationId;
    message.user_id = userId;
    message.role = role;
    message.content = content;
    message.is_complete = isComplete;
    // 有 parts 直接存；没有则构造最简 text part，保证 parts 列不为 null
    message.parts = (
      parts?.length ? parts : [{ type: 'text', text: content }]
    ) as Record<string, unknown>[];

    const saved = await this.messageRepository.save(message);

    const isUser = role === 'user';
    await this.metricService.recordConversationMetric({
      metric_date: this.getTodayDate(),
      total_messages: 1,
      user_messages: isUser ? 1 : 0,
      assistant_messages: isUser ? 0 : 1,
      api_calls: 1,
    });

    return saved;
  }

  /**
   * 从 DB 加载会话历史，转为 UIMessage[]
   * windowSize 控制最多取多少轮（由 getSlidingWindowMessages 截取），
   * 这里多取一些让 memory.ts 的逻辑在 service 层统一处理
   */
  private async loadHistory(
    conversationId: string,
    userId: string
  ): Promise<UIMessage[]> {
    const records = await this.messageRepository.find({
      where: {
        conversation_id: conversationId,
        user_id: userId,
        is_complete: true, // 只取完整消息，跳过中断的残缺内容
      },
      order: { created_at: 'ASC' },
    });

    return records.map(toUIMessage);
  }

  /**
   * 重试前清理上一条不完整的 assistant 消息
   */
  private async cleanIncompleteAssistantMessage(
    conversationId: string,
    userId: string
  ) {
    const lastIncomplete = await this.messageRepository.findOne({
      where: {
        conversation_id: conversationId,
        user_id: userId,
        role: 'assistant',
        is_complete: false,
      },
      order: { created_at: 'DESC' },
    });
    if (lastIncomplete) {
      await this.messageRepository.delete(lastIncomplete.id);
    }
  }

  /**
   * 重试专用：删除当前轮次产生的 assistant 消息
   * 策略：找到本轮 user 消息，再找 created_at 晚于它的 assistant 消息，有则删除
   * 安全边界：
   *   - LLM 还未响应（DB 无本轮 assistant）→ 什么都不删，上一轮数据完好
   *   - LLM 已响应（is_complete true/false 均可）→ 精准删除本轮回复
   */
  private async deleteCurrentTurnAssistantMessage(
    conversationId: string,
    userId: string
  ) {
    // 找本轮的 user 消息（最新的那条）
    const lastUserMsg = await this.messageRepository.findOne({
      where: { conversation_id: conversationId, user_id: userId, role: 'user' },
      order: { created_at: 'DESC' },
    });
    if (!lastUserMsg) return;

    // 找在该 user 消息之后产生的 assistant 消息
    const assistantOfThisTurn = await this.messageRepository.findOne({
      where: {
        conversation_id: conversationId,
        user_id: userId,
        role: 'assistant',
        created_at: MoreThan(lastUserMsg.created_at),
      },
      order: { created_at: 'DESC' },
    });

    if (assistantOfThisTurn) {
      await this.messageRepository.delete(assistantOfThisTurn.id);
    }
  }

  private extractTextContent(
    messages: { parts: { type: string; text?: string }[] }[]
  ): string {
    const lastMessage = messages.at(-1);
    const lastPart = lastMessage?.parts.at(-1);
    return lastPart?.type === 'text' ? lastPart.text || '' : '';
  }

  /**
   * 确保 body.messages 每条都有合法的 role 和 id。
   * 前端可能漏传这两个字段（Joi 未做深度校验），在此统一补全，
   * 避免下游 toBaseMessages 遇到 role=undefined 报错。
   */
  private normalizeMessages(messages: UIMessage[]): UIMessage[] {
    return messages.map((m, i) => ({
      id: m.id ?? `client-msg-${i}`,
      role: (m.role ?? 'user') as UIMessage['role'],
      parts: m.parts ?? [],
    }));
  }

  async chat(body: ChatMessageDTO) {
    const userId = (this.ctx as any).user?.uid;
    if (!userId) throw new Error('User not authenticated');

    body.messages = this.normalizeMessages(body.messages);

    await this.ensureConversation(body.conversationId, userId);

    // 加载历史
    const history = await this.loadHistory(body.conversationId, userId);

    const content = this.extractTextContent(body.messages as any);
    const currentMsg = body.messages.at(-1);
    await this.saveMessage(
      body.conversationId,
      userId,
      'user',
      content,
      true,
      currentMsg?.parts
    );

    // 完整上下文 = 历史 + 当前，再过滑动窗口
    const fullMessages = getSlidingWindowMessages([
      ...history,
      ...body.messages,
    ]);

    const answer = await this.llmService.chat(fullMessages, {
      conversationId: body.conversationId,
      userId,
    });

    await this.saveMessage(
      body.conversationId,
      userId,
      'assistant',
      answer.result || '',
      true,
      [{ type: 'text', text: answer.result || '' }]
    );

    return answer;
  }

  async streamChat(body: ChatMessageDTO, signal?: AbortSignal) {
    const userId = (this.ctx as any).user?.uid;
    if (!userId) throw new Error('User not authenticated');

    body.messages = this.normalizeMessages(body.messages);

    await this.ensureConversation(body.conversationId, userId);

    if (body.isRetry) {
      // ── 重试路径 ────────────────────────────────────────────────────
      // 删除最后一条 assistant 消息（无论 is_complete，兼容竞态导致的 true 误标）
      await this.deleteCurrentTurnAssistantMessage(body.conversationId, userId);

      // 直接从 DB 加载完整历史（用户消息已在首次发送时保存，不重复写入）
      const history = await this.loadHistory(body.conversationId, userId);
      const fullMessages = getSlidingWindowMessages(history);

      return this.llmService.streamChat(
        fullMessages,
        {
          conversationId: body.conversationId,
          userId,
        },
        signal
      );
    }

    // ── 正常发送路径 ─────────────────────────────────────────────────
    // 清理可能残留的未完成消息（理论上正常发送时不存在，做保底）
    await this.cleanIncompleteAssistantMessage(body.conversationId, userId);

    // ① 先读历史（在保存当前消息前，避免当前消息混入历史）
    const history = await this.loadHistory(body.conversationId, userId);

    // ② 保存当前用户消息（含 parts，支持图片等附件）
    const content = this.extractTextContent(body.messages as any);
    const currentMsg = body.messages.at(-1);
    await this.saveMessage(
      body.conversationId,
      userId,
      'user',
      content,
      true,
      currentMsg?.parts
    );

    // ③ 完整上下文 = 历史 + 当前，再过滑动窗口
    const fullMessages = getSlidingWindowMessages([
      ...history,
      ...body.messages,
    ]);

    return this.llmService.streamChat(
      fullMessages,
      {
        conversationId: body.conversationId,
        userId,
      },
      signal
    );
  }

  async recordStreamChatMetrics(
    callbackHandler: any,
    startTime: number,
    traceId: string,
    provider: string,
    model: string,
    options: any,
    fullAnswer: string,
    error?: Error,
    aborted = false
  ) {
    const userId = (this.ctx as any).user?.uid;

    if (fullAnswer) {
      await this.saveMessage(
        options.conversationId,
        userId,
        'assistant',
        fullAnswer,
        !aborted,
        [{ type: 'text', text: fullAnswer }]
      );
    }

    await this.llmService.recordStreamChatMetrics(
      callbackHandler,
      startTime,
      traceId,
      provider,
      model,
      options,
      aborted ? undefined : error
    );
  }
}
