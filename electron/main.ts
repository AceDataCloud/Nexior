import { app, BrowserWindow, ipcMain, shell, Menu, Notification, globalShortcut } from 'electron';
import path from 'node:path';
import os from 'node:os';
import { registerAppProtocol, APP_ORIGIN } from './protocol';
import { issueState, consumeState } from './auth-state';
import { consumeConnectorState, issueConnectorState } from './connector-state';
import { registerLocalExec, disableComputerUse } from './local/ipc';
import { registry } from './local/registry';
import { setRoots } from './local/fs';
import { load as loadLocalConfig, rootsWithWorkingDir } from './local/config';
import { daemon } from './scheduler/daemon';
import { initTray, refreshTray, setOpenAtLogin, isOpenAtLogin } from './scheduler/tray';
import { pairDevice, clearDeviceRuns, revokeDeviceToken } from './scheduler/deviceSession';
import {
  getToken,
  deviceAccessAvailable,
  deviceBinding,
  setDeviceToken,
  getDeviceId,
  getDeviceName,
  setDeviceName,
  setCredentials,
  clearCredentials
} from './scheduler/credentials';
import { normalizeAirwallexCheckoutUrl } from './payment';

const DESKTOP_SCHEME = 'acedata-desktop';

// Host allowlists for IPC-driven external opens. A compromised renderer must
// not be able to launch arbitrary URLs or mint a state bound to a foreign auth
// host. `AUTH_HOSTS` is the only host that gets a fresh state appended.
const AUTH_HOSTS = new Set(['auth.acedata.cloud']);
// Payment redirects through third-party PSP hosts (NOT our domain) — they must
// be allow-listed or the user can never reach checkout. Verify against the real
// pay flow before shipping.
const PSP_HOSTS = ['alipay.com', 'stripe.com', 'wx.tenpay.com', 'paypal.com'];
// Public app-store / desktop-build download destinations linked from the
// /download page. Without these the store buttons are dead on desktop —
// setWindowOpenHandler denies any host not on the allowlist.
const STORE_HOSTS = ['play.google.com', 'apps.apple.com', 'github.com'];
const EXTERNAL_HOSTS = new Set(['acedata.cloud', ...PSP_HOSTS, ...STORE_HOSTS]);

// The signed-in site origin, added at runtime via `site:setOrigin` so
// white-label custom-domain tenants aren't denied. Auth host stays fixed.
const runtimeExternal = new Set<string>();

const allowedHost = (u: string, set: Set<string>): boolean => {
  try {
    const { protocol, hostname } = new URL(u);
    return protocol === 'https:' && [...set].some((h) => hostname === h || hostname.endsWith('.' + h));
  } catch {
    return false;
  }
};
const isAppOrigin = (url: string | undefined): boolean => {
  try {
    if (!url) return false;
    const parsed = new URL(url);
    return `${parsed.protocol}//${parsed.host}` === APP_ORIGIN && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
};

const allowedExternal = (u: string): boolean => {
  if (allowedHost(u, EXTERNAL_HOSTS) || allowedHost(u, AUTH_HOSTS)) return true;
  try {
    const { protocol, origin } = new URL(u);
    return protocol === 'https:' && runtimeExternal.has(origin);
  } catch {
    return false;
  }
};

let mainWindow: BrowserWindow | null = null;
let rendererReady = false; // set by 'renderer:ready', re-armed on navigation
let pendingDeepLinks: Array<{ channel: string; payload: object }> = [];

// Privileged scheme MUST be declared synchronously at module load, in every
// process, BEFORE app 'ready' — unconditionally, NOT inside the lock branch.
registerAppProtocol.declare();

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  if (process.defaultApp && process.argv.length >= 2) {
    app.setAsDefaultProtocolClient(DESKTOP_SCHEME, process.execPath, [path.resolve(process.argv[1])]);
  } else {
    app.setAsDefaultProtocolClient(DESKTOP_SCHEME);
  }

  // Windows/Linux: a second launch (incl. protocol activation) lands here in
  // the EXISTING instance, with the URL in argv. Single-instance IS the
  // deep-link transport on Windows.
  app.on('second-instance', (_e, argv) => {
    const url = argv.find((a) => a.startsWith(`${DESKTOP_SCHEME}://`));
    if (url) handleDeepLink(url);
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  // macOS: protocol activation arrives as an event — and CAN fire before
  // whenReady on cold start. handleDeepLink queues if the renderer isn't ready.
  app.on('open-url', (e, url) => {
    e.preventDefault();
    handleDeepLink(url);
  });

  app.whenReady().then(() => {
    registerAppProtocol.serve();
    // Dev runs (`electron .`) show the default Electron icon in the Dock; the
    // packaged DMG uses build/icon.icns. Set the brand icon for dev too.
    if (!app.isPackaged && process.platform === 'darwin') {
      try {
        app.dock?.setIcon(path.join(__dirname, '..', '..', 'build', 'icon.png'));
      } catch {
        /* dev-only cosmetic; ignore if asset missing */
      }
    }
    createWindow();
    setupAppMenu();
    // Local tool execution: load authorized roots, boot MCP servers, wire IPC.
    const localCfg = loadLocalConfig();
    setRoots(rootsWithWorkingDir(localCfg.roots, localCfg.workingDir));
    registry.setComputerUse(localCfg.computerUse === true); // opt-in, default off
    void registry.boot(localCfg.mcp);
    registerLocalExec(() => mainWindow);
    registerPanicStop();
    // Scheduled-task daemon: holds the schedules for tasks bound to this
    // device and fires them from THIS process. It lives in main, not the
    // renderer, because Chromium throttles a hidden window's timers to about
    // once a minute — a "every 5 minutes" task would fire whenever the user
    // happened to look at it.
    initTray(() => focusWindow());
    daemon.start();
    void daemon.reportMissedSinceLastRun();
    // Windows cold-start protocol activation: URL is in this instance's argv.
    const coldUrl = process.argv.find((a) => a.startsWith(`${DESKTOP_SCHEME}://`));
    if (coldUrl) handleDeepLink(coldUrl);
  });

  app.on('window-all-closed', () => {
    // Staying resident is what makes a local scheduled task fire at 7am with
    // no window open. Only do it when this device actually holds one —
    // otherwise closing the last window still quits, as it always did.
    if (process.platform === 'darwin') return;
    if (daemon.hasTasks()) {
      refreshTray(() => focusWindow());
      return;
    }
    app.quit();
  });
  app.on('will-quit', () => globalShortcut.unregisterAll());
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
}

// Global "panic stop" hotkey: instantly disables Computer Use (screen capture +
// mouse/keyboard input) from anywhere, even when the app is unfocused — the
// escape hatch for a runaway screen-control loop. Per-action consent is the
// primary gate; this is the always-available kill switch.
const PANIC_ACCELERATOR = 'CommandOrControl+Alt+Shift+P';

function registerPanicStop(): void {
  try {
    const ok = globalShortcut.register(PANIC_ACCELERATOR, () => {
      const wasOn = disableComputerUse();
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('local.computerUse.disabled');
      }
      if (Notification.isSupported()) {
        new Notification({
          title: 'Computer Use stopped',
          body: wasOn
            ? 'Screen control was disabled. Re-enable it in Settings → Local Tools.'
            : 'Computer Use was already off.'
        }).show();
      }
    });
    if (!ok) console.warn(`panic-stop: failed to register ${PANIC_ACCELERATOR}`);
  } catch (err) {
    console.warn('panic-stop: globalShortcut registration error', err);
  }
}

function createWindow(): void {
  const isMac = process.platform === 'darwin';
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 992,
    minHeight: 600,
    backgroundColor: '#0b0b0f', // avoid white flash before the SPA paints
    // Frameless: macOS keeps inset traffic lights; Win/Linux use Window Controls
    // Overlay so min/max/close stay native. The web header draws into the bar.
    // titleBarOverlay height 40 (was 64): the app now renders a dedicated 32px
    // drag bar via <DesktopDragBar>, so we no longer need to reserve the full
    // 64px TopHeader height for chrome — 40px is just enough to display the
    // native min/max/close buttons at their default size.
    titleBarStyle: isMac ? 'hiddenInset' : 'hidden',
    ...(isMac
      ? { trafficLightPosition: { x: 16, y: 20 } }
      : { titleBarOverlay: { color: '#00000000', symbolColor: '#888888', height: 40 } }),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  // Serve the SPA over the privileged custom scheme (NOT file://) so the origin
  // is real + whitelistable by AuthFrontend's frame-ancestors. Load the origin
  // root, not /index.html — Vue Router would match the literal /index.html path
  // to the catch-all and flash NotFound before redirecting.
  void mainWindow.loadURL(`${APP_ORIGIN}/`);

  // Re-arm the readiness handshake on every (re)navigation: the old renderer's
  // listeners detached; the new one hasn't subscribed yet. Without this,
  // rendererReady stays stale-true and a deep link in the gap is lost.
  mainWindow.webContents.on('did-start-navigation', (_e, _url, isInPlace, isMainFrame) => {
    if (isMainFrame && !isInPlace) rendererReady = false;
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (allowedExternal(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });

  // Block top-frame AND sub-frame (iframe) navigation away from our origin.
  // will-navigate does NOT fire for iframe navigation — the AuthFrontend login
  // runs in an iframe — so will-frame-navigate (Electron 25+) is required.
  const guard = (event: Electron.Event, url: string) => {
    if (url.startsWith(APP_ORIGIN) || allowedHost(url, AUTH_HOSTS)) return;
    event.preventDefault();
    if (allowedExternal(url)) void shell.openExternal(url);
  };
  mainWindow.webContents.on('will-navigate', (event, url) => guard(event, url));
  mainWindow.webContents.on('will-frame-navigate', (event) => guard(event, event.url));

  // Tell the renderer about native fullscreen (macOS green button / setFullScreen):
  // in fullscreen the traffic lights are hidden, so the web header/rail drop
  // their inset. macOS-only events, but harmless to wire everywhere.
  mainWindow.on('enter-full-screen', () => mainWindow?.webContents.send('window:fullscreen', true));
  mainWindow.on('leave-full-screen', () => mainWindow?.webContents.send('window:fullscreen', false));

  // macOS trackpad two-finger swipe ↔ history (matches Safari/browser muscle
  // memory). Cmd+[ / Cmd+] and the Go menu cover keyboard users.
  mainWindow.on('swipe', (_e, direction) => {
    const h = mainWindow?.webContents.navigationHistory;
    if (!h) return;
    if (direction === 'left' && h.canGoBack()) h.goBack();
    else if (direction === 'right' && h.canGoForward()) h.goForward();
  });
}

function handleDeepLink(rawUrl: string): void {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return;
  }
  if (url.host === 'auth' && url.pathname.startsWith('/callback')) {
    const code = url.searchParams.get('code');
    if (!code) return;
    if (!consumeState(url.searchParams.get('state'))) {
      console.warn('[auth] deep link rejected: state mismatch/expired');
      deliverOrQueue('auth:expired', {});
      focusWindow();
      return;
    }
    deliverOrQueue('auth:callback', { code });
    focusWindow();
    return;
  }
  if (url.host === 'connections' && url.pathname.startsWith('/callback')) {
    const requestId = consumeConnectorState(url.searchParams.get('desktop_state'));
    if (!requestId) return;
    const rawStatus = url.searchParams.get('status');
    deliverOrQueue('connections:callback', {
      requestId,
      status: rawStatus === 'success' || rawStatus === 'cancelled' ? rawStatus : 'error',
      connectionId: url.searchParams.get('connection_id') || undefined,
      errorCode: url.searchParams.get('error') || undefined
    });
    focusWindow();
  }
}

function focusWindow(): void {
  if (!app.isReady()) {
    void app.whenReady().then(() => focusWindow());
    return;
  }
  // Once the app can outlive its window (tray residency), "focus" may have to
  // recreate it — otherwise clicking the tray icon after closing the window
  // would do nothing at all.
  if (!mainWindow || mainWindow.isDestroyed()) {
    createWindow();
    return;
  }
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

// Deliver only once the renderer has SUBSCRIBED (mounted + onAuthCallback
// attached), signalled via 'renderer:ready'. Queue everything else.
function deliverOrQueue(channel: string, payload: object): void {
  if (mainWindow && !mainWindow.isDestroyed() && rendererReady) {
    mainWindow.webContents.send(channel, payload);
  } else {
    pendingDeepLinks.push({ channel, payload });
  }
}

ipcMain.on('renderer:ready', () => {
  rendererReady = true;
  if (!mainWindow) return;
  const queued = pendingDeepLinks;
  pendingDeepLinks = [];
  for (const { channel, payload } of queued) mainWindow.webContents.send(channel, payload);
});

ipcMain.on('site:setOrigin', (_e, origin: string) => {
  try {
    if (typeof origin === 'string') runtimeExternal.add(new URL(origin).origin);
  } catch {
    /* ignore malformed */
  }
});

// --- IPC (host-allowlisted) ---
ipcMain.handle('auth:openOAuth', (_e, authUrl: string) => {
  if (!allowedHost(authUrl, AUTH_HOSTS)) return; // only our auth host gets a fresh state
  const state = issueState();
  const joined = authUrl + (authUrl.includes('?') ? '&' : '?') + 'state=' + encodeURIComponent(state);
  return shell.openExternal(joined);
});

ipcMain.handle('shell:openExternal', (_e, url: string) => {
  if (allowedExternal(url)) return shell.openExternal(url);
});

ipcMain.handle('payments:openAirwallexCheckout', (event, url: string) => {
  if (event.senderFrame !== event.sender.mainFrame || !isAppOrigin(event.senderFrame?.url)) return;
  const checkoutUrl = normalizeAirwallexCheckoutUrl(url);
  if (checkoutUrl) return shell.openExternal(checkoutUrl);
});

/**
 * Open a connector's OAuth consent page in the system browser.
 *
 * Separate from `shell:openExternal` because the destination is a *provider*
 * host — accounts.google.com, slack.com, api.notion.com — and those can never
 * go on `EXTERNAL_HOSTS`: that set also governs `setWindowOpenHandler` and the
 * navigation guard, so widening it would loosen the whole window's policy for
 * the sake of one button. Without this handler the connect click is a silent
 * no-op (deny, then the fallback navigation gets preventDefault'd).
 *
 * The URL is not host-checked, because a legitimate one points at an
 * arbitrary third party. What bounds it instead: it is only ever the
 * `authorization_url` our own backend just returned, it must be https, and
 * `shell.openExternal` hands it to the browser rather than to this app. No
 * `state` is minted here — unlike login, nothing comes back through the
 * renderer for us to bind it to.
 */
ipcMain.handle('connections:createCallback', () => {
  const { state, requestId } = issueConnectorState();
  const callback = new URL('https://auth.acedata.cloud/connections/popup-return');
  callback.searchParams.set('desktop_state', state);
  return { requestId, returnUrl: callback.toString() };
});

ipcMain.handle('connections:openAuthorize', (_e, url: string) => {
  try {
    if (new URL(url).protocol !== 'https:') return;
  } catch {
    return;
  }
  return shell.openExternal(url);
});

// Current native fullscreen state, so a renderer that subscribes after the
// window already entered fullscreen still gets the right initial value.
ipcMain.handle('window:isFullscreen', () => mainWindow?.isFullScreen() ?? false);

// Main-process desktop notification (Web Notification is unreliable when the
// window is hidden/minimized). Clicking it refocuses the app.
ipcMain.handle('notify:show', (_e, { title, body }: { title: string; body: string }) => {
  if (!Notification.isSupported()) return;
  const n = new Notification({ title: String(title || ''), body: String(body || '') });
  n.on('click', () => focusWindow());
  n.show();
});

// --- Scheduled-task daemon IPC ---
//
// The daemon needs a Bearer token that outlives the window, so the renderer
// hands it over on sign-in and main persists it (OS-encrypted, 0600). Nothing
// here reads the token back out to the renderer — it only ever goes inward.

function schedulerSender(event: Electron.IpcMainInvokeEvent) {
  return (
    event.sender === mainWindow?.webContents &&
    event.senderFrame === event.sender.mainFrame &&
    isAppOrigin(event.senderFrame?.url)
  );
}
let generation = 0;
let selection: { account: string; credentialId?: string } | undefined;
function forgetScheduler() {
  generation++;
  const old = getToken();
  clearDeviceRuns();
  clearCredentials();
  daemon.stop();
  refreshTray(() => focusWindow());
  return revokeDeviceToken(old).then(
    () => true,
    () => false
  );
}
ipcMain.handle('scheduler:identity', (event) => {
  if (!schedulerSender(event)) throw new Error('Invalid scheduler frame');
  return {
    device_id: getDeviceId(),
    device_name: getDeviceName() ?? defaultDeviceName(),
    open_at_login: isOpenAtLogin(),
    secure: deviceAccessAvailable(),
    paired: !!deviceBinding().grant
  };
});
ipcMain.handle('scheduler:syncDevice', (event, account: string, credentialId?: string) => {
  if (!schedulerSender(event) || !account) return false;
  if (selection?.account !== account || (credentialId && selection.credentialId !== credentialId)) generation++;
  selection = { account, credentialId };
  const previous = deviceBinding();
  if (
    previous.account !== account ||
    (credentialId && previous.credentialId !== credentialId) ||
    (!previous.grant && credentialId && getToken())
  )
    void forgetScheduler();
  return true;
});
ipcMain.handle(
  'scheduler:bindDevice',
  async (event, proof: string, account: string, credentialId: string, siteOrigin: string) => {
    if (
      !schedulerSender(event) ||
      !deviceAccessAvailable() ||
      !account ||
      !credentialId ||
      selection?.account !== account ||
      selection.credentialId !== credentialId
    )
      return false;
    const expected = ++generation;
    try {
      const pair = await pairDevice(proof, account, credentialId);
      try {
        if (
          generation !== expected ||
          !schedulerSender(event) ||
          !setDeviceToken(pair.refresh_token, account, pair.grant_id, siteOrigin, credentialId)
        )
          throw new Error('Device changed');
      } catch {
        await revokeDeviceToken(pair.refresh_token);
        return false;
      }
      clearDeviceRuns();
      daemon.stop();
      daemon.start();
      refreshTray(() => focusWindow());
      return true;
    } catch {
      return false;
    }
  }
);
ipcMain.handle(
  'scheduler:setCredentials',
  (
    event,
    {
      token,
      siteOrigin,
      account,
      credentialId
    }: { token: string; siteOrigin?: string; account?: string; credentialId?: string }
  ) => {
    if (!schedulerSender(event) || typeof token !== 'string' || !token) return false;
    if (deviceBinding().grant) void forgetScheduler();
    generation++;
    selection = undefined;
    setCredentials(token, typeof siteOrigin === 'string' ? siteOrigin : undefined, account, credentialId);
    daemon.start();
    refreshTray(() => focusWindow());
    return true;
  }
);
ipcMain.handle('scheduler:clearCredentials', (event) => {
  if (!schedulerSender(event)) return false;
  selection = undefined;
  return forgetScheduler();
});
ipcMain.handle(
  'scheduler:unbindDevice',
  (event) => schedulerSender(event) && !!deviceBinding().grant && forgetScheduler()
);

ipcMain.handle('scheduler:setDeviceName', (_e, name: string) => {
  if (typeof name !== 'string' || !name.trim()) return false;
  setDeviceName(name.trim());
  refreshTray(() => focusWindow());
  return true;
});

ipcMain.handle('scheduler:setOpenAtLogin', (_e, enabled: boolean) => {
  setOpenAtLogin(enabled === true);
  refreshTray(() => focusWindow());
  return isOpenAtLogin();
});

ipcMain.handle('scheduler:status', () => ({ ...daemon.getState(), schedule: daemon.getSchedule() }));

// "Run now" for a task bound to THIS device. The cloud's own trigger action
// runs the agent loop through a server-side loopback with no client attached,
// so a local task fired that way reaches the model with none of its authorized
// local tools — it can only reply that it cannot see the machine.
ipcMain.handle('scheduler:runNow', async (_e, taskId: string) => {
  if (typeof taskId !== 'string' || !taskId) return { ok: false, reason: 'bad_task_id' };
  const result = await daemon.runNow(taskId);
  refreshTray(() => focusWindow());
  return result;
});

/** A name the user will recognize in a task list without being asked to invent
 *  one: their machine's hostname, which is what other devices already show. */
function defaultDeviceName(): string {
  const platform = process.platform === 'darwin' ? 'Mac' : 'PC';
  try {
    return os.hostname().replace(/\.local$/, '') || platform;
  } catch {
    return platform;
  }
}

// Cross-platform menu. The Edit role is REQUIRED for clipboard accelerators
function setupAppMenu(): void {
  const isMac = process.platform === 'darwin';
  const nav = (dir: 'back' | 'forward') => {
    const h = BrowserWindow.getFocusedWindow()?.webContents.navigationHistory;
    if (!h) return;
    if (dir === 'back' && h.canGoBack()) h.goBack();
    else if (dir === 'forward' && h.canGoForward()) h.goForward();
  };
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      ...(isMac ? [{ role: 'appMenu' as const }] : []),
      { role: 'editMenu' },
      { role: 'viewMenu' },
      // Escape hatch from chrome-less pages (e.g. /download): without this the
      // user can land on a Bare-layout route with no in-app way back.
      {
        label: 'Go',
        submenu: [
          { label: 'Back', accelerator: isMac ? 'Cmd+[' : 'Alt+Left', click: () => nav('back') },
          { label: 'Forward', accelerator: isMac ? 'Cmd+]' : 'Alt+Right', click: () => nav('forward') }
        ]
      },
      { role: 'windowMenu' }
    ])
  );
}
