import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import axios from 'axios';
import type { IApplication, ICredential } from '@/models';
import {
  configureExecutionGrants,
  delegatedPoivelle,
  existingScheduleAccess,
  isGrantReference,
  resolveServiceToken,
  scheduledExecution,
  setApplication
} from './executionGrant';
import { installServiceRequestAuthGuard } from './requestAuth';
import { cleanGrantStorage } from './grantPersistence';

const flags = new Set<string>();
const grant = { id: 'grant', application_id: 'app', credential_id: 'cred', site_id: 'site', purpose: 'studio' };
const response = { access_token: 'eyJ0eXAiOiJhdCtqd3QifQ.e30.c2ln', token_type: 'Bearer', expires_in: 900 };
const app: IApplication = { id: 'app', role: 'owner', credentials: [{ id: 'cred' }] };
let account = 'account';
const current = () => ({ account, user: 'holder', origin: window.location.origin });
const choose = vi.fn();
const request = vi.fn();
const failed = vi.fn();
const offlineConsent = vi.fn();
function context() {
  const state: { credential?: ICredential } = {};
  const commit = vi.fn((key: string, value: unknown) => {
    if (key === 'setCredential') state.credential = value as ICredential;
  });
  return { state, commit, rootState: { user: { id: 'holder' } }, dispatch: vi.fn() };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.resetAllMocks();
  vi.stubGlobal('window', { location: { origin: 'https://studio.acedata.cloud' } });
  account = 'account';
  flags.clear();
  flags.add('api-token-exchange');
  flags.add('studio-token-exchange');
  configureExecutionGrants({ current, request, choose, failed, offlineConsent, feature: (key) => flags.has(key) });
  request.mockResolvedValueOnce({ items: [grant], eligible_credential_ids: ['cred'] }).mockResolvedValue(response);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('Studio execution grants', () => {
  it.each(['studio-token-exchange', 'api-token-exchange'])(
    'keeps legacy owner and grantee paths when %s is absent',
    async (flag) => {
      flags.delete(flag);
      const ctx = context();
      await setApplication(ctx, app);
      expect(ctx.dispatch).toHaveBeenCalledWith('createCredential');
      await setApplication(ctx, { ...app, role: 'grantee', credentials: [{ user_id: 'holder', token: 'saved' }] });
      expect(ctx.state.credential?.token).toBe('saved');
      expect(request).not.toHaveBeenCalled();
      expect(ctx.dispatch).toHaveBeenCalledTimes(1);
    }
  );
  it('binds only an eligible credential, ignoring simulated plaintext and foreign host data', async () => {
    request
      .mockReset()
      .mockResolvedValueOnce({ items: [], eligible_credential_ids: ['cred', 'other'] })
      .mockResolvedValueOnce(grant);
    choose.mockResolvedValue('cred');
    const ctx = context();
    await setApplication(ctx, {
      ...app,
      role: 'grantee',
      credentials: [{ host: window.location.origin, token: 'legacy' }]
    });
    expect(choose).toHaveBeenCalledOnce();
    expect(request).toHaveBeenLastCalledWith('/applications/app/execution-grants/', 'account', {
      credential_id: 'cred'
    });
    expect(ctx.dispatch).not.toHaveBeenCalled();
    expect(isGrantReference(ctx.state.credential?.token)).toBe(true);
  });
  it('only provisions an owner without credentials, never a grantee', async () => {
    const ctx = context();
    const none = { items: [], eligible_credential_ids: [] };
    request.mockReset().mockResolvedValueOnce(none).mockResolvedValueOnce(none).mockResolvedValueOnce(grant);
    await setApplication(ctx, { ...app, role: 'grantee' });
    expect(failed).toHaveBeenCalledOnce();
    expect(request).toHaveBeenCalledOnce();
    await setApplication(ctx, app);
    expect(request).toHaveBeenLastCalledWith('/applications/app/execution-grants/', 'account', {});
    expect(ctx.dispatch).not.toHaveBeenCalled();
  });
  it('coalesces exchange, refreshes on demand, isolates the payment target and never caches WS tickets', async () => {
    const ctx = context();
    await setApplication(ctx, app);
    const ref = ctx.state.credential!.token!;
    const tokens = await Promise.all([resolveServiceToken(ref), resolveServiceToken(ref)]);
    expect(tokens).toEqual([response.access_token, response.access_token]);
    expect(request).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(ctx.state)).not.toContain(response.access_token);
    vi.advanceTimersByTime(845000);
    await resolveServiceToken(ref);
    await resolveServiceToken(ref, 'x402');
    const ws = { model: 'gpt-live-1', path: '/aichat2/live' };
    request.mockResolvedValue({ ...response, expires_in: 60 });
    await resolveServiceToken(ref, 'ws', ws);
    await resolveServiceToken(ref, 'ws', ws);
    expect(request.mock.calls.slice(1).map((c) => c[2].audience)).toEqual([
      'https://api.acedata.cloud/',
      'https://api.acedata.cloud/',
      'https://x402.acedata.cloud/',
      'https://realtime.acedata.cloud/',
      'https://realtime.acedata.cloud/'
    ]);
    expect(request.mock.calls[1]).toEqual([
      '/auth/exchange/',
      'account',
      { credential_id: 'cred', audience: 'https://api.acedata.cloud/' }
    ]);
    expect(request).toHaveBeenLastCalledWith('/auth/exchange/', 'account', {
      credential_id: 'cred',
      audience: 'https://realtime.acedata.cloud/',
      ...ws
    });
  });
  it.each([
    { access_token: 'not-a-jwt' },
    { access_token: 'eyJ0eXAiOiJKV1QifQ.e30.c2ln' },
    { access_token: 'bad.e30.c2ln' },
    { token_type: 'Other' },
    { expires_in: '900' },
    { expires_in: 86401 },
    { expires_in: 0 }
  ])('refuses malformed responses without issuing a new Key (%j)', async (invalid) => {
    const ctx = context();
    await setApplication(ctx, app);
    request.mockResolvedValueOnce({ ...response, ...invalid });
    await expect(resolveServiceToken(ctx.state.credential!.token!)).rejects.toThrow();
    expect(request).toHaveBeenCalledTimes(2);
    expect(ctx.dispatch).not.toHaveBeenCalled();
  });

  it('keeps one-day API sessions separate from shorter payment and WS lifetimes', async () => {
    const ctx = context();
    await setApplication(ctx, app);
    const ref = ctx.state.credential!.token!;
    request.mockResolvedValueOnce({ ...response, expires_in: 86400 });
    await expect(resolveServiceToken(ref)).resolves.toBe(response.access_token);
    request.mockResolvedValueOnce({ ...response, expires_in: 901 });
    await expect(resolveServiceToken(ref, 'x402')).rejects.toThrow();
    request.mockResolvedValueOnce({ ...response, expires_in: 61 });
    await expect(resolveServiceToken(ref, 'ws', { model: 'gpt-live-1', path: '/aichat2/live' })).rejects.toThrow();
  });
  it('rejects stale responses after account or application changes', async () => {
    const ctx = context();
    await setApplication(ctx, app);
    const old = ctx.state.credential!.token!;
    const late = resolveServiceToken(old);
    account = 'changed';
    await expect(late).rejects.toThrow();
    account = 'account';
    request.mockResolvedValueOnce({ items: [grant], eligible_credential_ids: [] });
    await setApplication(ctx, app);
    await expect(resolveServiceToken(old)).rejects.toThrow();
  });
  it('honors both background feature gates and requests offline consent', async () => {
    const ctx = context();
    await setApplication(ctx, app);
    const ref = ctx.state.credential!.token!;
    expect(delegatedPoivelle()).toBe(false);
    await expect(scheduledExecution(ref)).rejects.toThrow();
    flags.add('scheduled-execution-exchange');
    flags.add('poivelle-execution-exchange');
    expect(delegatedPoivelle()).toBe(true);
    await expect(scheduledExecution(ref)).resolves.toEqual({ execution_mode: 'delegated' });
    expect(offlineConsent).toHaveBeenCalledOnce();
    await expect(scheduledExecution('legacy')).resolves.toEqual({});
  });
  it.each(['holder', 'other'])(
    'mixed rollout reuses only a prior matching in-memory schedule key for %s',
    async (user) => {
      const ctx = context();
      Object.assign(ctx.state, { application: app, credential: { id: 'cred', user_id: user, token: 'legacy' } });
      await setApplication(ctx, { ...app, credentials: [{ id: 'cred', user_id: 'holder', token: 'never-read' }] });
      const ref = ctx.state.credential!.token!;
      expect(existingScheduleAccess(ref)).toBe(user === 'holder' ? 'legacy' : undefined);
      expect(request).toHaveBeenCalledOnce();
      flags.add('scheduled-execution-exchange');
      expect(existingScheduleAccess(ref)).toBeUndefined();
      account = 'new-account';
      expect(existingScheduleAccess(ref, true)).toBeUndefined();
    }
  );

  it('requires a separate device flag and user consent before exchanging a local grant', async () => {
    const bindDevice = vi.fn(async ({ issue }) => {
      await issue();
    });
    configureExecutionGrants({
      current,
      request,
      choose,
      failed,
      offlineConsent,
      feature: (key) => flags.has(key),
      bindDevice
    });
    flags.add('scheduled-execution-exchange');
    const ctx = context();
    await setApplication(ctx, app);
    const ref = ctx.state.credential!.token!;
    await expect(scheduledExecution(ref, 'device')).rejects.toThrow();
    expect(bindDevice).not.toHaveBeenCalled();
    flags.add('device-execution-exchange');
    offlineConsent.mockRejectedValueOnce('cancel');
    await expect(scheduledExecution(ref, 'device')).rejects.toBe('cancel');
    expect(bindDevice).not.toHaveBeenCalled();
    await expect(scheduledExecution(ref, 'device')).resolves.toEqual({ execution_mode: 'delegated' });
    expect(request).toHaveBeenLastCalledWith('/credentials/device-grants/', 'account', {
      grant_id: 'grant',
      device_id: 'device'
    });
  });
  it('never passes a local reference to an arbitrary host, resolves for API only', async () => {
    const ctx = context();
    await setApplication(ctx, app);
    const instance = axios.create();
    installServiceRequestAuthGuard(instance);
    const adapter = vi.fn(async (config) => ({
      status: 200,
      statusText: 'OK',
      config,
      headers: {},
      data: config.headers.get('Authorization')
    }));
    instance.defaults.adapter = adapter;
    const headers = { Authorization: 'Bearer ' + ctx.state.credential!.token };
    await expect(instance.post('https://other.example/submit', {}, { headers })).rejects.toThrow();
    expect(adapter).not.toHaveBeenCalled();
    const result = await instance.post('https://api.acedata.cloud/test', {}, { headers });
    expect(result.data).toBe('Bearer ' + response.access_token);
    expect(result.config.headers.has('Authorization')).toBe(false);
    expect(adapter).toHaveBeenCalledOnce();
  });
  it('removes credentials from both root and lazy module snapshots without damaging account state', () => {
    const data = {
      token: { access: 'account' },
      settings: { locale: 'ja' },
      config: { features: {} },
      chat: {
        application: { id: 'app', credentials: [{ token: 'raw' }] },
        credential: { token: 'raw' },
        applications: [{ credentials: [{ token: 'raw' }] }],
        draft: 'test'
      }
    };
    expect(JSON.parse(cleanGrantStorage(JSON.stringify(data))!)).toEqual({
      token: data.token,
      settings: data.settings,
      chat: { application: { id: 'app' }, draft: 'test' }
    });
  });
});
