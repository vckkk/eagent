import { Provide, Inject } from '@midwayjs/core';
import { User } from '@/entity/user.entity';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { JwtService } from '@midwayjs/jwt';
import { RedisService } from '@midwayjs/redis';
import bcrypt from 'bcrypt';
@Provide()
export class UserService {
  @InjectEntityModel(User)
  userRepository!: Repository<User>;
  @Inject()
  jwt!: JwtService;
  @Inject()
  redis!: RedisService;
  async register({
    username,
    password,
  }: {
    username: string;
    password: string;
  }) {
    const user = await this.userRepository.findOne({
      where: {
        username,
      },
    });
    if (user) {
      throw new Error('用户名已存在');
    }
    // 密码加密
    const hashedPassword = await bcrypt.hash(password, 10);
    const newUser = new User();
    newUser.username = username;
    newUser.password = hashedPassword;
    await this.userRepository.save(newUser);
    return {};
  }
  async getUser(username: string) {
    const user = await this.userRepository.findOne({
      where: {
        username,
      },
    });
    return {
      ...user,
    };
  }
  async login({ username, password }: { username: string; password: string }) {
    const user = await this.userRepository.findOne({
      where: {
        username,
      },
    });
    if (!user) {
      return {
        success: false,
        message: '用户名不存在',
      };
    }
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return {
        success: false,
        message: '密码错误',
      };
    }
    // jwt 生成
    const token = await this.jwt.sign({
      uid: user.id,
      username: user.username,
    });
    // redis 缓存 token
    await this.redis.set(
      `user:${user.id}:token`,
      token,
      'EX',
      1 * 24 * 60 * 60
    );
    return {
      token,
      user,
    };
  }

  async logout(token: string) {
    return await this.redis.del(`user:${token}:token`);
  }
}
