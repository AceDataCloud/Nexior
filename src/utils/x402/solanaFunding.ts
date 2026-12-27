import { paymentNetworkForRail } from './networks';

const usdcMint = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';

export function canFundSolanaUsdc(provider: string | undefined, requirement?: Record<string, unknown>): boolean {
  if (provider !== 'bitpont' || requirement?.asset !== usdcMint) return false;
  const { network, scheme, extra } = requirement;
  if (network !== 'solana' && network !== paymentNetworkForRail('solana')) return false;
  if (scheme !== undefined && scheme !== 'exact') return false;
  if (extra !== undefined) {
    if (!extra || typeof extra !== 'object' || Array.isArray(extra)) return false;
    if ('decimals' in extra && extra.decimals !== 6) return false;
  }
  const amount = requirement.maxAmountRequired ?? requirement.max_amount_required;
  return typeof amount === 'string' && /^[1-9]\d*$/.test(amount);
}
