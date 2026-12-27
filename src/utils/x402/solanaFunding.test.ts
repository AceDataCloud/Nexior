import { describe, expect, it } from 'vitest';
import { canFundSolanaUsdc } from './solanaFunding';

const requirement = {
  network: 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp',
  asset: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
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
    const legacy = { network: 'solana', asset: requirement.asset };
    expect(canFundSolanaUsdc('bitpont', { ...legacy, max_amount_required: '1' })).toBe(true);
    expect(canFundSolanaUsdc('bitpont', { ...legacy, amount: '1' })).toBe(false);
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
