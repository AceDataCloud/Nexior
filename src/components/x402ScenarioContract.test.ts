import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const source = (relativePath: string) => fs.readFileSync(path.resolve(process.cwd(), 'src', relativePath), 'utf8');

describe('x402 image scenario contract', () => {
  it('keeps the fixed-price wallet option for existing Wan models only', () => {
    const wan = source('pages/wan/Index.vue');
    expect(wan).toContain("'config.model'");
    expect(wan).toContain("setScenarioWalletAvailable('wan', model !== HAPPYWAN_PRIME && model !== WAN3_PRIME)");
  });

  it('moves scenario-specific payment selection into the top-right status dialog', () => {
    const status = source('components/application/Status.vue');
    const selector = source('components/common/ScenarioPaymentMode.vue');
    expect(status).toContain('scenarioPaymentState(this.scenario)');
    expect(status).toContain('setPreferredPaymentMode(value, this.scenario)');
    expect(status).toContain('scenarioPaymentState(this.scenario!).walletAvailable');
    expect(status).toContain('solana-wallet-picker-dialog');
    expect(status).toContain('EVM_PAYMENT_NETWORKS');
    expect(status).toContain('value="solana"');
    expect(status).toContain('discoverEvmWallets');
    expect(status).toContain('connectEvmWalletConnect');
    expect(status).toContain("wallet.kind === 'walletconnect'");
    expect(status).toContain("wallet.readyState === 'Detected'");
    expect(status).toContain('order.message.x402NoWalletDesc');
    expect(status).toContain('<copy-to-clipboard :content="walletConnectUri"');
    expect(status).toContain('shortWalletConnectUri');
    expect(source('components/order/X402Pay.vue')).toContain('solana-wallet-picker-dialog');
    expect(source('components/order/X402Pay.vue')).toContain('discoverEvmWallets');
    expect(selector).not.toContain('solana-wallet-picker-dialog');
    expect(selector).not.toContain('el-radio');
  });

  it('keeps a lightweight server-quoted price row in both config panels', () => {
    const selector = source('components/common/ScenarioPaymentMode.vue');
    const nano = source('components/nanobanana/ConfigPanel.vue');
    const openAI = source('components/openaiimage/ConfigPanel.vue');
    expect(selector).toContain('state.quoteUsdc');
    expect(nano).toContain('<scenario-payment-mode scenario="nanobanana"');
    expect(nano).toContain('nanobananaOperator.quote(');
    expect(nano).toContain('this.identityToken');
    expect(source('pages/nanobanana/Index.vue')).toContain(':identity-token="credential?.token"');
    expect(openAI).toContain('<scenario-payment-mode scenario="openaiimage"');
    expect(openAI).toContain('openaiimageOperator.quote(');
    expect(openAI).toContain('this.identityToken');
    expect(source('pages/openaiimage/Index.vue')).toContain(':identity-token="credential?.token"');
  });

  it('keeps both submissions async and routes both modes through existing operators', () => {
    const requests = source('utils/x402/imageRequests.ts');
    const nano = source('pages/nanobanana/Index.vue');
    const openAI = source('pages/openaiimage/Index.vue');
    expect(requests).toContain('async: true');
    expect(nano).toContain('nanobananaOperator.generate(request');
    expect(nano).toContain("mode: 'x402'");
    expect(openAI).toContain('openaiimageOperator.generate(generateRequest');
    expect(openAI).toContain("mode: 'x402'");
    expect(openAI).not.toContain('gptEditCreditsOnly');
    expect(openAI).toContain("setScenarioWalletAvailable('openaiimage', !hasReferenceImages)");
    expect(source('components/openaiimage/ConfigPanel.vue')).toContain('else this.cancelQuote()');
  });

  it('keeps payment generic and never broadcasts before service delivery', () => {
    const operator = source('operators/x402.ts');
    expect(operator).toContain('buildSolanaPayment');
    expect(operator).toContain('latest-blockhash');
    expect(operator).not.toContain('signSolanaPayment');
    expect(operator).not.toContain('signAndSendTransaction');
    expect(operator).not.toContain('localStorage');
  });

  it('reads order requirements only from x402 metadata', () => {
    const payment = source('components/order/X402Pay.vue');
    expect(payment).toContain('x402.payment_requirements');
    expect(payment).not.toContain('this.orderMetadata?.payment_requirements');
  });

  it('uses the canonical v2 payment header for order checkout', () => {
    const payment = source('components/order/X402Pay.vue');
    const x402 = source('operators/x402.ts');
    const order = source('operators/order.ts');
    expect(payment).toContain('buildEVMPaymentSignatureHeader(');
    expect(payment).not.toContain('x402Version: 1');
    expect(x402).toContain('signEVMPayment(requirement, provider, address)');
    expect(x402).toContain("Buffer.from(JSON.stringify(envelope), 'utf8').toString('base64')");
    expect(order).toContain("'PAYMENT-SIGNATURE': xPaymentHeader");
    expect(order).not.toContain("'X-PAYMENT': xPaymentHeader");
  });

  it('uses one shared wallet resolver and the selected EVM network', () => {
    const operator = source('operators/x402.ts');
    expect(operator).toContain('signEVMPayment');
    expect(operator).toContain('paymentNetworkForRail(rail)');
    expect(operator).toContain('resolveX402WalletContext');
    const roots = ['pages', 'components'];
    const legacy = roots.flatMap((root) =>
      fs
        .readdirSync(path.resolve(process.cwd(), 'src', root), { recursive: true })
        .filter((name) => String(name).endsWith('.vue'))
        .map((name) => path.join(root, String(name)))
        .filter((name) => source(name).includes('getWalletContext(): X402WalletContext'))
    );
    expect(legacy.length).toBeGreaterThan(0);
    expect(legacy.every((name) => source(name).includes('resolveX402WalletContext'))).toBe(true);
  });

  it('attaches platform identity only to the signed retry', () => {
    const operator = source('operators/x402.ts');
    const nano = source('pages/nanobanana/Index.vue');
    const openAI = source('pages/openaiimage/Index.vue');
    expect(operator).toContain('options.identityToken');
    expect(nano).toContain('identityToken: this.credential?.token');
    expect(openAI).toContain('identityToken: this.credential?.token');
    expect(nano).toContain('this.walletMode && !this.credential?.token');
    expect(openAI).toContain('this.walletMode && !this.credential?.token');
  });

  it('calls the dedicated x402 host directly without a frontend proxy', () => {
    expect(source('constants/endpoint.ts')).toContain("BASE_URL_X402 = 'https://x402.acedata.cloud'");
  });
});
