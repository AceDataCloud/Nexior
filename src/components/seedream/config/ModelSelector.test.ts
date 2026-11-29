// @vitest-environment jsdom
import { shallowMount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';

import ModelSelector from './ModelSelector.vue';

const mountSelector = (config: Record<string, unknown>) => {
  const commit = vi.fn();
  const wrapper = shallowMount(ModelSelector, {
    global: {
      renderStubDefaultSlot: true,
      mocks: {
        $t: (key: string) => key,
        $store: {
          state: { seedream: { config } },
          commit
        }
      }
    }
  });
  return { commit, wrapper };
};

describe('seedream/ModelSelector', () => {
  it('displays the public model names and keeps the selected model values', () => {
    const { wrapper } = mountSelector({ model: 'doubao-seedream-5-0-lite-260128', size: '2K' });
    const options = wrapper.findAllComponents({ name: 'ElOption' });

    expect(options.map((option) => [option.props('label'), option.props('value')])).toEqual([
      ['doubao-seedream-5.5', 'doubao-seedream-5-5-261028'],
      ['doubao-seedream-5.0-flash', 'doubao-seedream-5-0-flash-260915'],
      ['doubao-seedream-5.0-pro', 'doubao-seedream-5-0-pro-260628'],
      ['doubao-seedream-5.0-lite', 'doubao-seedream-5-0-lite-260128'],
      ['doubao-seedream-4.5', 'doubao-seedream-4-5-251128'],
      ['doubao-seedream-4.0', 'doubao-seedream-4-0-250828']
    ]);
    expect(wrapper.findComponent({ name: 'ElSelect' }).attributes('title')).toBe('doubao-seedream-5.0-lite');
  });

  it('does not offer unavailable 3.0 models', () => {
    const { wrapper } = mountSelector({ model: 'doubao-seedream-5-0-lite-260128', size: '2K' });
    const options = (wrapper.vm as unknown as { options: Array<{ value: string }> }).options;

    expect(options.map((option) => option.value)).not.toContain('doubao-seedream-3-0-t2i-250415');
    expect(options.map((option) => option.value)).not.toContain('doubao-seededit-3-0-i2i-250628');
  });

  it('does not expose the 5.0 compatibility alias', () => {
    const { wrapper } = mountSelector({ model: 'doubao-seedream-5-0-lite-260128', size: '2K' });
    const options = (wrapper.vm as unknown as { options: Array<{ value: string }> }).options;

    expect(options.map((option) => option.value)).not.toContain('doubao-seedream-5-0-260128');
    expect(options.map((option) => option.value)).toContain('doubao-seedream-5-0-lite-260128');
  });

  it('migrates a persisted 5.0 alias without clearing compatible settings', () => {
    const { commit } = mountSelector({ model: 'doubao-seedream-5-0-260128', size: '2K', stream: true });

    expect(commit).toHaveBeenCalledWith('seedream/setConfig', {
      model: 'doubao-seedream-5-0-lite-260128',
      size: '2K',
      stream: true
    });
  });

  it('migrates a persisted unavailable model to the supported default', () => {
    const { commit } = mountSelector({
      model: 'doubao-seedream-3-0-t2i-250415',
      size: '1K',
      seed: 42,
      guidance_scale: 2.5
    });

    expect(commit).toHaveBeenCalledWith(
      'seedream/setConfig',
      expect.objectContaining({ model: 'doubao-seedream-5-0-lite-260128' })
    );
    const migrated = commit.mock.calls[0][1];
    expect(migrated).not.toHaveProperty('size');
    expect(migrated).not.toHaveProperty('seed');
    expect(migrated).not.toHaveProperty('guidance_scale');
  });
});
