// @vitest-environment jsdom
import { mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import TypeSelector from './TypeSelector.vue';

const mountSelector = (model = '') => {
  const commit = vi.fn();
  const wrapper = mount(TypeSelector, {
    global: {
      mocks: {
        $t: (key: string) => key,
        $store: {
          state: { suno: { config: { model } } },
          commit
        }
      },
      stubs: {
        ElSelect: { name: 'ElSelect', props: ['modelValue'], template: '<div><slot /></div>' },
        ElOption: true,
        ElSwitch: true
      }
    }
  });
  return { wrapper, commit };
};

describe('suno/config/TypeSelector', () => {
  it('offers the active V6 and V6.1 models', () => {
    const { wrapper } = mountSelector('chirp-v6');
    const options = (wrapper.vm as unknown as { options: Array<{ value: string }> }).options;

    expect(options.map((option) => option.value)).toEqual([
      'chirp-v6',
      'chirp-v6.1',
      'chirp-v6.1-wild',
      'chirp-v6-wild',
      'chirp-v6-mini'
    ]);
  });

  it('displays the public model identifiers in the picker', () => {
    const { wrapper } = mountSelector('chirp-v6');
    const options = wrapper.findAllComponents({ name: 'ElOption' });

    expect(options).toHaveLength(5);
    expect(options.map((option) => option.props('label'))).toEqual(options.map((option) => option.props('value')));
  });

  it('uses v6 for a new configuration without an explicit model', () => {
    const { commit } = mountSelector();

    expect(commit).toHaveBeenCalledWith('suno/setConfig', expect.objectContaining({ model: 'chirp-v6' }));
  });

  it('keeps the existing model ID on a historical draft', () => {
    const { wrapper, commit } = mountSelector('chirp-v3-5');

    expect(wrapper.findComponent({ name: 'ElSelect' }).props('modelValue')).toBe('chirp-v3-5');
    expect(commit).not.toHaveBeenCalled();
  });
});
