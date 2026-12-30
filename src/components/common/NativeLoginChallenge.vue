<template>
  <form class="native-challenge" @submit.prevent="verify">
    <h2>{{ $t('common.nativeMfa.title') }}</h2>
    <p v-if="emailMode">{{ $t('common.nativeMfa.emailHint', { destination: challenge.destination }) }}</p>
    <p v-else>{{ $t(recovery ? 'common.nativeMfa.recoveryHint' : 'common.nativeMfa.otpHint') }}</p>
    <div v-if="emailMode">
      <button type="button" :disabled="busy" @click="sendCode">{{ $t('common.nativeMfa.sendCode') }}</button>
      <p v-if="sent" role="status">{{ $t('common.nativeMfa.codeSent') }}</p>
    </div>
    <label for="native-login-code">
      {{
        $t(emailMode ? 'common.nativeMfa.emailCode' : recovery ? 'common.nativeMfa.recovery' : 'common.nativeMfa.otp')
      }}
    </label>
    <input
      id="native-login-code"
      v-model="code"
      :disabled="busy"
      :inputmode="recovery ? 'text' : 'numeric'"
      :maxlength="recovery ? 40 : 6"
      :aria-invalid="!!error"
      autocomplete="one-time-code"
      data-private
    />
    <p v-if="error" class="native-challenge__error" role="alert">{{ $t(error) }}</p>
    <button type="submit" :disabled="busy || !code.trim()">{{ $t('common.button.confirm') }}</button>
    <button v-if="!emailMode" type="button" :disabled="busy" @click="toggleRecovery">
      {{ $t(recovery ? 'common.nativeMfa.useAuthenticator' : 'common.nativeMfa.useRecovery') }}
    </button>
    <button type="button" :disabled="busy" @click="$emit('cancel')">{{ $t('common.button.cancel') }}</button>
  </form>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue';
import axios from 'axios';
import { getBaseUrlAuth } from '@/utils';
import {
  isNativeLoginChallenge,
  isNativeLoginSession,
  type NativeLoginChallenge,
  type NativeLoginSession
} from '@/utils/nativeLoginChallenge';

const props = defineProps<{ initialChallenge: NativeLoginChallenge }>();
const emit = defineEmits<{ success: [value: NativeLoginSession]; cancel: [] }>();
const challenge = ref(props.initialChallenge);
const code = ref('');
const recovery = ref(false);
const busy = ref(false);
const sent = ref(false);
const error = ref('');
let active = true;
onBeforeUnmount(() => {
  active = false;
});
const emailMode = computed(() => challenge.value.methods.includes('email_code'));
const url = (path: string) => `${getBaseUrlAuth()}/api/v1/auth/mfa/${path}/`;

function errorKey(errorValue: unknown, sending = false): string {
  if (axios.isAxiosError(errorValue) && errorValue.response?.data?.code === 'user_restricted') {
    return 'common.error.userRestricted';
  }
  const status = axios.isAxiosError(errorValue) ? errorValue.response?.status : undefined;
  if (status === 429) return 'common.nativeMfa.rateLimited';
  if (status === 403 || status === 503 || status === undefined) return 'common.nativeMfa.unavailable';
  return sending ? 'common.nativeMfa.expired' : 'common.nativeMfa.invalid';
}

async function sendCode() {
  if (busy.value) return;
  busy.value = true;
  error.value = '';
  try {
    await axios.post(url('email/send'), { challenge_token: challenge.value.challenge_token }, { timeout: 20000 });
    if (!active) return;
    sent.value = true;
  } catch (errorValue) {
    if (!active) return;
    error.value = errorKey(errorValue, true);
  } finally {
    busy.value = false;
  }
}

async function verify() {
  if (busy.value || !code.value.trim()) return;
  busy.value = true;
  error.value = '';
  try {
    const path = emailMode.value ? 'email/verify' : 'verify';
    const field = emailMode.value ? 'email_code' : recovery.value ? 'recovery_code' : 'otp';
    const { data } = await axios.post(
      url(path),
      { challenge_token: challenge.value.challenge_token, [field]: code.value.trim() },
      { timeout: 20000 }
    );
    if (!active) return;
    code.value = '';
    if (isNativeLoginChallenge(data)) {
      challenge.value = data;
      recovery.value = false;
      sent.value = false;
      busy.value = false;
    } else if (isNativeLoginSession(data)) {
      emit('success', data);
    } else {
      throw new Error('Invalid login response');
    }
  } catch (errorValue) {
    if (!active) return;
    code.value = '';
    error.value = errorKey(errorValue);
    busy.value = false;
  }
}

function toggleRecovery() {
  recovery.value = !recovery.value;
  code.value = '';
  error.value = '';
}
</script>

<style scoped>
.native-challenge {
  display: grid;
  align-content: start;
  gap: 12px;
  width: 100%;
  height: 100%;
  padding: 48px 28px 28px;
  overflow-y: auto;
  border-radius: var(--adc-radius-dialog);
  background: var(--adc-color-surface);
  color: var(--adc-color-text-regular);
}
.native-challenge h2 {
  font-size: 20px;
  font-weight: 600;
}
.native-challenge p,
.native-challenge label {
  font-size: 14px;
}
.native-challenge input {
  min-height: 40px;
  padding: 8px 12px;
  border: 1px solid var(--el-border-color);
  border-radius: 6px;
  background: var(--el-fill-color-blank);
  color: var(--el-text-color-primary);
}
.native-challenge button {
  min-height: 40px;
  padding: 8px 12px;
  border: 1px solid var(--el-border-color);
  border-radius: 6px;
}
.native-challenge button:disabled {
  opacity: 0.5;
}
.native-challenge__error {
  color: var(--el-color-danger);
}
</style>
