import type { ICredential } from '@/models';

// Equality only. Renewing an exchanged token does not switch the selection.
// Legacy and manually supplied keys retain their original token-based identity.
export function credentialSelection(credential?: ICredential): string | undefined {
  if (!credential?.token || credential.token_once !== true) return credential?.token;
  const { user_id, application_id, id } = credential;
  return user_id && application_id && id ? JSON.stringify([user_id, application_id, id]) : undefined;
}
