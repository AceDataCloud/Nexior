import { IVeoConfig, IVeoGenerateRequest } from '@/models';
import { VEO_DEFAULT_ACTION, VEO_DEFAULT_MODEL, VEO_LITE_MODEL } from '@/constants';

export type VeoAction = 'text2video' | 'image2video' | 'ingredients2video';

export const VEO_INGREDIENTS_MODEL = 'veo31-fast-ingredients';

export const VEO_GENERATION_MODELS = [VEO_LITE_MODEL, 'veo31-fast', 'veo3-fast', 'veo31', 'veo3'] as const;

export const normalizeVeoConfigForAction = (config: IVeoConfig | undefined, action: VeoAction): IVeoConfig => {
  const actionChanged = Boolean(config?.action && config.action !== action);
  const next: IVeoConfig = {
    ...config,
    action
  };

  if (action === 'text2video') {
    next.model = next.model === VEO_INGREDIENTS_MODEL ? VEO_DEFAULT_MODEL : next.model || VEO_DEFAULT_MODEL;
    delete next.image_urls;
    return next;
  }

  if (action === 'ingredients2video') {
    next.model = next.model === VEO_LITE_MODEL ? VEO_LITE_MODEL : VEO_INGREDIENTS_MODEL;
    if (actionChanged) {
      delete next.image_urls;
    } else {
      next.image_urls = next.image_urls?.slice(0, 3);
    }
    return next;
  }

  next.model = next.model === VEO_INGREDIENTS_MODEL ? VEO_DEFAULT_MODEL : next.model || VEO_DEFAULT_MODEL;
  if (actionChanged) {
    delete next.image_urls;
  } else {
    next.image_urls = next.image_urls?.slice(0, 2);
  }
  return next;
};

export const buildVeoGenerateRequest = (config: IVeoConfig | undefined): IVeoGenerateRequest => {
  const action = (config?.action || VEO_DEFAULT_ACTION) as VeoAction;
  const request = {
    ...normalizeVeoConfigForAction(config, action),
    async: true
  } as IVeoGenerateRequest;
  if (typeof request.prompt === 'string') request.prompt = request.prompt.trim();

  if (!request.image_urls?.length) {
    delete request.image_urls;
  }
  return request;
};
