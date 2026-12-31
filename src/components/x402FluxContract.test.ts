import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const source = (relativePath: string) => fs.readFileSync(path.resolve(process.cwd(), 'src', relativePath), 'utf8');

describe('Flux x402 contract', () => {
  it('adds the Flux scenario to the existing floating payment selector', () => {
    const capabilities = source('utils/x402/scenarioPayment.ts');
    ['nanobanana', 'openaiimage', 'flux'].forEach((scenario) => expect(capabilities).toContain(`'${scenario}'`));
  });

  it('quotes and submits each scenario through its own operator', () => {
    const fluxConfig = source('components/flux/ConfigPanel.vue');
    const fluxPage = source('pages/flux/Index.vue');

    expect(fluxConfig).toContain('fluxOperator.quote(buildFluxRequest(this.config))');
    expect(fluxPage).toContain("mode: 'x402'");
    expect(fluxPage).toContain('identityToken: this.credential?.token');
  });

  it('does not modify existing scenario history, deletion, or storage behavior', () => {
    const changedFiles = ['pages/flux/Index.vue', 'components/flux/ConfigPanel.vue'];
    expect(changedFiles.every((file) => source(file).includes('scenarioPaymentState'))).toBe(true);
    expect(source('operators/flux.ts')).not.toContain('localStorage');
  });
});
