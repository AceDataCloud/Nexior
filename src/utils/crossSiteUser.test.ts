import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(),
  loginRedirect: vi.fn(),
  iframeLogin: false,
  site: { origin: '' }
}));

vi.mock('@/store', () => ({
  default: {
    state: { site: mocks.site },
    getters: { user: { id: 'current-user' } },
    dispatch: mocks.dispatch
  }
}));

vi.mock('./login', () => ({
  loginRedirect: mocks.loginRedirect
}));

vi.mock('./loginMethod', () => ({
  isIframeLoginEnabled: () => mocks.iframeLogin
}));

vi.mock('./is', () => ({
  isMainOfficial: (host?: string) => !host || host === 'studio.acedata.cloud'
}));

import { evaluateUserIdGuard, withCurrentSite } from './crossSiteUser';

describe('app site origin', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    mocks.site.origin = '';
  });
  it.each(['ios', 'android', 'desktop'])(
    'uses the resolved public site for %s instead of the shell host',
    (surface) => {
      vi.stubEnv('VITE_SURFACE', surface);
      const url = 'https://auth.example.com/auth/login/';
      expect(withCurrentSite(url)).toBe(url);
      mocks.site.origin = 'portal.example.com';
      expect(new URL(withCurrentSite(url)).searchParams.get('site')).toBe('https://portal.example.com');
    }
  );
});

describe('evaluateUserIdGuard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.iframeLogin = false;
  });

  it('clears all account-owned state before redirecting a mismatched user', () => {
    const result = evaluateUserIdGuard({
      path: '/nanobanana',
      query: { user_id: 'expected-user', prompt: 'cat' }
    } as any);

    expect(result).toEqual({ kind: 'mismatch' });
    expect(mocks.dispatch).toHaveBeenCalledWith('resetAll');
    expect(mocks.dispatch).not.toHaveBeenCalledWith('resetToken');
    expect(mocks.dispatch).not.toHaveBeenCalledWith('resetUser');
    expect(mocks.loginRedirect).toHaveBeenCalledWith({ redirect: '/nanobanana?prompt=cat' });
  });
});
