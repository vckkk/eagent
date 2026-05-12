import { httpError, Inject, Provide, Scope, ScopeEnum } from '@midwayjs/core';
import { JwtService as jwt } from '@midwayjs/jwt';
import { RedisService } from '@midwayjs/redis';
import type { Context } from '@midwayjs/koa';

@Provide()
@Scope(ScopeEnum.Singleton, { allowDowngrade: true })
export class JwtService {
  @Inject()
  ctx!: Context;
  @Inject()
  jwtService!: jwt;
  @Inject()
  redisService!: RedisService;

  async verifyToken(token: string) {
    const payload = (await this.jwtService.verify(token)) as Record<
      string,
      any
    >;
    const storedToken = await this.redisService.get(
      `user:${payload.uid}:token`
    );
    if (storedToken !== token) {
      throw new httpError.UnauthorizedError('token验证失败');
    }

    return payload;
  }

  async sign(payload: Record<string, any>) {
    return this.ctx.jwt.sign(payload);
  }
}
