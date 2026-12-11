import { describe, expect, it } from 'vitest';
import { getNanobananaResolutions } from '@/constants';
import { buildNanobananaRequest, buildOpenAIImageGenerateRequest } from './imageRequests';

const GPT_IMAGE_25_MODELS = [
  'gpt-image-2.5-flare',
  'gpt-image-2.5-flare:official',
  'gpt-image-2.5-sunburst',
  'gpt-image-2.5-sunburst:official'
];

describe('x402 image request builders', () => {
  it('offers and submits 8K only for Nano Banana 3, including edits and restored selections', () => {
    expect(getNanobananaResolutions('nano-banana-3')).toEqual(['1K', '2K', '4K', '8K']);
    const config = { model: 'nano-banana-3', resolution: '8K', prompt: 'a poster' };
    expect(buildNanobananaRequest(config)).toMatchObject({ resolution: '8K', action: 'generate' });
    expect(buildNanobananaRequest({ ...config, image_urls: ['https://example.com/poster.png'] })).toMatchObject({
      resolution: '8K',
      action: 'edit'
    });
    for (const model of ['nano-banana-2', 'nano-banana-2.1', 'nano-banana-pro']) {
      expect(getNanobananaResolutions(model)).toEqual(['1K', '2K', '4K']);
      expect(buildNanobananaRequest({ ...config, model }).resolution).toBe('1K');
    }
    expect(buildNanobananaRequest({ ...config, model: 'nano-banana-2-lite' }).resolution).toBeUndefined();
  });

  it('sends the selected Banana 3 resolution, background and layer mode on real submissions and quotes', () => {
    const base = { model: 'nano-banana-3', resolution: '4K', image_urls: ['https://example.com/art.png'] };
    expect(buildNanobananaRequest({ ...base, background: 'transparent' })).toMatchObject({
      action: 'edit',
      resolution: '4K',
      background: 'transparent'
    });
    const layered = buildNanobananaRequest({ ...base, layers: true, background: 'transparent', count: 3 });
    expect(layered).toMatchObject({ action: 'edit', resolution: '4K', count: 1, layers: true });
    expect(layered.prompt?.length).toBeGreaterThan(0);
    expect(layered.background).toBeUndefined();
    const previousModel = buildNanobananaRequest({
      ...base,
      model: 'nano-banana-2',
      layers: true,
      background: 'transparent'
    });
    expect(previousModel.layers).toBeUndefined();
    expect(previousModel.background).toBeUndefined();
  });

  it('keeps native GIF controls in generation and quote payloads', () => {
    expect(
      buildOpenAIImageGenerateRequest({
        model: 'gpt-image-2.6-flare:official',
        prompt: ' animate ',
        size: '512x512',
        output_format: 'gif',
        frame_count: 9,
        frame_duration_ms: 200
      })
    ).toMatchObject({
      model: 'gpt-image-2.6-flare:official',
      prompt: 'animate',
      output_format: 'gif',
      frame_count: 9,
      frame_duration_ms: 200,
      async: true
    });
  });
  it('builds the same trimmed Nano Banana payload for quote and generation without mutating config', () => {
    const config = {
      model: 'nano-banana-2',
      prompt: '  banana  ',
      image_urls: [] as string[],
      aspect_ratio: '',
      resolution: ''
    };

    expect(buildNanobananaRequest(config)).toEqual({
      model: 'nano-banana-2',
      prompt: 'banana',
      resolution: '1K',
      action: 'generate',
      async: true
    });

    expect(config.prompt).toBe('  banana  ');

    expect(
      buildNanobananaRequest({
        model: 'nano-banana-pro',
        prompt: '  edit the background  ',
        image_urls: ['https://example.com/a.png']
      })
    ).toEqual({
      model: 'nano-banana-pro',
      prompt: 'edit the background',
      image_urls: ['https://example.com/a.png'],
      resolution: '1K',
      action: 'edit',
      async: true
    });
  });

  it.each(GPT_IMAGE_25_MODELS)('preserves the exact GPT Image 2.5 model in generation requests: %s', (model) => {
    expect(
      buildOpenAIImageGenerateRequest({
        model,
        prompt: '  draw a cat  ',
        size: '2048x1152',
        quality: 'high'
      })
    ).toEqual({
      model,
      prompt: 'draw a cat',
      size: '2048x1152',
      quality: 'high',
      action: 'generate',
      async: true
    });
  });

  it('preserves quality without mutating the source config', () => {
    const config = {
      model: 'gpt-image-2.5-sunburst:official',
      prompt: '  draw a detailed portrait  ',
      quality: 'medium' as const
    };

    expect(buildOpenAIImageGenerateRequest(config)).toEqual({
      model: 'gpt-image-2.5-sunburst:official',
      prompt: 'draw a detailed portrait',
      quality: 'medium',
      action: 'generate',
      async: true
    });
    expect(config.prompt).toBe('  draw a detailed portrait  ');
  });

  it('builds a trimmed GPT Image generation payload without edit images', () => {
    expect(
      buildOpenAIImageGenerateRequest({
        model: 'gpt-image-2',
        prompt: '  draw a cat  ',
        image_urls: ['https://example.com/reference.png'],
        size: ''
      })
    ).toEqual({
      model: 'gpt-image-2',
      prompt: 'draw a cat',
      action: 'generate',
      async: true
    });
  });
});

it('keeps generation complexity and strips stale edit markup', () => {
  const request = buildOpenAIImageGenerateRequest({
    model: 'gpt-image-2.6-flare',
    prompt: 'paint',
    complexity: 'low',
    markup: 'https://example.com/overlay.png'
  });
  expect(request.complexity).toBe('low');
  expect(request.markup).toBeUndefined();
});
