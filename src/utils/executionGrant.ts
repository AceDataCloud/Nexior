import type { IApplication, ICredential } from '@/models';

export type GrantTarget = 'api' | 'x402' | 'ws';
export const AUTH_EXCHANGE = '/auth/exchange/';
const maxLifetime: Record<GrantTarget, number> = { api: 86400, x402: 900, ws: 60 };
const audiences: Record<GrantTarget, string> = {
  api: 'https://api.acedata.cloud/',
  x402: 'https://x402.acedata.cloud/',
  ws: 'https://realtime.acedata.cloud/'
};

// Check the response envelope only. Gateway owns verification and authorization.
// Do not decode payload claims or use them for client-side permission decisions.
export function hasAccessTokenHeader(value: unknown): value is string {
  if (
    typeof value !== 'string' ||
    value.length > 8192 ||
    !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(value)
  )
    return false;
  try {
    const header = value.split('.', 1)[0].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(header))?.typ === 'at+jwt';
  } catch {
    return false;
  }
}

type Authority = { account: string; user: string; origin: string };
type Grant = { id: string; credential_id: string; application_id: string; site_id: string; purpose: string };
type Choices = { items: Grant[]; eligible_credential_ids: string[] };
type Ticket = { access_token: string; token_type: string; expires_in: number };
type Runtime = {
  current: () => Authority | undefined;
  feature: (name: string) => boolean;
  request: <T>(path: string, account: string, body?: object) => Promise<T>;
  choose: (app: IApplication, choices: string[]) => Promise<string>;
  offlineConsent: () => Promise<void>;
  bindDevice?: (data: {
    deviceId: string;
    account: string;
    grant: string;
    active: () => boolean;
    issue: () => Promise<{ device_token: string; grant_id: string; expires_in: number }>;
  }) => Promise<void>;
  unavailableSchedule?: () => void;
  failed: (status?: number) => void;
};
let runtime: Runtime | undefined;
let serial = 0;
const prefix = 'studio-ref:';
const pending = new Map<string, Promise<string>>();
const cache = new Map<string, { value: string; renewAt: number }>();
const leases = new Map<string, { auth: Authority; grant: Grant; legacySchedule?: string }>();
const selections = new WeakMap<object, number>();
const currentLease = new WeakMap<object, string>();

export function configureExecutionGrants(options: Runtime) {
  resetExecutionGrants();
  runtime = options;
}

export function resetExecutionGrants() {
  leases.clear();
  pending.clear();
  cache.clear();
}

export function studioExchange() {
  return !!runtime?.feature('api-token-exchange') && runtime.feature('studio-token-exchange');
}

export const isGrantReference = (value?: string) => !!value?.startsWith(prefix);

function matches(auth: Authority) {
  const current = runtime?.current();
  return (
    studioExchange() &&
    current?.account === auth.account &&
    current.user === auth.user &&
    current.origin === auth.origin
  );
}

function release(reference?: string) {
  if (!reference) return;
  leases.delete(reference);
  for (const target of ['api', 'x402']) {
    pending.delete(reference + target);
    cache.delete(reference + target);
  }
}

type Context = {
  state: object;
  rootState: { user?: { id?: string } };
  commit: (mutation: string, value: unknown) => void;
  dispatch: (action: string) => Promise<unknown>;
};

// Service operators historically accept a string. In exchange mode the store only
// gets a local, non-bearer handle. Only a reviewed transport may dereference it.
export async function setApplication({ state, rootState, commit, dispatch }: Context, app: IApplication) {
  const previous = state as { credential?: ICredential; application?: IApplication };
  // Only the previously active, in-memory legacy selection can carry over
  // during a mixed rollout. Never read a key from the new application list.
  const held = previous.credential;
  const heldApp = previous.application?.id;
  const run = ++serial;
  selections.set(state, run);
  release(currentLease.get(state));
  commit('setApplication', app);
  if (!app) {
    commit('setCredential', undefined);
    return;
  }
  if (!studioExchange()) {
    const grantee = app.role === 'grantee';
    const existing =
      app.credentials?.find((c) => c?.host === window.location.origin) ??
      (grantee ? app.credentials?.find((c) => c?.user_id === rootState?.user?.id) : undefined);
    if (existing || grantee) commit('setCredential', existing);
    else await dispatch('createCredential');
    return;
  }

  commit('setCredential', undefined);
  const auth = runtime?.current();
  if (!runtime || !auth || !app.id) return;
  const active = () => selections.get(state) === run && matches(auth);
  const endpoint = '/applications/' + encodeURIComponent(app.id) + '/execution-grants/';
  try {
    const { items, eligible_credential_ids: eligible } = await runtime.request<Choices>(endpoint, auth.account);
    if (!active()) return;
    const ids = [...new Set([...items.map((g) => g.credential_id), ...eligible])];
    if (!ids.length && app.role !== 'owner') throw new Error('No execution grant');
    const id = ids.length > 1 ? await runtime.choose(app, ids) : ids[0];
    if (!active() || (ids.length && !ids.includes(id))) return;
    const grant =
      items.find((g) => g.credential_id === id) ??
      (await runtime.request<Grant>(endpoint, auth.account, id ? { credential_id: id } : {}));
    if (!active()) return;
    if (!grant.id || !grant.credential_id || grant.application_id !== app.id || (id && grant.credential_id !== id))
      throw new Error('Execution grant mismatch');
    const reference = prefix + run;
    const legacySchedule =
      held?.token &&
      held.user_id === auth.user &&
      heldApp === app.id &&
      held.id === grant.credential_id &&
      !isGrantReference(held.token) &&
      !held.token.includes('.') &&
      (!runtime.feature('scheduled-execution-exchange') || !runtime.feature('device-execution-exchange'))
        ? held.token
        : undefined;
    leases.set(reference, { grant, auth, legacySchedule });
    currentLease.set(state, reference);
    const credential: ICredential = {
      id: grant.credential_id,
      user_id: auth.user,
      application_id: app.id,
      token: reference
    };
    commit('setCredential', credential);
  } catch (error) {
    if (active() && error !== 'cancel' && error !== 'close') runtime.failed((error as { status?: number })?.status);
  }
}

export async function resolveServiceToken(
  value: string,
  target: GrantTarget = 'api',
  ws?: { path: string; model: string }
) {
  if (!isGrantReference(value)) return value;
  if (target === 'ws' && (!ws?.model || !ws.path?.startsWith('/'))) throw new Error('Missing WebSocket binding');
  const lease = leases.get(value);
  if (!runtime || !lease || !matches(lease.auth)) throw new Error('Execution grant no longer active');
  const key = value + target;
  const existing = cache.get(key);
  if (target !== 'ws') {
    if (existing && existing.renewAt > Date.now()) return existing.value;
    const inFlight = pending.get(key);
    if (inFlight) return inFlight;
  }
  const { grant, auth } = lease;
  const active = () => leases.get(value) === lease && matches(auth);
  const start = Date.now();
  const exchange = runtime
    .request<Ticket>(AUTH_EXCHANGE, auth.account, {
      credential_id: grant.credential_id,
      audience: audiences[target],
      ...(target === 'ws' ? { path: ws?.path, model: ws?.model } : {})
    })
    .then((ticket) => {
      const ttl = ticket.expires_in * 1000;
      if (
        !active() ||
        ticket.token_type !== 'Bearer' ||
        ticket.access_token === auth.account ||
        !hasAccessTokenHeader(ticket.access_token) ||
        !Number.isSafeInteger(ticket.expires_in) ||
        ticket.expires_in > maxLifetime[target] ||
        start + ttl <= Date.now()
      )
        throw new Error('Execution grant unavailable');
      if (target !== 'ws')
        cache.set(key, {
          value: ticket.access_token,
          renewAt: start + ttl - Math.min(ttl / 3, 60000 + Math.random() * 10000)
        });
      return ticket.access_token;
    })
    .catch((error) => {
      if (active()) {
        const status = (error as { status?: number })?.status;
        if (status === 403 || status === 404) release(value);
        runtime?.failed(status);
      }
      throw new Error('Execution grant unavailable');
    })
    .finally(() => {
      if (target !== 'ws') pending.delete(key);
    });
  if (target !== 'ws') pending.set(key, exchange);
  return exchange;
}

export function canDelegate(reference?: string, local = false) {
  return (
    studioExchange() &&
    isGrantReference(reference) &&
    runtime?.feature('scheduled-execution-exchange') &&
    (!local || runtime?.feature('device-execution-exchange'))
  );
}

export function existingScheduleAccess(reference?: string, local = false) {
  if (!reference || canDelegate(reference, local)) return;
  const lease = leases.get(reference);
  return lease && matches(lease.auth) ? lease.legacySchedule : undefined;
}

export async function scheduledExecution(reference: string, deviceId?: string) {
  if (!isGrantReference(reference)) return {};
  if (!runtime || !canDelegate(reference, !!deviceId)) {
    runtime?.unavailableSchedule?.();
    throw new Error('Scheduled execution is unavailable');
  }
  const lease = leases.get(reference);
  if (!lease || !matches(lease.auth)) throw new Error('No active grant');
  const active = () => !!canDelegate(reference, !!deviceId) && matches(lease.auth) && leases.get(reference) === lease;
  await runtime.offlineConsent();
  if (!active()) throw new Error('Grant changed');
  if (deviceId) {
    const context = runtime;
    if (!context.bindDevice) throw new Error('Unsupported scheduler');
    await context.bindDevice({
      deviceId,
      account: lease.auth.user,
      grant: lease.grant.id,
      active,
      issue: () =>
        context.request('/credentials/device-grants/', lease.auth.account, {
          grant_id: lease.grant.id,
          device_id: deviceId
        })
    });
    if (!active()) throw new Error('Grant changed');
  }
  return { execution_mode: 'delegated' };
}

export function delegatedPoivelle() {
  return studioExchange() && runtime?.feature('poivelle-execution-exchange') === true;
}
