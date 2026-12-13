import {
  IOmniConfig,
  IOmniGenerateRequest,
  IOmniGenerateResponse,
  IOmniTaskResponse,
  IOmniTasksResponse
} from '@/models';
import { OMNI_12_MODEL } from '@/constants';
import { BaseTaskOperator, ITaskListFilter } from './baseTaskOperator';

export function buildOmniRequest(config?: IOmniConfig): IOmniGenerateRequest {
  const request: IOmniGenerateRequest = { ...(config || {}), async: true };
  if (typeof request.prompt === 'string') {
    request.prompt = request.prompt.trim();
    if (!request.prompt) delete request.prompt;
  }
  if (Array.isArray(request.image_urls)) {
    request.image_urls = request.image_urls.filter((url) => typeof url === 'string' && url.trim());
    if (!request.image_urls.length) delete request.image_urls;
  }
  if (Array.isArray(request.video_urls)) {
    request.video_urls = request.video_urls.filter((url) => typeof url === 'string' && url.trim());
    if (!request.video_urls.length) delete request.video_urls;
  }
  if (request.model === OMNI_12_MODEL) {
    if (request.video_urls) {
      request.generation_type = request.generation_type === 'extend' ? 'extend' : 'edit';
      if (request.generation_type === 'edit') delete request.duration;
    } else if (request.generation_type === 'edit' || request.generation_type === 'extend') {
      delete request.generation_type;
    }
  } else {
    delete request.generation_type;
    delete request.duration;
  }
  return request;
}

class OmniOperator extends BaseTaskOperator<
  IOmniGenerateRequest,
  IOmniGenerateResponse,
  IOmniTaskResponse,
  IOmniTasksResponse,
  ITaskListFilter & { type?: string }
> {
  constructor() {
    super({ tasksPath: '/gemini/tasks', generatePath: '/gemini/videos' });
  }
}

export const omniOperator = new OmniOperator();
