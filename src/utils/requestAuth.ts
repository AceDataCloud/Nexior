import { isApiToken, resolveServiceToken, scheduledConsent } from './tokenExchange';
import axios, { type AxiosInstance, type InternalAxiosRequestConfig } from 'axios';
import { BASE_URL_API } from '@/constants';

interface RequestAuthRuntime {
  getAccountToken: () => string | undefined;
  isAuthenticated: () => boolean;
  triggerLogin: () => void;
}

let runtime: RequestAuthRuntime = {
  getAccountToken: () => undefined,
  isAuthenticated: () => false,
  triggerLogin: () => undefined
};

export const configureRequestAuth = (next: RequestAuthRuntime): void => {
  runtime = next;
};

export class AuthRequiredError extends Error {
  readonly code = 'auth_required';

  constructor() {
    super('Authentication required');
    this.name = 'AuthRequiredError';
  }
}

export class CredentialNotReadyError extends Error {
  readonly code = 'credential_not_ready';

  constructor() {
    super('Service credential is not ready');
    this.name = 'CredentialNotReadyError';
  }
}

export const isAuthTransitionError = (error: unknown): boolean =>
  error instanceof AuthRequiredError || error instanceof CredentialNotReadyError;

export const requireAccountToken = (): string => {
  const token = runtime.getAccountToken();
  if (typeof token === 'string' && token.trim()) return token;
  runtime.triggerLogin();
  throw new AuthRequiredError();
};

export const requireServiceToken = (token: string | undefined | null): string => {
  if (typeof token === 'string' && token.trim()) return token;
  if (!runtime.isAuthenticated()) {
    runtime.triggerLogin();
    throw new AuthRequiredError();
  }
  throw new CredentialNotReadyError();
};

export const serviceAuthHeaders = (token: string | undefined | null): Record<string, string> => ({
  Authorization: `Bearer ${requireServiceToken(token)}`
});

const bearerToken = (config: InternalAxiosRequestConfig): string | undefined => {
  const header = config.headers?.get?.('authorization') ?? config.headers?.get?.('Authorization');
  if (typeof header !== 'string') return undefined;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  const token = match?.[1]?.trim();
  if (!token || /^(undefined|null)$/i.test(token)) return undefined;
  return token;
};

const requestOrigin = (config: InternalAxiosRequestConfig): string | undefined => {
  try {
    return new URL(config.url || '', config.baseURL || window.location.origin).origin;
  } catch {
    return undefined;
  }
};

// Scheduled tasks share a single POST route. Only let short API JWTs through for
// actions that never save the caller's bearer. A cloud trigger uses the task's
// existing execution credential, not the management request's Authorization.
const scheduledManagementActions = new Set([
  'retrieve_batch',
  'retrieve',
  'retrieve_runs',
  'retrieve_runs_batch',
  'retrieve_authorizable_skills',
  'retrieve_template_batch',
  'retrieve_template',
  'preview_template',
  'update',
  'enable',
  'delete',
  'trigger',
  'trigger_selected'
]);

export const installServiceRequestAuthGuard = (client: AxiosInstance = axios): (() => void) => {
  const proofs = new WeakSet<InternalAxiosRequestConfig>();
  const sensitive = new WeakSet<InternalAxiosRequestConfig>();
  const interceptor = client.interceptors.request.use(async (config) => {
    const origin = requestOrigin(config);
    const token = bearerToken(config);
    const api = origin === new URL(BASE_URL_API).origin;
    if (api) requireServiceToken(token);
    if (token && isApiToken(token)) {
      if (!api) throw new CredentialNotReadyError();
      const scheduled = /^\/aichat2\/scheduled-tasks\/?$/.test(new URL(config.url || '', config.baseURL).pathname);
      const delegated =
        scheduled &&
        config.method === 'post' &&
        config.data?.execution_mode === 'delegated' &&
        config.data.execution !== 'local' &&
        ['create_delegated', 'update_delegated', 'instantiate_template_delegated'].includes(config.data.action);
      if (
        scheduled &&
        (config.data?.delegation ||
          config.data?.subject_token ||
          (!delegated && (config.method !== 'post' || !scheduledManagementActions.has(config.data?.action))))
      ) {
        throw new CredentialNotReadyError();
      }
      const consent = delegated ? await scheduledConsent(token, config.data) : undefined;
      const bearer = await resolveServiceToken(token);
      if (consent) {
        proofs.add(config);
        // Gateway already redacts `secret` in nested usage metadata.
        config.data = { ...config.data, delegation: { secret: consent } };
      }
      sensitive.add(config);
      config.headers.set('Authorization', 'Bearer ' + bearer);
    }
    return config;
  });
  // Axios retains request headers on both the response and the thrown error.
  // Unset the short bearer before UI callers or telemetry can inspect them.
  const scrub = (config?: InternalAxiosRequestConfig) => {
    if (config && sensitive.has(config)) {
      if (proofs.delete(config)) config.data = undefined;
      config.headers.delete('Authorization');
      sensitive.delete(config);
    }
  };
  const response = client.interceptors.response.use(
    (result) => {
      scrub(result.config);
      return result;
    },
    (error) => {
      scrub(error?.config);
      scrub(error?.response?.config);
      return Promise.reject(error);
    }
  );
  return () => {
    client.interceptors.request.eject(interceptor);
    client.interceptors.response.eject(response);
  };
};
