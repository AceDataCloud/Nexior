import { getDeviceId, getToken } from './credentials';

// The scheduler is also present when the renderer is closed. It never receives
// the user's login JWT. This endpoint is fixed, independent of task/model input.
const revocationEndpoint = 'https://platform.acedata.cloud/api/v1/credentials/device-session/';
const exchangeEndpoint = 'https://auth.acedata.cloud/api/v1/auth/exchange/';

// Check the response envelope only. Gateway owns verification and authorization.
// Do not decode payload claims or use them for client-side permission decisions.
export function hasAccessTokenHeader(value: unknown): value is string {
  if (
    typeof value !== 'string' ||
    value.length > 8192 ||
    !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(value)
  )
    return false;
  try {
    const header = value.split('.', 1)[0].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(header))?.typ === 'at+jwt';
  } catch {
    return false;
  }
}

const prefix = 'ace-device-v1.';
const claimed = new Map<string, string>();

export function isDeviceToken(token?: string): token is string {
  return !!token?.startsWith(prefix);
}

export function clearDeviceRuns() {
  claimed.clear();
}

export async function revokeDeviceToken(token?: string) {
  if (!isDeviceToken(token)) return;
  const result = await fetch(revocationEndpoint, {
    method: 'DELETE',
    redirect: 'error',
    signal: AbortSignal.timeout(5000),
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ device_id: getDeviceId() })
  });
  if (!result.ok && result.status !== 401 && result.status !== 404) throw new Error('Device revocation unavailable');
}

interface LocalAction {
  action?: string;
  device_id?: string;
  task_id?: string;
  run_id?: string;
  metadata?: { source?: string; scheduled_task_id?: string; run_id?: string };
}

// Pair every conversation turn with the local claim made by this daemon. No
// credential is accepted from a task body and no ordinary chat uses this route.
export async function deviceRequest(token: string, isChat: boolean, body: unknown) {
  const action = body as LocalAction;
  const device = getDeviceId();
  if (isChat) {
    const metadata = action?.metadata;
    if (
      metadata?.source !== 'scheduled_task' ||
      !metadata.run_id ||
      !metadata.scheduled_task_id ||
      claimed.get(metadata.run_id) !== metadata.scheduled_task_id
    )
      throw new Error('Missing local execution claim');
  } else if (
    action?.device_id !== device ||
    !['retrieve_local_batch', 'claim_local_run', 'finish_local_run', 'report_local_skipped'].includes(
      action.action || ''
    )
  ) {
    throw new Error('Unsupported local execution request');
  }
  const result = await fetch(exchangeEndpoint, {
    method: 'POST',
    cache: 'no-store',
    credentials: 'omit',
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ device_id: device, audience: 'https://api.acedata.cloud/' })
  });
  if ([401, 403, 404].includes(result.status)) return;
  if (!result.ok) throw new Error('Device session unavailable');
  const data = (await result.json()) as { access_token?: string; token_type?: string; expires_in?: number };
  if (
    getToken() !== token ||
    data.token_type !== 'Bearer' ||
    !hasAccessTokenHeader(data.access_token) ||
    typeof data.expires_in !== 'number' ||
    !Number.isSafeInteger(data.expires_in) ||
    data.expires_in <= 0 ||
    data.expires_in > 300
  )
    return;
  return data.access_token;
}

export function acceptDeviceResult(token: string, body: unknown, result: unknown) {
  if (getToken() !== token) throw new Error('Device authorization changed');
  const action = body as LocalAction;
  const claim = result as { run_id?: string; already_running?: boolean; skipped?: boolean };
  if (
    action.action === 'claim_local_run' &&
    action.task_id &&
    claim.run_id &&
    !claim.skipped &&
    !claim.already_running
  ) {
    claimed.set(claim.run_id, action.task_id);
  }
  if (action.action === 'finish_local_run' && action.run_id) claimed.delete(action.run_id);
}
