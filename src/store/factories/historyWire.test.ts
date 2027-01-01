// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import axios from 'axios';
import { loadPreviousPage } from '@/utils/pagination';

const services = [
  'suno',
  'producer',
  'midjourney',
  'flux',
  'nanobanana',
  'seedream',
  'qwenimage',
  'acemusic',
  'omni',
  'fish',
  'seedance',
  'grokvideo',
  'openaiimage',
  'wan',
  'minimax',
  'kling',
  'maestro',
  'luma',
  'hailuo',
  'veo'
];
const modules = import.meta.glob<{ default: any }>('../*/index.ts');
// Load the shared operator graph once, outside the per-service request assertions.
const stores = await Promise.all(
  services.map(async (name) => [name, (await modules[`../${name}/index.ts`]()).default] as const)
);

it.each(stores)('%s: pages by cursor even with identical timestamps and no total', async (_name, mod) => {
  const state: any = { credential: { token: 'test' }, status: {} };
  const ctx = {
    state,
    rootState: { user: { id: 'test-user' }, kling: { taskType: 'videos' } },
    commit: (key: string, value: unknown) => mod.mutations[key](state, value)
  };
  const post = vi
    .spyOn(axios, 'post')
    .mockResolvedValueOnce({ data: { items: [{ id: 'a', created_at: 300 }], has_more: true, next_cursor: 'older' } })
    .mockResolvedValueOnce({ data: { items: [{ id: 'b', created_at: 300 }], has_more: false } });
  try {
    const query = (cursor?: string) => mod.actions.getTasks(ctx, { limit: 1, createdAtMax: 400, cursor });
    await query();
    expect(state.tasks.nextCursor).toBe('older');
    const options = {
      getTasks: () => state.tasks,
      loading: false,
      setLoading: vi.fn(),
      fetch: (_timestamp: number, cursor?: string) => query(cursor)
    };
    expect(await loadPreviousPage(options)).toBe('exhausted');
    expect(await loadPreviousPage(options)).toBe('exhausted');
    expect(state.tasks.items).toHaveLength(2);
    expect(state.tasks).not.toHaveProperty('total');
    expect(post).toHaveBeenCalledTimes(2);
    expect(post.mock.calls[1][1]).toMatchObject({ cursor: 'older', limit: 1, created_at_max: 400 });
    for (const [, body] of post.mock.calls) {
      expect(body).not.toHaveProperty('offset');
      expect(body).not.toHaveProperty('count_mode');
    }
  } finally {
    post.mockRestore();
  }
});
