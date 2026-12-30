import { afterEach, beforeEach, it, vi, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
const state = vi.hoisted(() => ({ folder: '' }));
vi.mock('electron', () => ({
  app: { getPath: () => state.folder },
  safeStorage: { isEncryptionAvailable: () => false }
}));
import {
  clearCredentials,
  getToken,
  setSession,
  setCredentials,
  getDeviceId,
  setLastSeenAt,
  resetCacheForTests
} from './credentials';
import { api } from './api';
const token = 'eyJ0eXAiOiJhdCtqd3QifQ.e30.c2ln';
beforeEach(() => {
  state.folder = fs.mkdtempSync(path.join(os.tmpdir(), 'scheduler-session-'));
  resetCacheForTests();
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  fs.rmSync(state.folder, { recursive: true, force: true });
});
it('keeps the device ID on restart without persisting a JWT or falling back to a previous key', () => {
  const device = getDeviceId();
  setCredentials('saved', 'bundle');
  expect(setSession(token, Date.now() + 60000, 'bundle')).toBe(true);
  expect(getToken()).toBe(token);
  setLastSeenAt(1);
  const file = fs.readFileSync(path.join(state.folder, 'scheduler-credentials.json'), 'utf8');
  expect(file).not.toContain(token);
  expect(file).not.toContain('saved');
  vi.advanceTimersByTime(61000);
  expect(getToken()).toBeUndefined();
  resetCacheForTests();
  expect(getToken()).toBeUndefined();
  expect(getDeviceId()).toBe(device);
});
it('rejects login JWTs and stale tickets, and sends the registered desktop origin on scheduler requests', async () => {
  expect(() => setCredentials(token)).toThrow();
  expect(setSession('eyJ0eXAiOiJKV1QifQ.e30.c2ln', Date.now() + 60000, 'bundle')).toBe(false);
  expect(setSession(token, Date.now() - 1000, 'bundle')).toBe(false);
  expect(setSession(token, Date.now() + 60000, 'bundle')).toBe(true);
  const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ items: [] }) });
  vi.stubGlobal('fetch', fetch);
  await api.listLocalTasks(getDeviceId());
  expect(fetch.mock.calls[0][1].headers).toMatchObject({ Origin: 'app://bundle', Authorization: 'Bearer ' + token });
  clearCredentials();
  expect(getToken()).toBeUndefined();
});
