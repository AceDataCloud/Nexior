// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import AuthPanel from './AuthPanel.vue';

const addBrowserListenerMock = vi.hoisted(() => vi.fn());
const reauth = vi.hoisted(() => ({
  openBrowser: vi.fn(),
  openOAuth: vi.fn(),
  appleAuthorize: vi.fn()
}));

vi.mock('@/utils', () => ({
  getBaseUrlAuth: () => 'https://auth.example.com',
  getBaseUrlStudio: () => 'https://studio.example.com',
  withCurrentSite: (url: string) => url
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

describe('AuthPanel fresh authentication', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    reauth.openBrowser.mockClear();
    reauth.openOAuth.mockClear();
    reauth.appleAuthorize.mockReset();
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

  async function panel(surface: 'ios' | 'android' | 'win32' | 'darwin', reauthenticate = false) {
    const desktop = surface === 'darwin' || surface === 'win32';
    vi.stubEnv('VITE_SURFACE', desktop ? 'desktop' : surface);
    if (desktop) vi.stubGlobal('desktop', { platform: surface });
    const frame = {} as Window;
    const context = {
      isNative: !desktop,
      get iframeUrl(): string {
        return (AuthPanel.computed!.iframeUrl as () => string).call(this);
      },
      isInAppLogin: (AuthPanel.computed!.isInAppLogin as () => boolean)(),
      nativeRedirect: (AuthPanel.computed!.nativeRedirect as () => string)(),
      authOrigin: 'https://auth.example.com',
      reauthenticate,
      useBrowser: false,
      unmounted: false,
      $refs: { iframe: { contentWindow: frame } },
      $store: { state: { site: { origin: 'portal.example' } }, dispatch: vi.fn(), commit: vi.fn() },
      $router: { push: vi.fn() },
      messageHandler: null as ((event: MessageEvent) => Promise<void>) | null,
      browserFinishedHandle: null
    };
    addBrowserListenerMock.mockResolvedValue({ remove: vi.fn() });
    await (AuthPanel.mounted as () => Promise<void>).call(context);
    const send = (data: object, overrides: Partial<MessageEvent> = {}) =>
      context.messageHandler!({ origin: context.authOrigin, source: frame, data, ...overrides } as MessageEvent);
    return { context, send, close: () => (AuthPanel.beforeUnmount as () => Promise<void>).call(context) };
  }

  const apple = { name: 'nativeOAuth', data: { provider: 'apple' } };
  const session = { access_token: 'access', refresh_token: 'refresh', code: 'code' };

  it.each(['android', 'ios', 'win32', 'darwin'] as const)(
    'only accepts a completed Auth login on %s',
    async (surface) => {
      const { context, send, close } = await panel(surface);
      await send({ name: 'login', data: { status: 'mfa_required', challenge_token: 'pending' } });
      await send({ name: 'login', data: { access_token: 'partial' } });
      await send({ name: 'login', data: session }, { origin: 'https://elsewhere.example' });
      await send({ name: 'login', data: session }, { source: window });
      expect(context.$store.dispatch).not.toHaveBeenCalled();
      await send({ name: 'login', data: session });
      expect(context.$store.dispatch).toHaveBeenCalledWith(
        'setToken',
        expect.objectContaining({ access: 'access', refresh: 'refresh' })
      );
      expect(context.$router.push).toHaveBeenCalledWith('/');
      await close();
    }
  );

  it.each(['android', 'ios', 'win32', 'darwin'] as const)(
    'keeps OAuth and reauthentication in Auth on %s',
    async (surface) => {
      const { context, send, close } = await panel(surface, true);
      for (const provider of ['apple', 'google', 'github']) {
        await send({ name: 'nativeOAuth', data: { provider } });
        const target = new URL(
          context.isNative ? reauth.openBrowser.mock.lastCall![0].url : reauth.openOAuth.mock.lastCall![0]
        );
        expect(target.origin).toBe(context.authOrigin);
        expect(target.pathname).toBe('/auth/login/');
        expect(target.searchParams.get('reauthenticate')).toBe('1');
        expect(target.searchParams.get('provider')).toBe(provider);
        expect(target.searchParams.get('native_redirect')).toBe(
          context.isNative ? 'com.acedatacloud.nexior' : 'acedata-desktop'
        );
      }
      expect(reauth.appleAuthorize).not.toHaveBeenCalled();
      await close();
    }
  );

  it('returns the Apple credential to the requesting Auth frame without starting a session', async () => {
    const { send, context, close } = await panel('ios');
    const reply = { postMessage: vi.fn(), close: vi.fn() };
    const ports = [reply as unknown as MessagePort];
    reauth.appleAuthorize.mockResolvedValue({
      response: { identityToken: 'fixture', givenName: 'Test', familyName: 'User' }
    });
    await send(apple, { ports, source: window });
    await send(apple, { ports, origin: 'https://elsewhere.example' });
    expect(reauth.appleAuthorize).not.toHaveBeenCalled();
    await send(apple, { ports });
    expect(reply.postMessage).toHaveBeenCalledWith({
      identity_token: 'fixture',
      user: { name: { firstName: 'Test', lastName: 'User' } }
    });
    expect(reply.close).toHaveBeenCalledOnce();
    expect(reauth.openBrowser).not.toHaveBeenCalled();
    expect(context.$store.dispatch).not.toHaveBeenCalled();
    await close();
  });

  it('falls back to browser OAuth for older frames without a reply port', async () => {
    const { send, close } = await panel('ios');
    await send(apple);
    expect(reauth.appleAuthorize).not.toHaveBeenCalled();
    expect(reauth.openBrowser).toHaveBeenCalledOnce();
    await close();
  });

  it('does not send a late Apple credential after the login panel closes', async () => {
    const { send, close } = await panel('ios');
    const reply = { postMessage: vi.fn(), close: vi.fn() };
    let resolve!: (r: object) => void;
    reauth.appleAuthorize.mockReturnValue(
      new Promise((done) => {
        resolve = done;
      })
    );
    const pending = send(apple, { ports: [reply as unknown as MessagePort] });
    await close();
    resolve({ response: { identityToken: 'stale' } });
    await pending;
    expect(reply.postMessage).not.toHaveBeenCalled();
    expect(reply.close).toHaveBeenCalledOnce();
  });

  it('closes the reply port on cancel without saving credentials', async () => {
    const { send, context, close } = await panel('ios');
    const reply = { postMessage: vi.fn(), close: vi.fn() };
    reauth.appleAuthorize.mockRejectedValue(new Error('ASAuthorizationError 1001'));
    await send(apple, { ports: [reply as unknown as MessagePort] });
    expect(reply.postMessage).toHaveBeenCalledWith(null);
    expect(reply.close).toHaveBeenCalledOnce();
    expect(context.$store.dispatch).not.toHaveBeenCalled();
    await close();
  });
});

describe('AuthPanel message listener lifecycle', () => {
  afterEach(() => {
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
