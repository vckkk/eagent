import { Catch, httpError } from '@midwayjs/core';
import { Context } from '@midwayjs/koa';
@Catch()
export class DefaultErrorFilter {
  async catch(err: Error, ctx: Context) {
    if (err.name === 'MidwayValidationError') {
      ctx.status = 422;
      return {
        code: 422,
        message: '校验参数错误,' + err.message,
      };
    }

    if (err instanceof httpError.UnauthorizedError) {
      ctx.status = 401;
      return {
        code: 401,
        message: err.message,
      };
    }
    return {
      code: 500,
      message: err.message,
    };
  }
}
