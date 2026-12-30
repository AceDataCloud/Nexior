<template>
  <el-config-provider :locale="epLocale">
    <auth-panel v-if="authPopup" />
    <desktop-drag-bar />
    <el-empty v-if="siteLoadFailed" class="h-full" :description="$t('common.bootstrap.failed')">
      <el-button type="primary" @click="reloadSite">{{ $t('common.button.refresh') }}</el-button>
    </el-empty>
    <router-view v-else />
    <quota-exhausted-dialog
      :model-value="quotaState.visible"
      :estimated-consumption="quotaState.estimatedConsumption"
      :available-credits="quotaState.availableCredits"
      :balance-state="quotaState.balanceState"
      :unit="quotaState.unit"
      :can-top-up="canTopUpQuota"
      @update:model-value="onQuotaVisibility"
      @top-up="onQuotaTopUp"
    />
    <meta-tag v-if="isTest" class="fixed bottom-4 right-4 z-50" tone="warning">
      {{ $t('index.button.testEnv') }}
    </meta-tag>
  </el-config-provider>
</template>

<script lang="ts">
import { MetaTag } from '@acedatacloud/core/components';
import { defineComponent } from 'vue';
import { ElButton, ElConfigProvider, ElEmpty } from 'element-plus';
import { Status } from '@/models';
import AuthPanel from './components/common/AuthPanel.vue';
import DesktopDragBar from './components/common/DesktopDragBar.vue';
import QuotaExhaustedDialog from './components/common/QuotaExhaustedDialog.vue';
import { isTest } from '@/constants/endpoint';
import { getLocale } from './i18n';
import { App as CapApp } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { ElMessage } from 'element-plus';
import { isNative, isDesktop } from '@/utils/surface';
import { desktopBridge } from '@/utils/desktop';
import { exchangeEnabled, isCredentialRef, schedulerSession, restoreSchedulerReference } from '@/utils/tokenExchange';
import { currentSiteOrigin, ensureLoggedIn } from '@/utils';
import { installUploadAuthGuard } from '@/utils/uploadAuthGuard';
import { parseInviterFromDeepLink, writeInviterCookie } from '@/utils/attribution';
import { exchangeSsoCode } from '@/utils/auth/exchangeSsoCode';
import { canTopUpQuota, closeQuotaExhausted, getQuotaPurchaseRoute, quotaExhaustedState } from '@/utils/quotaExhausted';

const elementPlusLocaleMap: Record<string, () => Promise<any>> = {
  en: () => import('element-plus/es/locale/lang/en'),
  de: () => import('element-plus/es/locale/lang/de'),
  pt: () => import('element-plus/es/locale/lang/pt'),
  es: () => import('element-plus/es/locale/lang/es'),
  fr: () => import('element-plus/es/locale/lang/fr'),
  'zh-CN': () => import('element-plus/es/locale/lang/zh-cn'),
  'zh-TW': () => import('element-plus/es/locale/lang/zh-tw'),
  it: () => import('element-plus/es/locale/lang/it'),
  ko: () => import('element-plus/es/locale/lang/ko'),
  ja: () => import('element-plus/es/locale/lang/ja'),
  ru: () => import('element-plus/es/locale/lang/ru'),
  pl: () => import('element-plus/es/locale/lang/pl'),
  fi: () => import('element-plus/es/locale/lang/fi'),
  sv: () => import('element-plus/es/locale/lang/sv'),
  el: () => import('element-plus/es/locale/lang/el'),
  uk: () => import('element-plus/es/locale/lang/uk'),
  ar: () => import('element-plus/es/locale/lang/ar'),
  sr: () => import('element-plus/es/locale/lang/sr')
};

export default defineComponent({
  name: 'App',
  components: {
    MetaTag,
    ElConfigProvider,
    ElButton,
    ElEmpty,
    AuthPanel,
    DesktopDragBar,
    QuotaExhaustedDialog
  },
  data() {
    return {
      isTest,
      epLocale: null as any,
      // Desktop IPC listener detach handles (set in mounted on desktop only).
      offAuthCb: null as null | (() => void),
      offAuthExpired: null as null | (() => void),
      offSiteWatch: null as null | (() => void),
      offCredentialWatch: null as null | (() => void),
      schedulerTimer: 0,
      offUploadAuthGuard: null as null | (() => void)
    };
  },
  computed: {
    siteLoadFailed(): boolean {
      const { site, status } = this.$store.state;
      return !site?.id && (status.getSite === Status.Error || status.getSite === Status.Success);
    },
    authPopup() {
      return this.$store.state.auth.flow === 'popup' && this.$store.state.auth.visible;
    },
    quotaState() {
      return quotaExhaustedState;
    },
    canTopUpQuota() {
      return canTopUpQuota();
    },
    currentLocale(): string {
      return getLocale(this.$i18n.locale as string);
    }
  },
  watch: {
    currentLocale: {
      immediate: true,
      handler() {
        this.loadElementPlusLocale();
      }
    },
    '$route.fullPath'() {
      closeQuotaExhausted();
    }
  },
  mounted() {
    this.offUploadAuthGuard = installUploadAuthGuard(document, ensureLoggedIn);

    // Listen for deep link callbacks from the native (Capacitor) OAuth flow.
    if (isNative()) {
      CapApp.addListener('appUrlOpen', async ({ url }) => {
        console.debug('deep link received:', url);
        // Universal Link / App Link invite (installed-app case): an
        // https://studio.acedata.cloud/i/<inviter_id> tap opens the app here
        // instead of hitting the server. Capture the inviter so the login
        // panel binds the referral. (Deferred/new-install attribution is
        // handled separately in resolveDeferredInviterId at first launch.)
        const deepLinkInviter = parseInviterFromDeepLink(url);
        if (deepLinkInviter) {
          writeInviterCookie(deepLinkInviter);
        }
        // Expected format: com.acedatacloud.nexior://auth/callback?code=XXX
        if (url.includes('auth/callback')) {
          const code = new URL(url).searchParams.get('code');
          if (code) {
            // Browser.close() stays in the native caller — desktop has no
            // Capacitor in-app browser, so it can't live in the shared util.
            try {
              await Browser.close();
            } catch (e) {
              console.debug('browser close failed (may already be closed)', e);
            }
            await exchangeSsoCode(code, { store: this.$store, router: this.$router, source: 'native' });
          }
        }
      });
    }

    // Desktop (Electron) deep link: the main process has ALREADY validated the
    // OAuth `state` nonce, so we only receive `code`. Subscribe FIRST, then
    // signal readiness so main flushes any deep link queued during cold start.
    if (isDesktop()) {
      const bridge = desktopBridge();
      this.offAuthCb =
        bridge?.onAuthCallback(({ code }) => {
          void exchangeSsoCode(code, { store: this.$store, router: this.$router, source: 'desktop' });
        }) ?? null;
      this.offAuthExpired =
        bridge?.onAuthExpired(() => {
          ElMessage.error(this.$t('common.error.loginLinkExpired').toString());
        }) ?? null;
      bridge?.signalReady();
      // Feed the signed-in site origin to main's external-open allowlist.
      this.offSiteWatch = this.$watch(
        () => this.$store.state.site?.origin as string | undefined,
        (origin) => {
          if (origin) bridge?.setSiteOrigin(origin);
        },
        { immediate: true }
      );
      // Only a non-secret credential ID survives an exchange-mode restart.
      // Do not rely on Vuex module hydration: Chat may not yet be mounted.
      const selectionKey = 'nexior:scheduler-credential';
      let initial = true;
      this.offCredentialWatch = this.$watch(
        () => [this.$store.state.chat?.credential?.token, this.$store.state.user?.id, this.$store.state.token?.access],
        ([value, user, login]) => {
          window.clearInterval(this.schedulerTimer);
          let token: string | undefined = value;
          if (initial && !token && user && login && exchangeEnabled()) {
            try {
              const saved = JSON.parse(localStorage.getItem(selectionKey) || 'null');
              if (saved?.user === user) token = restoreSchedulerReference(saved.id, user);
            } catch {
              /* Storage can be disabled. */
            }
          }
          initial = false;
          if (!user || !login) {
            try {
              localStorage.removeItem(selectionKey);
            } catch {
              /* Optional storage. */
            }
            void bridge?.scheduler?.clearCredentials();
            return;
          }
          if (!token) {
            if (exchangeEnabled()) void bridge?.scheduler?.clearCredentials();
            return;
          }
          if (!isCredentialRef(token)) {
            if (!exchangeEnabled()) void bridge?.scheduler?.setCredentials(token, currentSiteOrigin());
            return;
          }
          const selected = token;
          const active = () =>
            value === this.$store.state.chat?.credential?.token &&
            user === this.$store.state.user?.id &&
            login === this.$store.state.token?.access;
          const scheduler = bridge?.scheduler;
          if (!scheduler?.setSession) return;
          const refresh = async () => {
            try {
              const access = await schedulerSession(selected);
              if (!active() || access.user !== user) return;
              if (await scheduler.setSession?.(access.token, access.expires, currentSiteOrigin())) {
                if (active())
                  try {
                    localStorage.setItem(selectionKey, JSON.stringify({ user, id: access.credential }));
                  } catch {
                    /* In-memory only. */
                  }
              }
            } catch {
              if (active()) void scheduler.clearCredentials();
            }
          };
          void refresh();
          this.schedulerTimer = window.setInterval(refresh, 60000);
        },
        { immediate: true }
      );
    }

    const authenticated = !!this.$store.state.token.access && !!this.$store.state.user?.id;
    console.debug('App mounted, authenticated:', authenticated);
    if (!authenticated) {
      // Deferred auth on ALL surfaces (web, native, desktop). Guests may browse
      // service pages, models and pricing without logging in — login is
      // triggered lazily the moment they start a real operation (see
      // `ensureLoggedIn`, which shows the in-app popup on native/desktop and a
      // redirect on web). So we only clear any stale (logged-out) state here
      // and DON'T bounce to login. `resetAll` also drops any leftover
      // credential so a guest can never reuse a previous session's token.
      this.$store.dispatch('resetAll');
    }
  },
  beforeUnmount() {
    // Detach desktop IPC listeners + the site-origin watcher.
    this.offAuthCb?.();
    this.offAuthExpired?.();
    this.offSiteWatch?.();
    window.clearInterval(this.schedulerTimer);
    this.offCredentialWatch?.();
    this.offUploadAuthGuard?.();
  },
  methods: {
    reloadSite() {
      window.location.reload();
    },
    onQuotaVisibility(visible: boolean) {
      if (!visible) closeQuotaExhausted();
    },
    onQuotaTopUp() {
      const target = getQuotaPurchaseRoute();
      if (!target) return;
      closeQuotaExhausted();
      this.$router.push(target);
    },
    async loadElementPlusLocale() {
      const localeCode = this.currentLocale;
      console.debug(`[i18n] Loading Element Plus locale for: ${localeCode}`);

      const loader = elementPlusLocaleMap[localeCode];
      if (!loader) {
        console.warn(`[i18n] No Element Plus locale found for: ${localeCode}`);
        return;
      }

      try {
        const module = await loader();
        this.epLocale = module.default;
        console.debug(`[i18n] Loaded Element Plus locale: ${localeCode}`);
      } catch (err) {
        console.error(`[i18n] Failed to load Element Plus locale for: ${localeCode}`, err);
      }
    }
  }
});
</script>
