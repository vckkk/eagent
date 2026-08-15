// user.entity.ts / team.entity.ts import ESM-only package 'nanoid', which
// ts-jest (CJS) cannot parse from node_modules. Mock it so the entity modules
// load under jest without touching jest.config.js.
jest.mock('nanoid', () => ({ nanoid: (size?: number) => 'mocked-id' }));

import { UserService } from '../../src/service/user.service';

describe('UserService.logout', () => {
  it('删除 user:{uid}:token 而非 user:{token}:token', async () => {
    const service = new UserService() as any;
    service.jwt = {
      verify: jest.fn().mockResolvedValue({ uid: 'u123', username: 'alice' }),
    };
    service.redis = { del: jest.fn().mockResolvedValue(1) };
    // UserService also has @InjectEntityModel repos; for this unit test they aren't touched by logout,
    // so stub them with jest.fn() objects to avoid undefined access if any decorator path runs.
    service.userRepository = {};
    service.teamRepository = {};
    service.userTeamRepository = {};

    await service.logout('fake-jwt-token');

    expect(service.redis.del).toHaveBeenCalledWith('user:u123:token');
    expect(service.redis.del).not.toHaveBeenCalledWith('user:fake-jwt-token:token');
  });
});
