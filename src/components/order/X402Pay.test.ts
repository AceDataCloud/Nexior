// @vitest-environment jsdom
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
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
  payTo: '2'.repeat(44),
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
    'https://www.bitpont.com/bridge/base/usdc/solana/usdc/#bridgeTicket',
    'https://www.bitpont.com/bridge/arbitrum/usdc/solana/usdc/#bridgeTicket',
    'https://www.bitpont.com/bridge/evm-56/usdc/solana/usdc/#bridgeTicket'
  ]);
  for (const link of links) expect(link.attributes('rel')).toBe('noopener noreferrer');
  await dialog.setData({ signing: true });
  expect(dialog.find('details').exists()).toBe(false);
  await dialog.setData({ signing: false, paying: true });
  expect(dialog.find('details').exists()).toBe(false);
  await dialog.setData({ paying: false, paymentError: { title: 'Review payment' } });
  expect(dialog.find('details').exists()).toBe(false);
});

it('withdraws the funding links when the session loses a usable recipient', async () => {
  vi.stubEnv('VITE_SURFACE', 'web');
  vi.stubEnv('VITE_X402_USDC_FUNDING', 'bitpont');
  const dialog = checkout();
  expect(dialog.findAll('details a')).toHaveLength(4);
  await dialog.setProps({ session: { accepts: [{ ...request, payTo: undefined }] } });
  expect(dialog.find('details').exists()).toBe(false);
  await dialog.setProps({ session: { accepts: [{ ...request, pay_to: '3'.repeat(44) }] } });
  expect(dialog.find('details').exists()).toBe(false);
  await dialog.setProps({ session: { accepts: [{ ...request, payTo: undefined, pay_to: request.payTo }] } });
  expect(dialog.findAll('details a')).toHaveLength(4);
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

it.each(['before', 'after'])('hides previous funding when orders change %s a lookup resolves', async (when) => {
  vi.stubEnv('VITE_SURFACE', 'web');
  vi.stubEnv('VITE_X402_USDC_FUNDING', 'bitpont');
  const dialog = checkout();
  let finish!: (value: typeof request) => void;
  const lookup = new Promise<typeof request>((resolve) => {
    finish = resolve;
  });
  const fetch = vi.spyOn(dialog.vm, 'getFreshRequirements').mockReturnValue(lookup);
  await dialog.setProps({ session: undefined });
  await dialog.setData({ selectedNetwork: 'solana' });
  expect(fetch).toHaveBeenCalledOnce();
  const changeOrder = () => dialog.setProps({ modelValue: { id: 'next-order', state: OrderState.PENDING } });
  if (when === 'before') await changeOrder();
  finish(request);
  await flushPromises();
  if (when === 'after') {
    expect(dialog.find('details').exists()).toBe(true);
    await changeOrder();
  }
  expect(dialog.find('details').exists()).toBe(false);
});

it('hides funding when polling updates the order despite cached requirements', async () => {
  vi.stubEnv('VITE_SURFACE', 'web');
  vi.stubEnv('VITE_X402_USDC_FUNDING', 'bitpont');
  const dialog = checkout();
  await dialog.setData({
    selectedNetwork: 'solana',
    runtimeRequirementsByNetwork: { solana: request },
    fundingOrderByNetwork: { solana: 'private-order' }
  });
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
    runtimeRequirementsByNetwork: { 'solana:devnet': request },
    fundingOrderByNetwork: { 'solana:devnet': 'private-order' }
  });
  expect(dialog.find('details').exists()).toBe(false);
  const mainnet = 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp';
  await dialog.setData({
    selectedNetwork: mainnet,
    runtimeRequirementsByNetwork: { [mainnet.toLowerCase()]: request },
    fundingOrderByNetwork: { [mainnet.toLowerCase()]: 'private-order' }
  });
  expect(dialog.find('details').exists()).toBe(true);
});
