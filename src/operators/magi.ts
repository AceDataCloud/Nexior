import type { IMagiConfig, IMagiResponse, IMagiTask } from '@/models/magi';
import { BaseTaskOperator } from './baseTaskOperator';

export const magiOperator = new BaseTaskOperator<
  IMagiConfig,
  IMagiResponse,
  IMagiTask,
  { count: number; items: IMagiTask[] }
>({
  tasksPath: '/magi/tasks',
  generatePath: '/magi/videos'
});
