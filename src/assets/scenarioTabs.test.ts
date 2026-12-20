// @vitest-environment node
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const source = (relativePath: string) => readFileSync(resolve(__dirname, '../..', relativePath), 'utf8');

const styles = source('src/assets/scss/_common.scss');

const components = {
  acemusic: source('src/components/acemusic/ConfigPanel.vue'),
  fish: source('src/components/fish/TabSwitcher.vue'),
  kling: source('src/components/kling/TabSwitcher.vue'),
  midjourney: source('src/components/midjourney/ConfigPanel.vue'),
  producer: source('src/components/producer/ConfigPanel.vue'),
  suno: source('src/components/suno/ConfigPanel.vue'),
  veo: source('src/components/veo/config/ActionSelector.vue')
};

describe('scenario tab style contract', () => {
  it('keeps shared baseline rules in the global utility', () => {
    expect(styles).toMatch(/\.scenario-tabs\s*{[\s\S]*?> \.el-tabs__header\s*{\s*margin: 0;/);
    expect(styles).toMatch(
      /&\.scenario-tabs--scrollable\s*{[\s\S]*?display: flex;[\s\S]*?flex-direction: column;[\s\S]*?height: 100%;/
    );
    expect(styles).toMatch(/> \.el-tabs__content\s*{\s*flex: 1;\s*min-height: 0;\s*overflow-y: auto;\s*}/);
    expect(styles).toMatch(/\.el-tabs__nav-wrap::after\s*{\s*height: 1px;/);
  });

  it('opts only compatible top-level tabs into each shared rule', () => {
    Object.values(components).forEach((component) => expect(component).toContain('scenario-tabs'));

    for (const name of ['acemusic', 'suno', 'producer', 'midjourney'] as const) {
      expect(components[name]).toContain('scenario-tabs--scrollable');
    }
    for (const name of ['fish', 'kling'] as const) {
      expect(components[name]).toContain('scenario-tabs--standalone');
    }

    expect(source('src/components/suno/config/UploadAudio.vue')).not.toContain('scenario-tabs');
    expect(source('src/components/suno/voice/VoiceManager.vue')).not.toContain('scenario-tabs');
    expect(source('src/components/midjourney/config/ElementsSelector.vue')).not.toContain('scenario-tabs');
    expect(source('src/components/webextrator/ResultPanel.vue')).not.toContain('scenario-tabs');
  });

  it('keeps every scenario tab bar single-line and width-adaptive', () => {
    // No tab bar uses `stretch` (equal 1/N slices squeezed long locales into
    // two lines); each tab sizes to its own label and the nav scrolls instead.
    expect(styles).toMatch(/\.el-tabs__item\s*{[^}]*white-space:\s*nowrap;/);
    Object.values(components).forEach((component) => {
      expect(component).not.toMatch(/<el-tabs[\s\S]*?\bstretch\b[\s\S]*?>/);
      expect(component).not.toContain(':deep(.el-tabs__item)');
      // No leftover multi-line clamp, tolerant of spacing/value variants.
      expect(component).not.toMatch(/-webkit-line-clamp\s*:\s*\d/);
    });

    // Kling and Veo render a rich label, so their text truncates with ellipsis.
    for (const name of ['kling', 'veo'] as const) {
      expect(components[name]).toMatch(/\.text\s*{[\s\S]*?text-overflow:\s*ellipsis;/);
    }
  });
});
