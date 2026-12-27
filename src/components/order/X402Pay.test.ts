// @vitest-environment jsdom
import { enableAutoUnmount, mount } from '@vue/test-utils';
import { afterEach, expect, it, vi } from 'vitest';
import { OrderState } from '@/models/order';
import X402Pay from './X402Pay.vue';

vi.mock('@/operators', () => ({ httpClient: {}, orderOperator: {} }));
vi.mock('@/operators/x402', () => ({}));
vi.mock('@/plugins/telemetry', () => ({}));
vi.mock('@/utils', () => ({ isMobile: () => false }));
vi.mock('@/utils/x402/evmWallet', () => ({ discoverEvmWallets: () => [] }));
vi.mock('@/components/common/SolanaWalletPickerDialog.vue', () => ({ default: { template: '<div />' } }));

enableAutoUnmount(afterEach);
afterEach(() => vi.unstubAllEnvs());

const request = {
  network: 'solana',
  asset: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
  maxAmountRequired: '123456'
};

function checkout(connected = true) {
  const wallet = { connected: { value: connected }, publicKey: { value: { toBase58: () => 'private-payer' } } };
  return mount(X402Pay, {
    props: {
      visible: true,
      modelValue: { id: 'private-order', state: OrderState.PENDING },
      session: { accepts: [request] }
    },
    global: {
      mocks: { $t: (key: string) => key, $wallet: wallet },
      stubs: { ElDialog: { template: '<div><slot /></div>' } }
    }
  });
}

it('keeps funding separate from payment and sends no order or payer data', async () => {
  vi.stubEnv('VITE_SURFACE', 'web');
  vi.stubEnv('VITE_X402_USDC_FUNDING', 'bitpont');
  const dialog = checkout();
  const links = dialog.findAll('details a');
  expect(links.map((link) => link.attributes('href'))).toEqual([
    'https://www.bitpont.com/swap/sol/usdc/#swap-workspace',
    'https://www.bitpont.com/bridge/base/usdc/solana/usdc/#bridgeTicket'
  ]);
  for (const link of links) expect(link.attributes('rel')).toBe('noopener noreferrer');
  await dialog.setData({ signing: true });
  expect(dialog.find('details').exists()).toBe(false);
  await dialog.setData({ signing: false, paying: true });
  expect(dialog.find('details').exists()).toBe(false);
  await dialog.setData({ paying: false, paymentError: { title: 'Review payment' } });
  expect(dialog.find('details').exists()).toBe(false);
});

it('stays hidden without opt-in, a connected wallet or a web deployment', () => {
  vi.stubEnv('VITE_SURFACE', 'web');
  vi.stubEnv('VITE_X402_USDC_FUNDING', '');
  expect(checkout().find('details').exists()).toBe(false);
  vi.stubEnv('VITE_X402_USDC_FUNDING', 'bitpont');
  expect(checkout(false).find('details').exists()).toBe(false);
  vi.stubEnv('VITE_SURFACE', 'ios');
  expect(checkout().find('details').exists()).toBe(false);
});

it('withdraws funding when the order disappears or requirements are refreshing', async () => {
  vi.stubEnv('VITE_SURFACE', 'web');
  vi.stubEnv('VITE_X402_USDC_FUNDING', 'bitpont');
  const dialog = checkout();
  await dialog.setData({ requirementsLoading: true });
  expect(dialog.find('details').exists()).toBe(false);
  await dialog.setData({ requirementsLoading: false });
  expect(dialog.find('details').exists()).toBe(true);
  await dialog.setProps({ modelValue: { id: '', state: OrderState.PENDING } });
  expect(dialog.find('details').exists()).toBe(false);
});

it('hides funding when polling updates the order despite cached requirements', async () => {
  vi.stubEnv('VITE_SURFACE', 'web');
  vi.stubEnv('VITE_X402_USDC_FUNDING', 'bitpont');
  const dialog = checkout();
  await dialog.setData({ selectedNetwork: 'solana', runtimeRequirementsByNetwork: { solana: request } });
  expect(dialog.find('details').exists()).toBe(true);
  for (const state of [
    OrderState.PAID,
    OrderState.FINISHED,
    OrderState.EXPIRED,
    OrderState.REFUNDED,
    OrderState.FAILED
  ]) {
    await dialog.setProps({ modelValue: { id: 'private-order', state }, session: undefined });
    expect(dialog.find('details').exists()).toBe(false);
  }
});

it('ignores a mainnet requirement cached under a different network', async () => {
  vi.stubEnv('VITE_SURFACE', 'web');
  vi.stubEnv('VITE_X402_USDC_FUNDING', 'bitpont');
  const dialog = checkout();
  await dialog.setData({
    selectedNetwork: 'solana:devnet',
    runtimeRequirementsByNetwork: { 'solana:devnet': request }
  });
  expect(dialog.find('details').exists()).toBe(false);
  const mainnet = 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp';
  await dialog.setData({
    selectedNetwork: mainnet,
    runtimeRequirementsByNetwork: { [mainnet.toLowerCase()]: request }
  });
  expect(dialog.find('details').exists()).toBe(true);
});
