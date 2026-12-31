import type { Commit } from 'vuex';
import type { IGetTasksArgs } from './createTaskActions';

// undefined = legacy timestamp-only endpoint; null = confirmed last page.
// A refresh of the newest page must not rewind an already paginated list.
export function commitHistory(
  commit: Commit,
  previous: { items?: unknown[]; nextCursor?: string | null } | undefined,
  items: unknown[],
  data: { items: unknown[]; has_more?: boolean; next_cursor?: string },
  args: IGetTasksArgs
) {
  const replacing = args.replace || !previous?.items?.length;
  if (
    args.mode !== 'x402' &&
    args.createdAtMin === undefined &&
    (replacing || args.cursor || previous?.nextCursor === undefined)
  ) {
    const nextCursor = data.has_more === false ? null : data.next_cursor;
    if (nextCursor !== undefined || previous?.nextCursor !== undefined) {
      commit('setTasks', { ...previous, items, nextCursor });
      return;
    }
  }
  commit('setTasksItems', items);
}
