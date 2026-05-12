import { Rule } from '@midwayjs/validation';
import * as Joi from 'joi';
import type { UIMessage } from 'ai';

export class MessageDTO {
  @Rule(
    Joi.array().items(
      Joi.object().keys({
        content: Joi.string().required(),
        role: Joi.string().required(),
        conversationId: Joi.string(),
      })
    )
  )
  messages!: Array<{
    content: string;
    role: string;
    conversationId?: string;
  }>;
}

export class ChatMessageDTO {
  @Rule(Joi.string().required())
  conversationId!: string;

  @Rule(Joi.string().required())
  userId!: string;

  @Rule(Joi.array().required())
  messages!: UIMessage[];
}
