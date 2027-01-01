import type { TaskPage } from './common';
export interface IFluxConfig {
  action?: string;
  count?: number;
  prompt?: string;
  aspect_ratio?: string;
  size?: string;
  model?: string;
  image_url?: string;
  quality?: number;
  callback_url?: string;
  async?: boolean;
}

export interface IFluxGenerateRequest {
  action?: string;
  prompt?: string;
  size?: string;
  model?: string;
  image_url?: string;
  callback_url?: string;
  async?: boolean;
  mirror?: boolean;
  count?: number;
  quality?: number;
}
export interface IFluxImage {
  image_url?: string;
  timings?: number;
  prompt?: string;
  action?: string;
  seed?: number;
}
export interface IFluxGenerateResponse {
  success: boolean;
  task_id: string;
  trace_id: string;
  data?: IFluxImage[];
  error?: {
    code?: string;
    message?: string;
  };
}

export interface IFluxTask {
  id: string;
  created_at?: number;
  elapsed?: number;
  request?: IFluxGenerateRequest;
  response?: IFluxGenerateResponse;
}

export type IFluxTaskResponse = IFluxTask;

export type IFluxTasksResponse = TaskPage<IFluxTask>;
