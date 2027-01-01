import type { TaskPage } from './common';
export type IKlingCameraType = 'simple' | 'down_back' | 'forward_up' | 'left_turn_forward' | 'right_turn_forward';

export interface IKlingCameraControlConfig {
  horizontal?: number;
  vertical?: number;
  pan?: number;
  tilt?: number;
  roll?: number;
  zoom?: number;
}

export interface IKlingCameraControl {
  type?: IKlingCameraType;
  config?: IKlingCameraControlConfig;
}

export interface IKlingReferenceVideo {
  video_url?: string;
  refer_type?: 'feature' | 'base';
  keep_original_sound?: 'yes' | 'no';
}

export interface IKlingReferenceImage {
  image_url: string;
  type?: 'first_frame' | 'end_frame';
}

export type IKlingTaskType = 'videos' | 'motion' | 'talking-photo';

export interface IKlingMotionConfig {
  prompt?: string;
  image_url?: string;
  video_url?: string;
  model_name?: 'kling-v2-6' | 'kling-v3';
  character_orientation?: 'image' | 'video';
  mode?: 'std' | 'pro';
  keep_original_sound?: 'yes' | 'no';
  callback_url?: string;
  async?: boolean;
}

export interface IKlingMotionRequest {
  prompt?: string;
  image_url?: string;
  video_url?: string;
  model_name?: 'kling-v2-6' | 'kling-v3';
  character_orientation?: 'image' | 'video';
  mode?: 'std' | 'pro';
  keep_original_sound?: 'yes' | 'no';
  callback_url?: string;
  async?: boolean;
}

export interface IKlingTalkingPhotoConfig {
  image_url?: string;
  audio_url?: string;
  prompt?: string;
  model?: string;
  duration?: number;
  mode?: 'std' | 'pro';
  callback_url?: string;
  async?: boolean;
}

export interface IKlingTalkingPhotoRequest {
  image_url: string;
  audio_url: string;
  video_url?: string;
  text?: string;
  voice_id?: string;
  voice_speed?: number;
  voice_language?: string;
  audio_type?: string;
  prompt?: string;
  model?: string;
  duration?: number;
  mode?: 'std' | 'pro';
  callback_url?: string;
  async?: boolean;
}

export interface IKlingConfig {
  action?: string;
  mode?: string;
  model?: string;
  video_id?: string;
  video_url?: string;
  prompt?: string;
  custom?: boolean;
  start_image_url?: string;
  end_image_url?: string;
  negative_prompt?: string;
  aspect_ratio?: string;
  duration?: number;
  camera_control?: IKlingCameraControl;
  cfg_scale?: number;
  callback_url?: string;
  async?: boolean;
  generate_audio?: boolean;
  image_list?: IKlingReferenceImage[];
  video_list?: IKlingReferenceVideo[];
}

export interface IKlingGenerateRequest {
  action?: string;
  mode?: string;
  model?: string;
  video_id?: string;
  video_url?: string;
  prompt?: string;
  start_image_url?: string;
  end_image_url?: string;
  negative_prompt?: string;
  aspect_ratio?: string;
  duration?: number;
  camera_control?: IKlingCameraControl;
  cfg_scale?: number;
  callback_url?: string;
  async?: boolean;
  generate_audio?: boolean;
  image_list?: IKlingReferenceImage[];
  video_list?: IKlingReferenceVideo[];
}
export interface IKlingVideo {
  id?: string;
  video_url?: string;
  video_id?: string;
  duration?: number;
  state?: string;
  action?: string;
}
export interface IKlingGenerateResponse {
  success: boolean;
  task_id: string;
  trace_id?: string;
  video_url?: string;
  video_id?: string;
  duration?: number;
  state?: string;
  action?: string;
  error?: {
    code?: string;
    message?: string;
  };
}

export interface IKlingTask {
  id: string;
  created_at?: number;
  elapsed?: number;
  type?: IKlingTaskType;
  request?: Partial<IKlingGenerateRequest & IKlingMotionRequest & IKlingTalkingPhotoRequest>;
  response?: IKlingGenerateResponse;
}

export type IKlingTaskResponse = IKlingTask;

export type IKlingTasksResponse = TaskPage<IKlingTask>;
