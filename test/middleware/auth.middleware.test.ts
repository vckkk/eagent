// nanoid 是 ESM-only v5，任何间接引入 nanoid 的模块（user.entity）都会拉它进来
jest.mock('nanoid', () => ({ nanoid: () => 'test-id' }));

import { AuthMiddleware } from '@/middleware/auth.middleware';

const USER_JSON = JSON.stringify({
  id: 'u1',
  username: 'tester',
  currentTeamId: 't1',
});
const TEAMS_JSON = JSON.stringify([
  { teamId: 't1', teamName: 'Team1', role: 'owner' },
]);

describe('AuthMiddleware resolveAuth Redis 缓存', () => {
  it('命中缓存时不再查库', async () => {
    const mw = new AuthMiddleware() as any;
    mw.redisService = {
      get: jest.fn().mockImplementation((key: string) =>
        Promise.resolve(key.endsWith(':user') ? USER_JSON : TEAMS_JSON)
      ),
      set: jest.fn(),
    };
    mw.userService = { getUserById: jest.fn() };
    mw.teamService = { getUserTeams: jest.fn() };

    const result = await mw.resolveAuth({ userId: 'u1' });

    expect(mw.userService.getUserById).not.toHaveBeenCalled();
    expect(mw.teamService.getUserTeams).not.toHaveBeenCalled();
    expect(mw.redisService.set).not.toHaveBeenCalled();
    expect(result).toEqual({
      user: { id: 'u1', username: 'tester', currentTeamId: 't1' },
      teams: [{ teamId: 't1', teamName: 'Team1', role: 'owner' }],
      teamIds: ['t1'],
      currentTeamId: 't1',
    });
  });

  it('缓存未命中回源查库并回填', async () => {
    const mw = new AuthMiddleware() as any;
    mw.redisService = { get: jest.fn().mockResolvedValue(null), set: jest.fn() };
    mw.userService = {
      getUserById: jest
        .fn()
        .mockResolvedValue({ id: 'u1', username: 'tester', currentTeamId: 't1' }),
    };
    mw.teamService = {
      getUserTeams: jest
        .fn()
        .mockResolvedValue([{ teamId: 't1', teamName: 'Team1', role: 'owner' }]),
    };

    const result = await mw.resolveAuth({ userId: 'u1' });

    expect(mw.userService.getUserById).toHaveBeenCalledWith('u1');
    expect(mw.teamService.getUserTeams).toHaveBeenCalledWith('u1');
    expect(mw.redisService.set).toHaveBeenCalledWith(
      'auth:u1:user',
      expect.stringContaining('tester'),
      'EX',
      300
    );
    expect(mw.redisService.set).toHaveBeenCalledWith(
      'auth:u1:teams',
      expect.stringContaining('Team1'),
      'EX',
      300
    );
    expect(result.currentTeamId).toBe('t1');
  });

  it('缓存命中时投影不包含 password', async () => {
    const mw = new AuthMiddleware() as any;
    mw.redisService = {
      get: jest.fn().mockImplementation((key: string) =>
        Promise.resolve(key.endsWith(':user') ? USER_JSON : TEAMS_JSON)
      ),
      set: jest.fn(),
    };
    mw.userService = { getUserById: jest.fn() };
    mw.teamService = { getUserTeams: jest.fn() };

    await mw.resolveAuth({ userId: 'u1' });

    expect(JSON.parse(USER_JSON)).not.toHaveProperty('password');
  });

  it('回源后回填的缓存投影不包含 password', async () => {
    const mw = new AuthMiddleware() as any;
    mw.redisService = {
      get: jest.fn().mockResolvedValue(null),
      set: jest.fn(),
    };
    mw.userService = {
      getUserById: jest.fn().mockResolvedValue({
        id: 'u1',
        username: 'tester',
        currentTeamId: 't1',
        password: 'SECRET_HASH',
      }),
    };
    mw.teamService = {
      getUserTeams: jest
        .fn()
        .mockResolvedValue([{ teamId: 't1', teamName: 'Team1', role: 'owner' }]),
    };

    await mw.resolveAuth({ userId: 'u1' });

    const userSetCall = mw.redisService.set.mock.calls.find(
      (c: string[]) => c[0] === 'auth:u1:user'
    );
    expect(userSetCall).toBeTruthy();
    expect(JSON.parse(userSetCall[1])).not.toHaveProperty('password');
    expect(JSON.parse(userSetCall[1])).toEqual({
      id: 'u1',
      username: 'tester',
      currentTeamId: 't1',
    });
  });

  it('Redis get 抛错时容错回源查库，不抛异常', async () => {
    const mw = new AuthMiddleware() as any;
    mw.redisService = {
      get: jest.fn().mockRejectedValue(new Error('redis down')),
      set: jest.fn(),
    };
    mw.userService = {
      getUserById: jest
        .fn()
        .mockResolvedValue({ id: 'u1', username: 'tester', currentTeamId: 't1' }),
    };
    mw.teamService = {
      getUserTeams: jest
        .fn()
        .mockResolvedValue([{ teamId: 't1', teamName: 'Team1', role: 'owner' }]),
    };

    const result = await mw.resolveAuth({ userId: 'u1' });

    expect(mw.userService.getUserById).toHaveBeenCalledWith('u1');
    expect(result.user).toEqual({ id: 'u1', username: 'tester', currentTeamId: 't1' });
  });

  it('Redis set 抛错时被吞掉，不影响结果', async () => {
    const mw = new AuthMiddleware() as any;
    mw.redisService = {
      get: jest.fn().mockResolvedValue(null),
      set: jest.fn().mockRejectedValue(new Error('redis write fail')),
    };
    mw.userService = {
      getUserById: jest
        .fn()
        .mockResolvedValue({ id: 'u1', username: 'tester', currentTeamId: 't1' }),
    };
    mw.teamService = {
      getUserTeams: jest
        .fn()
        .mockResolvedValue([{ teamId: 't1', teamName: 'Team1', role: 'owner' }]),
    };

    const result = await mw.resolveAuth({ userId: 'u1' });

    expect(result.currentTeamId).toBe('t1');
  });

  it('user 为 null 时（无该用户）不抛异常', async () => {
    const mw = new AuthMiddleware() as any;
    mw.redisService = { get: jest.fn().mockResolvedValue(null), set: jest.fn() };
    mw.userService = { getUserById: jest.fn().mockResolvedValue(null) };
    mw.teamService = {
      getUserTeams: jest.fn().mockResolvedValue([
        { teamId: 't1', teamName: 'Team1', role: 'owner' },
      ]),
    };

    const result = await mw.resolveAuth({ userId: 'ghost' });

    expect(result.user).toBeNull();
    expect(result.currentTeamId).toBe('t1');
  });
});
