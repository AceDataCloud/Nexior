import { describe, expect, it } from 'vitest';
import { GROKVIDEO_DEFAULT_MODEL, GROKVIDEO_DURATION_OPTIONS, isSelectableGrokVideoModel } from './grokvideo';

describe('Grok video selection', () => {
  it('starts with an explicit per-second model and only supports short clips', () => {
    expect(GROKVIDEO_DEFAULT_MODEL).toBe('grok-imagine-video:reverse');
    expect(isSelectableGrokVideoModel(GROKVIDEO_DEFAULT_MODEL)).toBe(true);
    expect(GROKVIDEO_DURATION_OPTIONS.every((seconds) => seconds >= 1 && seconds <= 15)).toBe(true);
  });

  it('requires a fresh selection for legacy or missing models', () => {
    expect(isSelectableGrokVideoModel('grok-imagine-video-1.5-fast:reverse')).toBe(false);
    expect(isSelectableGrokVideoModel(undefined)).toBe(false);
    expect(isSelectableGrokVideoModel('grok-imagine-video-1.5:official')).toBe(true);
  });
});
