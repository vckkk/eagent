jest.mock('nanoid', () => ({ nanoid: (size?: number) => 'mocked-id' }));

import { MetricService } from '@/service/metric.service';

describe('MetricService.recordConversationMetric', () => {
  it('使用 QueryBuilder 原子递增而非 findOne+save 读改写', async () => {
    const updateQb = {
      update: jest.fn().mockReturnThis(),
      set: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      execute: jest.fn().mockResolvedValue({ affected: 1 }),
    };
    const service = new MetricService() as any;
    service.conversationMetricRepo = {
      findOne: jest.fn(),
      createQueryBuilder: jest.fn().mockReturnValue(updateQb),
      save: jest.fn(),
    };

    await service.recordConversationMetric({
      metric_date: '2026-08-15',
      total_messages: 1,
      user_messages: 1,
      assistant_messages: 0,
      api_calls: 1,
    });

    expect(service.conversationMetricRepo.findOne).not.toHaveBeenCalled();
    expect(service.conversationMetricRepo.createQueryBuilder).toHaveBeenCalled();
    expect(updateQb.execute).toHaveBeenCalled();
  });

  it('affected=0 时插入新行并保留 active_users', async () => {
    const updateQb = {
      update: jest.fn().mockReturnThis(),
      set: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      execute: jest.fn().mockResolvedValue({ affected: 0 }),
    };
    const service = new MetricService() as any;
    service.conversationMetricRepo = {
      findOne: jest.fn(),
      createQueryBuilder: jest.fn().mockReturnValue(updateQb),
      save: jest.fn().mockResolvedValue(undefined),
    };

    await service.recordConversationMetric({
      metric_date: '2026-08-15',
      active_users: 3,
      new_conversations: 1,
    });

    expect(service.conversationMetricRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        metric_date: '2026-08-15',
        active_users: 3,
        new_conversations: 1,
      })
    );
  });
});
