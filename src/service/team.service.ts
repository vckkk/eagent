import { Provide, Inject, Scope, ScopeEnum } from '@midwayjs/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import {
  Team,
  UserTeam,
  KnowledgeBaseTeam,
  TeamRole,
  TeamPermission,
} from '@/entity/team.entity';
import { User } from '@/entity/user.entity';
import type { Context } from '@midwayjs/koa';

export interface TeamInfo {
  teamId: string;
  teamName: string;
  role: TeamRole;
}

export interface TeamDetail extends Team {
  memberCount?: number;
}

@Provide()
@Scope(ScopeEnum.Request, { allowDowngrade: true })
export class TeamService {
  @InjectEntityModel(Team)
  teamRepository!: Repository<Team>;

  @InjectEntityModel(UserTeam)
  userTeamRepository!: Repository<UserTeam>;

  @InjectEntityModel(KnowledgeBaseTeam)
  knowledgeBaseTeamRepository!: Repository<KnowledgeBaseTeam>;

  @InjectEntityModel(User)
  userRepository!: Repository<User>;

  @Inject()
  ctx!: Context;

  async createTeam(data: {
    name: string;
    description?: string;
  }): Promise<Team> {
    const userId = (this.ctx as any).user?.uid;
    if (!userId) {
      throw new Error('User not authenticated');
    }

    const team = this.teamRepository.create({
      name: data.name,
      description: data.description,
      creator_id: userId,
      status: 'active',
    });

    const result = await this.teamRepository.save(team);

    await this.userTeamRepository.save({
      user_id: userId,
      team_id: result.id,
      role: 'admin',
    });

    return result;
  }

  async updateTeam(
    id: string,
    data: {
      name?: string;
      description?: string;
      status?: 'active' | 'inactive';
    }
  ): Promise<Team | null> {
    const userId = (this.ctx as any).user?.uid;
    if (!userId) {
      throw new Error('User not authenticated');
    }

    const team = await this.teamRepository.findOneBy({ id });
    if (!team) {
      return null;
    }

    if (team.creator_id !== userId) {
      throw new Error('无权修改此团队');
    }

    if (data.name !== undefined) team.name = data.name;
    if (data.description !== undefined) team.description = data.description;
    if (data.status !== undefined) team.status = data.status;

    return await this.teamRepository.save(team);
  }

  async deleteTeam(id: string): Promise<boolean> {
    const userId = (this.ctx as any).user?.uid;
    if (!userId) {
      throw new Error('User not authenticated');
    }

    const team = await this.teamRepository.findOneBy({ id });
    if (!team) {
      return false;
    }

    if (team.creator_id !== userId) {
      throw new Error('无权删除此团队');
    }

    await this.userTeamRepository.delete({ team_id: id });
    await this.knowledgeBaseTeamRepository.delete({ team_id: id });
    await this.teamRepository.delete(id);

    return true;
  }

  async getTeamById(id: string): Promise<TeamDetail | null> {
    const team = await this.teamRepository.findOneBy({ id });
    if (!team) {
      return null;
    }

    const memberCount = await this.userTeamRepository.countBy({ team_id: id });

    const teamDetail: TeamDetail = Object.assign(new Team(), {
      ...team,
      memberCount,
    });
    return teamDetail;
  }

  async listTeams(userId?: string): Promise<TeamDetail[]> {
    const queryUserId = userId || (this.ctx as any).user?.uid;
    // console.log(this.ctx, 'in listTeams');
    if (!queryUserId) {
      throw new Error('User not authenticated');
    }

    const userTeams = await this.userTeamRepository.findBy({
      user_id: queryUserId,
    });
    const teamIds = userTeams.map(ut => ut.team_id);

    if (teamIds.length === 0) {
      return [];
    }

    const teams = await this.teamRepository.findByIds(teamIds);

    const memberRows = await this.userTeamRepository
      .createQueryBuilder('ut')
      .select('ut.team_id', 'teamId')
      .addSelect('COUNT(*)', 'cnt')
      .groupBy('ut.team_id')
      .getRawMany();
    const countMap = new Map(memberRows.map(r => [r.teamId, Number(r.cnt)]));

    const result: TeamDetail[] = [];
    for (const team of teams) {
      const memberCount = countMap.get(team.id) || 0;
      result.push(
        Object.assign(new Team(), {
          ...team,
          memberCount: memberCount,
        })
      );
    }

    return result;
  }

  async addMember(
    teamId: string,
    userId: string,
    role: TeamRole = 'member'
  ): Promise<boolean> {
    const currentUserId = (this.ctx as any).user?.uid;
    if (!currentUserId) {
      throw new Error('User not authenticated');
    }

    const userTeam = await this.userTeamRepository.findOneBy({
      user_id: currentUserId,
      team_id: teamId,
    });

    if (!userTeam || userTeam.role !== 'admin') {
      throw new Error('无权添加成员');
    }

    const existing = await this.userTeamRepository.findOneBy({
      user_id: userId,
      team_id: teamId,
    });

    if (existing) {
      throw new Error('用户已在团队中');
    }

    await this.userTeamRepository.save({
      user_id: userId,
      team_id: teamId,
      role,
    });

    return true;
  }

  async removeMember(teamId: string, userId: string): Promise<boolean> {
    const currentUserId = (this.ctx as any).user?.uid;
    if (!currentUserId) {
      throw new Error('User not authenticated');
    }

    const userTeam = await this.userTeamRepository.findOneBy({
      user_id: currentUserId,
      team_id: teamId,
    });

    if (!userTeam || userTeam.role !== 'admin') {
      throw new Error('无权移除成员');
    }

    const result = await this.userTeamRepository.delete({
      user_id: userId,
      team_id: teamId,
    });

    return result.affected !== 0;
  }

  async getTeamMembers(teamId: string): Promise<(User & { role: TeamRole })[]> {
    const currentUserId = (this.ctx as any).user?.uid;
    if (!currentUserId) {
      throw new Error('User not authenticated');
    }

    const userTeam = await this.userTeamRepository.findOneBy({
      user_id: currentUserId,
      team_id: teamId,
    });

    if (!userTeam) {
      throw new Error('无权查看团队成员');
    }

    const members = await this.userTeamRepository.findBy({ team_id: teamId });
    const userIds = members.map(m => m.user_id);

    const users = await this.userRepository.findByIds(userIds);
    const userMap = new Map(users.map(u => [u.id, u]));

    return members.map(m => {
      const user = userMap.get(m.user_id);
      if (!user) {
        throw new Error(`User ${m.user_id} not found`);
      }
      return {
        ...user,
        role: m.role,
      } as User & { role: TeamRole };
    });
  }

  async addKnowledgeBase(
    teamId: string,
    knowledgeBaseId: string,
    permission: TeamPermission = 'read'
  ): Promise<boolean> {
    const currentUserId = (this.ctx as any).user?.uid;
    if (!currentUserId) {
      throw new Error('User not authenticated');
    }

    const userTeam = await this.userTeamRepository.findOneBy({
      user_id: currentUserId,
      team_id: teamId,
    });

    if (!userTeam || userTeam.role !== 'admin') {
      throw new Error('无权添加知识库');
    }

    const existing = await this.knowledgeBaseTeamRepository.findOneBy({
      id: knowledgeBaseId,
      team_id: teamId,
    });

    if (existing) {
      throw new Error('知识库已关联该团队');
    }

    await this.knowledgeBaseTeamRepository.save({
      id: knowledgeBaseId,
      team_id: teamId,
      permission,
    });

    return true;
  }

  async removeKnowledgeBase(
    teamId: string,
    knowledgeBaseId: string
  ): Promise<boolean> {
    const currentUserId = (this.ctx as any).user?.uid;
    if (!currentUserId) {
      throw new Error('User not authenticated');
    }

    const userTeam = await this.userTeamRepository.findOneBy({
      user_id: currentUserId,
      team_id: teamId,
    });

    if (!userTeam || userTeam.role !== 'admin') {
      throw new Error('无权移除知识库');
    }

    const result = await this.knowledgeBaseTeamRepository.delete({
      id: knowledgeBaseId,
      team_id: teamId,
    });

    return result.affected !== 0;
  }

  async getTeamKnowledgeBases(
    teamId: string
  ): Promise<{ knowledgeBaseId: string; permission: TeamPermission }[]> {
    const currentUserId = (this.ctx as any).user?.uid;
    if (!currentUserId) {
      throw new Error('User not authenticated');
    }

    const userTeam = await this.userTeamRepository.findOneBy({
      user_id: currentUserId,
      team_id: teamId,
    });

    if (!userTeam) {
      throw new Error('无权查看团队知识库');
    }

    const kbTeams = await this.knowledgeBaseTeamRepository.findBy({
      team_id: teamId,
    });

    return kbTeams.map(kbt => ({
      knowledgeBaseId: kbt.id,
      permission: kbt.permission,
    }));
  }

  async getUserTeams(userId: string): Promise<TeamInfo[]> {
    const userTeams = await this.userTeamRepository.findBy({ user_id: userId });

    const teamIds = userTeams.map(ut => ut.team_id);
    if (teamIds.length === 0) {
      return [];
    }

    const teams = await this.teamRepository.findByIds(teamIds);
    const teamMap = new Map(teams.map(t => [t.id, t]));

    return userTeams.map(ut => ({
      teamId: ut.team_id,
      teamName: teamMap.get(ut.team_id)?.name || '',
      role: ut.role,
    }));
  }

  async getUserTeamIds(userId: string): Promise<string[]> {
    const userTeams = await this.userTeamRepository.findBy({ user_id: userId });
    return userTeams.map(ut => ut.team_id);
  }
}
