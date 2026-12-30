import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  refresh: vi.fn(),
  activate: vi.fn(),
  adding: false,
  begin: vi.fn(),
  cancel: vi.fn()
}));
vi.mock('axios', async (importOriginal) => {
  const { default: axios } = await importOriginal<typeof import('axios')>();
  return { default: { get: mocks.get, isAxiosError: axios.isAxiosError } };
});
vi.mock('@/operators', () => ({ authOperator: { refreshToken: mocks.refresh } }));
vi.mock('@/utils', () => ({ getBaseUrlAuth: () => 'https://auth.example' }));
vi.mock('@/utils/loginMethod', () => ({ isIframeLoginEnabled: () => true }));
vi.mock('@/utils/baseUrl', () => ({ getBaseUrlPlatform: () => 'https://platform.example' }));
vi.mock('@/utils/auth/accountSessions', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/auth/accountSessions')>()),
  activateAccount: mocks.activate,
  isAddingAccount: () => mocks.adding,
  beginAddingAccount: mocks.begin,
  cancelAddingAccount: mocks.cancel
}));
import { addAccount, switchAccount, setToken, logout } from './actions';
import { forgetCurrentAccount, updateSavedAccountToken } from './mutations';
import type { SavedAccount } from '@/utils/auth/accountSessions';
const a = { user: { id: 'a' }, token: { access: 'a-token' } };
const b = { user: { id: 'b' }, token: { access: 'b-token' } };
const renewable = { ...b, token: { ...b.token, refresh: 'b-refresh' } };
const renewed = { access: 'b-new', refresh: 'b-next-refresh' };
const rejected = (status: number, code?: string, detail?: string) => ({
  isAxiosError: true,
  response: { status, data: { code, detail } }
});

function context(accounts: SavedAccount[] = [a, b]) {
  const state = { user: a.user, token: a.token, accounts };
  const commit = vi.fn((name, payload) => {
    if (name === 'updateSavedAccountToken') updateSavedAccountToken(state as never, payload);
  });
  return { state, commit, dispatch: vi.fn() };
}
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('fetch', vi.fn());
  mocks.adding = false;
  vi.stubGlobal('window', { location: { pathname: '/', search: '' } });
});

describe('account actions', () => {
  it('validates the selected token before switching', async () => {
    mocks.get.mockResolvedValue({ data: b.user });
    const ctx = context();
    await switchAccount(ctx as never, 'b');
    expect(mocks.get).toHaveBeenCalledWith('https://platform.example/api/v1/users/me', {
      headers: { Authorization: 'Bearer b-token' },
      timeout: 20000
    });
    expect(mocks.activate).toHaveBeenCalledWith(ctx.state, b);
  });
  it('removes just the rejected saved login when it has no refresh token', async () => {
    const ctx = context();
    mocks.get.mockRejectedValueOnce(rejected(401));
    expect(await switchAccount(ctx as never, 'b')).toBe('expired');
    expect(ctx.state).toEqual({ user: a.user, token: a.token, accounts: [a] });
    expect(mocks.refresh).not.toHaveBeenCalled();
    expect(mocks.activate).not.toHaveBeenCalled();
    expect(ctx.dispatch).not.toHaveBeenCalled();
  });
  it('renews a saved login and checks the new access token before switching', async () => {
    const ctx = context([a, renewable]);
    mocks.get.mockRejectedValueOnce(rejected(401)).mockResolvedValueOnce({ data: b.user });
    mocks.refresh.mockResolvedValueOnce({ data: { access_token: renewed.access, refresh_token: renewed.refresh } });
    await switchAccount(ctx as never, 'b');
    expect(mocks.refresh).toHaveBeenCalledExactlyOnceWith({ refresh_token: renewable.token.refresh });
    expect(mocks.get.mock.lastCall?.[1].headers.Authorization).toBe('Bearer b-new');
    expect(mocks.activate).toHaveBeenCalledWith(ctx.state, { user: b.user, token: renewed });
  });
  it.each([
    [401, 'token_not_valid'],
    [403, 'user_restricted'],
    [403, 'permission_denied', 'user is inactive'],
    [404, 'not_found']
  ] as const)(
    'forgets only the selected account after a terminal refresh rejection (%s/%s)',
    async (status, code, detail?) => {
      const ctx = context([renewable, a]);
      mocks.get.mockRejectedValueOnce(rejected(401));
      mocks.refresh.mockRejectedValueOnce(rejected(status, code, detail));
      expect(await switchAccount(ctx as never, 'b')).toBe('expired');
      expect(ctx.state).toEqual({ user: a.user, token: a.token, accounts: [a] });
      expect(mocks.activate).not.toHaveBeenCalled();
      expect(ctx.dispatch).not.toHaveBeenCalled();
    }
  );
  it.each([rejected(403, 'permission_denied'), rejected(404), rejected(429), rejected(503), new Error('offline')])(
    'keeps the saved login after a retryable refresh failure',
    async (error) => {
      const ctx = context([a, renewable]);
      mocks.get.mockRejectedValueOnce(rejected(401));
      mocks.refresh.mockRejectedValueOnce(error);
      await expect(switchAccount(ctx as never, 'b')).rejects.toBe(error);
      expect(ctx.state.accounts).toEqual([a, renewable]);
      expect(mocks.activate).not.toHaveBeenCalled();
    }
  );
  it('keeps rotated credentials for a retry if the new profile check goes offline', async () => {
    const ctx = context([a, renewable]);
    mocks.get.mockRejectedValueOnce(rejected(401)).mockRejectedValueOnce(new Error('offline'));
    mocks.refresh.mockResolvedValueOnce({ data: { access_token: renewed.access, refresh_token: renewed.refresh } });
    await expect(switchAccount(ctx as never, 'b')).rejects.toThrow('offline');
    expect(ctx.state.accounts).toEqual([a, { ...b, token: renewed }]);
    expect(mocks.activate).not.toHaveBeenCalled();
  });
  it('ignores a late refresh rejection after the saved login is replaced', async () => {
    const ctx = context([a, renewable]);
    mocks.get.mockRejectedValueOnce(rejected(401));
    mocks.refresh.mockImplementationOnce(async () => {
      ctx.state.accounts = [a, { ...b, token: renewed }];
      throw rejected(401);
    });
    await expect(switchAccount(ctx as never, 'b')).rejects.toThrow('changed');
    expect(ctx.state.accounts).toEqual([a, { ...b, token: renewed }]);
    expect(mocks.activate).not.toHaveBeenCalled();
  });
  it('does not alter the active account on a temporary failure or identity mismatch', async () => {
    const ctx = context();
    mocks.get
      .mockRejectedValueOnce(rejected(503))
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ data: a.user });
    for (let i = 0; i < 3; i++) await expect(switchAccount(ctx as never, 'b')).rejects.toBeDefined();
    expect(mocks.activate).not.toHaveBeenCalled();
    expect(ctx.commit).not.toHaveBeenCalled();
    expect(ctx.dispatch).not.toHaveBeenCalled();
  });
  it('does nothing when selecting the current account', async () => {
    await switchAccount(context() as never, 'a');
    expect(mocks.get).not.toHaveBeenCalled();
  });
  it('retains the active account while starting another login', async () => {
    const ctx = context();
    await addAccount(ctx as never);
    expect(ctx.commit).toHaveBeenCalledExactlyOnceWith('rememberCurrentAccount');
    expect(mocks.begin).toHaveBeenCalled();
    expect(ctx.dispatch).toHaveBeenCalledExactlyOnceWith('login', { redirect: '/', addAccount: true });
  });
  it('completes an added login through a clean document instead of mixing tokens and cached data', async () => {
    mocks.adding = true;
    mocks.get.mockResolvedValue({ data: b.user });
    const ctx = context();
    expect(await setToken(ctx as never, b.token)).toBe(true);
    expect(mocks.activate).toHaveBeenCalledWith(ctx.state, b);
    expect(ctx.commit).toHaveBeenCalledExactlyOnceWith('rememberCurrentAccount');
    expect(ctx.dispatch).not.toHaveBeenCalled();
  });
  it('isolates a late login callback even after the add-account dialog was cancelled', async () => {
    mocks.get.mockResolvedValue({ data: b.user });
    const ctx = context();
    expect(await setToken(ctx as never, b.token)).toBe(true);
    expect(mocks.activate).toHaveBeenCalledWith(ctx.state, b);
  });
  it('renews the same account without replacing the requested return page', async () => {
    const ctx = context();
    const token = { access: 'a-renewed' };
    mocks.get.mockResolvedValue({ data: a.user });
    await setToken(ctx as never, token);
    expect(mocks.activate).not.toHaveBeenCalled();
    expect(ctx.commit).toHaveBeenCalledWith('setToken', token);
    expect(ctx.commit).toHaveBeenCalledWith('rememberCurrentAccount');
  });
  it('ends a previously issued session after enrollment stops, even if Auth is offline', async () => {
    const ctx = context();
    const access = 'header.' + btoa(JSON.stringify({ sid: 'current-session' })).replace(/=+$/, '') + '.signature';
    ctx.state.token = { access };
    vi.mocked(fetch).mockRejectedValueOnce(new Error('offline'));
    await logout(ctx as never);
    expect(fetch).toHaveBeenCalledExactlyOnceWith(
      'https://auth.example/api/v1/auth/session/end/',
      expect.objectContaining({
        method: 'POST',
        headers: { Authorization: 'Bearer ' + access },
        credentials: 'omit',
        redirect: 'error'
      })
    );
    expect(ctx.commit).toHaveBeenCalledWith('forgetCurrentAccount');
    expect(ctx.dispatch).toHaveBeenCalledWith('resetAll');
  });
  it.each(['legacy', 'a.bad!.c', 'a.e30.c', 'a.eyJzaWQiOiIifQ.c'])(
    'retains local-only logout for a missing session (%s)',
    async (access) => {
      const ctx = context();
      ctx.state.token = { access };
      await logout(ctx as never);
      expect(fetch).not.toHaveBeenCalled();
      expect(ctx.dispatch).toHaveBeenCalledWith('resetAll');
    }
  );
  it('removes only the signed-out account even while its profile is being fetched', async () => {
    const ctx = context();
    await logout(ctx as never);
    expect(ctx.commit.mock.calls[0]).toEqual(['forgetCurrentAccount']);
    const state = { ...ctx.state, user: {} };
    forgetCurrentAccount(state as never);
    expect(state.accounts).toEqual([b]);
  });
});
