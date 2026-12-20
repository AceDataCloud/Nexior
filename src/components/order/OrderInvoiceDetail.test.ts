// @vitest-environment jsdom
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { type IOrder, OrderState } from '@/models/order';
import OrderInvoiceDetail from './OrderInvoiceDetail.vue';
import InvoiceApplyDialog from './InvoiceApplyDialog.vue';
import InvoiceStatus from './InvoiceStatus.vue';

const api = vi.hoisted(() => ({ forOrder: vi.fn(), cancel: vi.fn(), get: vi.fn(), confirm: vi.fn() }));
vi.mock('@/operators/invoice', () => ({ invoiceOperator: api }));
vi.mock('@/operators/order', () => ({ orderOperator: { get: api.get } }));
vi.mock('@/i18n', () => ({ t: (key: string) => key }));
vi.mock('@/utils/authAccount', () => ({ openAuthAccountPage: vi.fn() }));
vi.mock('element-plus', async (importOriginal) => ({
  ...(await importOriginal<typeof import('element-plus')>()),
  ElMessageBox: { confirm: api.confirm }
}));

enableAutoUnmount(afterEach);
beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const missing = { isAxiosError: true, response: { status: 404 } };
const render = (order: Partial<IOrder> = {}) =>
  mount(OrderInvoiceDetail, {
    props: { order: { id: 'order-1', state: OrderState.FINISHED, pay_way: 'PayPal', price: 10, ...order } },
    global: {
      mocks: { $t: (key: string) => key },
      stubs: { InvoiceApplyDialog: true, InvoiceStatus: true }
    }
  });

it('allows applications only after a successful lookup or a confirmed missing invoice', async () => {
  api.forOrder.mockRejectedValueOnce({ isAxiosError: true, response: { status: 403 } }).mockRejectedValueOnce(missing);
  const wrapper = render();
  expect(wrapper.text()).toContain('common.status.loading');
  await flushPromises();
  expect(wrapper.text()).toContain('invoice.message.loadFailed');
  expect(wrapper.text()).not.toContain('invoice.button.apply');
  await wrapper.get('button').trigger('click');
  await flushPromises();
  await wrapper.get('button').trigger('click');
  expect(wrapper.getComponent(InvoiceApplyDialog).props()).toMatchObject({
    orderId: 'order-1',
    region: 'overseas',
    modelValue: true
  });
});

it('shows issued invoices as soon as the owner endpoint returns them, even with pending automation', async () => {
  const issued = { id: 'invoice-2', source: 'stripe_billing', status: 'Issued', region: 'overseas' };
  const automation = { automatic: true, state: 'pending' };
  api.forOrder.mockRejectedValueOnce(missing).mockResolvedValueOnce({ data: issued });
  api.get.mockResolvedValue({ data: { invoice_automation: automation } });
  const wrapper = render({ pay_way: 'Stripe', invoice_automation: automation });
  await flushPromises();
  expect(wrapper.text()).toContain('invoice.automation.state.processing');
  await vi.advanceTimersByTimeAsync(5000);
  expect(api.get).toHaveBeenCalledWith('order-1');
  expect(wrapper.getComponent(InvoiceStatus).props('invoice')).toEqual(issued);
  expect(wrapper.text()).not.toContain('invoice.automation.state.processing');
  await vi.advanceTimersByTimeAsync(15000);
  expect(api.forOrder).toHaveBeenCalledTimes(2);
});

it('allows reapplication on the latest failed invoice and displays the reason returned to the customer', async () => {
  api.forOrder.mockResolvedValue({
    data: { id: 'invoice-3', status: 'Failed', source: 'china_auto', failure_reason: 'Check the billing title' }
  });
  const wrapper = render({ pay_way: 'AliPay' });
  await flushPromises();
  expect(wrapper.text()).toContain('Check the billing title');
  expect(wrapper.get('button').text()).toBe('invoice.button.reapply');
  await wrapper.get('button').trigger('click');
  expect(wrapper.getComponent(InvoiceApplyDialog).props('region')).toBe('china');
});

it('cancels the confirmed open request and refreshes the same order', async () => {
  api.confirm.mockResolvedValue('confirm');
  api.forOrder
    .mockResolvedValueOnce({ data: { id: 'invoice-4', status: 'Pending', source: 'manual' } })
    .mockRejectedValueOnce(missing);
  api.cancel.mockResolvedValue({ data: { status: 'Cancelled' } });
  const wrapper = render();
  await flushPromises();
  await wrapper.get('button').trigger('click');
  await flushPromises();
  expect(api.cancel).toHaveBeenCalledWith('invoice-4');
  expect(api.forOrder.mock.calls).toEqual([['order-1'], ['order-1']]);
  expect(wrapper.get('button').text()).toBe('invoice.button.apply');
});

it('bounds status polling and lets the customer explicitly refresh after the window ends', async () => {
  api.forOrder.mockRejectedValue(missing);
  api.get.mockResolvedValue({ data: { invoice_automation: { automatic: true, state: 'retry_pending' } } });
  const wrapper = render({ pay_way: 'Airwallex', invoice_automation: { automatic: true, state: 'processing' } });
  await flushPromises();
  await vi.advanceTimersByTimeAsync(200_000);
  expect(api.forOrder).toHaveBeenCalledTimes(19);
  expect(wrapper.text()).toContain('invoice.automation.state.retry_pending');
  expect(wrapper.get('button').text()).toBe('common.button.refresh');
  await wrapper.get('button').trigger('click');
  await flushPromises();
  expect(api.forOrder).toHaveBeenCalledTimes(20);
  wrapper.unmount();
  await vi.advanceTimersByTimeAsync(10_000);
  expect(api.forOrder).toHaveBeenCalledTimes(20);
});
