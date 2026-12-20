// @vitest-environment jsdom
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { ElRadioGroup, ElSelect } from 'element-plus';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import InvoiceApplyDialog from './InvoiceApplyDialog.vue';
import { openAuthAccountPage } from '@/utils/authAccount';

const api = vi.hoisted(() => ({ apply: vi.fn(), preview: vi.fn(), getBillingProfiles: vi.fn() }));
vi.mock('@/operators/invoice', () => ({ invoiceOperator: api }));
vi.mock('@/utils/authAccount', () => ({ openAuthAccountPage: vi.fn() }));
vi.mock('@/i18n', () => ({ t: (key: string) => key }));

enableAutoUnmount(afterEach);
beforeEach(() => {
  vi.resetAllMocks();
  api.preview.mockResolvedValue({ data: { amount: '70.15', currency: 'CNY' } });
  api.getBillingProfiles.mockResolvedValue({
    data: [
      { id: 'plain', title: 'Individual' },
      { id: 'company', title: 'Example Company', tax_number: '123456789', is_default: true }
    ]
  });
  api.apply.mockResolvedValue({ data: { id: 'requested' } });
});

function render() {
  const wrapper = mount(InvoiceApplyDialog, {
    props: { modelValue: true, orderId: 'china-order', region: 'china' },
    global: {
      mocks: { $t: (key: string) => key },
      stubs: { ElDialog: { template: '<section><slot /><slot name="footer" /></section>' } }
    }
  });
  const button = (label: string) => wrapper.findAll('button').find((candidate) => candidate.text() === label)!;
  return { wrapper, button, submit: () => button('invoice.button.submit') };
}

it('uses the server preview and resets special VAT when switching to a title without a tax number', async () => {
  const { wrapper, submit } = render();
  await flushPromises();
  expect(wrapper.text()).toContain('70.15 CNY');
  await wrapper.getComponent(ElRadioGroup).setValue('special');
  expect(wrapper.findAllComponents(ElSelect)).toHaveLength(1);
  await wrapper.getComponent(ElSelect).setValue('plain');
  await wrapper.findAllComponents(ElSelect)[1].setValue('information_system_service');
  await submit().trigger('click');
  expect(api.apply).toHaveBeenCalledWith({
    order_ids: ['china-order'],
    billing_profile_id: 'plain',
    region: 'china',
    invoice_type: 'general',
    item_type: 'information_system_service'
  });
  await flushPromises();
  expect(wrapper.emitted('applied')).toEqual([[{ id: 'requested' }]]);
});

it('ignores a stale region preview and submits the current overseas order only once', async () => {
  let settleOldPreview!: (value: unknown) => void;
  api.preview
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          settleOldPreview = resolve;
        })
    )
    .mockResolvedValueOnce({ data: { amount: '14.00', currency: 'USD' } });
  api.apply.mockImplementationOnce(() => new Promise(() => {}));
  const { wrapper, submit } = render();
  expect(submit().element.disabled).toBe(true);
  await wrapper.setProps({ orderId: 'paypal-order', region: 'overseas' });
  await flushPromises();
  expect(api.preview).toHaveBeenLastCalledWith('overseas', ['paypal-order']);
  settleOldPreview({ data: { amount: '999.00', currency: 'CNY' } });
  await flushPromises();
  expect(wrapper.text()).toContain('14.00 USD');
  expect(wrapper.findComponent(ElRadioGroup).exists()).toBe(false);
  await submit().trigger('click');
  await submit().trigger('click');
  expect(api.apply.mock.calls).toEqual([
    [{ order_ids: ['paypal-order'], billing_profile_id: 'company', region: 'overseas' }]
  ]);
});

it('keeps submission disabled after a load error and links an invalid billing title to account settings', async () => {
  api.preview.mockRejectedValueOnce(new Error('timeout'));
  api.getBillingProfiles.mockResolvedValue({
    data: [{ id: 'legacy', title: 'Legacy Company', tax_number: '1'.repeat(21) }]
  });
  const { wrapper, button, submit } = render();
  await flushPromises();
  expect(wrapper.get('[role="alert"]').text()).toContain('invoice.message.loadFailed');
  expect(submit().element.disabled).toBe(true);
  await button('common.button.refresh').trigger('click');
  await flushPromises();
  expect(wrapper.text()).toContain('invoice.message.taxNumberTooLong');
  expect(submit().element.disabled).toBe(true);
  await button('invoice.button.editProfile').trigger('click');
  expect(openAuthAccountPage).toHaveBeenCalledWith('/user/billing?tab=china');
});
