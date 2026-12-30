import { h } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import store from '@/store';
import { i18n } from '@/i18n';
import { isAccountTransitioning } from './auth/accountSessions';
import { getBaseUrlPlatform, getBaseUrlAuth } from './baseUrl';
import { requestReauthentication } from './login';
import { configureTokenExchange, resetTokenExchange } from './tokenExchange';

export function installTokenExchange() {
  configureTokenExchange({
    enabled: () => store.getters.config?.features?.['api-token-exchange'] === true,
    current() {
      const user = store.state.user?.id;
      const account = store.state.token?.access;
      const origin = window.location.origin;
      if (!account || !user || !origin || origin === 'null' || isAccountTransitioning()) return;
      return { user, account, origin };
    },
    async post(path, account, body) {
      const base = new URL(path === '/auth/exchange/' ? getBaseUrlAuth() : getBaseUrlPlatform());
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
      return response.json();
    },
    async select(rows) {
      let choice = '';
      const title = String(i18n.global.t('application.field.apiKey'));
      const options = rows.map((row) =>
        h('option', { value: row.id }, [row.name, row.id?.slice(-8)].filter(Boolean).join(' · '))
      );
      await ElMessageBox({
        title,
        showCancelButton: true,
        message: h(
          'select',
          {
            'aria-label': title,
            class: 'w-full bg-transparent',
            onChange: (e: Event) => {
              choice = (e.target as HTMLSelectElement).value;
            }
          },
          [h('option', { value: '', disabled: true, selected: true }, title), ...options]
        ),
        beforeClose(action, _instance, done) {
          if (action !== 'confirm' || choice) done();
        }
      });
      return choice;
    },
    failed(status) {
      if (status === 401) requestReauthentication();
      else ElMessage.error(String(i18n.global.t('chat.consent.installFailed')));
    }
  });
  store.watch(
    (state) => state.token?.access,
    () => resetTokenExchange(),
    { flush: 'sync' }
  );
}
