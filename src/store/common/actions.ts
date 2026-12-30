import { desktopBridge } from '@/utils/desktop';
import { resetExecutionGrants, studioExchange } from '@/utils/executionGrant';
import axios from 'axios';
import {
  activateAccount,
  beginAddingAccount,
  cancelAddingAccount,
  hasLoginSession,
  isAddingAccount
} from '@/utils/auth/accountSessions';
import { getBaseUrlPlatform } from '@/utils/baseUrl';
import { ActionContext } from 'vuex';
import { createFingerprintResolver } from '@acedatacloud/core/fingerprint';
import { IRootState } from './models';
import {
  authOperator,
  userOperator,
  ssoOperator,
  siteOperator,
  configOperator,
  exchangeOperator,
  applicationOperator,
  credentialOperator
} from '@/operators';
import { IApplication, IApplicationScope, IApplicationType, ICredential, ISite, IToken, IUser, Status } from '@/models';
import { getSiteOrigin } from '@/utils/site';
import { getBaseUrlAuth, getBaseUrlStudio, getInviterId, loginRedirect } from '@/utils';
import { isIframeLoginEnabled } from '@/utils/loginMethod';
import { isNative, isDesktop } from '@/utils/surface';
import { authReturnPath } from '@/utils/auth/returnPath';

export const resetAll = async ({ commit, dispatch }: ActionContext<IRootState, IRootState>) => {
  commit('resetToken');
  commit('resetUser');
  commit('setApplications', undefined);

  const { getRegisteredLazyModules } = await import('@/store/lazy');
  for (const name of getRegisteredLazyModules()) {
    await dispatch(`${name}/resetAll`);
  }
};

export const resetUser = ({ commit }: ActionContext<IRootState, IRootState>) => {
  commit('resetUser');
};

export const resetSite = ({ commit }: ActionContext<IRootState, IRootState>) => {
  commit('resetSite');
};

export const resetToken = ({ commit }: ActionContext<IRootState, IRootState>) => {
  commit('resetToken');
};

export const setToken = async ({ state, commit, dispatch }: ActionContext<IRootState, IRootState>, payload: IToken) => {
  if (isAddingAccount() || (state.token?.access && state.token.access !== payload.access)) {
    const user = await validateAccountToken(payload);
    if (!isAddingAccount() && user.id === state.user?.id) {
      commit('setToken', payload);
      commit('setUser', user);
      commit('rememberCurrentAccount');
      return;
    }
    commit('rememberCurrentAccount');
    activateAccount(state, { user, token: payload });
    return true;
  }
  commit('setToken', payload);
  await dispatch('fetchConfig');
};

export const setUser = ({ commit }: ActionContext<IRootState, IRootState>, payload: IUser) => {
  commit('setUser', payload);
};

export const setCurrency = ({ commit }: ActionContext<IRootState, IRootState>, payload: string) => {
  commit('setCurrency', payload);
};

export const setExchange = ({ commit }: ActionContext<IRootState, IRootState>, payload: any) => {
  commit('setExchange', payload);
};

export const setFingerprint = ({ commit }: ActionContext<IRootState, IRootState>, payload: any) => {
  commit('setFingerprint', payload);
};

export const getUser = async ({ state, commit }: ActionContext<IRootState, IRootState>): Promise<IUser | undefined> => {
  console.debug('start to get user');
  const access = state.token.access;
  try {
    commit('resetUser');
    const { data: user } = await userOperator.getMe();
    if (state.token.access !== access) return undefined;
    commit('setUser', user);
    commit('rememberCurrentAccount');
    console.debug('get user success', user);
    return user;
  } catch (error) {
    console.error('get user failed', error);
    return undefined;
  }
};

// `@fingerprintjs/fingerprintjs` is ~30 KB minified and only needed once,
// typically well after first paint. Load it lazily (inside the injected loader)
// so it stays out of the entry chunk and off the critical path.
const resolveFingerprint = createFingerprintResolver({
  load: () => import('@fingerprintjs/fingerprintjs').then((m) => m.default.load())
});

export const getFingerprint = async ({ commit }: ActionContext<IRootState, IRootState>) => {
  const visitorId = await resolveFingerprint();
  commit('setFingerprint', visitorId);
  return visitorId;
};

export const getToken = async ({ commit, dispatch }: ActionContext<IRootState, IRootState>, code: string) => {
  try {
    if (!isAddingAccount()) commit('resetToken');
    const { data } = await ssoOperator.token({
      code
    });
    const token = {
      access: data.access_token,
      refresh: data.refresh_token,
      expiration: data.expires_in
    };
    if (isAddingAccount()) {
      await dispatch('setToken', token);
      return;
    }
    commit('setToken', token);
    await dispatch('fetchConfig');
    return token;
  } catch (error) {
    console.error('get token failed', error);
  }
};

export const getExchangeRate = async (
  { state, commit }: ActionContext<IRootState, IRootState>,
  payload: { source: string; target: string }
) => {
  if (payload.source === payload.target) {
    return;
  }
  const key = `${payload.source}-${payload.target}`;
  console.debug('start to get exchange rate', key);
  try {
    const { data } = await exchangeOperator.rate(payload);
    console.debug('get exchange rate success', data);
    commit('setExchange', {
      [key]: data.rate
    });
    return state.exchange![key];
  } catch (e) {
    console.error('get exchange rate failed');
  }
};

export const initializeSite = async ({ state, commit }: ActionContext<IRootState, IRootState>) => {
  console.debug('start to initialize site');
  state.status.getSite = Status.Request;
  const origin = getSiteOrigin(state?.site);
  try {
    const { data } = await siteOperator.initialize({ origin });
    commit('setSite', data);
    state.status.getSite = Status.Success;
    console.debug('initialize site success', data);
  } catch (error) {
    state.status.getSite = Status.Error;
    console.error('initialize site failed', error);
    // No `dispatch('login')` here: with `state.site` still empty,
    // `isIframeLoginEnabled()` reads undefined and silently falls back to the
    // full-page redirect — so an iframe-login site would bounce users to
    // auth.acedata.cloud purely because this bootstrap call failed.
  }
};

export const getSite = async ({ state, commit }: ActionContext<IRootState, IRootState>): Promise<ISite | undefined> => {
  console.debug('start to get site');
  state.status.getSite = Status.Request;
  try {
    const origin = getSiteOrigin(state?.site);
    const { data } = await siteOperator.getAll({ origin });
    if (!Array.isArray(data?.items)) throw new Error('Invalid site response');
    const site = data.items[0];
    commit('setSite', site);
    state.status.getSite = Status.Success;
    console.debug('get site success', site);
    return site;
  } catch (error) {
    state.status.getSite = Status.Error;
    console.error('get site failed', error);
    return undefined;
  }
};

export const fetchConfig = async ({ commit, state }: ActionContext<IRootState, IRootState>) => {
  console.debug('start to fetch config');
  try {
    const access = state.token?.access;
    const { data } = await configOperator.get(!!access);
    if (state.token?.access !== access) return;
    commit('setConfig', data);
    return data;
  } catch (error) {
    console.error('fetch config failed', error);
    commit('setConfig', undefined);
    return undefined;
  }
};

export const setApplications = async ({ commit }: any, payload: IApplication[]): Promise<void> => {
  commit('setApplications', payload);
};

export const getApplications = async ({
  commit,
  state
}: ActionContext<IRootState, IRootState>): Promise<IApplication[] | undefined> => {
  state.status.getApplications = Status.Request;
  try {
    const { data: applications } = await applicationOperator.getAll({
      limit: 100,
      offset: 0,
      user_id: 'me',
      ordering: '-created_at',
      type: IApplicationType.USAGE,
      // Cross-service picker: only apps usable on every service page.
      // GLOBAL-scope apps fit that bill; service-specific INDIVIDUAL apps
      // (owned or granted) come from each page's own per-service module,
      // so they MUST NOT leak in here.
      scope: IApplicationScope.GLOBAL,
      // Apps I own + GLOBAL apps another user granted me access to.
      affiliation: ['owner', 'granted']
    });
    state.status.getApplications = Status.Success;
    commit('setApplications', applications.items);
    return applications.items;
  } catch (error) {
    console.error('get applications failed for global', error);
    state.status.getApplications = Status.Error;
    commit('setApplications', undefined);
  }
};

export const createCredential = async ({ commit, state }: any): Promise<ICredential | undefined> => {
  const application = state.application;
  if (!application) {
    console.error('Application not found');
    return undefined;
  }
  const { data: credential } = await credentialOperator.create({
    application_id: application?.id,
    host: window.location.origin
  });
  commit('setCredential', credential);
  return credential;
};

// Validate the selected token independently: a stale saved login must not log out
// the active account through the shared client's onUnauthorized interceptor.
async function validateAccountToken(token: IToken): Promise<IUser> {
  const { data } = await axios.get<IUser>(`${getBaseUrlPlatform()}/api/v1/users/me`, {
    headers: { Authorization: `Bearer ${token.access}` },
    timeout: 20000
  });
  if (!data?.id) throw new Error('Invalid account response');
  return data;
}

export const addAccount = async ({ commit, dispatch }: ActionContext<IRootState, IRootState>) => {
  commit('rememberCurrentAccount');
  beginAddingAccount();
  await dispatch('login', { redirect: '/', addAccount: true });
};

async function renewSavedAccountToken(refresh: string): Promise<IToken | undefined> {
  try {
    const { data } = await authOperator.refreshToken({ refresh_token: refresh });
    if (!data?.access_token) throw new Error('Invalid refresh response');
    return { access: data.access_token, refresh: data.refresh_token || refresh };
  } catch (error) {
    if (axios.isAxiosError(error)) {
      const { status, data } = error.response || {};
      if (
        status === 401 ||
        (status === 403 && data?.code === 'user_restricted') ||
        (status === 403 && data?.code === 'permission_denied' && data.detail === 'user is inactive') ||
        (status === 404 && data?.code === 'not_found')
      ) {
        return undefined;
      }
    }
    throw error;
  }
}

export const switchAccount = async ({ state, commit }: ActionContext<IRootState, IRootState>, id: string) => {
  if (id === state.user?.id) return;
  const account = state.accounts.find((item) => item.user.id === id);
  if (!account) return;
  let token = account.token;
  const activeAccess = state.token.access;
  const checkSelection = () => {
    const saved = state.accounts.find((item) => item.user.id === id);
    if (
      !saved ||
      saved.token.access !== token.access ||
      saved.token.refresh !== token.refresh ||
      state.token.access !== activeAccess
    ) {
      throw new Error('Saved login changed during switch');
    }
  };
  let user: IUser;
  try {
    user = await validateAccountToken(token);
  } catch (error) {
    if (!axios.isAxiosError(error) || error.response?.status !== 401) throw error;
    checkSelection();
    const renewed = token.refresh ? await renewSavedAccountToken(token.refresh) : undefined;
    checkSelection();
    // Rotation may invalidate the old refresh token even if the next profile request fails.
    commit('updateSavedAccountToken', { id, token: renewed });
    if (!renewed) return 'expired';
    token = renewed;
    user = await validateAccountToken(renewed);
  }
  checkSelection();
  if (user.id !== id) throw new Error('Account identity mismatch');
  commit('rememberCurrentAccount');
  activateAccount(state, { user, token });
};

export const login = async (
  { commit }: ActionContext<IRootState, IRootState>,
  payload: { redirect?: string; addAccount?: boolean; reauthenticate?: boolean } = {}
) => {
  const redirect = authReturnPath(
    payload.redirect || window.location.pathname + window.location.search + window.location.hash,
    payload.reauthenticate
  );
  if (isNative() || isDesktop() || isIframeLoginEnabled()) {
    // In-app popup (iframe) login. NEVER window.location.href on desktop — an
    // app://bundle window navigated to the external auth host cannot return.
    commit('setAuth', {
      flow: 'popup',
      visible: true,
      redirect,
      reauthenticate: !!payload.reauthenticate,
      action: payload.addAccount ? 'logout' : 'login'
    });
    console.debug('login popup');
  } else {
    commit('setAuth', {
      flow: 'redirect',
      visible: true,
      redirect,
      reauthenticate: !!payload.reauthenticate,
      action: 'login'
    });
    console.debug('login redirect');
    // Preserve the original query string (e.g. ?inviter_id, ?utm_source) so
    // it survives the auth round-trip and is still present when the user
    // lands back on Nexior. inviter_id is also forwarded as a top-level
    // query param by loginRedirect itself.
    loginRedirect({ redirect, addAccount: payload.addAccount, reauthenticate: payload.reauthenticate });
  }
};

export const logout = async ({ dispatch, commit, state }: ActionContext<IRootState, IRootState>) => {
  cancelAddingAccount();
  resetExecutionGrants();
  const access = state.token?.access;
  const endSession = access && hasLoginSession(access);
  if (access && (endSession || studioExchange())) {
    await desktopBridge()
      ?.scheduler?.clearCredentials()
      .catch(() => undefined);
  }
  if (endSession) {
    await fetch(getBaseUrlAuth() + '/api/v1/auth/session/end/', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + access },
      credentials: 'omit',
      redirect: 'error',
      signal: AbortSignal.timeout(5000)
    }).catch(() => undefined);
  }
  commit('forgetCurrentAccount');
  await dispatch('resetAll');
  if (isNative() || isDesktop() || isIframeLoginEnabled()) {
    // On native AND desktop, show the in-app login popup instead of navigating
    // to an external auth URL (which on native opens Chrome → localhost, and on
    // desktop navigates the app://bundle window somewhere it can't return from).
    commit('setAuth', {
      flow: 'popup',
      visible: true,
      reauthenticate: false,
      redirect: window.location.pathname + window.location.search + window.location.hash,
      action: isNative() || isDesktop() ? 'login' : 'logout'
    });
  } else {
    // Build the post-logout login URL via URLSearchParams so the inviter_id
    // (and any other query params on the current page) survive as top-level
    // query keys after AuthFrontend parses the URL — otherwise they end up
    // nested inside the `redirect` value (because raw `?redirect=${url}`
    // concatenation does no encoding) and AuthFrontend's
    // `URLSearchParams.get('inviter_id')` returns null, breaking referral
    // binding for OAuth signups (especially WeChat) on custom-domain sites.
    const baseUrlAuth = getBaseUrlAuth();
    const baseUrlStudio = getBaseUrlStudio();
    const site = window.location.origin;
    const inviterId = getInviterId();
    const callbackUrl = `${baseUrlStudio}/auth/callback?${new URLSearchParams({
      redirect: window.location.pathname + window.location.search + window.location.hash
    }).toString()}`;
    const loginQuery: Record<string, string> = {
      site,
      ...(inviterId ? { inviter_id: inviterId } : {}),
      redirect: callbackUrl
    };
    const loginUrl = `${baseUrlAuth}/auth/login/?${new URLSearchParams(loginQuery).toString()}`;
    const redirectUrl = `${baseUrlAuth}/auth/logout?${new URLSearchParams({ redirect: loginUrl }).toString()}`;
    window.location.href = redirectUrl;
  }
};

export default {
  addAccount,
  switchAccount,
  login,
  logout,
  resetToken,
  resetAll,
  resetUser,
  resetSite,
  setToken,
  setFingerprint,
  setCurrency,
  setUser,
  getFingerprint,
  getExchangeRate,
  getToken,
  getUser,
  initializeSite,
  getSite,
  fetchConfig,
  setExchange,
  setApplications,
  getApplications,
  createCredential
};
