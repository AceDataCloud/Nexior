<template>
  <!-- Every surface (web iframe mode, native, desktop) renders the same
       floating popup: a centered card over a dimmed/blurred backdrop so the
       chat page stays visible behind it. `isInAppLogin` still drives the
       functional differences (URL params, in-app OAuth) below. -->
  <div class="auth-frame-modal" role="dialog" aria-modal="true">
    <div class="auth-frame-modal__panel">
      <button
        class="auth-frame-modal__close"
        type="button"
        :aria-label="$t('common.button.close')"
        :title="$t('common.button.close')"
        @click="closeWebLogin"
      >
        <close-icon :size="'1em' as any" aria-hidden="true" focusable="false" />
      </button>
      <div v-if="useBrowser" class="auth-frame-modal__loading">
        <p>{{ $t('common.status.loading') }}</p>
      </div>
      <native-login-challenge
        v-else-if="nativeChallenge"
        :initial-challenge="nativeChallenge"
        :fingerprint="$store.getters.fingerprint"
        :locale="String($i18n.locale)"
        @success="onNativeVerificationSuccess"
        @cancel="nativeChallenge = null"
      />
      <iframe
        v-else
        ref="iframe"
        class="auth-frame-modal__iframe"
        :src="iframeUrl"
        frameborder="0"
        referrerpolicy="origin"
      />
    </div>
  </div>
  <el-dialog v-model="showQR" width="400px" :show-close="true">
    <qr-code
      v-if="qrLink"
      :value="qrLink"
      :width="230"
      :height="230"
      class="qrcode w-[320px] h-[320px] block mx-auto mb-[20px]"
      :type="'image/jpeg'"
      :color="{ dark: '#000000ff', light: '#ffffffff' }"
    />
  </el-dialog>
</template>

<script lang="ts">
import { withAppPreferences } from '@/utils/appNavigation';
import { cancelAddingAccount } from '@/utils/auth/accountSessions';
import { authReturnPath } from '@/utils/auth/returnPath';
import {
  isNativeLoginChallenge,
  isNativeLoginSession,
  type NativeLoginChallenge as NativeChallengeData,
  type NativeLoginSession
} from '@/utils/nativeLoginChallenge';
import NativeLoginChallenge from './NativeLoginChallenge.vue';
import { CloseIcon } from '@acedatacloud/core/icons/components';
import { defineComponent } from 'vue';
import axios from 'axios';
import { ElDialog } from 'element-plus';
import { ElMessage } from 'element-plus';
import { getBaseUrlAuth, getBaseUrlStudio, withCurrentSite } from '@/utils';
import { getCookie } from 'typescript-cookie';
import QrCode from 'vue-qrcode';
import { ROUTE_SETTINGS_INDEX } from '@/router';
import { Browser } from '@capacitor/browser';
import { SignInWithApple } from '@capacitor-community/apple-sign-in';
import { isNative as isNativeSurface, isIOS, isDesktop } from '@/utils/surface';
import { desktopBridge } from '@/utils/desktop';
import { track } from '@/plugins/telemetry';
import type { PluginListenerHandle } from '@capacitor/core';

// Native Sign In with Apple is keyed by the iOS bundle identifier, NOT
// the web Services ID. The same Apple `sub` is returned for both, so
// accounts stay linked across native and web.
const APPLE_NATIVE_CLIENT_ID = 'com.acedatacloud.nexior';

type NativeAppleLoginError = 'canceled' | 'restricted' | 'failed';

export function classifyNativeAppleLoginError(error: unknown): NativeAppleLoginError {
  const detail = error instanceof Error ? error.message : String(error);
  if (/\b100[01]\b/.test(detail) || /cancel/i.test(detail)) {
    return 'canceled';
  }
  if (axios.isAxiosError(error) && error.response?.data?.code === 'user_restricted') {
    return 'restricted';
  }
  return 'failed';
}

export default defineComponent({
  name: 'AuthPanel',
  components: {
    CloseIcon,
    ElDialog,
    NativeLoginChallenge,
    QrCode
  },
  data() {
    return {
      showQR: false,
      qrLink: '',
      useBrowser: false,
      nativeChallenge: null as NativeChallengeData | null,
      messageHandler: null as ((event: MessageEvent) => Promise<void>) | null,
      browserFinishedHandle: null as PluginListenerHandle | null,
      unmounted: false
    };
  },
  computed: {
    isNative() {
      return isNativeSurface();
    },
    // Both native AND desktop use the in-app iframe login UI (never the web
    // redirect, which can't return to an app://bundle / Capacitor window).
    isInAppLogin() {
      return isNativeSurface() || isDesktop();
    },
    // Per-surface OAuth redirect scheme. Mobile keeps its existing scheme;
    // desktop uses a distinct one so the two can't collide on one machine.
    nativeRedirect() {
      return isDesktop() ? 'acedata-desktop' : 'com.acedatacloud.nexior';
    },
    authOrigin() {
      return new URL(getBaseUrlAuth()).origin;
    },
    redirect() {
      return (
        this.$store.state.auth?.redirect || window.location.pathname + window.location.search + window.location.hash
      );
    },
    authAction() {
      return this.$store.state.auth?.action || 'login';
    },
    reauthenticate() {
      return !!this.$store.state.auth?.reauthenticate;
    },
    iframeUrl() {
      if (this.authAction === 'logout') {
        return new URL('/auth/logout', getBaseUrlAuth()).toString();
      }
      // Trailing slash matters: `/auth/login` 301s to a cleartext `http://`
      // URL that iOS ATS blocks, leaving this iframe blank (white screen).
      const url = new URL('/auth/login/', getBaseUrlAuth());
      if (this.reauthenticate) url.searchParams.set('reauthenticate', '1');
      if (this.inviterId) {
        url.searchParams.set('inviter_id', this.inviterId);
      }
      if (this.isInAppLogin) {
        url.searchParams.set('native_redirect', this.nativeRedirect);
      } else {
        url.searchParams.set('embed_origin', window.location.origin);
        url.searchParams.set(
          'redirect',
          `${getBaseUrlStudio()}/auth/callback?${new URLSearchParams({
            redirect: authReturnPath(this.redirect, this.reauthenticate)
          }).toString()}`
        );
      }
      // Pass `site` so the embedded AuthFrontend login form renders the
      // calling subsite's white-label logo (no-op on the main official host).
      return withAppPreferences(withCurrentSite(url.toString()));
    },
    inviterId() {
      // if forceInviterId is set, then use forceInviterId
      if (this.$store?.state?.site?.distribution?.force_inviter_id) {
        return this.$store?.state?.site?.distribution?.force_inviter_id;
      }
      // Otherwise, use the inviter_id in the url, then use the inviter_id in the cookie, and finally use the default inviter_id
      const result =
        this.$route.query.inviter_id?.toString() ||
        getCookie('INVITER_ID') ||
        this.$store?.state?.site?.distribution?.default_inviter_id;
      return result;
    },
    authenticated() {
      return !!this.$store.state.token.access;
    }
  },
  async mounted() {
    if (this.isNative) {
      // Capacitor-only: if the user closes the in-app browser manually, fall
      // back to the iframe login UI. Desktop OAuth opens the SYSTEM browser
      // (no browserFinished event), so this listener must stay isNative-only —
      // never isInAppLogin — or desktop would get stuck on the loading screen.
      const handle = await Browser.addListener('browserFinished', () => {
        console.debug('browser closed by user');
        this.useBrowser = false;
      });
      if (this.unmounted) {
        await handle.remove();
        return;
      } else {
        this.browserFinishedHandle = handle;
      }
    }
    // On native platforms, keep the iframe for regular login (email/password).
    // When the user clicks Google/GitHub, the iframe (AuthFrontend) sends a
    // postMessage asking us to open the OAuth flow in the in-app browser.
    this.messageHandler = async (event: MessageEvent) => {
      const iframe = this.$refs.iframe as HTMLIFrameElement | undefined;
      if (event.origin !== this.authOrigin || event.source !== iframe?.contentWindow) {
        return;
      }
      console.debug('received auth frame message', typeof event.data?.name === 'string' ? event.data.name : 'unknown');
      if (event.data.name === 'nativeOAuth' && this.isInAppLogin) {
        const provider = event.data.data?.provider;
        // On iOS, Apple Sign In must use the native ASAuthorization sheet —
        // SFSafariViewController lacks the system bridge that Apple's JS SDK
        // needs, so it falls back to a webpage that asks for the iCloud
        // password instead of using Face ID.
        // Fresh authentication stays in AuthFrontend so its MFA challenge UI
        // completes before any token/code is returned to the app.
        if (provider === 'apple' && isIOS() && !this.reauthenticate) {
          track('apple_login_submit', { action: 'native_ios' });
          try {
            const { response } = await SignInWithApple.authorize({
              clientId: APPLE_NATIVE_CLIENT_ID,
              redirectURI: '',
              scopes: 'email name'
            });
            if (this.unmounted) return;
            if (!response?.identityToken) {
              throw new Error('apple identity_token missing');
            }
            // POST the identity_token directly to AuthBackend. Same endpoint
            // as the web Apple JS flow — apple_get_user_data verifies the JWT
            // against Apple's JWKS, no client_secret needed. Raw axios here
            // bypasses the platform httpClient, so set an explicit timeout —
            // otherwise a stalled connection hangs the sheet with no error.
            const loginResp = await axios.post(
              `${getBaseUrlAuth()}/api/v1/auth/login/`,
              {
                platform: 'apple',
                identity_token: response.identityToken,
                site: this.$store.state?.site?.origin,
                inviter_id: this.inviterId,
                user: {
                  name: {
                    firstName: response.givenName ?? '',
                    lastName: response.familyName ?? ''
                  }
                }
              },
              {
                timeout: 20000,
                headers: { 'X-Fingerprint': this.$store.getters?.fingerprint, 'Accept-Language': this.$i18n?.locale }
              }
            );
            if (this.unmounted) return;
            const data = loginResp.data;
            if (isNativeLoginChallenge(data)) {
              this.nativeChallenge = data;
              return;
            }
            if (!isNativeLoginSession(data)) throw new Error('Invalid login response');
            await this.finishNativeLogin(data);
          } catch (error: unknown) {
            // ASAuthorizationError code 1001 = the user dismissed the sheet.
            // That's an expected outcome, so stay silent and keep the iframe
            // login UI available for another method. Any OTHER failure
            // (network down, token rejected by AuthBackend, missing "Sign in
            // with Apple" capability) used to be swallowed too, leaving the
            // button looking dead — surface those to the user instead.
            const errorType = classifyNativeAppleLoginError(error);
            if (errorType === 'canceled') {
              track('apple_login_canceled', { action: 'native_ios' });
              console.debug('native apple sign in canceled by user');
            } else {
              track('apple_login_failed', { action: 'native_ios', error_type: errorType });
              console.warn('native apple sign in failed', errorType);
              const messageKey =
                errorType === 'restricted' ? 'common.error.userRestricted' : 'common.error.appleSignInFailed';
              ElMessage.error(this.$t(messageKey).toString());
            }
          }
          return;
        }
        // AuthFrontend in iframe can't do OAuth popups/redirects (X-Frame-Options).
        // Open the auth page with the provider pre-selected, using the
        // per-surface redirect scheme.
        if (typeof provider !== 'string') return;
        const loginUrl = new URL('/auth/login/', getBaseUrlAuth());
        if (this.inviterId) loginUrl.searchParams.set('inviter_id', this.inviterId);
        loginUrl.searchParams.set('native_redirect', this.nativeRedirect);
        loginUrl.searchParams.set('provider', provider);
        if (this.reauthenticate) loginUrl.searchParams.set('reauthenticate', '1');
        const authUrl = withAppPreferences(withCurrentSite(loginUrl.toString()));
        if (isDesktop()) {
          // Desktop has no Capacitor in-app browser. Hand off to the Electron
          // main process, which appends + stores a `state` nonce and opens the
          // SYSTEM browser. The result returns via the custom-scheme deep link
          // → window.desktop.onAuthCallback → exchangeSsoCode (in App.vue).
          // Do NOT set useBrowser here — there's no browserFinished to clear it.
          await desktopBridge()?.openOAuth(authUrl);
        } else {
          this.useBrowser = true;
          Browser.open({ url: authUrl });
        }
        return;
      }
      if (event.data.name === 'login') {
        const data = event.data.data;
        const token = {
          access: data.access_token,
          refresh: data.refresh_token,
          expiration: data.expires_in
        };
        try {
          if (await this.$store.dispatch('setToken', token)) return;
        } catch {
          ElMessage.error(this.$t('common.account.switchFailed').toString());
          return;
        }
        await this.$store.dispatch('getUser');
        // if the site is not initialized, initialize it
        let openedSettings = false;
        if (!this.$store.state.site?.origin) {
          await this.$store.dispatch('initializeSite');
          // navigate to settings page (the dialog auto-opens) for
          // white-label site owners, but skip on native/desktop where users
          // are always on the official site
          if (!isNativeSurface() && !isDesktop()) {
            openedSettings = true;
          }
        }
        if (isNativeSurface() || isDesktop()) {
          // On native AND desktop, hide the auth panel and navigate home
          // instead of reloading — window.location.reload() in Capacitor
          // WKWebView can fail to re-trigger the auth check, and on desktop it
          // would reload the app://bundle (the navigation we avoid everywhere).
          const target = this.reauthenticate ? authReturnPath(this.redirect, true) : '/';
          this.$store.commit('setAuth', { visible: false, reauthenticate: false });
          await this.$router.push(target);
        } else {
          const target =
            openedSettings && !this.reauthenticate
              ? this.$router.resolve({ name: ROUTE_SETTINGS_INDEX }).href
              : this.redirect || '/';
          const targetUrl = new URL(authReturnPath(target, this.reauthenticate), window.location.origin).toString();
          this.$store.commit('setAuth', { visible: false, reauthenticate: false });
          if (targetUrl === window.location.href) {
            window.location.reload();
          } else {
            window.location.href = targetUrl;
          }
        }
      }
      if (event.data.name === 'logout') {
        this.$store.commit('setAuth', { action: 'login', visible: true });
      }
      if (event.data.name === 'wechatMobileRedirect') {
        // WeChat's mobile authorize URL is an empty shell that only works when
        // the WeChat client sees the TOP window navigate to it — inside the
        // login iframe it renders blank. So the iframe hands us the URL and we
        // navigate ourselves. Returns via ?code= on the redirect we passed in.
        const url = event.data.data?.url;
        if (typeof url === 'string' && url.startsWith('https://open.weixin.qq.com/')) {
          window.location.href = url;
        } else {
          console.warn('ignored wechatMobileRedirect with unexpected url', url);
        }
      }
      if (event.data.name === 'show_qr') {
        const data = event.data.data;
        this.qrLink = data.qrLink;
        this.showQR = true;
      }
    };
    window.addEventListener('message', this.messageHandler);
  },
  async beforeUnmount() {
    this.unmounted = true;
    if (this.messageHandler) {
      window.removeEventListener('message', this.messageHandler);
      this.messageHandler = null;
    }
    if (this.browserFinishedHandle) {
      await this.browserFinishedHandle.remove();
      this.browserFinishedHandle = null;
    }
  },
  methods: {
    async finishNativeLogin(data: NativeLoginSession) {
      const token = { access: data.access_token, refresh: data.refresh_token };
      if (await this.$store.dispatch('setToken', token)) return;
      await this.$store.dispatch('getUser');
      if (!this.$store.state.site?.origin) {
        await this.$store.dispatch('initializeSite');
      }
      track('apple_login_success', { action: 'native_ios' });
      this.$store.commit('setAuth', { visible: false, reauthenticate: false });
      await this.$router.push('/');
    },
    async onNativeVerificationSuccess(data: NativeLoginSession) {
      try {
        await this.finishNativeLogin(data);
      } catch {
        this.nativeChallenge = null;
        ElMessage.error(this.$t('common.error.appleSignInFailed').toString());
      }
    },
    closeWebLogin() {
      cancelAddingAccount();
      this.$store.commit('setAuth', { visible: false, reauthenticate: false });
    }
  }
});
</script>

<style lang="scss" scoped>
.auth-frame-modal {
  position: fixed;
  inset: 0;
  z-index: 9999;
  display: grid;
  place-items: center;
  // Keep the card clear of the notch / home indicator on native devices.
  padding: max(12px, env(safe-area-inset-top)) 12px max(12px, env(safe-area-inset-bottom));
  background: rgba(15, 23, 42, 0.62);
  backdrop-filter: blur(8px);

  &__panel {
    position: relative;
    width: min(400px, calc(100vw - 24px));
    height: min(720px, 100%);
  }

  &__iframe {
    width: 100%;
    height: 100%;
    border: 0;
    border-radius: var(--adc-radius-dialog);
    background: transparent;
    box-shadow: var(--adc-shadow-lg);
  }

  &__loading {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    height: 100%;
    border-radius: var(--adc-radius-dialog);
    background: var(--adc-color-surface);
    color: var(--adc-color-text-regular);
    font-size: 16px;
  }

  &__close {
    position: absolute;
    top: 10px;
    right: 10px;
    z-index: 1;
    width: var(--adc-icon-target-size);
    height: var(--adc-icon-target-size);
    border: 0;
    border-radius: var(--adc-radius-round);
    background: rgba(15, 23, 42, 0.68);
    color: #fff;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;

    svg {
      width: 20px;
      height: 20px;
    }
  }
}

@media (pointer: coarse) {
  .auth-frame-modal__close {
    width: 44px;
    height: 44px;
  }
}
</style>
