import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const source = (relativePath: string) => fs.readFileSync(path.resolve(process.cwd(), 'src', relativePath), 'utf8');

describe('x402 continuous payment contract', () => {
  it('keeps Credits and Wallet as the only top-level payment tabs', () => {
    const status = source('components/application/Status.vue');
    expect(status).toContain('name="credits"');
    expect(status).toContain('name="wallet"');
    expect(status).not.toContain('name="autopay"');
    expect(status).toContain(':continuous-only="scenario === \'chat\'"');
    expect(source('utils/x402/scenarioPayment.ts')).toContain("'chat'");
  });

  it('uses the x402 authorization selector without storing payment material', () => {
    const helper = source('utils/x402/continuousPayment.ts');
    expect(helper).toContain("CONTINUOUS_PAYMENT_HEADER = 'X-X402-Authorization'");
    expect(helper).toContain("CONTINUOUS_PAYMENT_PROFILE = 'solana-recurring-delegation-v1'");
    expect(helper).not.toContain('localStorage');
    expect(helper).not.toContain('sessionStorage');
    expect(helper).not.toContain('api.mainnet-beta.solana.com');
    expect(helper).not.toContain('sendRawTransaction');
    expect(helper).not.toContain('getAccountInfo');
    expect(helper).not.toContain('wallet?.value?.adapter');
    expect(helper).toContain('signTransaction?.value');
    expect(helper).toContain('/transaction/prepare/');
    expect(helper).toContain('/transaction/submit/');
    expect(source('components/application/ContinuousPaymentCard.vue')).not.toContain('new Connection(');
  });

  it('does not use the legacy exemption header for continuous payment setup', () => {
    expect(source('utils/x402/continuousPayment.ts')).not.toContain('x-record-exempt');
    expect(source('operators/producer.ts')).toContain("'x-record-exempt': 'true'");
  });

  it('routes active Chat through the existing x402 host and preserves SSE', () => {
    const chat = source('operators/chat.ts');
    expect(chat).toContain("scenarioPaymentState('chat').mode === 'wallet'");
    expect(chat).toContain('continuous ? BASE_URL_X402 : BASE_URL_API');
    expect(chat).toContain("resolveServiceToken(requireServiceToken(options.token), continuous ? 'x402' : 'api')");
    expect(chat).toContain('continuousPaymentHeaders(token)');
    expect(chat).toContain('payment_authorization_required');
    expect(chat).toContain("Accept: 'text/event-stream'");
  });
});
