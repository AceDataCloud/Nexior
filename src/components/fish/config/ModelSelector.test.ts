// @vitest-environment jsdom
import { shallowMount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import ModelSelector from './ModelSelector.vue';

describe('fish/config/ModelSelector', () => {
  it('displays the public TTS model identifiers in the picker', () => {
    const wrapper = shallowMount(ModelSelector, {
      global: {
        mocks: {
          $t: (key: string) => key,
          $store: { state: { fish: { config: { model: 's2-pro' } } }, commit: vi.fn() }
        },
        stubs: { ElSelect: { template: '<div><slot /></div>' } }
      }
    });
    const options = wrapper.findAllComponents({ name: 'ElOption' });

    expect(options.map((option) => [option.props('label'), option.props('value')])).toEqual([
      ['s2.1-pro', 's2.1-pro'],
      ['s2-pro', 's2-pro'],
      ['s1', 's1']
    ]);
  });
});
