import { Inject, Controller, Get, Query, Post, Body } from '@midwayjs/core';
import type { Context } from '@midwayjs/koa';
import { UserService } from '@/service/user.service';

@Controller('/api/user')
export class APIController {
  @Inject()
  ctx!: Context;

  @Inject()
  userService!: UserService;

  @Get('/info')
  async getUser(@Query('username') username: string) {
    const user = await this.userService.getUser(username);
    return { ...user };
  }

  @Post('/register')
  async register(@Body() body: { username: string; password: string }) {
    return this.userService.register({
      username: body.username,
      password: body.password,
    });
  }

  @Post('/login')
  async login(@Body() body: { username: string; password: string }) {
    const result = await this.userService.login({
      username: body.username,
      password: body.password,
    });
    return {
      token: result.token,
      username: result?.user?.username || '',
      lastTime: result?.user?.last_time || '',
    };
  }

  @Post('/logout')
  async logout(@Body() body: { token: string }) {
    return this.userService.logout(body.token);
  }
}
