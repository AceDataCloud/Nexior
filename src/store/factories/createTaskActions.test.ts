import { describe, expect, it, vi } from 'vitest';
import { createTaskActions } from './createTaskActions';

// Minimal harness: invoke a single action from the bundle with a fake context.
const invoke = async (
  action: unknown,
  ctx: { state?: any; rootState?: any; commits?: Array<[string, unknown]> },
  payload?: unknown
) => {
  const commits = ctx.commits ?? [];
  const context = {
    state: ctx.state ?? {},
    rootState: ctx.rootState ?? {},
    commit: (type: string, p: unknown) => commits.push([type, p])
  };
  return (action as (c: unknown, p: unknown) => Promise<unknown>)(context, payload);
};

const makeActions = (operator: any) =>
  createTaskActions<unknown, { id: string }, Record<string, unknown>>({
    serviceId: 'svc-1',
    operator
  });

describe('createTaskActions/deleteTask', () => {
  it('optimistically removes the task and calls the operator with id + user_id', async () => {
    const del = vi.fn().mockResolvedValue({ data: { id: 'b', deleted: true } });
    const actions: any = makeActions({ tasks: vi.fn(), delete: del });
    const commits: Array<[string, unknown]> = [];
    const state = {
      credential: { token: 'tok' },
      tasks: { items: [{ id: 'a' }, { id: 'b' }, { id: 'c' }], total: 3 }
    };

    await invoke(actions.deleteTask, { state, rootState: { user: { id: 'user-1' } }, commits }, { id: 'b' });

    // Card + total updated BEFORE the request resolves (optimistic).
    expect(commits[0]).toEqual(['setTasksItems', [{ id: 'a' }, { id: 'c' }]]);
    expect(commits[1]).toEqual(['setTasksTotal', 2]);
    expect(del).toHaveBeenCalledWith('b', { token: 'tok', userId: 'user-1' });
  });

  it('rolls back the list and rethrows when the server reports deleted:false', async () => {
    // Skip-auth worker answers 200 even when nothing matched (foreign/blank
    // user_id) — the card must NOT stay dropped.
    const del = vi.fn().mockResolvedValue({ data: { id: 'a', deleted: false } });
    const actions: any = makeActions({ tasks: vi.fn(), delete: del });
    const commits: Array<[string, unknown]> = [];
    const items = [{ id: 'a' }, { id: 'b' }];
    const state = { credential: { token: 'tok' }, tasks: { items, total: 2 } };

    await expect(
      invoke(actions.deleteTask, { state, rootState: { user: { id: 'u' } }, commits }, 'a')
    ).rejects.toThrow();

    expect(commits).toEqual([
      ['setTasksItems', [{ id: 'b' }]],
      ['setTasksTotal', 1],
      ['setTasksItems', items],
      ['setTasksTotal', 2]
    ]);
  });

  it('rolls back the list and rethrows when the delete fails', async () => {
    const del = vi.fn().mockRejectedValue(new Error('network'));
    const actions: any = makeActions({ tasks: vi.fn(), delete: del });
    const commits: Array<[string, unknown]> = [];
    const items = [{ id: 'a' }, { id: 'b' }];
    const state = { credential: { token: 'tok' }, tasks: { items, total: 2 } };

    await expect(invoke(actions.deleteTask, { state, rootState: { user: { id: 'u' } }, commits }, 'a')).rejects.toThrow(
      'network'
    );

    // optimistic remove, then rollback to the original snapshot.
    expect(commits).toEqual([
      ['setTasksItems', [{ id: 'b' }]],
      ['setTasksTotal', 1],
      ['setTasksItems', items],
      ['setTasksTotal', 2]
    ]);
  });

  it('is a no-op when no id is supplied', async () => {
    const del = vi.fn();
    const actions: any = makeActions({ tasks: vi.fn(), delete: del });
    const commits: Array<[string, unknown]> = [];

    await invoke(actions.deleteTask, { state: { credential: { token: 't' }, tasks: { items: [] } }, commits }, {});

    expect(del).not.toHaveBeenCalled();
    expect(commits).toEqual([]);
  });

  it('throws without touching the list when the operator cannot delete', async () => {
    const actions: any = makeActions({ tasks: vi.fn() }); // no delete()
    const commits: Array<[string, unknown]> = [];
    const state = { credential: { token: 't' }, tasks: { items: [{ id: 'a' }], total: 1 } };

    await expect(invoke(actions.deleteTask, { state, rootState: {}, commits }, 'a')).rejects.toThrow();
    expect(commits).toEqual([]);
  });
});

describe('createTaskActions/getTasks concurrency', () => {
  it('coalesces identical requests but keeps different filters independent', async () => {
    const tasks = vi.fn().mockResolvedValue({ data: { items: [] } });
    const actions: any = makeActions({ tasks });
    const state = { credential: { token: 'tok' }, tasks: undefined, status: { getTasks: 'None' } };
    const context = { state, rootState: { user: { id: 'u' } }, commits: [] as Array<[string, unknown]> };

    await Promise.all([
      invoke(actions.getTasks, context, { limit: 20 }),
      invoke(actions.getTasks, context, { limit: 20 }),
      invoke(actions.getTasks, context, { limit: 20, createdAtMax: 10 })
    ]);

    expect(tasks).toHaveBeenCalledTimes(2);
  });

  it('does not coalesce requests whose root-state filter changed', async () => {
    const tasks = vi.fn().mockResolvedValue({ data: { items: [] } });
    const actions: any = createTaskActions<unknown, { id: string }, { type?: string }>({
      serviceId: 'svc-1',
      operator: { tasks },
      buildFilter: (rootState: any) => ({ type: rootState.taskType })
    });
    const state = { credential: { token: 'tok' }, tasks: undefined, status: { getTasks: 'None' } };
    const rootState: any = { taskType: 'videos' };
    const context = { state, rootState, commits: [] as Array<[string, unknown]> };

    const first = invoke(actions.getTasks, context);
    rootState.taskType = 'motion';
    const second = invoke(actions.getTasks, context);
    await Promise.all([first, second]);

    expect(tasks).toHaveBeenCalledTimes(2);
  });
});

describe('createTaskActions/getTasks payment mode', () => {
  it('queries known task IDs without a Credential in x402 mode', async () => {
    const tasks = vi.fn().mockResolvedValue({ data: { items: [{ id: 'wallet-task' }], count: 1 } });
    const actions: any = makeActions({ tasks });
    const commits: Array<[string, unknown]> = [];

    await invoke(
      actions.getTasks,
      { state: { tasks: undefined }, rootState: {}, commits },
      {
        mode: 'x402',
        ids: ['wallet-task'],
        limit: 20
      }
    );

    expect(tasks).toHaveBeenCalledWith(expect.objectContaining({ ids: ['wallet-task'], limit: 20 }), {
      token: undefined,
      mode: 'x402'
    });
    expect(commits).toContainEqual(['setTasksItems', [{ id: 'wallet-task' }]]);
  });

  it('does not query an unscoped wallet history when no task IDs are known', async () => {
    const tasks = vi.fn();
    const actions: any = makeActions({ tasks });
    const commits: Array<[string, unknown]> = [];

    await invoke(
      actions.getTasks,
      { state: { tasks: undefined }, rootState: {}, commits },
      {
        mode: 'x402',
        ids: []
      }
    );

    expect(tasks).not.toHaveBeenCalled();
    expect(commits).toEqual([
      ['setTasksItems', []],
      ['setTasksTotal', 0]
    ]);
  });
});

describe('createTaskActions history replacement', () => {
  it('replaces only after success and keeps pagination merging', async () => {
    const old = [{ id: 'latest', created_at: 200 }];
    const earlier = [{ id: 'earlier', created_at: 100 }];
    const tasks = vi.fn().mockResolvedValue({ data: { items: earlier, count: 1 } });
    const actions: any = makeActions({ tasks });
    const commits: Array<[string, unknown]> = [];
    const ctx = { state: { credential: { token: 't' }, tasks: { items: old } }, commits };
    await invoke(actions.getTasks, ctx, { createdAtMax: 150, replace: true });
    expect(commits[0]).toEqual(['setTasksItems', earlier]);
    commits.length = 0;
    await invoke(actions.getTasks, ctx, { createdAtMax: 150 });
    expect(commits[0]).toEqual(['setTasksItems', [...earlier, ...old]]);
    commits.length = 0;
    tasks.mockRejectedValueOnce(new Error('offline'));
    await expect(invoke(actions.getTasks, ctx, { replace: true })).rejects.toThrow('offline');
    expect(commits).toEqual([]);
  });
});

it('stores the continuation, preserves it on refresh and passes it without offset', async () => {
  const tasks = vi.fn().mockResolvedValue({
    data: { items: [{ id: 'a', created_at: 1 }], count: 2, has_more: true, next_cursor: 'page2' }
  });
  const actions: any = makeActions({ tasks });
  const commits: Array<[string, any]> = [];
  const state: any = { credential: { token: 't' } };
  const ctx = { state, commits };
  await invoke(actions.getTasks, ctx, { replace: true });
  expect(commits[0][0]).toBe('setTasks');
  state.tasks = commits[0][1];
  expect(state.tasks.nextCursor).toBe('page2');
  commits.length = 0;
  await invoke(actions.getTasks, ctx, {});
  expect(commits[0][0]).toBe('setTasksItems');
  commits.length = 0;
  tasks.mockResolvedValueOnce({ data: { items: [{ id: 'b', created_at: 1 }], count: 1, has_more: false } });
  await invoke(actions.getTasks, ctx, { cursor: 'page2', offset: 20, createdAtMax: 100 });
  expect(tasks.mock.calls.at(-1)![0]).toMatchObject({ cursor: 'page2', offset: undefined, createdAtMax: 100 });
  expect(commits[0][1].nextCursor).toBeNull();
  expect(commits[0][1].items).toHaveLength(2);
});
