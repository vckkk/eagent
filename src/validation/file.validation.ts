import { Rule } from '@midwayjs/validation';
import * as Joi from 'joi';

export class FileUploadDTO {
  @Rule(Joi.string().required())
  userId!: string;
}

export class FileQueryDTO {
  @Rule(Joi.string().required())
  userId!: string;
}
