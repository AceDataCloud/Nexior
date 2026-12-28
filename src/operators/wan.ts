import { isHappyWan, isWanAllInOne, isWan27OrFlash } from '@/constants/wan';
import { IWanConfig, IWanGenerateRequest, IWanGenerateResponse, IWanTaskResponse, IWanTasksResponse } from '@/models';
import { BaseTaskOperator, ITaskListFilter } from './baseTaskOperator';

export function buildWanRequest(config?: IWanConfig): IWanGenerateRequest {
  const request = { ...(config || {}), async: true } as IWanGenerateRequest & { media_text?: string };
  if (typeof request.prompt === 'string') request.prompt = request.prompt.trim();
  if (!isHappyWan(request.model)) {
    delete request.reference_task_type;
    delete request.output_format;
    delete request.return_last_frame;
  }
  if (isWanAllInOne(request.model) || isWan27OrFlash(request.model)) {
    if (request.resolution) request.resolution = request.resolution.toUpperCase();
    if (isHappyWan(request.model)) {
      delete request.seed;
      if (request.reference_task_type === 'edit' || request.reference_task_type === 'extend')
        request.ratio = 'adaptive';
      if (request.reference_task_type === 'edit') request.duration = -1;
    }
    if (request.media_text !== undefined)
      request.media = request.media_text
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => {
          const index = line.indexOf('=');
          return { type: index > 0 ? line.slice(0, index) : '', url: index > 0 ? line.slice(index + 1) : line };
        })
        .filter((item) => item.type && item.url);
    if (isWan27OrFlash(request.model)) {
      if (request.model === 'wan2.7-t2v') delete request.media;
      if (request.model !== 'wan2.6-r2v-flash') delete request.audio;
      if (request.ratio === 'adaptive' || request.model === 'wan2.7-i2v') delete request.ratio;
    }
    delete request.action;
    delete request.image_url;
  }
  delete request.media_text;
  return request;
}

class WanOperator extends BaseTaskOperator<
  IWanGenerateRequest,
  IWanGenerateResponse,
  IWanTaskResponse,
  IWanTasksResponse,
  ITaskListFilter & { type?: string }
> {
  constructor() {
    super({ tasksPath: '/wan/tasks', generatePath: '/wan/videos' });
  }
}

export const wanOperator = new WanOperator();
