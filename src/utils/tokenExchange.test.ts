import axios from 'axios';
import { installServiceRequestAuthGuard } from './requestAuth';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  configureTokenExchange,
  isCredentialRef,
  resetTokenExchange,
  existingKey,
  resolveServiceToken,
  setApplication
} from './tokenExchange';
import { cleanCredentialStorage, credentialSnapshot } from './credentialStorage';
import type { IApplication, ICredentialType } from '@/models';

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
  const state: { application?: IApplication } = {};
  return {
    state,
    rootState: { user: { id: 'holder' } },
    commit: vi.fn((name: string, value: any) => {
      if (name === 'setApplication') state.application = value;
    }),
    dispatch: vi.fn()
  };
};
async function reference(ctx = context(), application = app) {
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
it('retains legacy owner creation and grantee behavior with exchange disabled', async () => {
  enabled = false;
  const ctx = context();
  await reference(ctx, { ...app, credentials: [] });
  expect(ctx.dispatch).toHaveBeenCalledWith('createCredential');
  const legacy = { ...row, host: '', token: 'saved' };
  expect(await reference(ctx, { ...app, role: 'grantee', credentials: [legacy] })).toBe('saved');
  expect(post).not.toHaveBeenCalled();
});
it('selects matching site before general keys and excludes delegated, managed and foreign rows', async () => {
  const ref = await reference(context(), {
    ...app,
    credentials: [
      { ...row, id: 'managed', metadata: { purpose: 'poivelle_execution' } },
      { ...row, id: 'oauth', metadata: { oauth_delegation: {} } },
      { ...row, id: 'mcp', tags: ['mcp'] },
      { ...row, id: 'expired', expired_at: '2000-01-01T00:00:00Z' },
      { ...row, id: 'general', host: '' },
      { ...row, id: 'other', user_id: 'other' },
      { ...row, id: 'different', host: 'https://other.example' },
      row
    ]
  });
  expect(isCredentialRef(ref)).toBe(true);
  await resolveServiceToken(ref);
  expect(post).toHaveBeenCalledExactlyOnceWith('/auth/exchange/', 'account', { credential_id: 'credential' });
});
it('honours a granted hostless ID and never creates a replacement after an exchange denial', async () => {
  const ref = await reference(context(), {
    ...app,
    role: 'grantee',
    user_id: 'owner',
    credentials: [{ ...row, host: '', token: 'old' }]
  });
  post.mockRejectedValueOnce({ status: 403 });
  await expect(resolveServiceToken(ref)).rejects.toThrow();
  expect(post).toHaveBeenCalledExactlyOnceWith('/auth/exchange/', 'account', { credential_id: 'credential' });
});
it('copies only the ID from an ordinary first-use creation and coalesces concurrent requests', async () => {
  await reference(context(), { ...app, role: 'grantee', credentials: [] });
  await reference(context(), { ...app, credentials: [{ ...row, expired_at: '2000-01-01T00:00:00Z' }] });
  await setApplication(context(), { ...app, credentials: [] }, true);
  expect(post).not.toHaveBeenCalled();
  post.mockResolvedValueOnce({ id: 'first', token: 'do-not-use' });
  const ctx = context();
  const [ref] = await Promise.all([
    reference(ctx, { ...app, credentials: [] }),
    reference(context(), { ...app, credentials: [] })
  ]);
  expect(isCredentialRef(ref)).toBe(true);
  expect(existingKey(ref)).toBeUndefined();
  expect(JSON.stringify(ctx.commit.mock.calls)).not.toContain('do-not-use');
  expect(post).toHaveBeenCalledExactlyOnceWith('/credentials/', 'account', { application_id: 'app', host: origin });
  await resolveServiceToken(ref);
  expect(post).toHaveBeenLastCalledWith('/auth/exchange/', 'account', { credential_id: 'first' });
});
it('coalesces concurrent calls and renews before expiry', async () => {
  const ref = await reference();
  await Promise.all([resolveServiceToken(ref), resolveServiceToken(ref)]);
  expect(post).toHaveBeenCalledOnce();
  vi.advanceTimersByTime(46000);
  await resolveServiceToken(ref);
  expect(post).toHaveBeenCalledTimes(2);
  expect(await resolveServiceToken('manual')).toBe('manual');
});
it('keeps scheduled work and wallet calls on existing keys, and scrubs HTTP headers', async () => {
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
  const ref = await reference(context(), { ...app, credentials: [{ ...row, token: 'old' }] });
  expect(existingKey(ref)).toBe('old');
  await request(ref, api + '/aichat2/scheduled-tasks');
  await request(ref, wallet + '/suno/audios');
  await expect(request(ref, 'https://other.example/api')).rejects.toThrow();
  const hidden = await reference();
  await expect(request(hidden, api + '/aichat2/scheduled-tasks')).rejects.toThrow();
  await expect(request(hidden, wallet + '/suno/audios')).rejects.toThrow();
  expect(post).not.toHaveBeenCalled();
  const result = await request(hidden, api + '/suno/tasks');
  expect(result.config.headers.get('authorization')).toBeUndefined();
  expect(send.mock.calls.map(([h]) => h)).toEqual(['Bearer old', 'Bearer old', 'Bearer ' + ticket.access_token]);
  expect(post).toHaveBeenCalledOnce();
});
it('renews a retained selection after same-account reauthentication without reusing its bearer', async () => {
  const ref = await reference();
  await resolveServiceToken(ref);
  account = 'renewed';
  resetTokenExchange(true);
  await resolveServiceToken(ref);
  expect(post).toHaveBeenCalledTimes(2);
  expect(post).toHaveBeenLastCalledWith('/auth/exchange/', 'renewed', { credential_id: 'credential' });
  resetTokenExchange();
  await expect(resolveServiceToken(ref)).rejects.toThrow();
});
it('discards late exchange and cached results after account and application changes', async () => {
  const ctx = context();
  const first = await reference(ctx);
  const late = resolveServiceToken(first);
  account = 'changed';
  await expect(late).rejects.toThrow();
  const second = await reference(ctx);
  await expect(resolveServiceToken(first)).rejects.toThrow();
  await resolveServiceToken(second);
  resetTokenExchange();
  await expect(resolveServiceToken(second)).rejects.toThrow();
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
  await expect(resolveServiceToken(await reference())).rejects.toThrow();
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
  const config = { features: { other: true, 'api-token-exchange': true }, region: 'CN' };
  const chat = { credential: { token: 'legacy' }, applications: [{ id: 'app', credentials: [{ token: 'legacy' }] }] };
  const expected = { chat, config: { features: { other: true }, region: 'CN' } };
  expect(JSON.parse(cleanCredentialStorage(JSON.stringify({ config, chat }))!)).toEqual(expected);
  expect(credentialSnapshot({ config, chat }, false)).toEqual(expected);
  expect(config.features['api-token-exchange']).toBe(true);
});
it.each(['credential-ref:3', ticket.access_token])(
  'never persists service sessions or references during rollback',
  (token) => {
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
  }
);
