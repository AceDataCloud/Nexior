// Only explicit input references and displayed outputs; never submit a raw request, file or task.
// A signed URL must survive intact. Oversized or local media must not block reporting.
export function reportSnapshot(source?: Record<string, unknown>) {
  if (!source) return undefined;
  const snapshot: Record<string, unknown> = {};
  const fits = () => new TextEncoder().encode(JSON.stringify(snapshot)).length <= 19000;
  for (const key of ['answer', 'prompt', 'text', 'title', 'model', 'task_id', 'trace_id', 'action', 'page_path']) {
    const value = source[key];
    if (typeof value !== 'string' || !value) continue;
    snapshot[key] = value.length > 1000 ? `${Array.from(value).slice(0, 1000).join('')}…` : value;
    if (!fits()) delete snapshot[key];
  }
  for (const prefix of ['', 'input_']) {
    let remaining = 4;
    for (const kind of ['image', 'video', 'audio'].map((type) => prefix + type)) {
      const key = `${kind}_urls`;
      const values = source[key];
      const urls: string[] = [];
      for (const value of [source[`${kind}_url`], ...(Array.isArray(values) ? values : [])]) {
        if (!remaining) break;
        if (typeof value !== 'string' || value.length > 2048 || urls.includes(value)) continue;
        try {
          const url = new URL(value);
          if (!/^https:\/\//i.test(value) || url.username || url.password) continue;
        } catch {
          continue;
        }
        snapshot[key] = [...urls, value];
        if (!fits()) {
          if (urls.length) snapshot[key] = urls;
          else delete snapshot[key];
          continue;
        }
        urls.push(value);
        remaining--;
      }
    }
  }
  return snapshot;
}
