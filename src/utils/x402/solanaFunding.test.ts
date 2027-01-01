import { describe, expect, it } from 'vitest';
import { canFundSolanaUsdc } from './solanaFunding';

const requirement = {
  network: 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp',
  asset: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
  payTo: '2'.repeat(44),
  scheme: 'exact',
  extra: { decimals: 6 },
  maxAmountRequired: '2500000'
};

describe('Solana checkout funding', () => {
  it('requires an explicit provider and a payable native USDC requirement', () => {
    expect(canFundSolanaUsdc(undefined, requirement)).toBe(false);
    expect(canFundSolanaUsdc('other', requirement)).toBe(false);
    expect(canFundSolanaUsdc('bitpont')).toBe(false);
    expect(canFundSolanaUsdc('bitpont', requirement)).toBe(true);
    const legacy = { network: 'solana', asset: requirement.asset, pay_to: requirement.payTo };
    expect(canFundSolanaUsdc('bitpont', { ...legacy, max_amount_required: '1' })).toBe(true);
    expect(canFundSolanaUsdc('bitpont', { ...legacy, amount: '1' })).toBe(false);
  });

  it.each([
    { payTo: undefined },
    { payTo: null },
    { payTo: '' },
    { payTo: 123 },
    { payTo: '0'.repeat(44) },
    { payTo: '2'.repeat(32) },
    { payTo: 'z'.repeat(44) },
    { payTo: '1'.repeat(32) },
    { payTo: requirement.asset },
    { pay_to: '3'.repeat(44) }
  ])('does not offer funding for an unusable or conflicting recipient %p', (change) => {
    expect(canFundSolanaUsdc('bitpont', { ...requirement, ...change })).toBe(false);
  });

  it('accepts a 32-byte recipient with leading zeroes and identical aliases', () => {
    const recipient = '1'.repeat(31) + '2';
    expect(canFundSolanaUsdc('bitpont', { ...requirement, payTo: recipient, pay_to: recipient })).toBe(true);
  });

  it('requires an unambiguous amount that fits the transfer instruction', () => {
    const max = '18446744073709551615';
    expect(canFundSolanaUsdc('bitpont', { ...requirement, maxAmountRequired: max })).toBe(true);
    for (const amount of ['18446744073709551616', '1'.repeat(100)]) {
      expect(canFundSolanaUsdc('bitpont', { ...requirement, maxAmountRequired: amount })).toBe(false);
    }
    const aliases = { ...requirement, max_amount_required: requirement.maxAmountRequired };
    expect(canFundSolanaUsdc('bitpont', aliases)).toBe(true);
    expect(canFundSolanaUsdc('bitpont', { ...aliases, max_amount_required: '1' })).toBe(false);
  });

  it('rejects lookalike tokens, test networks and malformed challenges', () => {
    for (const change of [
      { network: 'solana:devnet' },
      { network: 'solana:mainnet-fake' },
      { network: 'base' },
      { asset: 'USDC' },
      { asset: requirement.asset.toLowerCase() },
      { scheme: 'other' },
      { extra: { decimals: 9 } },
      { extra: null },
      { maxAmountRequired: '0' },
      { maxAmountRequired: '0.5' },
      { maxAmountRequired: undefined }
    ]) {
      expect(canFundSolanaUsdc('bitpont', { ...requirement, ...change })).toBe(false);
    }
  });
});
