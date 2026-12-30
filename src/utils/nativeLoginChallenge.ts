export interface NativeLoginChallenge {
  status: 'mfa_required';
  challenge_token: string;
  methods: ('totp' | 'recovery_code' | 'email_code')[];
  destination?: string;
  expires_in: number;
}

export interface NativeLoginSession {
  status?: 'authenticated';
  access_token: string;
  refresh_token: string;
  code: string;
  user_id: string;
}

export function isNativeLoginChallenge(value: unknown): value is NativeLoginChallenge {
  if (!value || typeof value !== 'object') return false;
  const data = value as Partial<NativeLoginChallenge>;
  return (
    data.status === 'mfa_required' &&
    typeof data.challenge_token === 'string' &&
    data.challenge_token.length > 0 &&
    data.challenge_token.length <= 100 &&
    Array.isArray(data.methods) &&
    data.methods.length > 0 &&
    data.methods.every((method) => ['totp', 'recovery_code', 'email_code'].includes(method)) &&
    typeof data.expires_in === 'number' &&
    data.expires_in > 0
  );
}

export function isNativeLoginSession(value: unknown): value is NativeLoginSession {
  if (!value || typeof value !== 'object') return false;
  const data = value as Partial<NativeLoginSession>;
  return (
    (data.status === undefined || data.status === 'authenticated') &&
    typeof data.access_token === 'string' &&
    !!data.access_token &&
    typeof data.refresh_token === 'string' &&
    !!data.refresh_token &&
    typeof data.code === 'string' &&
    !!data.code &&
    typeof data.user_id === 'string' &&
    !!data.user_id
  );
}
