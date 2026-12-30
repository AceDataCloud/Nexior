import type { IApplication, ICredential } from '@/models';

type Runtime = {
  enabled: () => boolean;
  current: () => { user: string; account: string; origin: string } | undefined;
  post: (path: '/auth/exchange/' | '/credentials/', account: string, body: object) => Promise<any>;
  failed: (status?: number) => void;
};
type SelectionState = { application?: IApplication };
type Context = {
  state: SelectionState;
  rootState: { user?: { id?: string } };
  commit: (name: string, value: unknown) => void;
  dispatch: (action: string) => Promise<unknown>;
};
let runtime: Runtime | undefined;
let epoch = 0;
let serial = 0;
const prefix = 'credential-ref:';
const selected = new WeakMap<object, string>();
const refs = new Map<string, { id: string; user: string; origin: string; state: SelectionState }>();
const cache = new Map<string, { renew: number; promise: Promise<string> }>();
const creating = new Map<string, Promise<string>>();

export const exchangeEnabled = () => runtime?.enabled() === true;
export const isCredentialRef = (token?: string) => !!token?.startsWith(prefix);
export function resetTokenExchange(sameAccount = false) {
  epoch++;
  // Native reauthentication can leave the current page mounted. Keep only
  // its selection for the same holder and exchange again on the next call.
  if (!sameAccount) refs.clear();
  cache.clear();
  creating.clear();
}
export function configureTokenExchange(options: Runtime) {
  resetTokenExchange();
  runtime = options;
}

function personal(row: ICredential, user: string, origin: string) {
  return (
    row.id &&
    row.user_id === user &&
    row.type === 'Token' &&
    (!row.host || row.host === origin) &&
    !row.tags?.length &&
    !Object.keys(row.metadata || {}).length
  );
}
const valid = (row: ICredential) => !row.expired_at || Date.parse(row.expired_at) > Date.now();

// Ordinary API calls select an ID, never the secret returned by creation.
// The existing endpoint does not deduplicate concurrent first-use requests.
export async function setApplication(
  { state, rootState, commit, dispatch }: Context,
  app: IApplication,
  existingOnly = false
) {
  const reference = prefix + ++serial;
  const previous = selected.get(state);
  if (previous) refs.delete(previous);
  selected.set(state, reference);
  commit('setApplication', app);
  if (!app) return commit('setCredential', undefined);
  if (!runtime || !exchangeEnabled()) {
    const grantee = app.role === 'grantee';
    const existing =
      app.credentials?.find((c) => c?.host === window.location.origin) ??
      (grantee ? app.credentials?.find((c) => c?.user_id === rootState?.user?.id) : undefined);
    if (existing || grantee) commit('setCredential', existing);
    else await dispatch('createCredential');
    return;
  }
  commit('setCredential', undefined);
  const auth = runtime.current();
  if (!auth || !app.id) return;
  const version = epoch;
  const active = () =>
    version === epoch &&
    selected.get(state) === reference &&
    runtime?.current()?.account === auth.account &&
    exchangeEnabled();
  try {
    const rows = (app.credentials || []).filter((c) => personal(c, auth.user, auth.origin));
    const usable = rows.filter((c) => valid(c) && (!existingOnly || c.token));
    const row = usable.find((c) => c.host === auth.origin) || usable[0];
    if (existingOnly && row) return commit('setCredential', row);
    let id = row?.id;
    if (!id) {
      if (existingOnly || rows.length || app.role !== 'owner' || app.user_id !== auth.user)
        throw new Error('No eligible credential');
      const key = JSON.stringify([epoch, auth.user, auth.origin, app.id]);
      let first = creating.get(key);
      if (!first) {
        first = runtime
          .post('/credentials/', auth.account, { application_id: app.id, host: auth.origin })
          .then(({ id }) => id)
          .finally(() => creating.delete(key));
        creating.set(key, first);
      }
      id = await first;
    }
    if (!active()) return;
    if (!id || typeof id !== 'string') throw new Error('Invalid credential ID');
    refs.set(reference, { id, user: auth.user, origin: auth.origin, state });
    commit('setCredential', { id, user_id: auth.user, application_id: app.id, host: auth.origin, token: reference });
  } catch (error) {
    if (active()) runtime.failed((error as { status?: number })?.status);
  }
}

// Some legacy consumers store credentials or use another protocol. They
// can only use an existing key for this exact selection, never an API JWT.
export function existingKey(value?: string) {
  if (!value || !isCredentialRef(value)) return value;
  const ref = refs.get(value);
  const auth = runtime?.current();
  if (!ref || !auth || ref.user !== auth.user || ref.origin !== auth.origin || !exchangeEnabled()) return;
  const app = ref.state.application;
  return app?.credentials?.find((row) => row.id === ref.id && personal(row, auth.user, auth.origin) && valid(row))
    ?.token;
}

function validate(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 8192 || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(value)) return false;
  try {
    return JSON.parse(atob(value.split('.')[0].replace(/-/g, '+').replace(/_/g, '/')))?.typ === 'at+jwt';
  } catch {
    return false;
  }
}

export async function resolveServiceToken(value: string): Promise<string> {
  if (!isCredentialRef(value)) return value;
  const auth = runtime?.current();
  const ref = refs.get(value);
  if (!runtime || !auth || !ref || auth.user !== ref.user || auth.origin !== ref.origin || !exchangeEnabled())
    throw new Error('Stale credential');
  const key = JSON.stringify([epoch, ref.user, ref.origin, ref.id]);
  const start = Date.now();
  let entry = cache.get(key);
  if (!entry || entry.renew <= start) {
    const next = {
      renew: Infinity,
      promise: runtime
        .post('/auth/exchange/', auth.account, { credential_id: ref.id })
        .then((ticket) => {
          const ttl = ticket.expires_in * 1000;
          if (
            ticket.token_type !== 'Bearer' ||
            ticket.scope !== 'api.invoke' ||
            !validate(ticket.access_token) ||
            ticket.access_token === auth.account ||
            !Number.isSafeInteger(ticket.expires_in) ||
            ticket.expires_in > 86400 ||
            start + ttl <= Date.now()
          )
            throw new Error('Invalid API session');
          next.renew = start + ttl - Math.min(ttl / 3, 60000);
          return ticket.access_token as string;
        })
        .catch((error) => {
          if (cache.delete(key) && runtime?.current()?.account === auth.account) runtime?.failed(error?.status);
          throw new Error('API session unavailable');
        })
    };
    cache.set(key, next);
    entry = next;
  }
  const token = await entry.promise;
  if (refs.get(value) !== ref || !exchangeEnabled() || runtime.current()?.account !== auth.account)
    throw new Error('Credential changed');
  return token;
}
