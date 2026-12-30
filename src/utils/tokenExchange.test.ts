import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  configureTokenExchange,
  isCredentialRef,
  resetTokenExchange,
  restoreSchedulerReference,
  resolveServiceToken,
  schedulerSession,
  setApplication
} from './tokenExchange';
import { cleanCredentialStorage } from './credentialStorage';
import type { IApplication } from '@/models';

const post = vi.fn(),
  select = vi.fn(),
  failed = vi.fn();
const origin = 'https://studio.example';
const row = { id: 'credential', host: origin, user_id: 'holder', exchange_eligible: true };
const app: IApplication = { id: 'app', user_id: 'holder', role: 'owner', credentials: [row] };
const ticket = {
  access_token: 'eyJ0eXAiOiJhdCtqd3QifQ.e30.c2ln',
  token_type: 'Bearer',
  expires_in: 60,
  scope: 'api.invoke'
};
let enabled = true;
let account = 'account';
const context = () => ({ state: {}, rootState: { user: { id: 'holder' } }, commit: vi.fn(), dispatch: vi.fn() });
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
    select,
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
it('selects matching site before general keys and excludes unapproved or foreign rows', async () => {
  const ctx = context();
  const ref = await reference(ctx, {
    ...app,
    credentials: [
      { ...row, id: 'not-eligible', exchange_eligible: false },
      { ...row, id: 'general', host: '' },
      { ...row, id: 'other', user_id: 'other' },
      { ...row, id: 'different', host: 'https://other.example' },
      row
    ]
  });
  expect(isCredentialRef(ref)).toBe(true);
  await resolveServiceToken(ref);
  expect(post).toHaveBeenCalledExactlyOnceWith('/auth/exchange/', 'account', { credential_id: 'credential' });
  expect(select).not.toHaveBeenCalled();
});
it('asks when more than one eligible ID exists and never creates a replacement for a denied request', async () => {
  select.mockResolvedValue('other');
  const ref = await reference(context(), { ...app, credentials: [row, { ...row, id: 'other' }] });
  post.mockRejectedValueOnce({ status: 403 });
  await expect(resolveServiceToken(ref)).rejects.toThrow();
  expect(select).toHaveBeenCalledOnce();
  expect(post).toHaveBeenCalledExactlyOnceWith('/auth/exchange/', 'account', { credential_id: 'other' });
});
it('only owners without a usable selection may provision a keyless reference', async () => {
  await reference(context(), { ...app, role: 'grantee', credentials: [] });
  await reference(context(), { ...app, credentials: [{ ...row, exchange_eligible: false }] });
  expect(post).not.toHaveBeenCalled();
  post.mockResolvedValueOnce(row);
  const ref = await reference(context(), { ...app, credentials: [] });
  expect(isCredentialRef(ref)).toBe(true);
  expect(post).toHaveBeenCalledExactlyOnceWith('/credentials/', 'account', {
    application_id: 'app',
    host: origin,
    exchange_only: true
  });
});
it('coalesces concurrent calls, renews before expiry and isolates x402 and one-use WS tickets', async () => {
  const ref = await reference();
  await Promise.all([resolveServiceToken(ref), resolveServiceToken(ref)]);
  expect(post).toHaveBeenCalledOnce();
  const session = await schedulerSession(ref);
  expect(session.token).toBe(ticket.access_token);
  vi.advanceTimersByTime(46000);
  await resolveServiceToken(ref);
  post.mockResolvedValueOnce({ ...ticket, scope: 'x402.identity' });
  await resolveServiceToken(ref, 'x402');
  post.mockResolvedValue({ ...ticket, scope: 'realtime.connect' });
  const ws = { model: 'gpt-live-1', path: '/aichat2/live' };
  await resolveServiceToken(ref, 'ws', ws);
  await resolveServiceToken(ref, 'ws', ws);
  const body = { credential_id: 'credential' };
  const socket = { ...body, ...ws, audience: 'https://realtime.acedata.cloud/' };
  expect(post.mock.calls.map((c) => c[2])).toEqual([
    body,
    body,
    { ...body, audience: 'https://x402.acedata.cloud/' },
    socket,
    socket
  ]);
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
it('resumes only the signed-in desktop account and exchanges the saved ID again', async () => {
  expect(restoreSchedulerReference('old', 'holder')).toBeUndefined();
  configureTokenExchange({
    enabled: () => true,
    current: () => ({ account, user: 'holder', origin: 'app://bundle' }),
    select,
    failed,
    post
  });
  expect(restoreSchedulerReference('old', 'other')).toBeUndefined();
  const ref = restoreSchedulerReference('old', 'holder');
  expect((await schedulerSession(ref!)).token).toBe(ticket.access_token);
  expect(post).toHaveBeenCalledExactlyOnceWith('/auth/exchange/', 'account', { credential_id: 'old' });
});
it('drops service secrets on reload and preserves unrelated account state', () => {
  const saved = {
    token: { access: 'login' },
    chat: {
      application: { id: 'app', credentials: [{ token: 'old' }] },
      credential: { token: 'old' },
      applications: [{ credentials: [{ token: 'old' }] }],
      draft: 'draft'
    }
  };
  expect(JSON.parse(cleanCredentialStorage(JSON.stringify(saved))!)).toEqual({
    token: saved.token,
    chat: { application: { id: 'app' }, draft: 'draft' }
  });
});
