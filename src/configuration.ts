import { Configuration, App, CommonJSFileDetector } from '@midwayjs/core';
import * as koa from '@midwayjs/koa';
import * as validation from '@midwayjs/validation';
import * as info from '@midwayjs/info';
import * as jwt from '@midwayjs/jwt';
import * as typeorm from '@midwayjs/typeorm';
import * as redis from '@midwayjs/redis';
import * as crossDomain from '@midwayjs/cross-domain';
import { join } from 'path';
import { DefaultErrorFilter } from '@/filter/default.filter';
import { NotFoundFilter } from '@/filter/notfound.filter';
import { ReportMiddleware } from '@/middleware/report.middleware';
import { FormatResultMiddleware } from '@/middleware/formatResult.middleware';
// import { AuthMiddleware } from '@/middleware/auth.middleware';

@Configuration({
  imports: [
    koa,
    crossDomain,
    validation,
    typeorm,
    redis,
    {
      component: info,
      enabledEnvironment: ['local'],
    },
    jwt,
  ],
  importConfigs: [join(__dirname, './config')],
  detector: new CommonJSFileDetector(),
})
export class MainConfiguration {
  @App('koa')
  app!: koa.Application;

  async onReady() {
    // add filter
    this.app.useFilter([NotFoundFilter, DefaultErrorFilter]);
    // add middleware
    this.app.useMiddleware([
      ReportMiddleware,
      // AuthMiddleware,
      FormatResultMiddleware,
    ]);
  }
}
