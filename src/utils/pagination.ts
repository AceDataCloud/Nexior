import { nextTick } from 'vue';

export type TasksLike = {
  items?: { id?: string; created_at?: number }[];
  total?: number;
  nextCursor?: string | null;
};

export async function loadPreviousPage(options: {
  getTasks: () => TasksLike | undefined;
  loading: boolean;
  setLoading: (value: boolean) => void;
  isBlocked?: () => boolean;
  fetch: (createdAtMax: number, cursor?: string) => Promise<unknown>;
  getScrollElement?: () => HTMLElement | undefined;
}): Promise<'loaded' | 'exhausted' | 'blocked'> {
  const { getTasks, loading, setLoading, isBlocked, fetch, getScrollElement } = options;
  if (loading || isBlocked?.()) return 'blocked';
  const current = getTasks();
  const oldest = current?.items?.[0]?.created_at;
  if (current?.nextCursor === null) return 'exhausted';
  if (oldest === undefined) return 'exhausted';

  // Cursor responses may report the page's count, not the history's total.
  // Only an empty/non-advancing page proves that there is no earlier history.
  setLoading(true);
  try {
    const el = getScrollElement?.();
    const previousHeight = el?.scrollHeight || 0;
    const result = current?.nextCursor ? await fetch(oldest, current.nextCursor) : await fetch(oldest);
    if (result === undefined) return 'blocked';
    // Capture where the user is NOW, including movement during the request.
    const top = el?.scrollTop || 0;
    await nextTick();
    const scrollEl = getScrollElement?.();
    if (scrollEl && scrollEl === el) {
      scrollEl.scrollTop = Math.max(0, top + scrollEl.scrollHeight - previousHeight);
    }
    const latest = getTasks();
    if (latest?.nextCursor !== undefined) {
      return latest.nextCursor && latest.nextCursor !== current?.nextCursor ? 'loaded' : 'exhausted';
    }
    const nextOldest = latest?.items?.[0]?.created_at;
    return nextOldest !== undefined && nextOldest < oldest ? 'loaded' : 'exhausted';
  } finally {
    setLoading(false);
  }
}
