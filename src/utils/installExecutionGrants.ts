import { h } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import store from '@/store';
import { i18n } from '@/i18n';
import { getBaseUrlAuth, getBaseUrlPlatform } from './baseUrl';
import { isAccountTransitioning } from './auth/accountSessions';
import { AUTH_EXCHANGE, configureExecutionGrants, resetExecutionGrants } from './executionGrant';
import { desktopBridge } from './desktop';
import { currentSiteOrigin } from './is';
import { requestReauthentication } from './login';

export function installExecutionGrants() {
  const t = (key: string) => String(i18n.global.t('credential.' + key));
  configureExecutionGrants({
    current() {
      const account = store.state.token?.access;
      const user = store.state.user?.id;
      if (!account || !user || isAccountTransitioning() || !window.location.origin || window.location.origin === 'null')
        return;
      return { account, user, origin: window.location.origin };
    },
    // Only the authenticated backend response controls this feature.
    feature: (name) => store.getters.config?.features?.[name] === true,
    async request(path, account, body) {
      const base = new URL(path === AUTH_EXCHANGE ? getBaseUrlAuth() : getBaseUrlPlatform());
      if (base.protocol !== 'https:' || base.username || base.password || base.search || base.hash)
        throw new Error('Invalid service endpoint');
      const response = await fetch(new URL('/api/v1' + path, base).href, {
        method: body ? 'POST' : 'GET',
        redirect: 'error',
        cache: 'no-store',
        credentials: 'omit',
        headers: { Authorization: 'Bearer ' + account, 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(20000)
      });
      if (isAccountTransitioning() || store.state.token?.access !== account) throw new Error('Account changed');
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
    async bindDevice({ account, deviceId, grant, issue, active }) {
      const bridge = desktopBridge()?.scheduler;
      if (!bridge?.bindDevice || !bridge.deviceAccess || (await bridge.identity()).device_id !== deviceId)
        throw new Error('Device not supported');
      const state = await bridge.deviceAccess(account);
      if (!active() || !state?.available) throw new Error('Device keychain unavailable');
      if (state.bound && state.grant === grant) return;
      const result = await issue();
      if (!active() || !result.device_token?.startsWith('ace-device-v1.') || !result.grant_id || result.expires_in <= 0)
        throw new Error('Invalid device grant');
      if (!(await bridge.bindDevice({ token: result.device_token, account, grant, siteOrigin: currentSiteOrigin() })))
        throw new Error('Device binding failed');
      if (!active()) {
        await bridge.clearCredentials();
        throw new Error('Grant changed');
      }
    },
    unavailableSchedule() {
      ElMessage.error(t('message.unavailableSchedule'));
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
