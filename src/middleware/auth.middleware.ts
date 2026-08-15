import { Middleware, IMiddleware, Inject } from '@midwayjs/core';
import { NextFunction, Context } from '@midwayjs/koa';
import { RedisService } from '@midwayjs/redis';
import type { ILogger } from '@midwayjs/logger';
import type { User } from '@/entity/user.entity';
import { JwtService } from '@/service/jwt.service';
import { UserService } from '@/service/user.service';
import { TeamService, TeamInfo } from '@/service/team.service';

const publicPaths = [
  '/api/user/login',
  '/api/user/register',
  '/api/user/logout',
];

@Middleware()
export class AuthMiddleware implements IMiddleware<Context, NextFunction> {
  @Inject()
  jwtService!: JwtService;

  @Inject()
  userService!: UserService;

  @Inject()
  teamService!: TeamService;

  @Inject()
  redisService!: RedisService;

  @Inject()
  logger!: ILogger;

  private static readonly AUTH_CACHE_TTL = 300;

  resolve(): Promise<any> {
    // @ts-ignore
    return async (ctx: Context, next: NextFunction): Promise<any> => {
      this.setEmptyUser(ctx);

      const authHeader = ctx.headers.authorization;
      if (!authHeader) {
        ctx.status = 401;
        return {
          code: 401,
          success: false,
          message: 'User not authenticated',
        };
      }

      const token = authHeader.replace('Bearer ', '');

      try {
        const payload = await this.jwtService.verifyToken(token);
        const userId = payload.uid;

        const { teams, teamIds, currentTeamId } = await this.resolveAuth({
          userId,
        });

        ctx.user = payload as any;
        ctx.teams = teams;
        ctx.teamIds = teamIds;
        (ctx as any).teamId = currentTeamId;
      } catch (error) {
        ctx.status = 401;
        return {
          code: 401,
          success: false,
          message: 'User not authenticated',
        };
      }

      await next();
    };
  }

  private setEmptyUser(ctx: Context) {
    ctx.user = null;
    ctx.teams = [];
    ctx.teamIds = [];
    (ctx as any).teamId = null;
  }

  /**
   * 解析当前请求用户及其团队信息，优先读 Redis 缓存（auth:{userId}:user / auth:{userId}:teams）。
   * 任一缓存未命中则回源查库并回填；Redis 故障视为未命中，绝不因缓存问题阻断认证流程。
   */
  public async resolveAuth({ userId }: { userId: string }) {
    const userKey = `auth:${userId}:user`;
    const teamsKey = `auth:${userId}:teams`;

    let cachedUser: string | null = null;
    let cachedTeams: string | null = null;
    try {
      [cachedUser, cachedTeams] = await Promise.all([
        this.redisService.get(userKey),
        this.redisService.get(teamsKey),
      ]);
    } catch (err) {
      // Redis 故障 -> 视为未命中，回源查库
      this.logger?.warn?.(
        `[AuthMiddleware] Redis get 失败，回源查库: ${(err as Error).message}`
      );
    }

    let user: User | null = null;
    let teams: TeamInfo[] = [];
    let userCached = false;
    let teamsCached = false;

    if (cachedUser) {
      try {
        user = JSON.parse(cachedUser) as User;
        userCached = true;
      } catch {
        user = null;
      }
    }

    if (cachedTeams) {
      try {
        const parsed = JSON.parse(cachedTeams) as TeamInfo[];
        if (Array.isArray(parsed)) {
          teams = parsed;
          teamsCached = true;
        }
      } catch {
        teams = [];
      }
    }

    if (!userCached || !teamsCached) {
      const [dbUser, dbTeams] = await Promise.all([
        this.userService.getUserById(userId),
        this.teamService.getUserTeams(userId),
      ]);

      if (!userCached) {
        user = dbUser;
        if (dbUser) {
          // 只缓存投影，剔除密码等敏感字段
          await this.cacheSet(
            userKey,
            JSON.stringify({
              id: dbUser.id,
              username: dbUser.username,
              currentTeamId: dbUser.currentTeamId,
            })
          );
        }
      }

      if (!teamsCached) {
        teams = dbTeams;
        await this.cacheSet(teamsKey, JSON.stringify(dbTeams));
      }
    }

    const teamIds = teams.map(t => t.teamId);
    const currentTeamId = user?.currentTeamId || teamIds[0] || null;

    return { user, teams, teamIds, currentTeamId };
  }

  private async cacheSet(key: string, value: string): Promise<void> {
    try {
      await this.redisService.set(key, value, 'EX', AuthMiddleware.AUTH_CACHE_TTL);
    } catch (err) {
      // Redis 写失败被吞掉，只记日志，不影响本次请求
      this.logger?.warn?.(
        `[AuthMiddleware] Redis set 失败，忽略: ${key} - ${(err as Error).message}`
      );
    }
  }

  public ignore(ctx: Context) {
    return publicPaths.includes(ctx.path);
  }

  static getName(): string {
    return 'auth';
  }
}
