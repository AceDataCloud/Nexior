import type { TaskPage } from './common';
export type OmniResolution = '360p' | '720p' | '1080p' | '4K';
export type OmniRatio = '16:9' | '9:16';

export interface IOmniConfig {
  model?: string;
  prompt?: string;
  image_urls?: string[];
  video_urls?: string[];
  aspect_ratio?: OmniRatio;
  resolution?: OmniResolution;
  duration?: number;
  generation_type?: 'edit' | 'extend' | 'frame' | 'reference';
  callback_url?: string;
  async?: boolean;
}

export interface IOmniGenerateRequest {
  model?: string;
  prompt?: string;
  image_urls?: string[];
  video_urls?: string[];
  aspect_ratio?: OmniRatio;
  resolution?: OmniResolution;
  duration?: number;
  generation_type?: 'edit' | 'extend' | 'frame' | 'reference';
  callback_url?: string;
  async?: boolean;
}

export interface IOmniVideo {
  id?: string;
  task_id?: string;
  state?: string;
  status?: string;
  video_url?: string;
  aspect_ratio?: string;
  prompt?: string;
}

export interface IOmniGenerateResponse {
  success: boolean;
  task_id: string;
  trace_id?: string;
  data?: IOmniVideo[];
  error?: {
    code?: string;
    message?: string;
  };
}

export interface IOmniTask {
  id: string;
  created_at?: number;
  elapsed?: number;
  request?: IOmniGenerateRequest;
  response?: IOmniGenerateResponse;
}

export type IOmniTaskResponse = IOmniTask;

export type IOmniTasksResponse = TaskPage<IOmniTask>;
