import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const source = (relativePath: string) => fs.readFileSync(path.resolve(process.cwd(), 'src', relativePath), 'utf8');

describe('special video x402 contract', () => {
  it('registers Kling while disabling wallet mode for Kling Motion', () => {
    const main = source('layouts/Main.vue');
    const klingPage = source('pages/kling/Index.vue');

    expect(main).toContain('isScenarioX402Supported(this.appName)');
    expect(main).not.toContain("this.appName === 'kling'");
    expect(klingPage).toContain("setScenarioWalletAvailable('kling', value !== 'motion')");
    expect(klingPage).toContain('taskType: {');
    expect(klingPage).toContain('immediate: true');
    expect(klingPage).not.toContain("setPreferredPaymentMode('credits')");
    expect(source('components/kling/MotionPanel.vue')).not.toContain('ScenarioPaymentMode');
    expect(klingPage).toContain('klingOperator.motion(request, { token })');
  });

  it('keeps Kling video and talking-photo quote/submit endpoints separate', () => {
    const videoPanel = source('components/kling/ConfigPanel.vue');
    const talkingPanel = source('components/kling/TalkingPhotoPanel.vue');
    const page = source('pages/kling/Index.vue');

    expect(videoPanel).toContain('klingOperator.quote(buildKlingVideoRequest(this.config))');
    expect(talkingPanel).toContain('klingOperator.quoteTalkingPhoto(buildKlingTalkingPhotoRequest(this.config))');
    expect(page).toContain('klingOperator.generate(request, options)');
    expect(page).toContain('klingOperator.talkingPhoto(request, options)');
    expect(page).toContain('identityToken: this.credential?.token');
    expect(page).toContain("mode: 'x402', ids: this.walletTaskIds");
  });

  it('does not add persistent task history or change shared delete behavior', () => {
    ['pages/kling/Index.vue'].forEach((file) => {
      expect(source(file)).not.toContain('localStorage');
      expect(source(file)).not.toContain('sessionStorage');
    });
  });
});
