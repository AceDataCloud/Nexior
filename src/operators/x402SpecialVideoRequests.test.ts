import { describe, expect, it, vi } from 'vitest';
import { buildKlingTalkingPhotoRequest, buildKlingVideoRequest, klingOperator } from './kling';

const x402 = vi.hoisted(() => ({ quote: vi.fn(), post: vi.fn() }));

vi.mock('./x402', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./x402')>()),
  quoteX402: x402.quote,
  postWithX402: x402.post
}));

describe('special video x402 requests', () => {
  it('normalizes Kling video and talking-photo requests independently', () => {
    expect(
      buildKlingVideoRequest({
        model: 'kling-v3',
        mode: 'std',
        duration: 10,
        start_image_url: 'start.png',
        camera_control: { type: 'simple', config: { horizontal: 1, pan: undefined } }
      })
    ).toEqual({
      model: 'kling-v3',
      mode: 'std',
      duration: 10,
      start_image_url: 'start.png',
      action: 'image2video',
      camera_control: { type: 'simple', config: { horizontal: 1 } },
      async: true
    });
    expect(
      buildKlingTalkingPhotoRequest({ image_url: 'face.png', audio_url: 'voice.mp3', duration: 10 })
    ).toMatchObject({
      image_url: 'face.png',
      audio_url: 'voice.mp3',
      duration: 10,
      async: true
    });
  });

  it('routes Kling talking-photo quote and payment to its own endpoint', async () => {
    x402.quote.mockResolvedValueOnce({ amountUsdc: '1' });
    x402.post.mockResolvedValueOnce({ data: { task_id: 'talk-1' } });
    const request = buildKlingTalkingPhotoRequest({ image_url: 'face.png', audio_url: 'voice.mp3' });

    await klingOperator.quoteTalkingPhoto(request);
    await klingOperator.talkingPhoto(request, {
      mode: 'x402',
      x402: { wallet: {} as never, confirm: async () => true }
    });

    expect(x402.quote).toHaveBeenCalledWith('/kling/talking-photo', request, expect.any(Object));
    expect(x402.post).toHaveBeenCalledWith('/kling/talking-photo', request, expect.any(Object), expect.any(Object));
  });
});

it('trims Kling video prompts without mutating config', () => {
  const config = { prompt: '  video prompt  ' };
  expect(buildKlingVideoRequest(config).prompt).toBe('video prompt');
  expect(config.prompt).toBe('  video prompt  ');
});
