// @vitest-environment jsdom
import { flushPromises, shallowMount } from '@vue/test-utils';
import { ElMessage } from 'element-plus';
import { reactive } from 'vue';
import { expect, it, onTestFinished, vi } from 'vitest';
import AccountSwitcher from './AccountSwitcher.vue';

vi.mock('@/i18n', () => ({ t: (key: string) => key }));

it('keeps the menu open for the next saved account when the first login expires', async () => {
  const expired = { user: { id: 'expired', nickname: 'Old login' }, token: { access: 'expired-token' } };
  const other = { user: { id: 'other', nickname: 'Other login' }, token: { access: 'other-token' } };
  const state = reactive({ user: {}, token: {}, accounts: [expired, other] });
  const dispatch = vi.fn().mockImplementationOnce(async () => {
    state.accounts = [other];
    return 'expired';
  });
  const warning = vi.spyOn(ElMessage, 'warning').mockReturnValue({ close: vi.fn() });
  const wrapper = shallowMount(AccountSwitcher, {
    props: { parentVisible: true },
    global: {
      provide: { store: { state, dispatch } },
      mocks: { $t: (key: string) => key },
      stubs: {
        ElPopover: {
          props: ['visible'],
          template: '<div><slot name="reference" /><slot v-if="visible" /></div>'
        }
      }
    }
  });
  onTestFinished(() => {
    wrapper.unmount();
    warning.mockRestore();
  });

  await wrapper.get('[aria-haspopup="menu"]').trigger('click');
  const accounts = wrapper.findAll('[role="menuitemradio"]');
  expect(accounts.map((button) => button.text())).toEqual(['Old login', 'Other login']);
  await accounts[0].trigger('click');
  await flushPromises();

  expect(dispatch.mock.calls).toEqual([['switchAccount', 'expired']]);
  expect(wrapper.emitted('close')).toBeUndefined();
  expect(warning).toHaveBeenCalledOnce();
  expect(wrapper.findAll('[role="menuitemradio"]')).toHaveLength(1);
  const remaining = wrapper.get('[role="menuitemradio"]');
  expect(remaining.text()).toBe('Other login');
  await remaining.trigger('click');
  await flushPromises();
  expect(dispatch.mock.calls).toEqual([
    ['switchAccount', 'expired'],
    ['switchAccount', 'other']
  ]);
  expect(wrapper.emitted('close')).toHaveLength(1);
});
