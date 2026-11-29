// @vitest-environment jsdom

import { shallowMount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import ModelSelector from './ModelSelector.vue';
import {
  OPENAIIMAGE_DEFAULT_MODEL,
  OPENAIIMAGE_MODEL_GPT_IMAGE_25_FLARE,
  OPENAIIMAGE_MODEL_GPT_IMAGE_26_FLARE,
  OPENAIIMAGE_MODEL_GPT_IMAGE_25_FLARE_OFFICIAL,
  OPENAIIMAGE_MODEL_GPT_IMAGE_26_FLARE_OFFICIAL,
  OPENAIIMAGE_MODEL_GPT_IMAGE_25_SUNBURST,
  OPENAIIMAGE_MODEL_GPT_IMAGE_26_SUNBURST,
  OPENAIIMAGE_MODEL_GPT_IMAGE_25_SUNBURST_OFFICIAL,
  OPENAIIMAGE_MODEL_GPT_IMAGE_26_SUNBURST_OFFICIAL,
  OPENAIIMAGE_MODELS
} from '@/constants';

function mountSelector(model?: string) {
  const commit = vi.fn();
  const wrapper = shallowMount(ModelSelector, {
    global: {
      mocks: {
        $t: (key: string) => key,
        $store: { state: { openaiimage: { config: { model } } }, commit }
      },
      stubs: { InfoIcon: true },
      renderStubDefaultSlot: true
    }
  });
  return { wrapper, commit };
}

describe('OpenAIImageModelSelector', () => {
  it('uses the exact model IDs as option values and labels', () => {
    const { wrapper } = mountSelector(OPENAIIMAGE_DEFAULT_MODEL);
    const options = wrapper.findAllComponents({ name: 'ElOption' });
    const values = options.map((option) => option.props('value'));
    const labels = options.map((option) => option.props('label'));

    expect(values).toContain(OPENAIIMAGE_MODEL_GPT_IMAGE_25_FLARE);
    expect(values).toContain(OPENAIIMAGE_MODEL_GPT_IMAGE_26_FLARE);
    expect(values).toContain(OPENAIIMAGE_MODEL_GPT_IMAGE_25_FLARE_OFFICIAL);
    expect(values).toContain(OPENAIIMAGE_MODEL_GPT_IMAGE_26_FLARE_OFFICIAL);
    expect(values).toContain(OPENAIIMAGE_MODEL_GPT_IMAGE_25_SUNBURST);
    expect(values).toContain(OPENAIIMAGE_MODEL_GPT_IMAGE_26_SUNBURST);
    expect(values).toContain(OPENAIIMAGE_MODEL_GPT_IMAGE_25_SUNBURST_OFFICIAL);
    expect(values).toContain(OPENAIIMAGE_MODEL_GPT_IMAGE_26_SUNBURST_OFFICIAL);
    expect(values).toEqual(OPENAIIMAGE_MODELS);
    expect(labels).toEqual(values);
    expect(values).not.toContain('gpt-image-2.5');
    expect(values).not.toContain('gpt-image-2.5:official');
    expect(values).not.toContain('gpt-image-2.5:reverse');
  });

  it.each([OPENAIIMAGE_MODEL_GPT_IMAGE_25_SUNBURST, OPENAIIMAGE_MODEL_GPT_IMAGE_26_SUNBURST])(
    'exposes the selected model %s as the truncated label title',
    (model) => {
      const { wrapper } = mountSelector(model);
      expect(wrapper.findComponent({ name: 'ElSelect' }).attributes('title')).toBe(model);
    }
  );

  it('preserves gpt-image-2 as the default', () => {
    const { commit } = mountSelector();

    expect(commit).toHaveBeenCalledWith(
      'openaiimage/setConfig',
      expect.objectContaining({ model: OPENAIIMAGE_DEFAULT_MODEL })
    );
    expect(OPENAIIMAGE_DEFAULT_MODEL).toBe('gpt-image-2');
  });
});
