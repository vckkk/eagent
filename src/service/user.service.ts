import { Provide, Inject, Scope, ScopeEnum } from '@midwayjs/core';
import { User } from '@/entity/user.entity';
import { Team, UserTeam } from '@/entity/team.entity';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { JwtService } from '@midwayjs/jwt';
import { RedisService } from '@midwayjs/redis';
import bcrypt from 'bcrypt';

@Provide()
@Scope(ScopeEnum.Request, { allowDowngrade: true })
export class UserService {
  @InjectEntityModel(User)
  userRepository!: Repository<User>;

  @InjectEntityModel(Team)
  teamRepository!: Repository<Team>;

  @InjectEntityModel(UserTeam)
  userTeamRepository!: Repository<UserTeam>;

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
    const existing = await this.userRepository.findOne({ where: { username } });
    if (existing) {
      throw new Error('用户名已存在');
    }

    // 1. 创建用户
    const hashedPassword = await bcrypt.hash(password, 10);
    const newUser = new User();
    newUser.username = username;
    newUser.password = hashedPassword;
    await this.userRepository.save(newUser);

    // 2. 自动创建默认团队
    const team = this.teamRepository.create({
      name: `${username} 的团队`,
      creator_id: newUser.id,
      status: 'active',
    });
    await this.teamRepository.save(team);

    // 3. 将用户加入团队，角色为 admin
    await this.userTeamRepository.save({
      user_id: newUser.id,
      team_id: team.id,
      role: 'admin',
    });

    // 4. 设置默认选中团队
    newUser.currentTeamId = team.id;
    await this.userRepository.save(newUser);

    return {};
  }

  async getUser(username: string) {
    const user = await this.userRepository.findOne({ where: { username } });
    return { ...user };
  }

  async login({ username, password }: { username: string; password: string }) {
    const user = await this.userRepository.findOne({ where: { username } });
    if (!user) {
      return { success: false, message: '用户名不存在' };
    }
    console.log(user, '====');
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return { success: false, message: '密码错误' };
    }

    const token = await this.jwt.sign({
      uid: user.id,
      username: user.username,
    });
    console.log(token, '====', user);
    await this.redis.set(
      `user:${user.id}:token`,
      token,
      'EX',
      1 * 24 * 60 * 60
    );

    return { token, user };
  }

  async logout(token: string) {
    // @midwayjs/jwt 的 verify 返回 string | Jwt，按 jwt.service.ts 既有模式
    // 用 Record<string, any> 承接载荷后取 uid。
    const payload = (await this.jwt.verify(token)) as Record<string, any>;
    return await this.redis.del(`user:${payload.uid}:token`);
  }

  async getUserById(id: string): Promise<User | null> {
    return await this.userRepository.findOneBy({ id });
  }

  /**
   * 切换当前团队：校验用户确实在该团队中，然后更新 currentTeamId。
   */
  async switchTeam(userId: string, teamId: string): Promise<void> {
    const membership = await this.userTeamRepository.findOneBy({
      user_id: userId,
      team_id: teamId,
    });
    if (!membership) {
      throw new Error('用户不属于该团队');
    }
    await this.userRepository.update(userId, { currentTeamId: teamId });
  }
}
