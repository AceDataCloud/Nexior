import commonPaths from '@/store/common/persist';

const accountFields = new Set([...commonPaths, 'site', 'auth', 'status']);

// A cached config is useful offline, but cannot opt a user into exchange.
// Service keys are opaque strings. Only protected credentials and compact JWTs
// must always stay out of service credential snapshots, including on rollback.
function transient(row?: { token?: string; token_once?: boolean }) {
  return row?.token_once === true || (!!row?.token && /^[\w-]+\.[\w-]+\.[\w-]+$/.test(row.token));
}

export function clearServiceSelections(root: object, enabled: boolean) {
  for (const [name, module] of Object.entries(root)) {
    if (accountFields.has(name) || !module || typeof module !== 'object' || Array.isArray(module)) continue;
    if (enabled || transient(module.credential)) delete module.credential;
    if (enabled || module.application?.credentials?.some?.(transient)) {
      if (module.application?.id) module.application = { id: module.application.id };
      else delete module.application;
    }
    if (enabled || module.applications?.some?.((app: any) => app?.credentials?.some?.(transient))) {
      delete module.applications;
    }
  }
}

// Pass a detached reducer result or freshly parsed snapshot, never live config.
export function credentialSnapshot(snapshot: Record<string, any>, enabled = false) {
  if (snapshot.config?.features?.['api-key-once'] !== undefined) {
    const features = { ...snapshot.config.features };
    delete features['api-key-once'];
    snapshot.config = { ...snapshot.config, features };
  }
  // Remove only retired module snapshots, preserving account sessions and other drafts.
  for (const name of ['digitalhuman', 'sora', 'pika', 'pixverse', 'qrart']) delete snapshot[name];
  clearServiceSelections(snapshot, enabled);
  return snapshot;
}

export function cleanCredentialStorage(raw: string | null, enabled = false): string | null {
  if (!raw) return raw;
  try {
    const root = JSON.parse(raw);
    if (!root || typeof root !== 'object') return null;
    return JSON.stringify(credentialSnapshot(root, enabled));
  } catch {
    return null;
  }
}
