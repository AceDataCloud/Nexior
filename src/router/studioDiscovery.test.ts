// @vitest-environment jsdom
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import studioExamples from '@/data/studioExamples.json';
import studioRouteSeo from '../../deploy/production/studio-route-seo.json';
// @ts-expect-error The production proxy runs as a standalone Node ES module.
import { injectTenantHead } from '../../deploy/production/studio-html-injector.mjs';

const html = '<html><head><title>Home</title></head><body></body></html>';
const studio = 'https://studio.acedata.cloud';

function renderedHead(url: string, metadata: { title: string; description?: string } | null) {
  return new DOMParser().parseFromString(injectTenantHead(html, metadata, url), 'text/html').head;
}

describe('Studio landing page discovery', () => {
  it.each(['hailuo', 'luma', 'producer', 'tripo', 'pika', 'pixverse', 'sora', 'digital-human', 'qrart', 'riffusion'])(
    'keeps unlisted /%s out of crawler discovery across hosts',
    (slug) => {
      expect(Object.hasOwn(studioRouteSeo, slug)).toBe(false);
      for (const host of [studio, 'https://tenant.example']) {
        const head = renderedHead(host + '/' + slug.toUpperCase() + '/?lang=en', { title: 'Studio' });
        expect(head.querySelector('meta[name="robots"]')?.getAttribute('content')).toContain('noindex');
      }
    }
  );

  it.each(Object.entries(studioRouteSeo))('renders the shared metadata for /%s', (slug, seo) => {
    const page = `${studio}/${slug}`;
    const head = renderedHead(page + '/?lang=en', { title: 'Studio' });
    const title = `${seo.title} - Studio`;
    expect(head.querySelector('title')?.textContent).toBe(title);
    expect(head.querySelector('meta[name="description"]')?.getAttribute('content')).toBe(seo.description);
    expect(head.querySelector('meta[name="keywords"]')?.getAttribute('content')).toBe(seo.keywords.join(', '));
    expect(head.querySelector('meta[property="og:title"]')?.getAttribute('content')).toBe(title);
    expect(head.querySelector('meta[property="og:site_name"]')?.getAttribute('content')).toBe('Studio');
    expect(head.querySelector('meta[name="twitter:title"]')?.getAttribute('content')).toBe(title);
    expect(head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(page);
    expect(head.querySelector('meta[property="og:url"]')?.getAttribute('content')).toBe(page);
  });

  it('canonicalizes a case-insensitive service URL to its registered landing path', () => {
    const head = renderedHead(studio + '/QWEN-IMAGE/', { title: 'Studio' });
    expect(head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(studio + '/qwen-image');
  });

  it('uses the official brand for a known page when site metadata is unavailable', () => {
    expect(renderedHead(studio + '/suno', null).querySelector('title')?.textContent).toBe('Suno - Ace Data Cloud');
  });

  it('preserves the site metadata and canonical domain on a white-label landing page', () => {
    const url = 'https://music.example/acemusic';
    const head = renderedHead(url, { title: 'Music Lab', description: 'Independent studio' });
    expect(head.querySelector('title')?.textContent).toBe('Music Lab');
    expect(head.querySelector('meta[name="description"]')?.getAttribute('content')).toBe('Independent studio');
    expect(head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(url);
  });

  it.each(['/', '/acemusic/unknown', '/chatgpt/conversations/private', '/constructor'])(
    'keeps the existing site or upstream head for %s',
    (path) => {
      expect(renderedHead(studio + path, { title: 'Studio' }).querySelector('title')?.textContent).toBe('Studio');
      expect(injectTenantHead(html, null, studio + path)).toBe(html);
    }
  );

  it('allows the assets needed for rendering while blocking private paths', () => {
    const robots = readFileSync('public/robots.txt', 'utf8');
    expect(robots).not.toContain('Disallow: /assets/');
    expect(robots).toContain('Disallow: /console/');
    expect(robots).toContain('Disallow: /chatgpt/conversations/');
    expect(robots.match(/^Sitemap: .+$/gm)).toEqual([`Sitemap: ${studio}/sitemap.xml`]);
  });

  it('generates a crawlable index, detail pages, and discovery entries for all published examples', () => {
    const output = mkdtempSync(join(tmpdir(), 'studio-examples-'));
    const selectors = { image: 'img', video: 'video[controls]', audio: 'audio[controls]' };
    try {
      execFileSync(process.execPath, ['scripts/build-studio-examples.mjs', output]);
      const html = (path: string) =>
        new DOMParser().parseFromString(readFileSync(join(output, path), 'utf8'), 'text/html');
      const index = html('examples.html');
      const sitemap = readFileSync(join(output, 'sitemap.xml'), 'utf8');
      const llms = readFileSync(join(output, 'llms.txt'), 'utf8');
      expect(index.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(studio + '/examples');
      expect(sitemap).toContain(`<loc>${studio}/examples</loc>`);
      expect(sitemap).toContain(`<loc>${studio}/seedance</loc>`);
      expect(new Set(studioExamples.map((example) => example.media.kind))).toEqual(new Set(Object.keys(selectors)));

      for (const { id, slug, toolPath, title, prompt, media, pricingUrl } of studioExamples) {
        const path = `/examples/${slug}`;
        const url = studio + path;
        const doc = html(`examples/${slug}.html`);
        expect(index.querySelector(`a[href="${path}"]`)?.textContent).toContain(title);
        expect(doc.querySelector('h1')?.textContent).toBe(title);
        expect(doc.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(url);
        expect(doc.querySelector('meta[property="og:url"]')?.getAttribute('content')).toBe(url);
        expect(doc.querySelector('blockquote')?.textContent).toBe(prompt);
        expect(
          doc.querySelector('figure:last-child ' + selectors[media.kind as keyof typeof selectors])?.getAttribute('src')
        ).toBe(media.url);
        expect(doc.querySelector('a.primary')?.getAttribute('href')).toBe(`${toolPath}?showcase=${id}`);
        expect(doc.querySelector('.actions a + a')?.getAttribute('href')).toBe(pricingUrl);
        expect(sitemap.match(new RegExp(`<loc>${url}</loc>`, 'g'))).toHaveLength(1);
        expect(llms).toContain(`(${url})`);
      }
    } finally {
      rmSync(output, { recursive: true, force: true });
    }
  });

  it('lists the ACE Music landing page in the sitemap and agent index', () => {
    const asset = (name: string) => readFileSync(`public/${name}`, 'utf8');
    const page = studio + '/acemusic';
    expect(asset('sitemap.xml')).toContain(`<loc>${page}</loc>`);
    expect(asset('llms.txt')).toContain(`[ACE Music](${page})`);
    expect(asset('robots.txt')).toContain('Allow: /acemusic');
  });
});
