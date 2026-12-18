import { describe, expect, it } from 'vitest';
import { buildWanRequest } from './wan';

describe('buildWanRequest wan3', () => {
  it('normalizes TYPE=URL lines into media objects', () => {
    const request = buildWanRequest({
      model: 'wan3.0-video',
      prompt: 'use image 1',
      media_text: 'reference_image=https://example.com/a.png\nreference_audio=https://example.com/a.mp3'
    });
    expect(request.media).toEqual([
      { type: 'reference_image', url: 'https://example.com/a.png' },
      { type: 'reference_audio', url: 'https://example.com/a.mp3' }
    ]);
    expect(request).not.toHaveProperty('media_text');
    expect(request).not.toHaveProperty('action');
    expect(request.async).toBe(true);
  });
});

it('builds HappyWan editing requests from Studio controls', () => {
  const request = buildWanRequest({
    model: 'happywan',
    resolution: '480p',
    duration: 45,
    ratio: '21:9',
    reference_task_type: 'edit',
    media_text: 'reference_video=https://example.com/input.mp4',
    return_last_frame: true,
    output_format: 'mov'
  });
  expect(request).toMatchObject({
    model: 'happywan',
    resolution: '480P',
    duration: -1,
    ratio: 'adaptive',
    reference_task_type: 'edit',
    media: [{ type: 'reference_video', url: 'https://example.com/input.mp4' }],
    return_last_frame: true,
    output_format: 'mov',
    async: true
  });
});

it.each(['happywan-prime', 'wan3.0-video-prime'])('preserves %s with typed media', (model) => {
  const request = buildWanRequest({
    model,
    resolution: '480p',
    media_text: 'first_frame=https://example.com/image.png',
    output_format: 'mov'
  });
  expect(request.model).toBe(model);
  expect(request.media?.[0].type).toBe('first_frame');
  expect(request.output_format).toBe(model === 'happywan-prime' ? 'mov' : undefined);
});

it.each(['wan2.7-i2v', 'wan2.7-r2v', 'wan2.7-videoedit', 'wan2.6-r2v-flash'])('builds typed media for %s', (model) => {
  const role = model === 'wan2.7-videoedit' ? 'video' : model === 'wan2.7-i2v' ? 'first_frame' : 'reference_video';
  const request = buildWanRequest({
    model,
    resolution: '720p',
    action: 'text2video',
    ratio: 'adaptive',
    audio: false,
    media_text: role + '=https://media.test/a'
  });
  expect(request.resolution).toBe('720P');
  expect(request.action).toBeUndefined();
  expect(request.media).toEqual([{ type: role, url: 'https://media.test/a' }]);
  expect(request.audio).toBe(model === 'wan2.6-r2v-flash' ? false : undefined);
});
