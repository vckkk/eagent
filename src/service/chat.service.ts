import { Provide, Inject } from '@midwayjs/core';
import type { Context } from '@midwayjs/koa';
import { ChatMessageDTO } from '@/validation/chat.validation';
import { LLMService } from '@/infra/service/llm.service';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Conversation } from '@/entity/conversation.entity';
import { Repository } from 'typeorm';
import { Message } from '@/entity/message.entity';
import { MetricService } from '@/service/metric.service';

@Provide()
export class ChatService {
  @Inject()
  ctx!: Context;

  @Inject()
  llmService!: LLMService;

  @Inject()
  metricService!: MetricService;

  @InjectEntityModel(Conversation)
  conversationRepository!: Repository<Conversation>;

  @InjectEntityModel(Message)
  messageRepository!: Repository<Message>;

  private getTodayDate() {
    return new Date().toISOString().split('T')[0];
  }

  private async ensureConversation(conversationId: string, userId: string) {
    const conversation = await this.conversationRepository.findOne({
      where: {
        cid: conversationId,
        user_id: userId,
      },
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

  private async saveMessage(
    conversationId: string,
    userId: string,
    role: string,
    content: string
  ) {
    const message = new Message();
    message.conversation_id = conversationId;
    message.user_id = userId;
    message.role = role;
    message.content = content;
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

  private extractTextContent(
    messages: { parts: { type: string; text?: string }[] }[]
  ): string {
    const lastMessage = messages.at(-1);
    const lastPart = lastMessage?.parts.at(-1);
    return lastPart?.type === 'text' ? lastPart.text || '' : '';
  }

  async chat(body: ChatMessageDTO) {
    const userId = (this.ctx as any).user?.uid || body.userId;
    await this.ensureConversation(body.conversationId, userId);

    const content = this.extractTextContent(body.messages);
    await this.saveMessage(body.conversationId, userId, 'user', content);
    const answer = await this.llmService.chat(body.messages, {
      conversationId: body.conversationId,
      userId,
    });

    await this.saveMessage(
      body.conversationId,
      userId,
      'assistant',
      answer.result || ''
    );

    return answer;
  }

  async streamChat(body: ChatMessageDTO) {
    const userId = (this.ctx as any).user?.uid || body.userId;
    await this.ensureConversation(body.conversationId, userId);

    const content = this.extractTextContent(body.messages);
    await this.saveMessage(body.conversationId, userId, 'user', content);

    const stream = await this.llmService.streamChat(body.messages, {
      conversationId: body.conversationId,
      userId,
    });

    let fullAnswer = '';
    for await (const chunk of stream as AsyncIterable<string>) {
      fullAnswer += chunk;
    }

    await this.saveMessage(
      body.conversationId,
      body.userId,
      'assistant',
      fullAnswer
    );
  }
}
