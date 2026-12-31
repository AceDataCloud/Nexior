// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import axios from 'axios';
import AuthPanel, { classifyNativeAppleLoginError } from './AuthPanel.vue';

const addBrowserListenerMock = vi.hoisted(() => vi.fn());
const reauth = vi.hoisted(() => ({
  native: false,
  desktop: false,
  ios: false,
  openBrowser: vi.fn(),
  openOAuth: vi.fn(),
  appleAuthorize: vi.fn()
}));

const post = vi.hoisted(() => vi.fn());
vi.mock('@/operators/common', () => ({ anonymousHttpClient: { post } }));
vi.mock('@/utils', () => ({
  getBaseUrlAuth: () => 'https://auth.example.com',
  getBaseUrlStudio: () => 'https://studio.example.com',
  withCurrentSite: (url: string) => url
}));
vi.mock('@/utils/surface', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/surface')>()),
  isNative: () => reauth.native,
  isDesktop: () => reauth.desktop,
  isIOS: () => reauth.ios
}));
vi.mock('@/router', () => ({ ROUTE_SETTINGS_INDEX: 'settings' }));
vi.mock('@/utils/desktop', () => ({ desktopBridge: () => ({ openOAuth: reauth.openOAuth }) }));
vi.mock('@capacitor-community/apple-sign-in', () => ({
  SignInWithApple: { authorize: reauth.appleAuthorize }
}));

vi.mock('@capacitor/browser', () => ({
  Browser: {
    addListener: addBrowserListenerMock,
    open: reauth.openBrowser
  }
}));

describe('classifyNativeAppleLoginError', () => {
  it('recognizes a restricted API response', () => {
    const error = new axios.AxiosError('Request failed', 'ERR_BAD_REQUEST', undefined, undefined, {
      data: { code: 'user_restricted' },
      status: 403,
      statusText: 'Forbidden',
      headers: {},
      config: { headers: {} as any }
    });

    expect(classifyNativeAppleLoginError(error)).toBe('restricted');
  });

  it('keeps user cancellation silent', () => {
    expect(classifyNativeAppleLoginError(new Error('ASAuthorizationError 1001 canceled'))).toBe('canceled');
  });

  it('classifies other failures as generic', () => {
    expect(classifyNativeAppleLoginError(new Error('network unavailable'))).toBe('failed');
  });
});

describe('AuthPanel fresh authentication', () => {
  afterEach(() => {
    post.mockReset();
    vi.restoreAllMocks();
    reauth.native = reauth.desktop = reauth.ios = false;
    reauth.openBrowser.mockClear();
    reauth.openOAuth.mockClear();
    reauth.appleAuthorize.mockClear();
  });

  it.each(['com.acedatacloud.nexior', 'acedata-desktop'])('passes fresh auth to the %s iframe', (scheme) => {
    const url = new URL(
      (AuthPanel.computed!.iframeUrl as () => string).call({
        authAction: 'login',
        reauthenticate: true,
        isInAppLogin: true,
        nativeRedirect: scheme,
        inviterId: undefined
      })
    );
    expect(url.searchParams.get('reauthenticate')).toBe('1');
    expect(url.searchParams.get('native_redirect')).toBe(scheme);
    expect(url.searchParams.has('code')).toBe(false);
  });

  it('keeps the web iframe callback local and removes the install trigger', () => {
    const url = new URL(
      (AuthPanel.computed!.iframeUrl as () => string).call({
        authAction: 'login',
        reauthenticate: true,
        isInAppLogin: false,
        redirect: '/console/connectors?connect=github#devices',
        inviterId: undefined
      })
    );
    expect(url.searchParams.get('reauthenticate')).toBe('1');
    const callback = new URL(url.searchParams.get('redirect')!);
    expect(callback.origin).toBe('https://studio.example.com');
    expect(callback.searchParams.get('redirect')).toBe('/console/connectors#devices');
  });

  it.each(['native', 'desktop'] as const)(
    'keeps %s provider authentication in the AuthFrontend MFA flow',
    async (surface) => {
      reauth.native = reauth.ios = surface === 'native';
      reauth.desktop = surface === 'desktop';
      const frame = {} as Window;
      const context = {
        isNative: false,
        isInAppLogin: true,
        reauthenticate: true,
        authOrigin: 'https://auth.example.com',
        nativeRedirect: surface === 'desktop' ? 'acedata-desktop' : 'com.acedatacloud.nexior',
        inviterId: undefined,
        useBrowser: false,
        unmounted: false,
        $refs: { iframe: { contentWindow: frame } },
        messageHandler: null as ((event: MessageEvent) => Promise<void>) | null,
        browserFinishedHandle: null
      };
      await (AuthPanel.mounted as () => Promise<void>).call(context);
      await context.messageHandler!({
        origin: context.authOrigin,
        source: frame,
        data: { name: 'nativeOAuth', data: { provider: 'apple' } }
      } as MessageEvent);
      const target =
        surface === 'desktop' ? reauth.openOAuth.mock.calls[0][0] : reauth.openBrowser.mock.calls[0][0].url;
      expect(new URL(target).searchParams.get('reauthenticate')).toBe('1');
      expect(new URL(target).searchParams.get('native_redirect')).toBe(context.nativeRedirect);
      expect(reauth.appleAuthorize).not.toHaveBeenCalled();
      await (AuthPanel.beforeUnmount as () => Promise<void>).call(context);
    }
  );

  it.each(['fixture-browser', undefined])('keeps Apple login pending with fingerprint %s', async (fingerprint) => {
    reauth.ios = true;
    reauth.appleAuthorize.mockResolvedValue({ response: { identityToken: 'native-identity-token' } });
    const challenge = {
      status: 'mfa_required',
      challenge_token: 'challenge',
      methods: ['email_code'],
      destination: 'o***@example.com',
      expires_in: 300
    };
    post.mockResolvedValue({ data: challenge });
    const frame = {} as Window;
    const dispatch = vi.fn().mockResolvedValue('fixture-browser');
    const context = {
      ...AuthPanel.methods,
      isNative: false,
      isInAppLogin: true,
      reauthenticate: false,
      authOrigin: 'https://auth.example.com',
      nativeRedirect: 'com.acedatacloud.nexior',
      inviterId: undefined,
      useBrowser: false,
      unmounted: false,
      nativeChallenge: null as unknown,
      $refs: { iframe: { contentWindow: frame } },
      $store: { dispatch, getters: { fingerprint }, state: { site: { origin: 'portal.example' } } },
      messageHandler: null as ((event: MessageEvent) => Promise<void>) | null,
      browserFinishedHandle: null
    };
    await (AuthPanel.mounted as () => Promise<void>).call(context);
    await context.messageHandler!({
      origin: context.authOrigin,
      source: frame,
      data: { name: 'nativeOAuth', data: { provider: 'apple' } }
    } as MessageEvent);
    expect(post).toHaveBeenCalledWith(
      'https://auth.example.com/api/v1/auth/login/',
      expect.objectContaining({ site: 'portal.example', platform: 'apple' })
    );
    expect(context.nativeChallenge).toEqual(challenge);
    expect(dispatch.mock.calls).toEqual(fingerprint ? [] : [['getFingerprint']]);
    await (AuthPanel.beforeUnmount as () => Promise<void>).call(context);
  });

  it('stores the native session only after the verification component succeeds', async () => {
    const dispatch = vi.fn().mockResolvedValue(undefined);
    const commit = vi.fn();
    const push = vi.fn().mockResolvedValue(undefined);
    const context = {
      ...AuthPanel.methods,
      $store: { dispatch, commit, state: { site: { origin: 'https://studio.example' } } },
      $router: { push },
      $t: (key: string) => key
    };
    const session = {
      status: 'authenticated' as const,
      access_token: 'access',
      refresh_token: 'refresh',
      code: 'sso-code',
      user_id: 'user'
    };
    await context.onNativeVerificationSuccess!(session);
    expect(dispatch).toHaveBeenCalledWith('setToken', { access: 'access', refresh: 'refresh' });
    expect(dispatch).toHaveBeenCalledWith('getUser');
    expect(commit).toHaveBeenCalledWith('setAuth', { visible: false, reauthenticate: false });
    expect(push).toHaveBeenCalledWith('/');
  });
});

describe('AuthPanel message listener lifecycle', () => {
  afterEach(() => {
    post.mockReset();
    vi.restoreAllMocks();
    addBrowserListenerMock.mockReset();
  });

  it('removes the exact window listener registered during mount', async () => {
    const addSpy = vi.spyOn(window, 'addEventListener');
    const removeSpy = vi.spyOn(window, 'removeEventListener');
    const context = {
      isNative: false,
      messageHandler: null as ((event: MessageEvent) => Promise<void>) | null,
      browserFinishedHandle: null,
      unmounted: false
    };

    await (AuthPanel.mounted as () => Promise<void>).call(context);

    expect(context.messageHandler).toBeTypeOf('function');
    expect(addSpy).toHaveBeenCalledWith('message', context.messageHandler);

    await (AuthPanel.beforeUnmount as () => Promise<void>).call(context);

    expect(removeSpy).toHaveBeenCalledWith('message', expect.any(Function));
    expect(removeSpy.mock.calls[0]?.[1]).toBe(addSpy.mock.calls[0]?.[1]);
    expect(context.messageHandler).toBeNull();
  });

  it('removes the native browser listener during unmount', async () => {
    const remove = vi.fn();
    addBrowserListenerMock.mockResolvedValue({ remove });
    const context = {
      isNative: true,
      useBrowser: false,
      messageHandler: null as ((event: MessageEvent) => Promise<void>) | null,
      browserFinishedHandle: null as { remove: () => Promise<void> } | null,
      unmounted: false
    };

    await (AuthPanel.mounted as () => Promise<void>).call(context);
    await (AuthPanel.beforeUnmount as () => Promise<void>).call(context);

    expect(addBrowserListenerMock).toHaveBeenCalledWith('browserFinished', expect.any(Function));
    expect(remove).toHaveBeenCalledOnce();
    expect(context.browserFinishedHandle).toBeNull();
  });

  it('removes a native listener that resolves after unmount', async () => {
    let resolveHandle: ((handle: { remove: () => Promise<void> }) => void) | undefined;
    const remove = vi.fn();
    const addWindowListenerSpy = vi.spyOn(window, 'addEventListener');
    addBrowserListenerMock.mockReturnValue(
      new Promise((resolve) => {
        resolveHandle = resolve;
      })
    );
    const context = {
      isNative: true,
      useBrowser: false,
      messageHandler: null as ((event: MessageEvent) => Promise<void>) | null,
      browserFinishedHandle: null as { remove: () => Promise<void> } | null,
      unmounted: false
    };

    const mounting = (AuthPanel.mounted as () => Promise<void>).call(context);
    await (AuthPanel.beforeUnmount as () => Promise<void>).call(context);
    resolveHandle?.({ remove });
    await mounting;

    expect(remove).toHaveBeenCalledOnce();
    expect(context.browserFinishedHandle).toBeNull();
    expect(addWindowListenerSpy).not.toHaveBeenCalledWith('message', expect.any(Function));
  });
});
