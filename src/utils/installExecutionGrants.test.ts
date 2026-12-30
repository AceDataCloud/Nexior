import { beforeEach, afterEach, expect, it, vi } from 'vitest';

const mock = vi.hoisted(() => ({
  access: 'login-token',
  auth: 'https://auth.example',
  platform: 'https://platform.example',
  failed: vi.fn(),
  refresh: vi.fn(),
  fetch: vi.fn()
}));
vi.mock('element-plus', () => ({ ElMessage: { error: mock.failed }, ElMessageBox: {} }));
vi.mock('@/store', () => ({
  default: {
    state: {
      token: {
        get access() {
          return mock.access;
        }
      },
      user: { id: 'me' }
    },
    getters: { config: { features: { 'api-token-exchange': true, 'studio-token-exchange': true } } },
    watch: vi.fn()
  }
}));
vi.mock('@/i18n', () => ({ i18n: { global: { t: (s: string) => s } } }));
vi.mock('./baseUrl', () => ({ getBaseUrlAuth: () => mock.auth, getBaseUrlPlatform: () => mock.platform }));
vi.mock('./auth/accountSessions', () => ({ isAccountTransitioning: () => false }));
vi.mock('./desktop', () => ({ desktopBridge: () => undefined }));
vi.mock('./is', () => ({ currentSiteOrigin: () => 'studio.example' }));
vi.mock('./login', () => ({ requestReauthentication: mock.refresh }));
import { installExecutionGrants } from './installExecutionGrants';
import { resolveServiceToken, setApplication } from './executionGrant';

const json = (body: unknown, status = 200) => ({ ok: status === 200, status, json: async () => body });
const session = { token_type: 'Bearer', access_token: 'eyJ0eXAiOiJhdCtqd3QifQ.e30.c2ln', expires_in: 300 };
async function bind() {
  let ref = '';
  await setApplication(
    {
      state: {},
      rootState: { user: { id: 'me' } },
      dispatch: vi.fn(),
      commit: (name, payload) => {
        if (name === 'setCredential') ref = (payload as { token?: string })?.token || '';
      }
    },
    { id: 'app', role: 'owner' }
  );
  return ref;
}
beforeEach(() => {
  vi.stubGlobal('window', { location: { origin: 'https://studio.example' } });
  vi.stubGlobal('fetch', mock.fetch);
  vi.resetAllMocks();
  mock.auth = 'https://auth.example';
  mock.fetch
    .mockResolvedValueOnce(json({ items: [], eligible_credential_ids: ['cred'] }))
    .mockResolvedValueOnce(json({ id: 'grant', credential_id: 'cred', application_id: 'app' }));
  installExecutionGrants();
});
afterEach(() => vi.unstubAllGlobals());
it('exchanges only at Auth and retains the application selection on Platform', async () => {
  const ref = await bind();
  mock.fetch.mockResolvedValueOnce(json(session));
  await expect(resolveServiceToken(ref)).resolves.toBe(session.access_token);
  expect(mock.fetch.mock.calls.map((c) => c[0])).toEqual([
    'https://platform.example/api/v1/applications/app/execution-grants/',
    'https://platform.example/api/v1/applications/app/execution-grants/',
    'https://auth.example/api/v1/auth/exchange/'
  ]);
  const req = mock.fetch.mock.calls[2][1];
  expect(req).toMatchObject({
    method: 'POST',
    redirect: 'error',
    cache: 'no-store',
    credentials: 'omit',
    headers: { Authorization: 'Bearer login-token' }
  });
  expect(JSON.parse(req.body)).toEqual({ credential_id: 'cred', audience: 'https://api.acedata.cloud/' });
});
it('rejects HTTP endpoints before sending any session material', async () => {
  mock.auth = 'http://auth.example';
  await expect(resolveServiceToken(await bind())).rejects.toThrow();
  expect(mock.fetch).toHaveBeenCalledTimes(2);
});
it('does not exchange for opaque origins', async () => {
  vi.stubGlobal('window', { location: { origin: 'null' } });
  expect(await bind()).toBe('');
  expect(mock.fetch).not.toHaveBeenCalled();
});
it('requests reauthentication without replay or automatic key provisioning', async () => {
  const ref = await bind();
  mock.fetch.mockResolvedValueOnce(json({ code: 'session_refresh_required' }, 403));
  await expect(resolveServiceToken(ref)).rejects.toThrow();
  expect(mock.refresh).toHaveBeenCalledOnce();
  expect(mock.fetch).toHaveBeenCalledTimes(3);
});
