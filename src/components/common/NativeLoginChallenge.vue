<template>
  <el-form class="native-challenge" @submit.prevent="verify">
    <h2 class="text-center mb-5">{{ $t('common.nativeMfa.title') }}</h2>
    <p class="mb-4">
      {{
        emailMode
          ? $t('common.nativeMfa.environmentHint', { destination: challenge.destination })
          : $t(recovery ? 'common.nativeMfa.recoveryHint' : 'common.nativeMfa.otpHint')
      }}
    </p>
    <el-form-item>
      <div class="flex gap-2 w-full">
        <el-input
          id="native-login-code"
          v-model="code"
          :disabled="busy"
          :inputmode="recovery ? 'text' : 'numeric'"
          :maxlength="recovery ? 40 : 6"
          :aria-invalid="!!error"
          :aria-label="$t(codeLabel)"
          :placeholder="$t(codeLabel)"
          autocomplete="one-time-code"
          data-private
        />
        <el-button v-if="emailMode" native-type="button" :disabled="busy || countdown > 0" @click="sendCode">
          {{ countdown ? countdown + 's' : $t('common.nativeMfa.sendCode') }}
        </el-button>
      </div>
    </el-form-item>
    <p v-if="error" class="text-[var(--el-color-danger)] mb-4" role="alert">{{ $t(error) }}</p>
    <el-form-item>
      <el-button type="primary" class="w-full" native-type="submit" :disabled="busy || !code.trim()">{{
        $t('common.button.confirm')
      }}</el-button>
    </el-form-item>
    <el-button v-if="!emailMode" link type="primary" :disabled="busy" @click="toggleRecovery">
      {{ $t(recovery ? 'common.nativeMfa.useAuthenticator' : 'common.nativeMfa.useRecovery') }}
    </el-button>
    <el-button link native-type="button" :disabled="busy" @click="$emit('cancel')">{{
      $t('common.button.cancel')
    }}</el-button>
  </el-form>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { ElButton, ElForm, ElFormItem, ElInput } from 'element-plus';
import axios from 'axios';
import { getBaseUrlAuth } from '@/utils';
import {
  isNativeLoginChallenge,
  isNativeLoginSession,
  type NativeLoginChallenge,
  type NativeLoginSession
} from '@/utils/nativeLoginChallenge';

const props = defineProps<{ initialChallenge: NativeLoginChallenge; fingerprint?: string; locale?: string }>();
const emit = defineEmits<{ success: [value: NativeLoginSession]; cancel: [] }>();
const challenge = ref(props.initialChallenge);
const code = ref('');
const recovery = ref(false);
const busy = ref(false);
const countdown = ref(0);
let timer: ReturnType<typeof setInterval> | undefined;
const config = { timeout: 20000, headers: { 'X-Fingerprint': props.fingerprint, 'Accept-Language': props.locale } };
const error = ref('');
let active = true;
onBeforeUnmount(() => {
  active = false;
  clearInterval(timer);
});
const emailMode = computed(() => challenge.value.methods.includes('email_code'));
const codeLabel = computed(() =>
  emailMode.value ? 'common.nativeMfa.emailCode' : recovery.value ? 'common.nativeMfa.recovery' : 'common.nativeMfa.otp'
);
onMounted(() => {
  if (emailMode.value) void sendCode();
});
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
  if (busy.value || countdown.value || !emailMode.value) return;
  busy.value = true;
  error.value = '';
  try {
    await axios.post(url('email/send'), { challenge_token: challenge.value.challenge_token }, config);
    if (!active) return;
    countdown.value = 60;
    timer = setInterval(() => {
      if (--countdown.value <= 0) clearInterval(timer);
    }, 1000);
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
      config
    );
    if (!active) return;
    code.value = '';
    if (isNativeLoginChallenge(data)) {
      challenge.value = data;
      recovery.value = false;
      busy.value = false;
      if (emailMode.value) await sendCode();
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
  width: 100%;
  height: 100%;
  padding: 48px 28px 28px;
  overflow-y: auto;
  border-radius: var(--adc-radius-dialog);
  background: var(--adc-color-surface);
  color: var(--adc-color-text-regular);
}
.native-challenge h2 {
  font-size: 18px;
}
.native-challenge p {
  font-size: 14px;
  line-height: 1.6;
  overflow-wrap: anywhere;
}
</style>
