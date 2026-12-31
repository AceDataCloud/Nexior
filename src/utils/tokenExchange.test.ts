import axios from 'axios';
import { installServiceRequestAuthGuard } from './requestAuth';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  becameWriteOnly,
  configureTokenExchange,
  isApiToken,
  resetTokenExchange,
  existingKey,
  resolveServiceToken,
  scheduledEnabled,
  setApplication
} from './tokenExchange';
import { cleanCredentialStorage, credentialSnapshot } from './credentialStorage';
import type { IApplication, ICredential, ICredentialType } from '@/models';

// The scheduled operator only needs site identity, not the browser UI barrel.
vi.mock('@/utils', () => ({ currentSiteOrigin: () => 'studio.example' }));

const post = vi.fn(),
  failed = vi.fn();
const origin = 'https://studio.example';
const row = { id: 'credential', host: origin, user_id: 'holder', type: 'Token' as ICredentialType };
const app: IApplication = { id: 'app', user_id: 'holder', role: 'owner', credentials: [row] };
const ticket = {
  access_token: 'eyJ0eXAiOiJhdCtqd3QifQ.e30.c2ln',
  token_type: 'Bearer',
  expires_in: 60,
  scope: 'api.invoke'
};
let enabled = true;
let account = 'account';
const context = () => {
  const state: { application?: IApplication; credential?: ICredential } = {};
  return {
    state,
    rootState: { user: { id: 'holder' } },
    commit: vi.fn((name: string, value: any) => {
      if (name === 'setApplication') state.application = value;
      if (name === 'setCredential') state.credential = value;
    }),
    dispatch: vi.fn()
  };
};
async function select(ctx = context(), application = app) {
  await setApplication(ctx, application);
  return ctx.commit.mock.calls.at(-1)?.[1]?.token;
}
beforeEach(() => {
  vi.useFakeTimers();
  vi.resetAllMocks();
  vi.stubGlobal('window', { location: { origin } });
  account = 'account';
  enabled = true;
  configureTokenExchange({
    enabled: () => enabled,
    current: () => ({ origin, account, user: 'holder' }),
    post,

    failed
  });
  post.mockResolvedValue(ticket);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
it('keeps the ordinary key path for unprotected credentials and first use', async () => {
  enabled = false;
  const legacy = { ...row, token: 'saved' };
  expect(await select(context(), { ...app, credentials: [legacy] })).toBe('saved');
  expect(await select(context(), { ...app, role: 'grantee', credentials: [{ ...legacy, host: '' }] })).toBe('saved');
  expect(post).not.toHaveBeenCalled();
  post.mockResolvedValueOnce(legacy);
  expect(await select(context(), { ...app, credentials: [] })).toBe('saved');
  expect(post).toHaveBeenCalledExactlyOnceWith('/credentials/', account, { application_id: app.id, host: origin });
});

it('exchanges the marked row even when config is unavailable or the rollout was rolled back', async () => {
  enabled = false;
  const ctx = context();
  const marked = { ...row, token_once: true };
  const token = await select(ctx, { ...app, credentials: [marked] });
  expect(token).toBe(ticket.access_token);
  expect(ctx.state.credential).toMatchObject({
    id: row.id,
    application_id: app.id,
    user_id: row.user_id,
    token_once: true,
    token
  });
  expect(marked).not.toHaveProperty('token');
  expect(post).toHaveBeenCalledExactlyOnceWith('/auth/exchange/', account, { credential_id: row.id });
});

it('recognizes a protected 201 before reading its plaintext key, even with a stale config', async () => {
  enabled = false;
  const ctx = context();
  post.mockResolvedValueOnce({
    id: 'created',
    token_once: true,
    get token() {
      throw new Error('secret read');
    }
  });
  expect(await select(ctx, { ...app, credentials: [] })).toBe(ticket.access_token);
  expect(post).toHaveBeenLastCalledWith('/auth/exchange/', account, { credential_id: 'created' });
});

it('separates selected applications and reuses a shared credential across stores', async () => {
  const suno = context(),
    video = context();
  const shared = { ...app, credentials: [{ ...row, token_once: true }] };
  await Promise.all([setApplication(suno, shared), setApplication(video, shared)]);
  expect(post).toHaveBeenCalledOnce();
  expect(suno.state.credential?.token).toBe(ticket.access_token);
  expect(video.state.credential).not.toBe(suno.state.credential);
  const next = { ...ticket, access_token: ticket.access_token + 'B' };
  post.mockResolvedValueOnce(next);
  await setApplication(suno, { ...app, id: 'b', credentials: [{ ...row, id: 'other', token_once: true }] });
  expect(post).toHaveBeenCalledTimes(2);
  expect(post).toHaveBeenLastCalledWith('/auth/exchange/', account, { credential_id: 'other' });
  expect(suno.state.credential).toMatchObject({ id: 'other', application_id: 'b', token: next.access_token });
  expect(video.state.credential?.token).toBe(ticket.access_token);
  await setApplication(suno, shared);
  expect(post).toHaveBeenCalledTimes(2);
  expect(suno.state.credential?.token).toBe(ticket.access_token);
});
it('selects matching site before general keys and excludes delegated, managed and foreign rows', async () => {
  const ref = await select(context(), {
    ...app,
    credentials: [
      { ...row, id: 'managed', metadata: { purpose: 'managed_execution' } },
      { ...row, id: 'oauth', metadata: { oauth_delegation: {} } },
      { ...row, id: 'mcp', tags: ['mcp'] },
      { ...row, id: 'expired', expired_at: '2000-01-01T00:00:00Z' },
      { ...row, id: 'general', host: '' },
      { ...row, id: 'other', user_id: 'other' },
      { ...row, id: 'different', host: 'https://other.example' },
      row
    ]
  });
  expect(isApiToken(ref)).toBe(true);
  await resolveServiceToken(ref);
  expect(post).toHaveBeenCalledExactlyOnceWith('/auth/exchange/', 'account', { credential_id: 'credential' });
});
it('honours a granted hostless ID and never creates a replacement after an exchange denial', async () => {
  post.mockRejectedValueOnce({ status: 403 });
  const ref = await select(context(), {
    ...app,
    role: 'grantee',
    user_id: 'owner',
    credentials: [{ ...row, host: '', token: 'old' }]
  });
  expect(ref).toBeUndefined();
  expect(failed).toHaveBeenCalledWith(403);
  expect(post).toHaveBeenCalledExactlyOnceWith('/auth/exchange/', 'account', { credential_id: 'credential' });
});
it('copies only the ID from an ordinary first-use creation and coalesces concurrent requests', async () => {
  await select(context(), { ...app, role: 'grantee', credentials: [] });
  await select(context(), { ...app, credentials: [{ ...row, expired_at: '2000-01-01T00:00:00Z' }] });
  await setApplication(context(), { ...app, credentials: [] }, true);
  expect(post).not.toHaveBeenCalled();
  post.mockResolvedValueOnce({ id: 'first', token: 'do-not-use' });
  const ctx = context();
  const [ref] = await Promise.all([
    select(ctx, { ...app, credentials: [] }),
    select(context(), { ...app, credentials: [] })
  ]);
  expect(isApiToken(ref)).toBe(true);
  expect(existingKey(ref)).toBeUndefined();
  expect(JSON.stringify(ctx.commit.mock.calls)).not.toContain('do-not-use');
  expect(post).toHaveBeenNthCalledWith(1, '/credentials/', 'account', { application_id: 'app', host: origin });
  expect(post).toHaveBeenCalledTimes(2);
  await resolveServiceToken(ref);
  expect(post).toHaveBeenLastCalledWith('/auth/exchange/', 'account', { credential_id: 'first' });
});
it('reuses the ID after first use when another store still has the pre-creation application list', async () => {
  const initial = { ...app, credentials: [] };
  post.mockResolvedValueOnce({
    id: 'new',
    token_once: true,
    get token() {
      throw new Error('secret read');
    }
  });
  const suno = context(),
    video = context();
  await setApplication(suno, initial);
  await setApplication(video, initial);
  await setApplication(suno, initial);
  expect(post).toHaveBeenCalledTimes(2);
  expect(suno.state.credential?.id).toBe('new');
  expect(video.state.credential?.token).toBe(ticket.access_token);
  expect(initial.credentials).toEqual([]);
});
it('coalesces concurrent calls and renews before expiry', async () => {
  const ctx = context();
  const ref = await select(ctx);
  await Promise.all([resolveServiceToken(ref), resolveServiceToken(ref)]);
  expect(post).toHaveBeenCalledOnce();
  vi.advanceTimersByTime(46000);
  const next = { ...ticket, access_token: ticket.access_token + 'renewed' };
  post.mockResolvedValueOnce(next);
  expect(await resolveServiceToken(ref)).toBe(next.access_token);
  expect(ctx.state.credential?.token).toBe(next.access_token);
  expect(post).toHaveBeenCalledTimes(2);
  expect(await resolveServiceToken('manual')).toBe('manual');
});
it('loads both Studio scheduled tabs through the real operators without persisting the JWT on creation', async () => {
  const { scheduledTasksOperator: tasks } = await import('@/operators/scheduledTasks');
  const previous = axios.defaults.adapter;
  const off = installServiceRequestAuthGuard();
  const actions: string[] = [];
  axios.defaults.adapter = async (config) => {
    expect(config.headers.get('Authorization')).toBe('Bearer ' + ticket.access_token);
    const { action } = JSON.parse(config.data);
    actions.push(action);
    return { data: { items: [{ id: action }], count: 1 }, status: 200, statusText: 'OK', headers: {}, config };
  };
  try {
    const token = await select();
    expect((await tasks.listTasks(token)).items[0].id).toBe('retrieve_batch');
    expect((await tasks.listAllRuns(token)).items[0].id).toBe('retrieve_runs_batch');
    await expect(
      tasks.createTask(token, {
        name: 'test',
        schedule: { type: 'once', at: 1, tz: 'UTC' },
        template: { model: 'test', question: 'test' }
      })
    ).rejects.toMatchObject({ code: 'credential_not_ready' });
    await expect(
      tasks.instantiateTemplate(token, { template_id: 'test', version: 1, inputs: {} })
    ).rejects.toMatchObject({ code: 'credential_not_ready' });
    expect(actions).toEqual(['retrieve_batch', 'retrieve_runs_batch']);
  } finally {
    off();
    axios.defaults.adapter = previous;
  }
});

it('allows existing scheduled tasks and history through the HTTP guard and renews before polling', async () => {
  const client = axios.create();
  installServiceRequestAuthGuard(client);
  const sent = vi.fn();
  client.defaults.adapter = async (config) => {
    sent(JSON.parse(config.data).action, config.headers.get('authorization'));
    return { data: {}, status: 200, statusText: 'OK', headers: {}, config };
  };
  const token = await select();
  const send = (action: string) =>
    client.post(
      'https://api.acedata.cloud/aichat2/scheduled-tasks',
      { action },
      {
        headers: { Authorization: 'Bearer ' + token }
      }
    );
  for (const action of [
    'retrieve_batch',
    'retrieve',
    'retrieve_runs',
    'retrieve_runs_batch',
    'retrieve_authorizable_skills',
    'retrieve_template_batch',
    'retrieve_template',
    'preview_template',
    'update',
    'enable',
    'delete',
    'trigger',
    'trigger_selected'
  ]) {
    const result = await send(action);
    expect(sent).toHaveBeenLastCalledWith(action, 'Bearer ' + token);
    expect(result.config.headers.has('Authorization')).toBe(false);
  }
  expect(post).toHaveBeenCalledOnce();
  vi.advanceTimersByTime(46000);
  post.mockResolvedValueOnce({ ...ticket, access_token: token + 'renewed' });
  await send('retrieve_runs_batch');
  expect(sent).toHaveBeenLastCalledWith('retrieve_runs_batch', 'Bearer ' + token + 'renewed');
  expect(post).toHaveBeenCalledTimes(2);
});

it('does not send short bearers for new schedules, daemon or unknown actions', async () => {
  const client = axios.create({ baseURL: 'https://api.acedata.cloud' });
  installServiceRequestAuthGuard(client);
  const adapter = vi.fn();
  client.defaults.adapter = adapter;
  const headers = { Authorization: 'Bearer ' + (await select()) };
  for (const action of ['create', 'instantiate_template', 'claim_local_run', 'future_action', undefined]) {
    await expect(client.post('/aichat2/scheduled-tasks/?x=1', { action }, { headers })).rejects.toMatchObject({
      code: 'credential_not_ready'
    });
  }
  expect(adapter).not.toHaveBeenCalled();
});

it('keeps legacy scheduled and wallet calls working, and scrubs HTTP headers', async () => {
  const client = axios.create();
  installServiceRequestAuthGuard(client);
  const send = vi.fn();
  client.defaults.adapter = async (config) => {
    send(config.headers.get('authorization'));
    return { data: {}, status: 200, statusText: 'OK', headers: {}, config };
  };
  const api = 'https://api.acedata.cloud';
  const wallet = 'https://x402.acedata.cloud';
  const request = (token: string, url: string) =>
    client.post(url, {}, { headers: { authorization: 'Bearer ' + token } });
  const ref = await select(context(), { ...app, credentials: [{ ...row, token: 'old' }] });
  expect(existingKey(ref)).toBeUndefined();
  await request('old', api + '/aichat2/scheduled-tasks');
  await request('old', wallet + '/suno/audios');
  await expect(request(ref, 'https://other.example/api')).rejects.toThrow();
  const hidden = await select();
  await expect(request(hidden, api + '/aichat2/scheduled-tasks')).rejects.toThrow();
  await expect(request(hidden, wallet + '/suno/audios')).rejects.toThrow();
  expect(post).toHaveBeenCalledOnce();
  const result = await request(hidden, api + '/suno/tasks');
  expect(result.config.headers.get('authorization')).toBeUndefined();
  expect(send.mock.calls.map(([h]) => h)).toEqual(['Bearer old', 'Bearer old', 'Bearer ' + ticket.access_token]);
  expect(post).toHaveBeenCalledOnce();
});
it('renews a retained selection after same-account reauthentication without reusing its bearer', async () => {
  const ref = await select();
  await resolveServiceToken(ref);
  account = 'renewed';
  resetTokenExchange(true);
  await resolveServiceToken(ref);
  expect(post).toHaveBeenCalledTimes(2);
  expect(post).toHaveBeenLastCalledWith('/auth/exchange/', 'renewed', { credential_id: 'credential' });
  resetTokenExchange();
  await expect(resolveServiceToken(ref)).rejects.toThrow();
});
it('discards late responses when the service switches application or logs out', async () => {
  const ctx = context();
  let finish!: (data: typeof ticket) => void;
  post.mockReturnValueOnce(
    new Promise((resolve) => {
      finish = resolve;
    })
  );
  const late = setApplication(ctx, app);
  const b = { ...app, id: 'b', credentials: [{ ...row, id: 'new' }] };
  await setApplication(ctx, b);
  finish({ ...ticket, access_token: ticket.access_token + 'late' });
  await late;
  expect(ctx.state.credential?.id).toBe('new');
  expect(ctx.state.credential?.token).toBe(ticket.access_token);
  resetTokenExchange();
  expect(ctx.state.credential).toBeUndefined();
  await expect(resolveServiceToken(ticket.access_token)).rejects.toThrow();
});
it.each([
  { access_token: 'not-a-token' },
  { expires_in: 0 },
  { expires_in: '900' },
  { token_type: 'Other' },
  { scope: 'platform.manage' },
  { access_token: 'eyJ0eXAiOiJKV1QifQ.e30.c2ln' }
])('never substitutes login or legacy credentials after invalid responses %j', async (invalid) => {
  post.mockResolvedValue({ ...ticket, ...invalid });
  expect(await select()).toBeUndefined();
  expect(failed).toHaveBeenCalledOnce();
  expect(post).toHaveBeenCalledOnce();
});
it('clears service snapshots only after a fresh server opt-in', () => {
  const saved = {
    token: { access: 'login' },
    setting: { application: { name: 'unrelated' } },
    chat: {
      application: { id: 'app', credentials: [{ token: 'old' }] },
      credential: { token: 'old' },
      applications: [{ credentials: [{ token: 'old' }] }],
      draft: 'draft'
    }
  };
  const raw = JSON.stringify(saved);
  expect(JSON.parse(cleanCredentialStorage(raw)!)).toEqual(saved);
  expect(JSON.parse(cleanCredentialStorage(raw, true)!)).toEqual({
    token: saved.token,
    setting: saved.setting,
    chat: { application: { id: 'app' }, draft: 'draft' }
  });
});

it('preserves legacy offline keys and settings without trusting a cached exchange flag', () => {
  const config = { features: { other: true, 'api-key-once': true }, region: 'CN' };
  const chat = { credential: { token: 'legacy' }, applications: [{ id: 'app', credentials: [{ token: 'legacy' }] }] };
  const expected = { chat, config: { features: { other: true }, region: 'CN' } };
  expect(JSON.parse(cleanCredentialStorage(JSON.stringify({ config, chat }))!)).toEqual(expected);
  expect(credentialSnapshot({ config, chat }, false)).toEqual(expected);
  expect(config.features['api-key-once']).toBe(true);
});
it.each([ticket.access_token])('never persists service JWTs during rollback', (token) => {
  const root = {
    token: { access: 'login' },
    chat: {
      credential: { token },
      application: { id: 'app', credentials: [{ token }] },
      applications: [{ credentials: [{ token }] }]
    }
  };
  const expected = { token: root.token, chat: { application: { id: 'app' } } };
  expect(JSON.parse(cleanCredentialStorage(JSON.stringify(root))!)).toEqual(expected);
  expect(credentialSnapshot(root, false)).toEqual(expected);
});

it('exchanges only on a change to the selected row during balance refresh', () => {
  const original = { ...row, token: 'old' };
  expect(becameWriteOnly(original, app)).toBe(false);
  const fresh = { ...app, credentials: [{ ...row, token_once: true }] };
  expect(becameWriteOnly(original, fresh)).toBe(true);
  expect(becameWriteOnly({ ...original, id: 'other' }, fresh)).toBe(false);
  expect(becameWriteOnly({ ...original, token_once: true }, fresh)).toBe(false);
});
it('protects different holders independently and keeps an existing legacy selection usable', async () => {
  enabled = false;
  const own = { ...row, id: 'mine', token: 'unprotected' };
  const shared = { ...row, user_id: 'grantee', token_once: true };
  expect(await select(context(), { ...app, credentials: [shared, own] })).toBe('unprotected');
  expect(post).not.toHaveBeenCalled();
});

it('uses the Token Once rollout, binds each delegated request to its wire intent and scrubs the consent', async () => {
  const { createHash, webcrypto } = await import('node:crypto');
  vi.stubGlobal('crypto', webcrypto);
  const token = await select();
  const client = axios.create();
  installServiceRequestAuthGuard(client);
  const body = {
    execution_mode: 'delegated',
    action: 'update_delegated',
    id: 't',
    template: { question: 'test', model: 'm' }
  };
  const request = (extra = {}) =>
    client.post(
      'https://api.acedata.cloud/aichat2/scheduled-tasks',
      { ...body, ...extra },
      { headers: { Authorization: 'Bearer ' + token } }
    );
  const proof = 'a'.repeat(43);
  client.defaults.adapter = async (config) => {
    expect(JSON.parse(config.data)).toEqual({ ...body, delegation: { secret: proof } });
    return { data: {}, status: 200, statusText: 'OK', headers: {}, config };
  };
  // Even if a valid exchanged JWT remains after rollback, only the live
  // api-key-once decision can start a new delegation.
  enabled = false;
  expect(scheduledEnabled()).toBe(false);
  await expect(request()).rejects.toThrow();
  expect(post).toHaveBeenCalledTimes(1);
  enabled = true;
  expect(scheduledEnabled()).toBe(true);
  await expect(request({ execution: 'local' })).rejects.toThrow();
  await expect(request({ delegation: { secret: proof } })).rejects.toThrow();
  post.mockResolvedValueOnce({ subject_token: proof, expires_in: 120 });
  const result = await request();
  const wire =
    '{"action":"update_delegated","execution_mode":"delegated","id":"t","template":{"model":"m","question":"test"}}';
  expect(post).toHaveBeenLastCalledWith('/auth/delegations/', account, {
    action: 'consent',
    client_id: 'aichat2',
    credential_id: row.id,
    application_id: app.id,
    intent: createHash('sha256').update(wire).digest('hex')
  });
  expect(result.config.data).toBeUndefined();
  expect(result.config.headers.get('Authorization')).toBeUndefined();
  post.mockImplementationOnce(() => {
    account = 'changed';
    return { subject_token: proof, expires_in: 120 };
  });
  await expect(request()).rejects.toThrow('Invalid scheduled consent');
});
