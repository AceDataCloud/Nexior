import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import examples from '../src/data/studioExamples.json' with { type: 'json' };

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const ORIGIN = 'https://studio.acedata.cloud';
const INDEX = '/examples';
const css = readFileSync(new URL('./studio-examples/styles.css', import.meta.url), 'utf8');
const examplePath = ({ slug }) => `${INDEX}/${slug}`;
const labels = {
  image: 'Generated image',
  video: 'Generated video',
  audio: 'Generated song'
};

function escape(value) {
  return String(value).replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]
  );
}

function validateUrl(value, host) {
  const url = new URL(value);
  return url.protocol === 'https:' && url.host === host && !url.username && !url.password;
}

function validateExamples(records) {
  const ids = new Set();
  const slugs = new Set();
  for (const {
    id,
    slug,
    toolPath,
    toolName,
    title,
    description,
    prompt,
    tip,
    media,
    reference,
    settings,
    pricingUrl
  } of records) {
    if (
      !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id) ||
      !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ||
      !/^\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(toolPath) ||
      ids.has(id) ||
      slugs.has(slug)
    )
      throw new Error(`Invalid or duplicated Studio example id, slug, or tool path: ${slug}`);

    if (
      ![toolName, title, description, prompt, tip, media?.alt].every((v) => typeof v === 'string' && v.trim()) ||
      !Object.hasOwn(labels, media.kind) ||
      !validateUrl(media.url, 'cdn.acedata.cloud') ||
      (media.kind !== 'image' && !media.poster) ||
      (media.poster && !validateUrl(media.poster, 'cdn.acedata.cloud')) ||
      (reference && (!reference.alt?.trim() || !validateUrl(reference.url, 'cdn.acedata.cloud'))) ||
      !validateUrl(pricingUrl, 'platform.acedata.cloud') ||
      !settings.length ||
      !settings.every((pair) => pair.length === 2 && pair.every((v) => typeof v === 'string' && v.trim()))
    )
      throw new Error(`Missing or invalid Studio example content: ${slug}`);

    ids.add(id);
    slugs.add(slug);
  }
}

function pageHtml({ path, title, description, image, body }) {
  const canonical = escape(ORIGIN + path);
  const titleText = escape(title);
  const descriptionText = escape(description);
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${titleText} | Ace Data Cloud Studio</title>
  <meta name="description" content="${descriptionText}">
  <link rel="canonical" href="${canonical}">
  <link rel="icon" href="/favicon.ico">
  <meta property="og:type" content="website">
  <meta property="og:title" content="${titleText}">
  <meta property="og:description" content="${descriptionText}">
  <meta property="og:url" content="${canonical}">
  ${image ? `<meta property="og:image" content="${escape(image)}">` : ''}
  <meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}">
  <style>${css}</style>
</head>
<body>
  <header>
    <a href="/">Ace Data Cloud Studio</a>
    ${path === INDEX ? '' : '<a href="/examples">All examples</a>'}
  </header>
  <main>
    <h1>${titleText}</h1>
    <p>${descriptionText}</p>
    ${body}
  </main>
</body>
</html>
`;
}

function dimensions({ width, height }) {
  return Number.isInteger(width) && width > 0 && Number.isInteger(height) && height > 0
    ? ` width="${width}" height="${height}"`
    : '';
}

function renderImage(image) {
  return `<img src="${escape(image.url)}" alt="${escape(image.alt)}"${dimensions(image)}>`;
}

function renderMedia(media) {
  if (media.kind === 'image') return renderImage(media);
  if (media.kind === 'video') {
    return `<video controls playsinline preload="none" aria-label="${escape(media.alt)}" poster="${escape(media.poster)}" src="${escape(media.url)}"${dimensions(media)}></video>`;
  }
  return `<img class="audio-cover" src="${escape(media.poster)}" alt="">
    <audio controls preload="none" aria-label="${escape(media.alt)}" src="${escape(media.url)}"></audio>`;
}

function renderExample(example) {
  const { id, toolPath, toolName, title, description, media, reference, settings, prompt, tip, pricingUrl } = example;
  const recreate = `${toolPath}?${new URLSearchParams({ showcase: id })}`;
  return pageHtml({
    path: examplePath(example),
    title,
    description,
    image: media.poster || media.url,
    body: `<div class="actions">
      <a class="primary" href="${escape(recreate)}">Recreate in Studio</a>
      <a href="${escape(pricingUrl)}">See current ${escape(toolName)} pricing</a>
    </div>
    <div class="media${reference ? ' pair' : ''}">
      ${reference ? `<figure><figcaption>Reference image</figcaption>${renderImage(reference)}</figure>` : ''}
      <figure><figcaption>${labels[media.kind]}</figcaption>${renderMedia(media)}</figure>
    </div>
    <section>
      <h2>Settings and prompt</h2>
      <dl>${settings.map(([label, value]) => `<dt>${escape(label)}</dt><dd>${escape(value)}</dd>`).join('')}</dl>
      <details open>
        <summary>Original prompt</summary>
        <blockquote>${escape(prompt)}</blockquote>
      </details>
      <p>${escape(tip)}</p>
    </section>`
  });
}

function renderIndex() {
  const cards = examples
    .map(
      (example) => `<li>
    <a href="${examplePath(example)}">
      <img src="${escape(example.media.poster || example.media.url)}" alt="" loading="lazy">
      ${escape(example.title)}
    </a>
    <p>${escape(example.description)}</p>
  </li>`
    )
    .join('');
  return pageHtml({
    path: INDEX,
    title: 'Studio examples',
    description:
      'Explore published images, videos, and songs with their original prompts and settings. Open a recipe to recreate it in Studio.',
    body: `<ul class="examples">${cards}</ul>`
  });
}

function buildStudioExamples(dist = join(ROOT, 'dist')) {
  validateExamples(examples);
  const output = join(dist, 'examples');
  mkdirSync(output, { recursive: true });
  for (const example of examples) {
    writeFileSync(join(output, `${example.slug}.html`), renderExample(example));
  }
  writeFileSync(join(dist, 'examples.html'), renderIndex());

  const sitemap = readFileSync(join(ROOT, 'public/sitemap.xml'), 'utf8');
  const pages = [INDEX, ...examples.map(examplePath)];
  const entries = pages.map((path) => `  <url><loc>${ORIGIN}${path}</loc></url>\n`).join('');
  writeFileSync(join(dist, 'sitemap.xml'), sitemap.replace('</urlset>', `${entries}</urlset>`));

  const llms = readFileSync(join(ROOT, 'public/llms.txt'), 'utf8');
  const toMarkdown = (value) => value.replace(/[\[\]\\]/g, '\\$&').replace(/\s+/g, ' ');
  const links = examples.map(
    (x) => `- [${toMarkdown(x.title)}](${ORIGIN}${examplePath(x)}): ${toMarkdown(x.description)}`
  );
  writeFileSync(
    join(dist, 'llms.txt'),
    `${llms.trimEnd()}\n\n## Studio examples\n\n- [All Studio examples](${ORIGIN}${INDEX})\n${links.join('\n')}\n`
  );
}

buildStudioExamples(process.argv[2]);
