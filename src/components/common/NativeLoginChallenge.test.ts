// @vitest-environment jsdom
import { flushPromises, mount } from '@vue/test-utils';
import axios from 'axios';
import { afterEach, describe, expect, it, vi } from 'vitest';
import NativeLoginChallenge from './NativeLoginChallenge.vue';
import type { NativeLoginChallenge as ChallengeData } from '@/utils/nativeLoginChallenge';

vi.mock('@/utils', () => ({ getBaseUrlAuth: () => 'https://auth.example.com' }));

const emailChallenge = {
  status: 'mfa_required' as const,
  challenge_token: 'email-challenge',
  methods: ['email_code' as const],
  destination: 'o***@example.com',
  expires_in: 300
};
const session = {
  status: 'authenticated',
  access_token: 'access',
  refresh_token: 'refresh',
  code: 'sso-code',
  user_id: 'user-id'
};
const mountForm = (initialChallenge: ChallengeData = emailChallenge) =>
  mount(NativeLoginChallenge, {
    props: { initialChallenge, fingerprint: 'device-fixture', locale: 'zh-CN' },
    global: { mocks: { $t: (key: string) => key } }
  });

describe('native login verification', () => {
  afterEach(() => vi.restoreAllMocks());

  it('requests and verifies the email code before emitting a session', async () => {
    const post = vi
      .spyOn(axios, 'post')
      .mockResolvedValueOnce({ data: { sent: true } })
      .mockResolvedValueOnce({
        data: session
      });
    const wrapper = mountForm();
    await flushPromises();
    expect(wrapper.get('button[type=button]').attributes('disabled')).toBeDefined();
    expect(post.mock.calls[0][0]).toBe('https://auth.example.com/api/v1/auth/mfa/email/send/');
    expect(post.mock.calls[0][1]).toEqual({ challenge_token: 'email-challenge' });
    expect(post.mock.calls[0][2]?.headers?.['X-Fingerprint']).toBe('device-fixture');
    expect(wrapper.emitted('success')).toBeUndefined();
    await wrapper.find('#native-login-code').setValue('123456');
    await wrapper.find('form').trigger('submit');
    await flushPromises();
    expect(post.mock.calls[1][0]).toBe('https://auth.example.com/api/v1/auth/mfa/email/verify/');
    expect(post.mock.calls[1][1]).toEqual({ challenge_token: 'email-challenge', email_code: '123456' });
    expect(wrapper.emitted('success')?.[0]).toEqual([session]);
  });

  it('keeps an authenticator response that requires email verification incomplete', async () => {
    const post = vi
      .spyOn(axios, 'post')
      .mockResolvedValueOnce({ data: emailChallenge })
      .mockResolvedValueOnce({ data: { sent: true } })
      .mockResolvedValueOnce({ data: session });
    const wrapper = mountForm({
      status: 'mfa_required',
      challenge_token: 'totp-challenge',
      methods: ['totp', 'recovery_code'],
      expires_in: 300
    });
    await flushPromises();
    await wrapper.find('#native-login-code').setValue('123456');
    await wrapper.find('form').trigger('submit');
    await flushPromises();
    expect(post.mock.calls[0][0]).toBe('https://auth.example.com/api/v1/auth/mfa/verify/');
    expect(post.mock.calls[0][1]).toEqual({ challenge_token: 'totp-challenge', otp: '123456' });
    expect(wrapper.emitted('success')).toBeUndefined();
    await flushPromises();
    expect(wrapper.get('button[type=button]').attributes('disabled')).toBeDefined();
    await wrapper.find('#native-login-code').setValue('654321');
    await wrapper.find('form').trigger('submit');
    await flushPromises();
    expect(post.mock.calls[2][1]).toEqual({ challenge_token: 'email-challenge', email_code: '654321' });
    expect(wrapper.emitted('success')?.[0]).toEqual([session]);
  });

  it('does not emit a session for an invalid verification response', async () => {
    vi.spyOn(axios, 'post').mockResolvedValue({ data: { status: 'authenticated' } });
    const wrapper = mountForm();
    await flushPromises();
    await wrapper.find('#native-login-code').setValue('123456');
    await wrapper.find('form').trigger('submit');
    await flushPromises();
    expect(wrapper.emitted('success')).toBeUndefined();
    expect(wrapper.find('[role=alert]').text()).toBe('common.nativeMfa.unavailable');
  });

  it('shows verification as unavailable when the backend denies it with 403', async () => {
    vi.spyOn(axios, 'post').mockRejectedValue(
      new axios.AxiosError('denied', 'ERR_BAD_REQUEST', undefined, undefined, {
        data: { code: 'login_verification_unavailable' },
        status: 403,
        statusText: 'Forbidden',
        headers: {},
        config: { headers: {} as never }
      })
    );
    const wrapper = mountForm();
    await flushPromises();
    await wrapper.find('#native-login-code').setValue('123456');
    await wrapper.find('form').trigger('submit');
    await flushPromises();
    expect(wrapper.emitted('success')).toBeUndefined();
    expect(wrapper.find('[role=alert]').text()).toBe('common.nativeMfa.unavailable');
  });

  it('sends a recovery code to the authenticator endpoint', async () => {
    const post = vi.spyOn(axios, 'post').mockResolvedValue({ data: session });
    const wrapper = mountForm({
      status: 'mfa_required',
      challenge_token: 'totp-challenge',
      methods: ['totp', 'recovery_code'],
      expires_in: 300
    });
    await wrapper.find('button[type=button]').trigger('click');
    await wrapper.find('#native-login-code').setValue('recovery-code');
    await wrapper.find('form').trigger('submit');
    await flushPromises();
    expect(post.mock.calls[0][1]).toEqual({ challenge_token: 'totp-challenge', recovery_code: 'recovery-code' });
    expect(wrapper.emitted('success')?.[0]).toEqual([session]);
  });

  it('does not complete login after the form is closed during verification', async () => {
    let resolveRequest!: (value: { data: typeof session }) => void;
    vi.spyOn(axios, 'post')
      .mockResolvedValueOnce({ data: { sent: true } })
      .mockReturnValue(new Promise((resolve) => (resolveRequest = resolve)));
    const wrapper = mountForm();
    await flushPromises();
    await wrapper.find('#native-login-code').setValue('123456');
    await wrapper.find('form').trigger('submit');
    wrapper.unmount();
    resolveRequest({ data: session });
    await flushPromises();
    expect(wrapper.emitted('success')).toBeUndefined();
  });
});
