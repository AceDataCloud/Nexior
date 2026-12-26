<template>
  <section class="distribution" :aria-label="$t('chat.distribution.title')">
    <header>
      <strong>{{ $t('chat.distribution.title') }}</strong>
      <span v-if="resolved">{{ $t(approved ? 'chat.distribution.confirmed' : 'chat.distribution.declined') }}</span>
      <span v-else>{{ selected.length }} / {{ rows.length }}</span>
    </header>
    <template v-if="!resolved || approved">
      <p v-if="!resolved">{{ $t('chat.distribution.hint') }}</p>
      <p v-if="error" role="alert">{{ $t('chat.distribution.failedMedia') }}</p>
      <p v-else-if="!media.length" role="status">{{ $t('chat.distribution.preparing') }}</p>
      <div class="media">
        <template v-for="(m, i) in media" :key="m.file_id">
          <video
            v-if="plan.video"
            controls
            playsinline
            preload="metadata"
            :src="m.file_url"
            @loadedmetadata="ready.add(i)"
            @error="error = true"
          />
          <a v-else :href="m.file_url" target="_blank" rel="noopener noreferrer">
            <img :src="m.file_url" :alt="String(i + 1)" @load="ready.add(i)" @error="error = true" />
            <small>{{ i + 1 }}</small>
          </a>
        </template>
      </div>
      <article v-for="row in rows" :key="row.channel" :class="{ selected: row.checked }">
        <div class="line">
          <label>
            <input v-if="!resolved" v-model="row.checked" type="checkbox" :disabled="!row.accounts.length || busy" />
            {{ names[row.channel] }}
          </label>
          <a v-if="!row.accounts.length" href="/console/connectors" target="_blank" rel="noopener noreferrer"
            >{{ $t('chat.distribution.open') }} ↗</a
          >
          <select
            v-else
            v-model="row.connection_id"
            :disabled="resolved || busy"
            :aria-label="$t('chat.distribution.account')"
            @change="row.identity = ''"
          >
            <option value="" disabled>{{ $t('chat.distribution.account') }}</option>
            <option v-for="a in row.accounts" :key="a.id" :value="a.id">
              {{ a.label }} ·
              {{
                $t(
                  a.browser
                    ? 'connection.method.mode.browser_session'
                    : a.method === 'official'
                      ? 'connection.method.mode.oauth_static'
                      : 'connection.method.mode.byoc'
                )
              }}
            </option>
          </select>
        </div>
        <p v-if="!resolved && row.browserIssue === 'extension_too_old'">
          {{ $t('connection.message.browserIncompatibility.extension_too_old') }}
          <a :href="BROWSER_EXTENSION_DOWNLOAD_URL" target="_blank" rel="noopener noreferrer"
            >{{ $t('common.button.downloadBrowserExtension') }} ↗</a
          >
        </p>
        <p v-else-if="!resolved && row.browserIssue === 'device_offline'">
          {{ $t('connection.message.browserIncompatibility.device_offline') }}
        </p>
        <p v-else-if="!row.accounts.length">{{ $t('chat.distribution.offline') }}</p>
        <fieldset v-if="row.checked" :disabled="busy || resolved">
          <div v-if="account(row)?.browser" class="browser">
            <p v-if="!resolved">{{ $t('chat.distribution.browser') }}</p>
            <input
              v-model.trim="row.identity"
              type="text"
              maxlength="128"
              :placeholder="$t('chat.distribution.accountCheck')"
              :aria-label="$t('chat.distribution.accountCheck')"
            />
          </div>
          <select
            v-if="row.channel === 'facebook' && plan.video"
            v-model="row.format"
            :aria-label="$t('chat.distribution.video')"
          >
            <option value="video">{{ $t('chat.distribution.video') }}</option>
            <option value="reel">{{ $t('chat.distribution.reel') }}</option>
          </select>
          <span v-else class="kind">{{ $t('chat.distribution.' + format(row)) }}</span>
          <input
            v-if="needsTitle(row)"
            v-model="row.title"
            type="text"
            :maxlength="titleLimit(row)"
            :placeholder="$t('chat.distribution.headline')"
            :aria-label="$t('chat.distribution.headline')"
          />
          <textarea
            v-model="row.caption"
            rows="3"
            maxlength="10000"
            :placeholder="$t('chat.distribution.caption')"
            :aria-label="$t('chat.distribution.caption')"
          />
          <p v-if="overLimit(row)" role="alert">{{ $t('chat.distribution.limit', { count: account(row)?.limit }) }}</p>
        </fieldset>
      </article>
    </template>
    <footer v-if="!resolved">
      <el-button text :disabled="busy" @click="send(false)">{{ $t('chat.actionConfirmation.cancel') }}</el-button>
      <el-button type="primary" :loading="busy" :disabled="!valid" @click="send(true)">{{
        $t('chat.distribution.publish', { count: selected.length })
      }}</el-button>
    </footer>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { ElButton } from 'element-plus';
import type { IActionConfirmationPayload, IActionConfirmationResult } from '@/models';
import { BROWSER_EXTENSION_DOWNLOAD_URL } from '@/constants/extension';
import { httpClient } from '@/operators/common';

type Account = { id: string; label: string; browser: boolean; method: string; limit: number };
type Target = {
  channel: string;
  title: string;
  caption: string;
  accounts: Account[];
  browserIssue?: 'extension_too_old' | 'device_offline';
};
type Row = Target & { checked: boolean; identity: string; connection_id: string; format: string };
type Media = { source: string; file_url: string; file_id: string; mime: string; receipt_expires_at: number };
type Plan = { media: string[]; targets: Target[]; expires: number; video: boolean };
const props = defineProps<{ payload: IActionConfirmationPayload; resolved: boolean; previousOutput?: string }>();
const emit = defineEmits<{ submit: [result: IActionConfirmationResult] }>();
const names: Record<string, string> = {
  douyin: '抖音',
  xiaohongshu: '小红书',
  wechat: '微信公众号',
  facebook: 'Facebook',
  x: 'X',
  weibo: '微博'
};
const plan = props.payload.detail as unknown as Plan;
const error = ref(false);
const busy = ref(false);
const ready = reactive(new Set<number>());
const approved = ref(false);
const media = ref<Media[]>([]);
const rows = ref<Row[]>([]);
const selected = computed(() => rows.value.filter((r) => r.checked));
const account = (r: Row) => r.accounts.find((a) => a.id === r.connection_id);
const overLimit = (r: Row) => plan.media.length > (account(r)?.limit ?? 10);
const titleLimit = (r: Row) => (r.channel === 'xiaohongshu' ? 20 : r.channel === 'wechat' ? 32 : 128);
const needsTitle = (r: Row) => !['x', 'weibo'].includes(r.channel) && (r.channel !== 'facebook' || plan.video);
const format = (r: Row) => (r.channel === 'wechat' && !account(r)?.browser ? 'article' : r.format);
const valid = computed(
  () =>
    !error.value &&
    media.value.length > 0 &&
    ready.size === media.value.length &&
    selected.value.length > 0 &&
    selected.value.every(
      (r) =>
        account(r) &&
        !overLimit(r) &&
        (!account(r)?.browser || r.identity.trim()) &&
        r.caption.trim() &&
        (!needsTitle(r) || (r.title.trim() && Array.from(r.title).length <= titleLimit(r)))
    )
);
onMounted(async () => {
  try {
    const prior = props.resolved && props.previousOutput ? JSON.parse(props.previousOutput) : null;
    approved.value = prior?.confirmed === true;
    if (props.resolved && !approved.value) return;
    rows.value = plan.targets.flatMap((t) => {
      const old = prior?.values?.targets?.find((r: Row) => r.channel === t.channel);
      if (props.resolved && !old) return [];
      const eligible = t.accounts.filter((a) => a.limit >= plan.media.length);
      return [
        {
          ...t,
          checked: props.resolved || eligible.length > 0,
          identity: old?.identity ?? '',
          connection_id: old?.connection_id ?? (eligible.length === 1 ? eligible[0].id : ''),
          title: old?.title ?? t.title,
          caption: old?.caption ?? t.caption,
          format: old?.format ?? (plan.video ? 'video' : 'image')
        }
      ];
    });
    if (props.resolved) {
      media.value = prior.values.media;
      return;
    }
    if (plan.expires < Date.now()) throw new Error();
    const snapshots: Media[] = [];
    for (const source of plan.media) {
      const { data } = await httpClient.post<Media>('/files/distribution/', { url: source }, { timeout: 75000 });
      if (!data.file_id || !data.file_url || plan.video !== (data.mime === 'video/mp4')) throw new Error();
      snapshots.push({ ...data, source });
    }
    media.value = snapshots;
  } catch {
    error.value = true;
  }
});
function send(confirmed: boolean) {
  if (busy.value || props.resolved || (confirmed && !valid.value)) return;
  if (confirmed && (plan.expires <= Date.now() || media.value.some((m) => m.receipt_expires_at * 1000 <= Date.now()))) {
    error.value = true;
    return;
  }
  busy.value = true;
  const targets = selected.value.map((r) => ({
    channel: r.channel,
    connection_id: r.connection_id,
    identity: account(r)?.browser ? r.identity : '',
    format: format(r),
    title: needsTitle(r) ? r.title.trim() : '',
    caption: r.caption.trim()
  }));
  emit('submit', {
    action_confirmation_id: props.payload.action_confirmation_id,
    confirmed,
    ...(confirmed ? { values: { targets, media: media.value } } : {})
  });
}
</script>

<style scoped lang="scss">
.distribution {
  width: 100%;
  max-width: 42rem;
  box-sizing: border-box;
  padding: 16px;
  margin: 10px 0;
  border: 1px solid var(--el-border-color-light);
  background: var(--el-bg-color);
  border-radius: 16px;
  color: var(--el-text-color-primary);
  font-size: 14px;
  line-height: 1.5;
  header,
  .line,
  footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
  }
  header strong {
    font-size: 16px;
  }
  p,
  .kind,
  header span {
    font-size: 12px;
    color: var(--el-text-color-secondary);
    margin: 6px 0;
  }
  [role='alert'] {
    color: var(--el-color-danger);
  }
  .media {
    display: flex;
    gap: 6px;
    overflow-x: auto;
    margin: 12px 0;
  }
  .media a {
    position: relative;
    flex: none;
  }
  small {
    position: absolute;
    bottom: 6px;
    left: 5px;
    padding: 0 5px;
    color: white;
    background: #0009;
    border-radius: 6px;
  }
  img {
    display: block;
    object-fit: cover;
    width: 86px;
    height: 86px;
    border-radius: 10px;
  }
  video {
    width: 100%;
    max-height: 270px;
    border-radius: 10px;
    background: #111;
  }
  article {
    border-top: 1px solid var(--el-border-color-lighter);
    padding: 12px 0;
  }
  label {
    font-weight: 600;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    cursor: pointer;
  }
  input[type='checkbox'] {
    width: 16px;
    height: 16px;
    accent-color: var(--el-color-primary);
  }
  fieldset {
    border: 0;
    margin: 0;
    padding: 0;
    min-width: 0;
    display: grid;
    gap: 6px;
  }
  input[type='text'],
  textarea,
  select {
    font: inherit;
    color: inherit;
    background: var(--el-fill-color-light);
    border: 1px solid transparent;
    border-radius: 8px;
    min-width: 0;
    max-width: 100%;
    padding: 7px 10px;
    box-sizing: border-box;
  }
  input[type='text'],
  textarea {
    width: 100%;
  }
  select {
    font-size: 13px;
    cursor: pointer;
  }
  textarea {
    resize: vertical;
    line-height: 1.5;
  }
  footer {
    justify-content: flex-end;
    margin-top: 6px;
  }
  a {
    color: var(--el-color-primary);
  }
}
</style>
