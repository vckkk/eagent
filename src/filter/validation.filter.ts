import { Catch } from '@midwayjs/core';
import { MidwayValidationError } from '@midwayjs/validation';
import type { Context } from '@midwayjs/koa';

@Catch(MidwayValidationError)
export class ValidateErrorFilter {
  async catch(err: MidwayValidationError, ctx: Context) {
    ctx.status = 422;
    return {
      status: 422,
      message: '校验参数错误,' + err.message,
    };
  }
}
