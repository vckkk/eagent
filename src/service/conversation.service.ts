import { Provide, Inject } from '@midwayjs/core';
import type { Context } from '@midwayjs/koa';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { Conversation } from '@/entity/conversation.entity';
import { Message } from '@/entity/message.entity';
import { nanoid } from 'nanoid';

@Provide()
export class ConversationService {
  @Inject()
  ctx!: Context;

  @InjectEntityModel(Conversation)
  conversationRepository!: Repository<Conversation>;

  @InjectEntityModel(Message)
  messageRepository!: Repository<Message>;

  async createConversation(body: { userId: string; title?: string }) {
    const { userId, title = '未命名会话' } = body;

    const newConversation = new Conversation();
    newConversation.id = nanoid(20);
    newConversation.cid = nanoid(32);
    newConversation.user_id = userId;
    newConversation.title = title;

    const savedConversation =
      await this.conversationRepository.save(newConversation);

    return {
      id: savedConversation.id,
      cid: savedConversation.cid,
      title: savedConversation.title,
      userId: savedConversation.user_id,
      createdAt: savedConversation.created_at,
    };
  }

  async getConversationList(body?: {
    userId: string;
    page?: number;
    pageSize?: number;
  }) {
    const { userId, page = 1, pageSize = 10 } = body || {};

    const queryBuilder = this.conversationRepository
      .createQueryBuilder('conversation')
      .where('conversation.user_id = :userId', { userId })
      .andWhere('conversation.deleted_at IS NULL')
      .orderBy('conversation.last_time', 'DESC')
      .skip((page - 1) * pageSize)
      .take(pageSize);

    const [conversations, total] = await queryBuilder.getManyAndCount();

    const result = conversations.map(conversation => ({
      id: conversation.id,
      cid: conversation.cid,
      title: conversation.title,
      userId: conversation.user_id,
      lastTime: conversation.last_time,
      createdAt: conversation.created_at,
    }));

    return {
      list: result,
      total,
      page,
      pageSize,
      // totalPages: Math.ceil(total / pageSize),
    };
  }

  async getConversationDetail(body: {
    conversationId: string;
    userId: string;
  }) {
    const { conversationId, userId } = body;

    const conversation = await this.conversationRepository.findOne({
      where: {
        cid: conversationId,
        user_id: userId,
      },
    });

    if (!conversation) {
      return null;
    }

    const messages = await this.messageRepository
      .createQueryBuilder('message')
      .where('message.conversation_id = :conversationId', { conversationId })
      .andWhere('message.user_id = :userId', { userId })
      .andWhere('message.deleted_at IS NULL')
      .orderBy('message.created_at', 'ASC')
      .getMany();

    const formattedMessages = messages.map(message => ({
      id: message.id,
      role: message.role,
      content: message.content,
      createdAt: message.created_at,
    }));

    return {
      id: conversation.id,
      cid: conversation.cid,
      title: conversation.title,
      userId: conversation.user_id,
      lastTime: conversation.last_time,
      createdAt: conversation.created_at,
      messages: formattedMessages,
    };
  }

  async deleteConversation(body: { conversationId: string; userId: string }) {
    const { conversationId, userId } = body;

    const result = await this.conversationRepository.softDelete({
      cid: conversationId,
      user_id: userId,
    });

    return {
      success: result.affected !== undefined && result.affected > 0,
      affected: result.affected || 0,
    };
  }

  async renameConversation(body: {
    conversationId: string;
    userId: string;
    title: string;
  }) {
    const { conversationId, userId, title } = body;

    const result = await this.conversationRepository.update(
      {
        cid: conversationId,
        user_id: userId,
      },
      {
        title,
      }
    );

    if (result.affected === undefined || result.affected === 0) {
      return null;
    }

    const updatedConversation = await this.conversationRepository.findOne({
      where: {
        cid: conversationId,
        user_id: userId,
      },
    });

    return updatedConversation
      ? {
          id: updatedConversation.id,
          cid: updatedConversation.cid,
          title: updatedConversation.title,
          userId: updatedConversation.user_id,
          createdAt: updatedConversation.created_at,
        }
      : null;
  }
}
