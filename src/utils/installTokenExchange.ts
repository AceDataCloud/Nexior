import { ElMessage } from 'element-plus';
import store from '@/store';
import { i18n } from '@/i18n';
import { isAccountTransitioning } from './auth/accountSessions';
import { getBaseUrlPlatform, getBaseUrlAuth } from './baseUrl';
import { requestReauthentication } from './login';
import { configureTokenExchange, resetTokenExchange } from './tokenExchange';

export function installTokenExchange() {
  configureTokenExchange({
    enabled: () => store.getters.config?.features?.['api-key-once'] === true,
    scheduled: (local) =>
      store.getters.config?.features?.['scheduled-execution-grants'] === true &&
      (!local || store.getters.config?.features?.['scheduled-device-grants'] === true),
    current() {
      const user = store.state.user?.id;
      const account = store.state.token?.access;
      const origin = window.location.origin;
      if (!account || !user || !origin || origin === 'null' || isAccountTransitioning()) return;
      return { user, account, origin };
    },
    async post(path, account, body) {
      const base = new URL(path === '/credentials/' ? getBaseUrlPlatform() : getBaseUrlAuth());
      if (base.protocol !== 'https:' || base.username || base.password) throw new Error('Invalid service endpoint');
      const response = await fetch(new URL('/api/v1' + path, base).href, {
        method: 'POST',
        redirect: 'error',
        cache: 'no-store',
        credentials: 'omit',
        headers: { Authorization: 'Bearer ' + account, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(20000)
      });
      if (!response.ok) throw Object.assign(new Error('Request failed'), { status: response.status });
      const data = await response.json();
      if (
        path === '/credentials/' &&
        (data.token_once === true || store.getters.config?.features?.['api-key-once'] === true)
      ) {
        return { id: data.id, token_once: true };
      }
      return data;
    },
    failed(status) {
      if (status === 401) requestReauthentication();
      else ElMessage.error(String(i18n.global.t('chat.actions.tokenMissing')));
    }
  });
  store.watch(
    (state) => [state.token?.access, state.user?.id] as const,
    ([login, user], [previous, holder]) => resetTokenExchange(!!login && !!previous && !!user && user === holder),
    { flush: 'sync' }
  );
}
