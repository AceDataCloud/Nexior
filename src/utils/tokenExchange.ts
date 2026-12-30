import type { IApplication, ICredential } from '@/models';

type Target = 'api' | 'x402' | 'ws';
type Runtime = {
  enabled: () => boolean;
  current: () => { user: string; account: string; origin: string } | undefined;
  post: (path: '/auth/exchange/' | '/credentials/', account: string, body: object) => Promise<any>;
  select: (rows: ICredential[]) => Promise<string>;
  failed: (status?: number) => void;
};
let runtime: Runtime | undefined;
let epoch = 0;
let serial = 0;
const prefix = 'credential-ref:';
const selected = new WeakMap<object, number>();
const cache = new Map<string, { renew: number; expires: number; promise: Promise<string> }>();
const refs = new Map<string, { id: string; user: string; origin: string }>();
const currentRef = new WeakMap<object, string>();
const pending = new Map<string, Promise<string>>();

export const exchangeEnabled = () => runtime?.enabled() === true;
export const isCredentialRef = (token?: string) => !!token?.startsWith(prefix);
export function resetTokenExchange() {
  epoch++;
  refs.clear();
  cache.clear();
  pending.clear();
}
export function configureTokenExchange(options: Runtime) {
  resetTokenExchange();
  runtime = options;
}

type Context = {
  state: object;
  rootState: { user?: { id?: string } };
  commit: (name: string, value: unknown) => void;
  dispatch: (action: string) => Promise<unknown>;
};

// The reference fits existing operator signatures but cannot authorize a request.
// Only the network boundary can turn it into a short-lived bearer.
export async function setApplication({ state, rootState, commit, dispatch }: Context, app: IApplication) {
  const current = ++serial;
  selected.set(state, current);
  const previous = currentRef.get(state);
  if (previous) refs.delete(previous);
  commit('setApplication', app);
  if (!app) return commit('setCredential', undefined);
  const grantee = app.role === 'grantee';
  if (!runtime || !exchangeEnabled()) {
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
    selected.get(state) === current &&
    runtime?.current()?.account === auth.account &&
    exchangeEnabled();
  try {
    const held = (app.credentials || []).filter((c) => c.user_id === auth.user && (!c.host || c.host === auth.origin));
    const usable = held.filter((c) => c.exchange_eligible === true && c.id);
    const site = usable.filter((c) => c.host === auth.origin);
    const choices = site.length ? site : usable;
    let id = choices[0]?.id;
    if (choices.length > 1) id = await runtime.select(choices);
    if (!choices.length) {
      // Managed and OAuth rows are never interactive choices. The owner
      // bootstrap endpoint enforces the same restriction under a row lock.
      const hasPersonal = held.some((row) => !row.tags?.length && !Object.keys(row.metadata || {}).length);
      if (grantee || app.role !== 'owner' || app.user_id !== auth.user || hasPersonal)
        throw new Error('No eligible credential');
      const created = await runtime.post('/credentials/', auth.account, {
        application_id: app.id,
        host: auth.origin,
        exchange_only: true
      });
      if (created?.exchange_eligible !== true || created.host !== auth.origin || created.user_id !== auth.user)
        throw new Error('No eligible credential');
      id = created.id;
    }
    if (!active() || !id || (choices.length && !choices.some((c) => c.id === id))) return;
    const reference = prefix + current;
    refs.set(reference, { id, user: auth.user, origin: auth.origin });
    currentRef.set(state, reference);
    commit('setCredential', { id, user_id: auth.user, application_id: app.id, host: auth.origin, token: reference });
  } catch (error) {
    if (active() && error !== 'cancel' && error !== 'close') runtime.failed((error as { status?: number })?.status);
  }
}

const scope = { api: 'api.invoke', x402: 'x402.identity', ws: 'realtime.connect' };
// Only the credential ID is retained on the desktop. Reauthorization on
// cold start still requires the current login and a fresh Auth exchange.
export function restoreSchedulerReference(id: string, user: string) {
  const current = runtime?.current();
  if (!exchangeEnabled() || !current || current.origin !== 'app://bundle' || current.user !== user || !id) return;
  const reference = prefix + ++serial;
  refs.set(reference, { id, user, origin: current.origin });
  return reference;
}

const maxAge = { api: 86400, x402: 900, ws: 60 };
function validate(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 8192 || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(value)) return false;
  try {
    return JSON.parse(atob(value.split('.')[0].replace(/-/g, '+').replace(/_/g, '/')))?.typ === 'at+jwt';
  } catch {
    return false;
  }
}

export async function resolveServiceToken(
  value: string,
  target: Target = 'api',
  ws?: { path: string; model: string }
): Promise<string> {
  if (!isCredentialRef(value)) return value;
  const auth = runtime?.current();
  const ref = refs.get(value);
  if (!ref) throw new Error('Stale credential');
  const { user, origin, id } = ref;
  const active = () => refs.get(value) === ref && exchangeEnabled() && runtime?.current()?.account === auth?.account;
  if (!runtime || !auth || !active() || auth.user !== user || auth.origin !== origin || !id)
    throw new Error('Credential changed');
  const key = JSON.stringify([epoch, user, origin, id, target]);
  const start = Date.now();
  const entry = cache.get(key);
  if (entry && entry.renew > start) {
    const token = await entry.promise;
    if (!active()) throw new Error('Credential changed');
    return token;
  }
  const inFlight = pending.get(key);
  if (inFlight) {
    const result = await inFlight;
    if (!active()) throw new Error('Credential changed');
    return result;
  }
  const body: Record<string, string> = { credential_id: id };
  if (target === 'x402') body.audience = 'https://x402.acedata.cloud/';
  if (target === 'ws') {
    if (!ws?.model || !ws.path.startsWith('/')) throw new Error('Invalid realtime request');
    Object.assign(body, { audience: 'https://realtime.acedata.cloud/', path: ws.path, model: ws.model });
  }
  const promise = runtime
    .post('/auth/exchange/', auth.account, body)
    .then((ticket) => {
      const ttl = ticket.expires_in * 1000;
      if (
        !active() ||
        ticket.token_type !== 'Bearer' ||
        ticket.scope !== scope[target] ||
        !validate(ticket.access_token) ||
        ticket.access_token === auth.account ||
        !Number.isSafeInteger(ticket.expires_in) ||
        ticket.expires_in > maxAge[target] ||
        start + ttl <= Date.now()
      )
        throw new Error('Invalid API session');
      if (target !== 'ws')
        cache.set(key, {
          expires: start + ttl,
          promise: Promise.resolve(ticket.access_token),
          renew: start + ttl - Math.min(ttl / 3, 60000 + Math.random() * 10000)
        });
      return ticket.access_token;
    })
    .catch((error) => {
      if (active()) runtime?.failed(error?.status);
      throw new Error('API session unavailable');
    })
    .finally(() => {
      pending.delete(key);
    });
  if (target !== 'ws') pending.set(key, promise);
  const result = await promise;
  if (!active()) throw new Error('Credential changed');
  return result;
}

// The renderer alone owns the login session. Send a service token to the
// desktop scheduler only while its original credential is still selected.
export async function schedulerSession(reference: string) {
  const token = await resolveServiceToken(reference);
  const ref = refs.get(reference);
  if (!ref) throw new Error('Stale credential');
  const entry = cache.get(JSON.stringify([epoch, ref.user, ref.origin, ref.id, 'api']));
  if (!entry || entry.expires <= Date.now()) throw new Error('Expired API session');
  return { token, expires: entry.expires, credential: ref.id, user: ref.user };
}
