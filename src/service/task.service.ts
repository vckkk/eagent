import { Provide, Inject, Logger } from '@midwayjs/core';
import type { ILogger } from '@midwayjs/logger';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { TaskEntity } from '../entity/task.entity';
import { DocumentService } from './document.service';

@Provide()
export class TaskService {
  @InjectEntityModel(TaskEntity)
  taskModel!: Repository<TaskEntity>;

  @Inject()
  documentService!: DocumentService;

  @Logger()
  logger!: ILogger;

  async retry(taskId: string): Promise<TaskEntity> {
    const task = await this.taskModel.findOne({ where: { id: taskId } });
    if (!task) throw new Error('任务不存在');
    if (task.status !== 'failed') throw new Error('仅失败任务可重试');

    await this.taskModel.update(
      { id: taskId },
      {
        status: 'pending',
        retryCount: (task.retryCount || 0) + 1,
        retryAt: new Date(),
        errorMessage: null as any,
      }
    );
    this.documentService.processSplitTask(taskId).catch((e) => {
      this.logger.error(`[TaskService] 重试处理失败 task=${taskId}: ${e}`);
    });
    return (await this.taskModel.findOne({ where: { id: taskId } }))!;
  }
}
