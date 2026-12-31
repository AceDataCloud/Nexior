import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const readSource = (relativePath: string): string =>
  readFileSync(fileURLToPath(new URL(relativePath, import.meta.url)), 'utf8');

const RIGHT_ALIGNED_UPLOAD_FIELDS = [
  './grokvideo/config/ReferenceImagesInput.vue',
  './nanobanana/config/ImageUrlsInput.vue',
  './omni/config/ReferenceImagesInput.vue',
  './omni/config/VideoInput.vue',
  './openaiimage/config/ImageUrlsInput.vue',
  './qwenimage/config/ImageInput.vue'
] as const;

describe('scenario upload layout', () => {
  it.each(RIGHT_ALIGNED_UPLOAD_FIELDS)('%s keeps help with the label and the action on the right', (path) => {
    const source = readSource(path);
    const uploadStart = source.indexOf('<el-upload');

    expect(source).toContain('class="scenario-field-header"');
    expect(source).toContain('<scenario-upload-button');
    expect(source).toContain('class="value shrink-0"');
    expect(source.slice(0, uploadStart)).toContain('<info-icon');
  });
});
