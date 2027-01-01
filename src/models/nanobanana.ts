import type { TaskPage } from './common';
export interface INanobananaConfig {
  action?: 'generate' | 'edit';
  background?: 'auto' | 'opaque' | 'transparent';
  layers?: boolean;
  count?: number;
  prompt?: string;
  image_urls?: string[];
  aspect_ratio?: string;
  resolution?: string;
  callback_url?: string;
  async?: boolean;
  model?: string;
}

export interface INanobananaGenerateRequest {
  action?: 'generate' | 'edit';
  background?: 'auto' | 'opaque' | 'transparent';
  layers?: boolean;
  count?: number;
  model?: string;
  prompt?: string;
  image_urls?: string[];
  aspect_ratio?: string;
  resolution?: string;
  callback_url?: string;
  async?: boolean;
  mirror?: boolean;
}

export interface INanobananaImage {
  z_index?: number;
  prompt?: string;
  image_url?: string;
}

export interface INanobananaGenerateResponse {
  success?: boolean;
  task_id: string;
  trace_id?: string;
  data?: INanobananaImage[];
  error?: {
    code?: string;
    message?: string;
  };
}

export interface INanobananaTask {
  id: string;
  created_at?: number;
  elapsed?: number;
  request?: INanobananaGenerateRequest;
  response?: INanobananaGenerateResponse;
}

export type INanobananaTaskResponse = INanobananaTask;

export type INanobananaTasksResponse = TaskPage<INanobananaTask>;
