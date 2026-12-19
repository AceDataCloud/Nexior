// @vitest-environment jsdom
import { shallowMount } from '@vue/test-utils';
import type { Component } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AliPay from '@/components/order/AliPay.vue';
import PaypalPay from '@/components/order/PaypalPay.vue';
import StripePay from '@/components/order/StripePay.vue';
import WechatPay from '@/components/order/WechatPay.vue';
import { OrderState } from '@/models';

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock('@/operators', () => ({ orderOperator: { refresh } }));
vi.mock('@/utils', () => ({ isAndroid: () => false }));

beforeEach(() => {
  vi.useFakeTimers();
  refresh.mockReset();
});
afterEach(() => {
  vi.useRealTimers();
});

describe.each(Object.entries({ AliPay, PaypalPay, StripePay, WechatPay }))('%s payment checks', (_, dialog) => {
  it.each([OrderState.FINISHED, OrderState.PENDING])('stops checking once %s is finished', async (state) => {
    const finished = { id: 'existing-order', state: OrderState.FINISHED };
    refresh.mockResolvedValue({ data: finished });
    const wrapper = shallowMount(dialog as Component, {
      props: { modelValue: { ...finished, state } },
      global: { mocks: { $t: (key: string) => key } }
    });
    try {
      await vi.advanceTimersByTimeAsync(10_000);
      expect(refresh).toHaveBeenCalledTimes(state === OrderState.FINISHED ? 0 : 1);
      if (state === OrderState.PENDING) expect(wrapper.emitted('update:modelValue')).toEqual([[finished]]);
    } finally {
      wrapper.unmount();
    }
  });
});
