import type { MAGI_RATIOS } from '@/constants/magi';

export interface IMagiConfig {
  model: 'magi-2';
  prompt?: string;
  duration: number;
  ratio: (typeof MAGI_RATIOS)[number];
  generate_audio: boolean;
  first_frame_url?: string;
  last_frame_url?: string;
  image_urls?: string[];
  video_urls?: string[];
  audio_urls?: string[];
  async: true;
}
export interface IMagiResponse {
  task_id: string;
  trace_id?: string;
  success?: boolean;
  data?: { video_url?: string; duration?: number };
  error?: { message?: string };
}
export interface IMagiTask {
  id: string;
  response?: IMagiResponse;
}
