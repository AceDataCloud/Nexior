import type { IApplication, ICredential } from '@/models';

type Login = { user: string; account: string; origin: string };
type Runtime = {
  enabled: () => boolean;
  current: () => Login | undefined;
  scheduled?: (local: boolean) => boolean;
  post: (
    path: '/auth/scheduled-grants/' | '/auth/exchange/' | '/credentials/',
    account: string,
    body: object
  ) => Promise<any>;
  failed: (status?: number) => void;
};
type Context = {
  state: { application?: IApplication; credential?: ICredential };
  rootState: { user?: { id?: string } };
  commit: (name: string, value: unknown) => void;
  dispatch: (action: string) => Promise<unknown>;
};

let runtime: Runtime | undefined;
const selections = new Map<Context['state'], { commit: Context['commit']; appId: string; id?: string }>();
const firstUse = new Map<string, Promise<ICredential>>();
const tickets = new Map<string, { renew: number; promise: Promise<string> }>();

export function resetTokenExchange(sameAccount = false) {
  tickets.clear();
  firstUse.clear();
  for (const [state, selection] of selections) {
    if (sameAccount && state.credential?.token_once) continue;
    selections.delete(state);
    if (state.credential?.token_once) selection.commit('setCredential', undefined);
  }
}

export function configureTokenExchange(options: Runtime) {
  resetTokenExchange();
  runtime = options;
}

// Identify the transport only. Gateway authenticates the signature and claims.
export function isApiToken(value?: string): boolean {
  if (!value || value.length > 8192 || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(value)) return false;
  try {
    const header = value.split('.')[0].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(header))?.typ === 'at+jwt';
  } catch {
    return false;
  }
}

// A short-lived API JWT must never become a scheduled, wallet or desktop key.
export const existingKey = (value?: string) => (isApiToken(value) ? undefined : value);

function exchange(login: Login, id: string) {
  if (!runtime) throw new Error('Exchange unavailable');
  const key = JSON.stringify([login.user, login.origin, id]);
  const start = Date.now();
  const cached = tickets.get(key);
  if (cached && cached.renew > start) return cached.promise;
  const next = {
    renew: Infinity,
    promise: runtime
      .post('/auth/exchange/', login.account, { credential_id: id })
      .then((data) => {
        const ttl = data.expires_in * 1000;
        if (
          data.token_type !== 'Bearer' ||
          data.scope !== 'api.invoke' ||
          typeof data.access_token !== 'string' ||
          !isApiToken(data.access_token) ||
          data.access_token === login.account ||
          !Number.isSafeInteger(data.expires_in) ||
          data.expires_in > 86400 ||
          start + ttl <= Date.now()
        )
          throw new Error('Invalid API token');
        next.renew = start + ttl - Math.min(ttl / 3, 60000);
        return data.access_token as string;
      })
      .catch((error) => {
        if (tickets.get(key) === next) tickets.delete(key);
        throw error;
      })
  };
  tickets.set(key, next);
  return next.promise;
}

// Each service owns its selection. Two services using the same global
// credential can share a still-valid exchange, including an in-flight one.
export async function setApplication(
  { state, rootState, commit, dispatch }: Context,
  app: IApplication,
  existingOnly = false
) {
  selections.delete(state);
  commit('setApplication', app);
  if (!app) return commit('setCredential', undefined);
  const user = rootState.user?.id;
  const origin = window.location.origin;
  const held = (app.credentials || []).filter((c) => c.user_id === user && (!c.host || c.host === origin));
  const personal = held.filter(
    (c) => c.id && c.type === 'Token' && !c.tags?.length && !Object.keys(c.metadata || {}).length
  );
  const usable = personal.filter((c) => !c.expired_at || Date.parse(c.expired_at) > Date.now());
  let row: ICredential | undefined = usable.find((c) => c.host === origin) || usable[0];
  const once = runtime?.enabled() === true;
  if (!once && !personal.some((c) => c.token_once)) {
    const legacy =
      app.credentials?.find((c) => c?.host === origin && !c.token_once && (!c.user_id || c.user_id === user)) ??
      (app.role === 'grantee' ? held.find((c) => !c.token_once) : undefined);
    if (legacy || app.role === 'grantee') return commit('setCredential', legacy);
    if (!runtime?.current()) return dispatch('createCredential');
  }
  const login = runtime?.current();
  if (!runtime || !login || login.user !== user || !app.id || (existingOnly && (once || row?.token_once))) {
    return commit('setCredential', undefined);
  }
  const selection = { commit, appId: app.id, id: row?.id };
  selections.set(state, selection);
  const active = () =>
    selections.get(state) === selection &&
    runtime?.current()?.account === login.account &&
    state.application?.id === app.id;
  if (!row || state.credential?.id !== row.id || !state.credential?.token_once) commit('setCredential', undefined);
  try {
    const key = JSON.stringify([user, login.origin, app.id]);
    if (row) firstUse.delete(key);
    else {
      if (personal.length || app.role !== 'owner' || app.user_id !== user) throw new Error('No eligible credential');
      let pending = firstUse.get(key);
      if (!pending) {
        // Another service can still hold the list from before creation. Keep
        // just the new ID until a fresh application contains the credential.
        const created = runtime.post('/credentials/', login.account, { application_id: app.id, host: login.origin });
        pending = created
          .then((result: ICredential) => {
            if (result.id && (once || result.token_once)) return { id: result.id, token_once: true };
            if (firstUse.get(key) === pending) firstUse.delete(key);
            if (!result.id && (once || result.token_once)) throw new Error('Missing credential ID');
            return result;
          })
          .catch((error) => {
            if (firstUse.get(key) === pending) firstUse.delete(key);
            throw error;
          });
        firstUse.set(key, pending);
      }
      row = await pending;
      if (!active()) return;
    }
    // A protected 201 can contain both token_once and a plaintext token.
    // Never copy the response or attach the exchanged JWT to app.credentials.
    if (!once && !row.token_once) {
      selections.delete(state);
      return commit('setCredential', row);
    }
    if (existingOnly || !row.id) throw new Error('No eligible credential');
    selection.id = row.id;
    const token = await exchange(login, row.id);
    if (active())
      commit('setCredential', {
        id: row.id,
        application_id: app.id,
        user_id: user,
        host: login.origin,
        token_once: true,
        token
      });
  } catch (error) {
    if (active()) {
      commit('setCredential', undefined);
      runtime.failed((error as { status?: number })?.status);
    }
  }
}

// Normal calls use the JWT already held by the store. Renew only near expiry.
export async function resolveServiceToken(value: string): Promise<string> {
  if (!isApiToken(value)) return value;
  const login = runtime?.current();
  const match = [...selections].find(
    ([state, selected]) =>
      state.credential?.token === value &&
      state.credential.user_id === login?.user &&
      state.application?.id === selected.appId
  );
  if (!match || !login || !match[1].id) throw new Error('Stale credential');
  const [state, selection] = match;
  const token = await exchange(login, match[1].id).catch((error) => {
    if (selections.get(state) === selection && runtime?.current()?.account === login.account)
      runtime.failed(error?.status);
    throw new Error('API token unavailable');
  });
  if (runtime?.current()?.account !== login.account || selections.get(state) !== selection)
    throw new Error('Credential changed');
  if (token !== value) {
    for (const [module, current] of selections) {
      if (module.credential?.token === value && module.application?.id === current.appId)
        current.commit('setCredential', { ...module.credential, token });
    }
  }
  return token;
}

// Balance refreshes must not create credentials. Only reselect on a policy change.
export function becameWriteOnly(credential: ICredential | undefined, fresh: IApplication): boolean {
  return (
    !!credential?.id &&
    !credential.token_once &&
    !!fresh.credentials?.some((row) => row.id === credential.id && row.token_once === true)
  );
}

export const scheduledEnabled = (local = false) => runtime?.scheduled?.(local) === true;

// A consent is for one wire operation, not a reusable service credential.
export async function scheduledConsent(value: string, kind: 'cloud' | 'local' | 'device', body: object | string) {
  const login = runtime?.current();
  const match = [...selections].find(
    ([state, selection]) =>
      state.credential?.token === value &&
      state.credential.user_id === login?.user &&
      state.credential.id === selection.id &&
      state.application?.id === selection.appId
  );
  if (!runtime || !login || !isApiToken(value) || !match || !match[1].id || !scheduledEnabled(kind !== 'cloud'))
    throw new Error('Scheduled consent unavailable');
  const [state, selected] = match;
  const active = () =>
    runtime?.current()?.account === login.account &&
    selections.get(state) === selected &&
    state.credential?.id === selected.id &&
    state.application?.id === selected.appId &&
    scheduledEnabled(kind !== 'cloud');
  const source =
    typeof body === 'string'
      ? body
      : JSON.stringify(body, (_, entry) =>
          entry && typeof entry === 'object' && !Array.isArray(entry)
            ? Object.fromEntries(
                Object.keys(entry)
                  .sort()
                  .map((k) => [k, entry[k]])
              )
            : entry
        );
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(source));
  const intent = Array.from(new Uint8Array(hash), (n) => n.toString(16).padStart(2, '0')).join('');
  if (!active()) throw new Error('Credential changed');
  const response = await runtime.post('/auth/scheduled-grants/', login.account, {
    action: 'consent',
    application_id: selected.appId,
    credential_id: selected.id,
    kind,
    intent
  });
  if (
    !active() ||
    typeof response?.subject_token !== 'string' ||
    !/^[\w-]{43}$/.test(response.subject_token) ||
    response.expires_in !== 120
  )
    throw new Error('Invalid scheduled consent');
  return { proof: response.subject_token as string, account: login.user, credentialId: match[1].id };
}
