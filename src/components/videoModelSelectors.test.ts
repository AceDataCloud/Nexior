// @vitest-environment jsdom
import { shallowMount } from '@vue/test-utils';
import { ElOption, ElSelect } from 'element-plus';
import { describe, expect, it, vi } from 'vitest';
import type { Component } from 'vue';

import GrokVideoModelSelector from './grokvideo/config/ModelSelector.vue';
import HailuoModelSelector from './hailuo/config/ModelSelector.vue';
import KlingModelSelector from './kling/config/ModelSelector.vue';
import KlingMotionModelSelector from './kling/motion/MotionModelSelector.vue';
import KlingTalkingPhotoModelSelector from './kling/talking-photo/ModelSelector.vue';
import SeedanceModelSelector from './seedance/config/ModelSelector.vue';
import VeoModelSelector from './veo/config/ModelSelector.vue';
import WanModelSelector from './wan/config/ModelSelector.vue';

function mountSelector(selector: Component, state: Record<string, unknown>) {
  const wrapper = shallowMount(selector, {
    global: {
      renderStubDefaultSlot: true,
      mocks: {
        $t: (key: string) => `translated ${key}`,
        $store: { state, commit: vi.fn() }
      }
    }
  });
  const select = wrapper.findComponent(ElSelect);
  const options = wrapper.findAllComponents(ElOption).map((option) => ({
    label: option.props('label'),
    value: option.props('value')
  }));
  const result = { options, disabled: select.props('disabled'), selected: select.props('modelValue') };
  wrapper.unmount();
  return result;
}

describe('Studio video model selectors', () => {
  it.each([
    ['Grok Video', GrokVideoModelSelector, { grokvideo: { config: { model: 'grok-imagine-video:official' } } }],
    ['Hailuo', HailuoModelSelector, { hailuo: { config: { model: 'minimax-i2v-director' } } }],
    ['Kling', KlingModelSelector, { kling: { config: { model: 'kling-v3' } } }],
    ['Kling Motion', KlingMotionModelSelector, { kling: { motionConfig: { model_name: 'kling-v2-6' } } }],
    ['Kling Talking Photo', KlingTalkingPhotoModelSelector, { kling: { talkingPhotoConfig: { model: 'kling-v2-6' } } }],
    ['Veo', VeoModelSelector, { veo: { config: { model: 'veo31-fast' } } }],
    ['Wan', WanModelSelector, { wan: { config: { model: 'wan3.0-video' } } }]
  ] as const)('shows public IDs in the %s model choices', (_name, selector, state) => {
    const { options, selected } = mountSelector(selector, state);

    expect(options).toContainEqual({ label: selected, value: selected });
    expect(options.map(({ label }) => label)).toEqual(options.map(({ value }) => value));
  });

  it('offers both public Lite and legacy Ingredients IDs for reference generation', () => {
    const model = 'veo31-fast-ingredients';
    const { disabled, options, selected } = mountSelector(VeoModelSelector, {
      veo: { config: { action: 'ingredients2video', model } }
    });

    expect(disabled).toBe(false);
    expect(selected).toBe(model);
    expect(options).toEqual([
      { label: 'veo31-lite', value: 'veo31-lite' },
      { label: model, value: model }
    ]);
  });

  it('displays the language-independent Seedance names with their versioned values', () => {
    const { options } = mountSelector(SeedanceModelSelector, {
      seedance: { config: { model: 'doubao-seedance-2-0-fast-260128' } }
    });

    expect(options).toEqual(
      expect.arrayContaining([
        { label: 'doubao-seedance-2.5', value: 'doubao-seedance-2-5-260628' },
        { label: 'doubao-seedance-2.0', value: 'doubao-seedance-2-0-260128' },
        { label: 'doubao-seedance-2.0-fast', value: 'doubao-seedance-2-0-fast-260128' }
      ])
    );
  });
});
