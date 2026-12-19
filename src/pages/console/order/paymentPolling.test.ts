// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { defineComponent, reactive } from 'vue';
import type { IOrder } from '@/models/order';
import { OrderState } from '@/models/order';

const { get, pay, refresh } = vi.hoisted(() => ({ get: vi.fn(), pay: vi.fn(), refresh: vi.fn() }));
vi.mock('@/operators/order', () => ({ orderOperator: { get, pay, refresh } }));
vi.mock('@/operators', () => ({ orderOperator: { get, pay, refresh } }));
vi.mock('@/router', () => ({ ROUTE_CONSOLE_ORDER_LIST: 'console-order-list' }));
vi.mock('@/utils', () => ({
  isIOS: () => false,
  isAndroid: () => false,
  supportsAirwallexPaymentIntent: () => false,
  getPaymentSurface: () => 'pc',
  getPriceString: () => ''
}));
vi.mock('@/utils/wechat', () => ({ isInWeChat: () => false, isMobileBrowser: () => false }));
vi.mock('@/plugins/telemetry', () => ({ track: vi.fn() }));
vi.mock('@/utils/airwallexCheckout', () => ({ redirectToAirwallexCheckout: vi.fn() }));
vi.mock('@/components/order/X402Pay.vue', () => ({ default: {} }));
vi.mock('@/components/order/ApplePay.vue', () => ({ default: {} }));
vi.mock('@/components/common/CopyToClipboard.vue', () => ({ default: {} }));
import Detail from './Detail.vue';

const container = defineComponent({ inheritAttrs: false, template: '<section><slot /></section>' });
const base = { id: 'one', user_id: 1, state: OrderState.PENDING, price: 10, pay_way: 'AliPay' };
const cleanup: Array<() => void> = [];
function setup(order: IOrder = base, query: Record<string, string> = {}) {
  get.mockResolvedValue({ data: order });
  const route = reactive({ params: { id: 'one' }, query });
  const wrapper = mount(Detail, {
    global: {
      mocks: {
        $route: route,
        $router: { replace: vi.fn() },
        $store: { getters: { token: { access: 'test' } } },
        $dayjs: { format: () => '' },
        $t: (key: string) => key
      },
      stubs: {
        BackNavigation: true,
        MetaTag: true,
        CopyToClipboard: true,
        QrCode: true,
        SuccessIcon: true,
        CopyIcon: true,
        ElRow: container,
        ElCol: container,
        ElCard: container,
        ElSkeleton: true,
        ElEmpty: true,
        ElAlert: true,
        ElDescriptions: true,
        ElDescriptionsItem: true,
        ElDialog: true,
        ElDivider: true,
        ElButton: container
      }
    }
  });
  const unmount = () => {
    if (wrapper.exists()) wrapper.unmount();
  };
  cleanup.push(unmount);
  return { wrapper, route, unmount };
}
beforeEach(() => {
  vi.useFakeTimers();
  vi.resetAllMocks();
  vi.spyOn(window, 'open').mockImplementation(() => null);
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
});
afterEach(() => {
  cleanup.splice(0).forEach((unmount) => unmount());
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('console payment confirmation', () => {
  it.each(['AliPay', '', 'Stripe', 'PayPal'])(
    'reads a finished %s order once while its real dialog is mounted',
    async (payWay) => {
      const { wrapper } = setup({ ...base, pay_way: payWay, state: OrderState.FINISHED });
      await flushPromises();
      expect(wrapper.vm.order?.state).toBe(OrderState.FINISHED);
      await vi.advanceTimersByTimeAsync(120_000);
      expect(get).toHaveBeenCalledExactlyOnceWith('one');
      expect(refresh).not.toHaveBeenCalled();
      expect(pay).not.toHaveBeenCalled();
    }
  );

  it('keeps an anonymous pay-link projection out of the signed-in console', async () => {
    const { wrapper } = setup(
      { id: 'one', state: OrderState.PENDING, price: 10, pay_way: 'PayPal' },
      { PayerID: 'payer' }
    );
    await flushPromises();
    expect(wrapper.vm.order).toBeUndefined();
    expect(pay).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });

  it('does not open a new purchase after pay already fulfilled a free order', async () => {
    const freeOrder = { ...base, price: 0, pay_way: '' };
    const { wrapper } = setup(freeOrder);
    await flushPromises();
    pay.mockResolvedValue({ data: freeOrder });
    refresh.mockResolvedValue({ data: { ...freeOrder, state: OrderState.FINISHED } });
    wrapper.vm.onPay();
    await flushPromises();
    expect(pay).toHaveBeenCalledTimes(1);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(wrapper.vm.order?.state).toBe(OrderState.FINISHED);
    expect(wrapper.vm.paying).toBe(false);
  });

  it('coalesces overlapping ticks and ignores the result after the dialog closes', async () => {
    const { wrapper } = setup();
    await flushPromises();
    let resolve!: (value: { data: IOrder }) => void;
    refresh.mockReturnValue(
      new Promise((res) => {
        resolve = res;
      })
    );
    wrapper.vm.onRepay();
    await vi.advanceTimersByTimeAsync(0);
    void wrapper.vm.pollPayment();
    expect(refresh).toHaveBeenCalledTimes(1);
    wrapper.vm.stopOrderPolling();
    resolve({ data: { ...base, state: OrderState.FINISHED } });
    await vi.advanceTimersByTimeAsync(120_000);
    expect(wrapper.vm.order?.state).toBe(OrderState.PENDING);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('stops at Refunded and never reopens payment when an older request completes', async () => {
    const { wrapper } = setup();
    await flushPromises();
    refresh.mockResolvedValue({ data: { ...base, state: OrderState.REFUNDED } });
    wrapper.vm.onRepay();
    await vi.advanceTimersByTimeAsync(120_000);
    expect(wrapper.vm.order?.state).toBe(OrderState.REFUNDED);
    expect(wrapper.vm.paying).toBe(false);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('uses the original order for bounded retries and lets the user confirm after the limit', async () => {
    const { wrapper } = setup();
    await flushPromises();
    refresh.mockResolvedValue({ data: base });
    wrapper.vm.onRepay();
    await vi.advanceTimersByTimeAsync(600_000);
    expect(refresh).toHaveBeenCalledTimes(18);
    expect(wrapper.vm.paying).toBe(false);
    refresh.mockResolvedValue({ data: { ...base, state: OrderState.FINISHED } });
    await wrapper.vm.onConfirm();
    expect(wrapper.vm.order?.state).toBe(OrderState.FINISHED);
    expect(pay).not.toHaveBeenCalled();
  });

  it('forwards a matching PayPal return only for this order', async () => {
    const paypal = { ...base, pay_way: 'PayPal', pay_id: 'pmt1' };
    refresh.mockResolvedValue({ data: { ...paypal, state: OrderState.FINISHED } });
    const { wrapper } = setup(paypal, { paymentId: 'pmt1', PayerID: 'payer' });
    await flushPromises();
    expect(refresh).toHaveBeenCalledExactlyOnceWith('one', 'payer');
    expect(wrapper.vm.order?.state).toBe(OrderState.FINISHED);
    expect(pay).not.toHaveBeenCalled();
  });

  it('never applies an old confirmation to a different route', async () => {
    const { wrapper, route } = setup();
    await flushPromises();
    let resolve!: (value: { data: IOrder }) => void;
    refresh.mockReturnValue(
      new Promise((res) => {
        resolve = res;
      })
    );
    void wrapper.vm.onConfirm();
    get.mockResolvedValue({ data: { ...base, id: 'two' } });
    route.params.id = 'two';
    await flushPromises();
    resolve({ data: { ...base, state: OrderState.FINISHED } });
    await flushPromises();
    expect(wrapper.vm.order?.id).toBe('two');
    expect(wrapper.vm.order?.state).toBe(OrderState.PENDING);
  });
});
