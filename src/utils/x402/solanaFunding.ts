import { paymentNetworkForRail } from './networks';

const usdcMint = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';

// Both payment paths require a 32-byte Solana recipient. Keep web3.js lazy
// and validate only the public key encoding here, without an RPC lookup.
function isRecipient(address: unknown): boolean {
  if (typeof address !== 'string' || address.length < 32 || address.length > 44 || address === usdcMint) return false;
  const alphabet = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  let value = 0n;
  for (const char of address) {
    const digit = alphabet.indexOf(char);
    if (digit < 0) return false;
    value = value * 58n + BigInt(digit);
  }
  // Each leading '1' encodes a zero byte. Exclude the all-zero system address.
  const leadingZeros = address.length - address.replace(/^1+/, '').length;
  return value !== 0n && leadingZeros + Math.ceil(value.toString(16).length / 2) === 32;
}

export function canFundSolanaUsdc(provider: string | undefined, requirement?: Record<string, unknown>): boolean {
  if (provider !== 'bitpont' || requirement?.asset !== usdcMint) return false;
  const { network, scheme, extra } = requirement;
  if (network !== 'solana' && network !== paymentNetworkForRail('solana')) return false;
  if (scheme !== undefined && scheme !== 'exact') return false;
  if (extra !== undefined) {
    if (!extra || typeof extra !== 'object' || Array.isArray(extra)) return false;
    if ('decimals' in extra && extra.decimals !== 6) return false;
  }
  const { payTo, pay_to: recipient } = requirement;
  if (payTo !== undefined && recipient !== undefined && payTo !== recipient) return false;
  if (!isRecipient(payTo ?? recipient)) return false;

  const { maxAmountRequired, max_amount_required: legacy } = requirement;
  if (maxAmountRequired !== undefined && legacy !== undefined && maxAmountRequired !== legacy) return false;
  const amount = maxAmountRequired ?? legacy;
  // SPL TransferChecked encodes the token amount in an unsigned 64-bit field.
  return typeof amount === 'string' && /^[1-9]\d{0,19}$/.test(amount) && BigInt(amount) <= 0xffffffffffffffffn;
}
