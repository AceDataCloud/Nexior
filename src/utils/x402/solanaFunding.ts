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
  const { maxAmountRequired, max_amount_required: legacy } = requirement;
  if (maxAmountRequired !== undefined && legacy !== undefined && maxAmountRequired !== legacy) return false;
  const amount = maxAmountRequired ?? legacy;
  // SPL TransferChecked encodes the token amount in an unsigned 64-bit field.
  return typeof amount === 'string' && /^[1-9]\d{0,19}$/.test(amount) && BigInt(amount) <= 0xffffffffffffffffn;
}
