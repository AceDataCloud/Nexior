import { afterEach, beforeEach, it, vi, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
const state = vi.hoisted(() => ({ folder: '', available: false }));
vi.mock('electron', () => ({
  app: { getPath: () => state.folder },
  safeStorage: {
    isEncryptionAvailable: () => state.available,
    getSelectedStorageBackend: () => 'gnome_libsecret',
    encryptString: (token: string) => Buffer.from('sealed:' + token),
    decryptString: (raw: Buffer) => raw.toString().slice(7)
  }
}));
import {
  getToken,
  setDeviceToken,
  getDeviceId,
  clearCredentials,
  setCredentials,
  resetCacheForTests
} from './credentials';
beforeEach(() => {
  state.folder = fs.mkdtempSync(path.join(os.tmpdir(), 'device-session-test-'));
  state.available = false;
  resetCacheForTests();
});
afterEach(() => fs.rmSync(state.folder, { force: true, recursive: true }));
it('refuses short sessions or local handles and never stores a device proof without a keychain', () => {
  const token = 'ace-device-v1.device';
  const id = getDeviceId();
  for (const invalid of [token, 'studio-ref:1', 'eyJ0eXAiOiJhdCtqd3QifQ.e30.c2ln', 'eyJ0eXAiOiJKV1QifQ.e30.c2ln'])
    expect(() => setCredentials(invalid)).toThrow();
  expect(setDeviceToken(token, 'u', 'g', 'site', 'c')).toBe(false);
  expect(getToken()).toBeUndefined();
  state.available = true;
  expect(setDeviceToken(token, 'u', 'g', 'site', 'c')).toBe(true);
  const raw = fs.readFileSync(path.join(state.folder, 'scheduler-credentials.json'), 'utf8');
  expect(raw).not.toContain(token);
  expect(JSON.parse(raw).encrypted).toBe(true);
  resetCacheForTests();
  expect(getToken()).toBe(token);
  clearCredentials();
  expect(getToken()).toBeUndefined();
  expect(getDeviceId()).toBe(id);
});
