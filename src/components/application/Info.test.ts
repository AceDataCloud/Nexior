// @vitest-environment jsdom
import { mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import ApplicationInfo from './Info.vue';

vi.mock('@/utils', () => ({ canPurchaseApplication: () => true, isIOS: () => false }));
vi.mock('copy-to-clipboard', () => ({ default: vi.fn() }));

const application = { id: 'general', remaining_amount: 100 };
const mountCard = () =>
  mount(ApplicationInfo, {
    props: { application, groupName: 'balances', showId: true },
    global: {
      mocks: { $t: (key: string) => key, $store: { getters: { site: {} } } },
      stubs: { ElTooltip: { template: '<slot />' } }
    }
  });

describe('balance selection', () => {
  it('emits a single selection from the radio and reflects the selected application', async () => {
    const card = mountCard();
    const radio = card.get<HTMLInputElement>('input[type="radio"]');
    expect(radio.element.name).toBe('balances');
    expect(radio.element.checked).toBe(false);
    await radio.setValue(true);
    expect(card.emitted('select')).toEqual([[application]]);
    await card.setProps({ selected: true });
    expect(card.classes()).toContain('active');
    await card.setProps({ selected: false });
    expect(radio.element.checked).toBe(false);
    expect(card.classes()).not.toContain('active');
  });

  it('allows whole-card selection but keeps usage, top-up and copy independent', async () => {
    const card = mountCard();
    for (const button of card.findAll('button')) await button.trigger('click');
    expect(card.emitted('usage')).toEqual([[application]]);
    expect(card.emitted('buy')).toEqual([[application]]);
    expect(card.emitted('select')).toBeUndefined();
    await card.get('.value').trigger('click');
    expect(card.emitted('select')).toEqual([[application]]);
  });
});
