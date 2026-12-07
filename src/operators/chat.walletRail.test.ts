vi.mock('@/utils/featureFlag', () => ({
  isFeatureEnabled: () => true,
  getStickyFeatureOverrides: () => '',
  setFeatureConfigReader: () => {}
}));
import { afterEach, expect, it, vi } from 'vitest';
import { configureRequestAuth } from '@/utils/requestAuth';
import { BASE_URL_API, BASE_URL_X402 } from '@/constants';
import { setActiveWalletRail } from '@/utils/x402/evmWallet';

const payment = vi.hoisted(() => ({
  active: vi.fn(() => true),
  refresh: vi.fn(),
  switchMode: vi.fn()
}));
vi.mock('@/utils/x402/scenarioPayment', () => ({
  scenarioPaymentState: () => ({ mode: 'wallet' }),
  setPreferredPaymentMode: payment.switchMode
}));
vi.mock('@/utils/x402/continuousPayment', () => ({
  continuousPaymentActive: payment.active,
  continuousPaymentHeaders: () => ({ 'X-X402-Authorization': 'solana-recurring-delegation-v1' }),
  refreshContinuousPaymentAuthorization: payment.refresh,
  selectContinuousPayment: vi.fn()
}));

import { chatOperator } from './chat';

afterEach(() => {
  setActiveWalletRail('base');
  vi.clearAllMocks();
  payment.active.mockReturnValue(true);
  vi.unstubAllGlobals();
});

it('does not charge an existing Solana authorization when an EVM rail is selected for chat', async () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  setActiveWalletRail('arbitrum');
  await expect(
    chatOperator.chatConversation({ model: 'test', message: 'hello' } as never, { token: 'test', stream: vi.fn() })
  ).rejects.toMatchObject({ code: 'payment_authorization_required' });
  expect(fetch).not.toHaveBeenCalled();
});

const request = { model: 'test', question: 'describe it', references: ['https://example.org/image.png'] } as never;
const answer = () => new Response('data: {"delta_answer":"ok"}\ndata: [DONE]\n');

it('offers credits before sending the original message on an unsupported wallet network', async () => {
  const fetch = vi.fn().mockResolvedValue(answer());
  vi.stubGlobal('fetch', fetch);
  const confirmSwitchToCredits = vi.fn(async () => {
    expect(fetch).not.toHaveBeenCalled();
    return true;
  });
  await expect(
    chatOperator.chatConversation(request, { token: 'service', confirmSwitchToCredits })
  ).resolves.toMatchObject({ answer: 'ok' });
  expect(confirmSwitchToCredits).toHaveBeenCalledOnce();
  expect(payment.switchMode).toHaveBeenCalledWith('credits');
  expect(fetch).toHaveBeenCalledOnce();
  expect(fetch.mock.calls[0]).toMatchObject([
    `${BASE_URL_API}/aichat2/conversations`,
    { body: JSON.stringify(request), headers: { authorization: 'Bearer service' } }
  ]);
  expect(fetch.mock.calls[0][1].headers).not.toHaveProperty('X-X402-Authorization');
});

it('keeps the wallet preference when authorization is missing and the user cancels', async () => {
  setActiveWalletRail('solana');
  configureRequestAuth({ getAccountToken: () => 'account', isAuthenticated: () => true, triggerLogin: vi.fn() });
  payment.active.mockReturnValue(false);
  payment.refresh.mockResolvedValue(undefined);
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  const confirmSwitchToCredits = vi.fn(async () => false);
  await expect(
    chatOperator.chatConversation(request, { token: 'service', confirmSwitchToCredits })
  ).rejects.toMatchObject({ code: 'payment_authorization_required' });
  expect(payment.refresh).toHaveBeenCalledWith('account');
  expect(confirmSwitchToCredits).toHaveBeenCalledOnce();
  expect(fetch).not.toHaveBeenCalled();
  expect(payment.switchMode).not.toHaveBeenCalled();
});

it('retains the x402 stream for an authorized Solana wallet', async () => {
  setActiveWalletRail('solana');
  const fetch = vi.fn().mockResolvedValue(answer());
  vi.stubGlobal('fetch', fetch);
  const confirmSwitchToCredits = vi.fn();
  await chatOperator.chatConversation(request, { token: 'service', confirmSwitchToCredits });
  expect(fetch.mock.calls[0]).toMatchObject([
    `${BASE_URL_X402}/aichat2/conversations`,
    { headers: { 'X-X402-Authorization': 'solana-recurring-delegation-v1' } }
  ]);
  expect(confirmSwitchToCredits).not.toHaveBeenCalled();
});

it('offers one credit send after the gateway explicitly rejects wallet authorization', async () => {
  setActiveWalletRail('solana');
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ error: { code: 'payment_authorization_required' } }, { status: 402 }))
    .mockResolvedValueOnce(answer());
  vi.stubGlobal('fetch', fetch);
  const confirmSwitchToCredits = vi.fn(async () => true);
  await chatOperator.chatConversation(request, { token: 'service', confirmSwitchToCredits });
  expect(confirmSwitchToCredits).toHaveBeenCalledOnce();
  expect(fetch.mock.calls.map(([url]) => url)).toEqual([
    `${BASE_URL_X402}/aichat2/conversations`,
    `${BASE_URL_API}/aichat2/conversations`
  ]);
});

it('does not resend after a stream starts, even if a stream event reports a payment error', async () => {
  setActiveWalletRail('solana');
  const fetch = vi
    .fn()
    .mockResolvedValue(new Response('data: {"type":"error","status":402,"code":"payment_authorization_required"}\n'));
  vi.stubGlobal('fetch', fetch);
  const confirmSwitchToCredits = vi.fn();
  await expect(
    chatOperator.chatConversation(request, { token: 'service', confirmSwitchToCredits })
  ).rejects.toMatchObject({ status: 402 });
  expect(confirmSwitchToCredits).not.toHaveBeenCalled();
  expect(fetch).toHaveBeenCalledOnce();
});

it('does not change payment or send if the turn is stopped during confirmation', async () => {
  const controller = new AbortController();
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  const confirmSwitchToCredits = async () => {
    controller.abort();
    return true;
  };
  await expect(
    chatOperator.chatConversation(request, { token: 'service', signal: controller.signal, confirmSwitchToCredits })
  ).rejects.toMatchObject({ name: 'AbortError' });
  expect(fetch).not.toHaveBeenCalled();
  expect(payment.switchMode).not.toHaveBeenCalled();
});
