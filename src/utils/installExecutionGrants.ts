import { h } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import store from '@/store';
import { i18n } from '@/i18n';
import { getBaseUrlPlatform } from './baseUrl';
import { isAccountTransitioning } from './auth/accountSessions';
import { configureExecutionGrants, resetExecutionGrants } from './executionGrant';
import { requestReauthentication } from './login';

export function installExecutionGrants() {
  const t = (key: string) => String(i18n.global.t('credential.' + key));
  configureExecutionGrants({
    current() {
      const account = store.state.token?.access;
      const user = store.state.user?.id;
      if (!account || !user || isAccountTransitioning()) return;
      return { account, user, origin: window.location.origin };
    },
    // Only the authenticated backend response controls this feature.
    feature: (name) => store.getters.config?.features?.[name] === true,
    async request(path, account, body) {
      const response = await fetch(getBaseUrlPlatform() + '/api/v1' + path, {
        method: body ? 'POST' : 'GET',
        redirect: 'error',
        cache: 'no-store',
        credentials: 'omit',
        headers: { Authorization: 'Bearer ' + account, 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(20000)
      });
      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw Object.assign(new Error('Grant request failed'), {
          status: error?.code === 'session_refresh_required' ? 401 : response.status
        });
      }
      return response.json();
    },
    async choose(app, ids) {
      let choice = '';
      const items = ids.map((id) => {
        const row = app.credentials?.find((item) => item.id === id);
        return h('option', { value: id }, [row?.name, id.slice(-8)].filter(Boolean).join(' · '));
      });
      await ElMessageBox({
        title: t('message.chooseGrant'),
        message: h(
          'select',
          {
            class: 'w-full py-2 bg-transparent',
            'aria-label': t('message.chooseGrant'),
            onChange: (event: Event) => {
              choice = (event.target as HTMLSelectElement).value;
            }
          },
          [h('option', { value: '', disabled: true, selected: true }, t('message.chooseGrant')), ...items]
        ),
        showCancelButton: true,
        beforeClose(action, _instance, done) {
          if (action !== 'confirm' || ids.includes(choice)) done();
        }
      });
      return choice;
    },
    async offlineConsent() {
      await ElMessageBox.confirm(t('message.offlineConsent'), t('field.application'));
    },
    failed(status) {
      if (status === 401) requestReauthentication();
      else ElMessage.error(t('message.grantUnavailable'));
    }
  });
  store.watch(
    (state) => state.token?.access,
    () => resetExecutionGrants(),
    { flush: 'sync' }
  );
}
