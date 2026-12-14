// @vitest-environment jsdom

import { flushPromises, shallowMount } from '@vue/test-utils';
import { ElDropdown } from 'element-plus';
import { nextTick, reactive, toRaw } from 'vue';
import { describe, expect, it, vi } from 'vitest';
import ModelSelector from './ModelSelector.vue';
import {
  CHAT_MODEL_GPT_5_6_SOL,
  CHAT_MODEL_GPT_5_6_TERRA,
  CHAT_MODEL_GPT_5_6_SOL_FAST,
  CHAT_MODEL_GPT_5_6_LUNA,
  CHAT_MODEL_GPT_6_3_ASTRA,
  CHAT_MODEL_GPT_6_ASTRA,
  CHAT_MODEL_GPT_6_SOL,
  CHAT_API_ID,
  CHAT_MODEL_GROUP_CHATGPT,
  CHAT_MODEL_GROUP_DEEPSEEK,
  findSavedChatModel,
  CHAT_MODEL_GROUP_GEMINI
} from '@/constants';
import type { IChatModel } from '@/models';
import { loadLocaleMessages } from '@/i18n';
import { getEarlyAccessModels } from '@/operators/apiRequestAccess';

vi.mock('@/operators/apiRequestAccess', () => ({ getEarlyAccessModels: vi.fn() }));

const persistedModel = (model: IChatModel): IChatModel => JSON.parse(JSON.stringify(model));

function mountSelector(
  model: IChatModel | undefined,
  modelGroup = CHAT_MODEL_GROUP_CHATGPT,
  site?: unknown,
  conversationId?: string
) {
  const state = reactive({
    chat: {
      model,
      modelGroup
    }
  });
  const route = reactive({ meta: { modelGroup }, params: { id: conversationId } });
  const dispatch = vi.fn((action: string, payload: unknown) => {
    if (action === 'chat/setModel') state.chat.model = payload as IChatModel;
    if (action === 'chat/setModelGroup') state.chat.modelGroup = payload as typeof modelGroup;
  });
  const wrapper = shallowMount(ModelSelector, {
    global: {
      mocks: {
        $route: route,
        $store: { state, dispatch, getters: { site } },
        $t: (key: string, values?: { tier: number }) => (values ? `${key} ${values.tier}` : key)
      },
      stubs: {
        ElDropdown: { template: '<div><slot /><slot name="dropdown" /></div>' },
        ElDropdownMenu: { template: '<div><slot /></div>' },
        ElDropdownItem: { template: '<div><slot /></div>' },
        ConfirmIcon: true,
        ExpandDownIcon: true
      }
    }
  });
  return { dispatch, route, state, wrapper };
}

describe('ModelSelector', () => {
  it('offers GPT-6.3 Astra and keeps it selected when restoring a conversation', async () => {
    await loadLocaleMessages('en');
    const { state, wrapper } = mountSelector(
      persistedModel(CHAT_MODEL_GPT_6_3_ASTRA),
      CHAT_MODEL_GROUP_CHATGPT,
      undefined,
      'astra-conversation'
    );
    await nextTick();

    expect(wrapper.findAll('.item-name')[0].text()).toBe('GPT-6.3 Astra');
    expect(wrapper.get('.trigger-name').text()).toBe('GPT-6.3 Astra');
    expect(toRaw(state.chat.model)).toBe(CHAT_MODEL_GPT_6_3_ASTRA);
  });

  it('restores a persisted selection to its canonical model object', async () => {
    const { dispatch, state, wrapper } = mountSelector(persistedModel(CHAT_MODEL_GPT_6_SOL));
    await nextTick();

    expect(dispatch).toHaveBeenCalledWith('chat/setModel', CHAT_MODEL_GPT_6_SOL);
    expect(toRaw(state.chat.model)).toBe(CHAT_MODEL_GPT_6_SOL);
    expect(toRaw(state.chat.model)).not.toBe(CHAT_MODEL_GPT_6_ASTRA);
    expect(wrapper.find('.trigger-name').text()).toBe(CHAT_MODEL_GPT_6_SOL.getDisplayName());
  });

  it.each([CHAT_MODEL_GPT_5_6_SOL, CHAT_MODEL_GPT_5_6_TERRA])(
    'restores $name in existing chats and falls back when starting a new chat',
    async (model) => {
      const { route, state, wrapper } = mountSelector(
        persistedModel(model),
        CHAT_MODEL_GROUP_CHATGPT,
        undefined,
        'old'
      );
      await nextTick();
      expect(toRaw(state.chat.model)).toBe(model);
      expect(wrapper.get('.trigger-name').text()).toBe(model.getDisplayName());
      expect(wrapper.findAll('.item-name').map((item) => item.text())).not.toContain(model.getDisplayName());

      route.params.id = undefined;
      await nextTick();
      expect(toRaw(state.chat.model)).toBe(CHAT_MODEL_GPT_6_ASTRA);

      const fresh = mountSelector(persistedModel(model));
      expect(toRaw(fresh.state.chat.model)).toBe(CHAT_MODEL_GPT_6_ASTRA);
    }
  );

  it('refreshes model tier badges on open without changing selection or descriptions', async () => {
    vi.mocked(getEarlyAccessModels)
      .mockResolvedValueOnce({ [CHAT_MODEL_GPT_5_6_SOL_FAST.name]: { minimum_ace_tier: 4 } })
      .mockResolvedValueOnce({ [CHAT_MODEL_GPT_6_SOL.name]: { minimum_ace_tier: 2 } })
      .mockRejectedValueOnce(new Error('Unavailable'));
    const { wrapper } = mountSelector(undefined);
    const dropdown = wrapper.getComponent(ElDropdown);

    expect(wrapper.find('.item-tag--ace-tier').exists()).toBe(false);
    dropdown.vm.$emit('visible-change', true);
    await flushPromises();
    expect(getEarlyAccessModels).toHaveBeenLastCalledWith(CHAT_API_ID);
    const fast = wrapper
      .findAll('.item')
      .find((item) => item.text().includes(CHAT_MODEL_GPT_5_6_SOL_FAST.getDisplayName()));
    const luna = wrapper
      .findAll('.item')
      .find((item) => item.text().includes(CHAT_MODEL_GPT_5_6_LUNA.getDisplayName()));
    expect(fast?.get('.item-name .item-tag--ace-tier').text()).toBe('chat.model.aceTierTag 4');
    expect(fast?.get('.item-desc').text()).toBe(CHAT_MODEL_GPT_5_6_SOL_FAST.getDescription());
    expect(luna?.get('.item-name .item-tag--free').text()).toBe('chat.model.freeTag');

    dropdown.vm.$emit('visible-change', false);
    dropdown.vm.$emit('visible-change', true);
    await flushPromises();
    expect(fast?.find('.item-tag--ace-tier').exists()).toBe(false);
    expect(wrapper.get('.item-tag--ace-tier').text()).toBe('chat.model.aceTierTag 2');

    dropdown.vm.$emit('visible-change', false);
    dropdown.vm.$emit('visible-change', true);
    await flushPromises();
    expect(wrapper.find('.item-tag--ace-tier').exists()).toBe(false);
    expect(wrapper.get('.trigger-name').text()).toBe(CHAT_MODEL_GPT_6_ASTRA.getDisplayName());
  });

  it('displays a retired DeepSeek ID in history and switches to Pro for a new chat', async () => {
    const historical = findSavedChatModel('deepseek-0324')!;
    const { route, state, wrapper } = mountSelector(
      persistedModel(historical),
      CHAT_MODEL_GROUP_DEEPSEEK,
      undefined,
      'old'
    );
    await nextTick();
    expect(state.chat.model?.name).toBe('deepseek-0324');
    expect(wrapper.get('.trigger-name').text()).toBe('deepseek-0324');
    expect(wrapper.findAll('.item-name')).toHaveLength(5);
    expect(wrapper.findAll('.item-name').map((item) => item.text())).not.toContain('deepseek-0324');
    route.params.id = undefined;
    await nextTick();
    expect(state.chat.model?.name).toBe('deepseek-v4-pro');
  });

  it('shows the Site icon for the selected model and dropdown without changing the model ID', async () => {
    const icon = 'https://example.com/my-model.png';
    const { state, wrapper } = mountSelector(CHAT_MODEL_GPT_6_SOL, CHAT_MODEL_GROUP_CHATGPT, {
      features: { chatgpt: { models: { [CHAT_MODEL_GPT_6_SOL.name]: { icon_url: icon } } } }
    });
    await nextTick();
    expect(wrapper.find('.trigger-icon').attributes('src')).toBe(icon);
    expect(wrapper.findAll('.item-icon').some((item) => item.attributes('src') === icon)).toBe(true);
    expect(state.chat.model?.name).toBe(CHAT_MODEL_GPT_6_SOL.name);
  });

  it('hides a Site model from the picker and replaces a stale new-chat selection', async () => {
    const { state, wrapper } = mountSelector(CHAT_MODEL_GPT_6_SOL, CHAT_MODEL_GROUP_CHATGPT, {
      features: { chatgpt: { models: { [CHAT_MODEL_GPT_6_SOL.name]: { visible: false } } } }
    });
    await nextTick();
    expect(wrapper.findAll('.item-name').map((item) => item.text())).not.toContain(
      CHAT_MODEL_GPT_6_SOL.getDisplayName()
    );
    expect(state.chat.model?.name).toBe(CHAT_MODEL_GPT_6_ASTRA.name);
  });

  it('keeps the original model when an existing conversation is restored', async () => {
    const { dispatch, route, wrapper } = mountSelector(
      CHAT_MODEL_GPT_6_ASTRA,
      CHAT_MODEL_GROUP_CHATGPT,
      {
        features: { chatgpt: { models: { [CHAT_MODEL_GPT_6_SOL.name]: { visible: false } } } }
      },
      'conversation-1'
    );
    await nextTick();
    dispatch('chat/setModel', CHAT_MODEL_GPT_6_SOL);
    dispatch.mockClear();
    (wrapper.vm as any).$options.watch.visibleModels.call(wrapper.vm, wrapper.vm.visibleModels);
    expect(dispatch).not.toHaveBeenCalled();

    route.params.id = undefined;
    await nextTick();
    expect(dispatch).toHaveBeenCalledWith('chat/setModel', CHAT_MODEL_GPT_6_ASTRA);
  });

  it('preserves the selected model when the same route group is rebound', async () => {
    const { dispatch, wrapper } = mountSelector(CHAT_MODEL_GPT_6_SOL);
    dispatch.mockClear();

    await (wrapper.vm as any).$options.watch.modelGroup.call(wrapper.vm, { ...CHAT_MODEL_GROUP_CHATGPT });

    expect(dispatch).toHaveBeenCalledWith('chat/setModel', CHAT_MODEL_GPT_6_SOL);
  });

  it.each([
    ['missing', undefined],
    ['unknown', { ...persistedModel(CHAT_MODEL_GPT_5_6_SOL), name: 'removed-model' }],
    ['another group', persistedModel(CHAT_MODEL_GROUP_GEMINI.models[0])]
  ])('falls back to the route default for a %s persisted model', async (_label, model) => {
    const { dispatch, state } = mountSelector(model as IChatModel | undefined);
    await nextTick();

    expect(dispatch).toHaveBeenCalledWith('chat/setModel', CHAT_MODEL_GPT_6_ASTRA);
    expect(toRaw(state.chat.model)).toBe(CHAT_MODEL_GPT_6_ASTRA);
  });
});

it('lets a model selection reach the backend even with a stale denied eligibility snapshot', () => {
  const { wrapper, state, dispatch } = mountSelector(undefined);
  const target = CHAT_MODEL_GROUP_CHATGPT.models[1];
  Object.assign(state.chat, { modelAccess: { [target.name]: { allowed: false, restricted: true } } });
  wrapper.vm.onModelChange(target);
  expect(dispatch).toHaveBeenCalledWith('chat/setModel', target);
  expect(wrapper.emitted('model-changed')).toEqual([[target]]);
  expect(dispatch).not.toHaveBeenCalledWith('chat/refreshModelAccess');
});
