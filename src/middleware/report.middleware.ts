import { Middleware, IMiddleware, Inject } from '@midwayjs/core';
import { NextFunction, Context } from '@midwayjs/koa';
import { MetricService } from '@/service/metric.service';

@Middleware()
export class ReportMiddleware implements IMiddleware<Context, NextFunction> {
  @Inject()
  metricService!: MetricService;

  resolve() {
    return async (ctx: Context, next: NextFunction) => {
      const startTime = Date.now();
      let success = true;
      let errorMessage: string | undefined;
      let statusCode = 200;

      try {
        const result = await next();
        return result;
      } catch (error) {
        success = false;
        errorMessage = error instanceof Error ? error.message : String(error);
        statusCode = ctx.status || 500;
        throw error;
      } finally {
        const duration = Date.now() - startTime;
        const userId = (ctx as any).user?.uid || (ctx as any).state?.user?.uid;

        await this.metricService.recordApiMetric({
          user_id: userId,
          path: ctx.path,
          method: ctx.method,
          status_code: statusCode,
          duration,
          success,
          error_message: errorMessage,
        });

        ctx.logger.info(
          `Report in "src/middleware/report.middleware.ts", rt = ${duration}ms`
        );
      }
    };
  }

  static getName(): string {
    return 'report';
  }
}
