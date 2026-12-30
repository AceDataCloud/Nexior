// Keep preferences, drafts and the user's existing account session. Remove only
// service credential snapshots, including rows embedded in application objects.
export function cleanCredentialStorage(raw: string | null): string | null {
  if (!raw) return raw;
  try {
    const root = JSON.parse(raw);
    if (!root || typeof root !== 'object') return null;
    for (const module of Object.values(root) as Record<string, any>[]) {
      if (!module || typeof module !== 'object') continue;
      delete module.credential;
      if (module.application?.id) module.application = { id: module.application.id };
      delete module.applications;
    }
    delete root.config;
    return JSON.stringify(root);
  } catch {
    return null;
  }
}
