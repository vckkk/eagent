import { Controller, Post, Inject, Param } from '@midwayjs/core';
import { TaskService } from '@/service/task.service';
import { Result } from '@/utils/result';

@Controller('/api')
export class TaskController {
  @Inject()
  taskService!: TaskService;

  @Post('/task/:id/retry')
  async retry(@Param('id') id: string) {
    try {
      const task = await this.taskService.retry(id);
      return Result.success(task, '重试已触发');
    } catch (e: any) {
      return Result.error(400, e.message);
    }
  }
}
