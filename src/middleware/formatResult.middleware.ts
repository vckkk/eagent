// 格式化返回结果
import { Middleware, IMiddleware } from '@midwayjs/core';
import type { NextFunction, Context } from '@midwayjs/koa';
import { Result } from '@/utils/result';

@Middleware()
export class FormatResultMiddleware implements IMiddleware<
  Context,
  NextFunction
> {
  resolve(): Promise<any> {
    //@ts-ignore 忽略类型检查以支持中间件返回值包装
    return async (ctx: Context, next: NextFunction) => {
      const result = await next();
      return Result.success(result);
    };
  }

  static match(ctx: Context) {
    return (
      ctx.path.indexOf('/api') !== -1 && ctx.path.indexOf('/streamChat') === -1
    );
  }
}
