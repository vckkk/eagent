// document.service.ts transitively pulls in the @langchain/langgraph chain
// (via chunk.service → infra llm factory), whose ESM-only deps (p-retry,
// is-network-error, nanoid) cannot be parsed by ts-jest (CJS) from node_modules.
// Mock the document.service module outright so importing TaskService never loads
// that chain (same spirit as user.service.test.ts mocking nanoid).
jest.mock('@/service/document.service', () => ({
  DocumentService: class {},
}));

import { TaskService } from '@/service/task.service';

describe('TaskService.retry', () => {
  it('仅允许 failed 任务重试，并递增 retryCount', async () => {
    const service = new TaskService() as any;
    service.taskModel = {
      findOne: jest.fn().mockResolvedValue({ id: 't1', status: 'failed', retryCount: 1 }),
      update: jest.fn().mockResolvedValue(undefined),
    };
    service.documentService = {
      processSplitTask: jest.fn().mockResolvedValue(undefined),
    };
    service.logger = { error: jest.fn() };

    const result = await service.retry('t1');
    expect(service.taskModel.update).toHaveBeenCalledWith(
      { id: 't1' },
      expect.objectContaining({
        status: 'pending',
        retryCount: 2,
        retryAt: expect.any(Date),
        errorMessage: null,
      })
    );
  });
  it('非 failed 任务抛错', async () => {
    const service = new TaskService() as any;
    service.taskModel = {
      findOne: jest.fn().mockResolvedValue({ id: 't1', status: 'processing' }),
      update: jest.fn().mockResolvedValue(undefined),
    };
    service.documentService = {
      processSplitTask: jest.fn().mockResolvedValue(undefined),
    };
    service.logger = { error: jest.fn() };

    await expect(service.retry('t1')).rejects.toThrow('仅失败任务可重试');
  });
});
