import { Provide, Scope, ScopeEnum } from '@midwayjs/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { nanoid } from 'nanoid';
import { Feedback } from '../entity/feedback.entity';

@Provide()
@Scope(ScopeEnum.Request, { allowDowngrade: true })
export class FeedbackService {
  @InjectEntityModel(Feedback)
  feedbackRepository: Repository<Feedback>;

  // 同会话幂等：同一 conversation_id + user_id 的反馈更新，不存在则新增
  async submit(body: {
    conversationId: string;
    messageId?: string;
    userId?: string;
    rating: number;
    comment?: string;
  }) {
    const { conversationId, messageId, userId, rating, comment } = body;

    const existing = await this.feedbackRepository
      .createQueryBuilder('feedback')
      .where(
        'feedback.conversation_id = :conversationId AND feedback.user_id = :userId',
        { conversationId, userId }
      )
      .andWhere('feedback.deleted_at IS NULL')
      .getOne();

    if (existing) {
      existing.rating = rating;
      if (comment !== undefined) existing.comment = comment;
      if (messageId) existing.message_id = messageId;
      return this.feedbackRepository.save(existing);
    }

    const feedback = this.feedbackRepository.create({
      id: nanoid(20),
      conversation_id: conversationId,
      message_id: messageId,
      user_id: userId,
      rating,
      comment,
    });
    return this.feedbackRepository.save(feedback);
  }

  async list(body: { page?: number; pageSize?: number }) {
    const { page = 1, pageSize = 10 } = body || {};

    const [items, total] = await this.feedbackRepository
      .createQueryBuilder('feedback')
      .where('feedback.deleted_at IS NULL')
      .orderBy('feedback.created_at', 'DESC')
      .skip((page - 1) * pageSize)
      .take(pageSize)
      .getManyAndCount();

    const list = items.map((f) => ({
      id: f.id,
      conversationId: f.conversation_id,
      messageId: f.message_id,
      userId: f.user_id,
      rating: f.rating,
      comment: f.comment,
      createdAt: f.created_at,
    }));

    return { list, total, page, pageSize };
  }
}
