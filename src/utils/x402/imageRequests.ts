import { getNanobananaResolutions, NANOBANANA_DEFAULT_RESOLUTION, NANOBANANA_MODEL_NANO_BANANA_3 } from '@/constants';
import type {
  INanobananaConfig,
  INanobananaGenerateRequest,
  IOpenAIImageConfig,
  IOpenAIImageGenerateRequest
} from '@/models';

export function buildNanobananaRequest(config?: INanobananaConfig): INanobananaGenerateRequest {
  const request: INanobananaGenerateRequest = { ...(config || {}) };
  if (typeof request.prompt === 'string') request.prompt = request.prompt.trim();
  const hasReferenceImages = Array.isArray(request.image_urls) && request.image_urls.length > 0;
  if (!hasReferenceImages) delete request.image_urls;
  if (!request.aspect_ratio) delete request.aspect_ratio;

  const resolutions = getNanobananaResolutions(request.model);
  if (request.model !== NANOBANANA_MODEL_NANO_BANANA_3) {
    delete request.layers;
    delete request.background;
  } else if (request.layers) {
    request.count = 1;
    delete request.background;
    if (!request.prompt)
      request.prompt = 'Return the background and foreground elements as separate aligned image layers.';
  }
  if (resolutions.length === 1) delete request.resolution;
  else if (!request.resolution || !resolutions.includes(request.resolution))
    request.resolution = NANOBANANA_DEFAULT_RESOLUTION;

  return {
    ...request,
    action: hasReferenceImages ? 'edit' : 'generate',
    async: true
  };
}

export function buildOpenAIImageGenerateRequest(config?: IOpenAIImageConfig): IOpenAIImageGenerateRequest {
  const request: IOpenAIImageGenerateRequest = { ...(config || {}) };
  delete request.image_urls;
  delete request.markup;
  if (!request.size) delete request.size;
  if (typeof request.prompt === 'string') request.prompt = request.prompt.trim();
  return { ...request, action: 'generate', async: true };
}
