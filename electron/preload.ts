import { contextBridge, ipcRenderer } from 'electron';

/**
 * Minimal, audited bridge exposed to the renderer as `window.desktop`.
 * contextIsolation ON, nodeIntegration OFF, sandbox ON. The OAuth `state`
 * nonce never crosses this bridge — it lives entirely in the main process.
 *
 * Mirrors the `DesktopBridge` interface in `src/utils/desktop.ts`.
 */
contextBridge.exposeInMainWorld('desktop', {
  isDesktop: true,
  platform: process.platform, // 'win32' | 'darwin'

  // Renderer hands a provider auth URL WITHOUT state; main appends a fresh
  // state nonce, stores it, and opens the system browser. Result arrives via
  // onAuthCallback.
  openOAuth: (authUrl: string): Promise<void> => ipcRenderer.invoke('auth:openOAuth', authUrl),

  // Fired once main has received AND state-validated the deep-link callback.
  // Payload is { code } only — state never reaches the renderer.
  onAuthCallback: (cb: (payload: { code: string }) => void): (() => void) => {
    const handler = (_e: unknown, payload: { code: string }) => cb(payload);
    ipcRenderer.on('auth:callback', handler);
    return () => ipcRenderer.removeListener('auth:callback', handler);
  },

  // Fired when a callback was dropped (state mismatch/expired) so the UI can
  // show "login link expired" instead of hanging silently.
  onAuthExpired: (cb: () => void): (() => void) => {
    const handler = () => cb();
    ipcRenderer.on('auth:expired', handler);
    return () => ipcRenderer.removeListener('auth:expired', handler);
  },

  // Open an external https link (payment Page, docs) in the system browser.
  openExternal: (url: string): Promise<void> => ipcRenderer.invoke('shell:openExternal', url),
  openAirwallexCheckout: (url: string): Promise<void> => ipcRenderer.invoke('payments:openAirwallexCheckout', url),

  createConnectorCallback: (): Promise<{ requestId: string; returnUrl: string }> =>
    ipcRenderer.invoke('connections:createCallback'),
  onConnectorCallback: (
    cb: (payload: {
      requestId: string;
      status: 'success' | 'cancelled' | 'error';
      connectionId?: string;
      errorCode?: string;
    }) => void
  ): (() => void) => {
    const handler = (_e: unknown, payload: Parameters<typeof cb>[0]) => cb(payload);
    ipcRenderer.on('connections:callback', handler);
    return () => ipcRenderer.removeListener('connections:callback', handler);
  },

  // Open a connector's OAuth consent page in the system browser. Separate from
  // openExternal because the host is a third-party provider, which must not be
  // added to the external-open allowlist (that set also governs the navigation
  // guard). Nothing returns through this bridge — the user comes back to the
  // window and the renderer refetches.
  openAuthorizeConnector: (url: string): Promise<void> => ipcRenderer.invoke('connections:openAuthorize', url),

  // Subscribe to native window fullscreen changes (macOS green button /
  // setFullScreen). Emits the current state immediately, then on every change.
  // In fullscreen the traffic lights are hidden, so the UI drops its inset.
  onFullscreenChange: (cb: (isFullscreen: boolean) => void): (() => void) => {
    const handler = (_e: unknown, isFullscreen: boolean) => cb(isFullscreen);
    ipcRenderer.on('window:fullscreen', handler);
    void ipcRenderer.invoke('window:isFullscreen').then((v: boolean) => cb(!!v));
    return () => ipcRenderer.removeListener('window:fullscreen', handler);
  },

  // Handshake: called from App.vue mounted() AFTER onAuthCallback is subscribed
  // so main only flushes a queued deep link once a listener exists.
  signalReady: (): void => ipcRenderer.send('renderer:ready'),

  // Tell main the signed-in site origin so white-label custom domains are
  // allowed by the external-open / navigation guard (not just acedata.cloud).
  setSiteOrigin: (origin: string): void => ipcRenderer.send('site:setOrigin', origin),

  // Show an OS notification via the main process (reliable when the window is
  // hidden/minimized, unlike Web Notification). Resolves after dispatch.
  notify: (title: string, body: string): Promise<void> => ipcRenderer.invoke('notify:show', { title, body }),

  // Scheduled-task daemon. The token is handed INWARD only — main persists it
  // (OS-encrypted, 0600) so tasks keep firing after the window closes, and
  // never hands it back out.
  scheduler: {
    identity: (): Promise<{ device_id: string; device_name: string; open_at_login: boolean }> =>
      ipcRenderer.invoke('scheduler:identity'),
    syncDevice: (account: string, credentialId?: string) =>
      ipcRenderer.invoke('scheduler:syncDevice', account, credentialId),
    bindDevice: (proof: string, account: string, credentialId: string, siteOrigin: string) =>
      ipcRenderer.invoke('scheduler:bindDevice', proof, account, credentialId, siteOrigin),
    unbindDevice: () => ipcRenderer.invoke('scheduler:unbindDevice'),
    setCredentials: (token: string, siteOrigin?: string, account?: string, credentialId?: string): Promise<boolean> =>
      ipcRenderer.invoke('scheduler:setCredentials', { token, siteOrigin, account, credentialId }),
    clearCredentials: (): Promise<boolean> => ipcRenderer.invoke('scheduler:clearCredentials'),
    setDeviceName: (name: string): Promise<boolean> => ipcRenderer.invoke('scheduler:setDeviceName', name),
    setOpenAtLogin: (enabled: boolean): Promise<boolean> => ipcRenderer.invoke('scheduler:setOpenAtLogin', enabled),
    status: (): Promise<{
      state: 'stopped' | 'running' | 'signed_out';
      error?: string;
      taskCount: number;
      schedule: { id: string; name: string; nextAt: number | null }[];
    }> => ipcRenderer.invoke('scheduler:status'),
    // "Run now" for a task bound to this device — the cloud's trigger action
    // cannot execute local tools.
    runNow: (taskId: string): Promise<{ ok: boolean; reason?: string; conversation_id?: string; skipped?: boolean }> =>
      ipcRenderer.invoke('scheduler:runNow', taskId)
  }
});

// Local tool execution (desktop only): list authorized local tools and invoke
// one. Each invoke is gated by main (sender-origin check + per-tool consent).
contextBridge.exposeInMainWorld('localExec', {
  available: true,
  listTools: (): Promise<unknown[]> => ipcRenderer.invoke('local.tools.list'),
  invoke: (inv: {
    name: string;
    input: object;
    sessionId: string;
  }): Promise<{ output: string; is_error?: boolean; image?: string }> => ipcRenderer.invoke('local.tool.invoke', inv),
  getConfig: (): Promise<{ roots: string[]; mcp: object[]; computerUse?: boolean; workingDir?: string }> =>
    ipcRenderer.invoke('local.config.get'),
  saveConfig: (cfg: { roots: string[]; mcp: object[]; computerUse?: boolean; workingDir?: string }): Promise<boolean> =>
    ipcRenderer.invoke('local.config.save', cfg),
  // Per-server MCP connection status + targeted reconnect, for Settings.
  mcp: {
    status: (): Promise<{ id: string; status: string; toolCount: number; tools: string[]; error?: string }[]> =>
      ipcRenderer.invoke('local.mcp.status'),
    reconnect: (
      id: string
    ): Promise<{ id: string; status: string; toolCount: number; tools: string[]; error?: string } | null> =>
      ipcRenderer.invoke('local.mcp.reconnect', id)
  },
  pickFolder: (): Promise<string | null> => ipcRenderer.invoke('local.pickFolder'),
  // macOS system-permission status + jump-to-pane, shown in the LocalTools panel.
  perm: {
    status: (): Promise<{ mac: boolean; fullDisk: boolean; screen: string; mic: string; accessibility: boolean }> =>
      ipcRenderer.invoke('local.perm.status'),
    openPane: (k: 'fullDisk' | 'screen' | 'accessibility'): Promise<boolean> =>
      ipcRenderer.invoke('local.perm.openPane', k),
    askMedia: (t: 'camera' | 'microphone'): Promise<boolean> => ipcRenderer.invoke('local.perm.askMedia', t)
  },
  // Persistent "always allow" consent grants, managed from the LocalTools panel.
  grants: {
    list: (): Promise<string[]> => ipcRenderer.invoke('local.grants.list'),
    revoke: (key: string): Promise<boolean> => ipcRenderer.invoke('local.grants.revoke', key),
    clear: (): Promise<boolean> => ipcRenderer.invoke('local.grants.clear'),
    // Tool-wide always-allow for a builtin tool (native confirm in main).
    grantToolWide: (name: string): Promise<{ grants: string[]; ok: boolean }> =>
      ipcRenderer.invoke('local.grants.grantToolWide', name)
  },
  // Builtin (fs/shell) tool specs for the per-tool always-allow toggles.
  builtinTools: (): Promise<{ name: string; description: string; mutates: boolean }[]> =>
    ipcRenderer.invoke('local.tools.builtin'),
  // Connected MCP tool specs for the per-tool always-allow toggles.
  mcpTools: (): Promise<{ name: string; description: string; writes: boolean }[]> =>
    ipcRenderer.invoke('local.tools.mcp'),
  // Fired when the global panic hotkey forces Computer Use off, so the Settings
  // toggle reflects reality and a later Save can't silently re-enable it.
  onComputerUseDisabled: (cb: () => void): (() => void) => {
    const handler = (): void => cb();
    ipcRenderer.on('local.computerUse.disabled', handler);
    return () => ipcRenderer.removeListener('local.computerUse.disabled', handler);
  },
  // Names + descriptions of the computer.* tools, for the per-action always-allow
  // toggle list in Settings → Local Tools.
  computerTools: (): Promise<{ name: string; description: string }[]> => ipcRenderer.invoke('local.computerUse.tools'),
  // Pre-approve computer.* actions (persistent always-allow) + enable Computer
  // Use + trigger the macOS Screen Recording / Accessibility prompts. Pass a
  // subset of tool names to allow only those; omit for every action.
  preauthorizeComputerUse: (names?: string[]): Promise<{ grants: string[]; perm: unknown; computerUse: boolean }> =>
    ipcRenderer.invoke('local.computerUse.preauthorize', names)
});
