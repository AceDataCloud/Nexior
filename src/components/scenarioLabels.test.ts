import { describe, expect, it } from 'vitest';
import { parse } from 'vue/compiler-sfc';

const panels = import.meta.glob<string>(['./*/ConfigPanel.vue', './*/config/*.vue'], {
  query: '?raw',
  import: 'default',
  eager: true
});

describe('generator field labels', () => {
  it('does not let inline field names inherit body typography', () => {
    const unstyled = Object.entries(panels).flatMap(([path, source]) => {
      const template = parse(source).descriptor.template?.content ?? '';
      return Array.from(
        template.matchAll(/<(?:span|label|h2)>\s*{{\s*\$t\(['"](\w+\.name\.\w+)/g),
        ([, key]) => `${path}: ${key}`
      );
    });
    expect(unstyled).toEqual([]);
  });
});
