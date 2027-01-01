import { describe, expect, it } from 'vitest';
import { reportSnapshot } from './reportSnapshot';

describe('report evidence', () => {
  it('keeps signed media URLs intact and excludes unrelated request data', () => {
    const signed = `https://example.org/video?signature=${'a'.repeat(1500)}`;
    expect(
      reportSnapshot({ video_url: signed, audio_url: 'https://example.org/song', request: { secret: true } })
    ).toEqual({
      video_urls: [signed],
      audio_urls: ['https://example.org/song']
    });
  });
  it('bounds input and output separately and drops private request fields', () => {
    const images = Array.from({ length: 4 }, (_, i) => `https://example.org/${i}`);
    expect(
      reportSnapshot({
        input_image_urls: ['blob:foo', 'https://user:pass@example.org', ...images],
        image_urls: images,
        callback_url: 'private'
      })
    ).toEqual({ input_image_urls: images, image_urls: images });
    expect(reportSnapshot({ input_image_url: images[0], answer: 'description' })).toEqual({
      input_image_urls: [images[0]],
      answer: 'description'
    });
  });
  it('bounds layers and drops unusable links without dropping text', () => {
    const images = Array.from({ length: 6 }, (_, i) => `https://example.org/${i}`);
    const snapshot = reportSnapshot({
      answer: 'a'.repeat(1200),
      image_urls: [null, 'blob:local', 'data:,', 'http://example.org', images[0], ...images]
    });
    expect(snapshot?.image_urls).toEqual(images.slice(0, 4));
    expect(snapshot?.answer).toBe(`${'a'.repeat(1000)}…`);
    expect(reportSnapshot({ text: 'speech', audio_url: `https://example.org/${'b'.repeat(2050)}` })).toEqual({
      text: 'speech'
    });
  });
});
