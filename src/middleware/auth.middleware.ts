import { Middleware, IMiddleware, httpError, Inject } from '@midwayjs/core';
import { NextFunction, Context } from '@midwayjs/koa';
import { JwtService } from '@/service/jwt.service';
@Middleware()
export class AuthMiddleware implements IMiddleware<Context, NextFunction> {
  @Inject()
  jwtService!: JwtService;
  resolve(): Promise<any> {
    // @ts-expect-error 需要忽略ctx.user的类型检查，因为Context类型定义中未包含user属性
    return async (ctx: Context, next: NextFunction) => {
      const authHeader = ctx.headers.authorization;
      if (!authHeader) {
        throw new httpError.UnauthorizedError('缺少认证token');
      }
      const token = authHeader.replace('Bearer ', '');
      const user = await this.jwtService.verifyToken(token);
      ctx.user = user;
      await next();
    };
  }

  public ignore(ctx: Context) {
    const ignore = [
      '/api/user/login',
      '/api/user/register',
      '/api/user/logout',
    ].includes(ctx.path);
    return ignore;
  }

  static getName(): string {
    return 'auth';
  }
}
