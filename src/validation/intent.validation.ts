import { Rule } from '@midwayjs/validation';
import * as Joi from 'joi';

export class DomainDTO {
  @Rule(Joi.string().required().max(100))
  name!: string;

  @Rule(Joi.string().allow(''))
  description?: string;

  @Rule(Joi.boolean())
  enabled?: boolean;
}

export class CategoryDTO {
  @Rule(Joi.string().required().max(100))
  name!: string;

  @Rule(Joi.string().allow(''))
  description?: string;

  @Rule(Joi.boolean())
  enabled?: boolean;

  @Rule(Joi.string().required())
  domain_id!: string;
}

export class TopicDTO {
  @Rule(Joi.string().required().max(100))
  name!: string;

  @Rule(Joi.string().allow(''))
  description?: string;

  @Rule(Joi.string().allow(''))
  keywords?: string;

  @Rule(Joi.boolean())
  enabled?: boolean;

  @Rule(Joi.string().required())
  category_id!: string;
}

export class IntentRecognitionDTO {
  @Rule(Joi.string().required())
  query!: string;

  @Rule(Joi.number().min(1).max(10).default(5))
  topK?: number;
}

export class IntentScoreDTO {
  @Rule(Joi.string().required())
  query!: string;

  @Rule(Joi.array().items(Joi.string()).min(1))
  intentIds!: string[];
}
