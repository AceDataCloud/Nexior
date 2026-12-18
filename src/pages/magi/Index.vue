<template>
  <main class="magi-workbench">
    <form class="settings" @submit.prevent="generate">
      <h1>MAGI-2 <small>1080p</small></h1>
      <label
        >{{ $t('service.condition.mode') }}
        <el-select v-model="mode" :disabled="uploading">
          <el-option v-for="choice in modes" :key="choice.value" :label="$t(choice.label)" :value="choice.value" />
        </el-select>
      </label>
      <label
        >{{ $t('omni.name.prompt')
        }}<el-input
          v-model="prompt"
          type="textarea"
          :rows="4"
          maxlength="15000"
          :placeholder="$t('omni.placeholder.prompt')"
      /></label>
      <media-input
        v-for="field in fields"
        :key="field.key"
        v-model="media[field.key]"
        :label="$t(field.label)"
        :accept="field.accept"
        :limit="field.limit"
        @uploading="uploads[field.key] = $event"
      />
      <label
        >{{ $t('omni.name.duration') }} (s)<el-input-number v-model="duration" :min="4" :max="30" :precision="0"
      /></label>
      <label
        >{{ $t('omni.name.ratio')
        }}<el-select v-model="ratio"><el-option v-for="r in MAGI_RATIOS" :key="r" :value="r" :label="r" /></el-select
      ></label>
      <label class="inline-field">{{ $t('seedance.name.generateAudio') }} <el-switch v-model="audio" /></label>
      <service-pricing-summary :value="price" :service="service" />
      <el-button type="primary" native-type="submit" :loading="submitting" :disabled="uploading || submitting">{{
        $t('omni.button.generate')
      }}</el-button>
    </form>
    <section class="results">
      <form class="lookup" @submit.prevent="track(lookup.trim())">
        <label>{{ $t('omni.name.taskId') }}<el-input v-model="lookup" /></label>
        <el-button native-type="submit" :disabled="!lookup.trim() || !token">{{
          $t('common.button.refresh')
        }}</el-button>
      </form>
      <p v-if="taskId" class="task-id">{{ $t('omni.name.taskId') }} · {{ taskId }}</p>
      <p v-if="error" role="alert">{{ error }}</p>
      <p v-else-if="taskId && !video" role="status">{{ $t('omni.status.pending') }}</p>
      <video v-if="video" :src="video" controls playsinline preload="metadata"></video>
      <template v-if="!taskId"
        ><h2>{{ $t('api.entity.responseExample') }}</h2>
        <video
          controls
          playsinline
          preload="metadata"
          src="https://cdn.acedata.cloud/uploads/magi-2-8511623e626a.mp4"
        ></video>
      </template>
    </section>
  </main>
</template>
<script setup lang="ts">
import { ref, reactive, computed, watch, onMounted, onBeforeUnmount } from 'vue';
import { useStore } from 'vuex';
import { i18n } from '@/i18n';
import { ElInput, ElInputNumber, ElButton, ElOption, ElSelect, ElSwitch, ElMessage } from 'element-plus';
import { MAGI_RATIOS } from '@/constants/magi';
import { magiOperator } from '@/operators/magi';
import type { IMagiConfig } from '@/models/magi';
import { ensureLoggedIn, getConsumption } from '@/utils';
import { showQuotaExhausted } from '@/utils/quotaExhausted';
import ServicePricingSummary from '@/components/common/ServicePricingSummary.vue';
import MediaInput from './MediaInput.vue';

const store = useStore();
const t = (key: string) => i18n.global.t(key);
const mode = ref<'text' | 'frames' | 'refs'>('text');
const modes = [
  { value: 'text', label: 'veo.button.action1' },
  { value: 'frames', label: 'veo.name.startEndImage' },
  { value: 'refs', label: 'wan.name.media' }
];
const frames = [
  { key: 'first', label: 'seedance.name.firstFrame', accept: 'image/*', limit: 1 },
  { key: 'last', label: 'seedance.name.lastFrame', accept: 'image/*', limit: 1 }
] as const;
const references = [
  { key: 'images', label: 'omni.name.referenceImages', accept: 'image/*', limit: 10 },
  { key: 'videos', label: 'seedance.name.referenceVideo', accept: 'video/*', limit: 5 },
  { key: 'sounds', label: 'seedance.name.referenceAudio', accept: 'audio/*', limit: 5 }
] as const;
const fields = computed(() => (mode.value === 'frames' ? frames : mode.value === 'refs' ? references : []));
type MediaField = (typeof frames)[number]['key'] | (typeof references)[number]['key'];
const media = reactive<Record<MediaField, string[]>>({ first: [], last: [], images: [], videos: [], sounds: [] });
const uploads = reactive<Partial<Record<MediaField, number>>>({});
const uploading = computed(() => Object.values(uploads).some(Boolean));
const prompt = ref('');
const duration = ref(5);
const ratio = ref<IMagiConfig['ratio']>('16:9');
const audio = ref(true);
const service = computed(() => store.state.magi?.service);
const price = computed(() => getConsumption({ model: 'magi-2', duration: duration.value }, service.value?.cost));
const token = computed(() => store.state.magi?.credential?.token as string | undefined);
const owner = computed(() => {
  const user = store.state.user?.id,
    app = store.state.magi?.application?.id;
  return user && app ? 'magi.task.' + user + '.' + app : '';
});
const lookup = ref(''),
  taskId = ref(''),
  video = ref(''),
  error = ref('');
const submitting = ref(false);
let timer: ReturnType<typeof setTimeout> | undefined;
let controller: AbortController | undefined;
let generation = 0;
function clearPoll() {
  clearTimeout(timer);
  controller?.abort();
}
function saved(key: string) {
  try {
    return key ? sessionStorage.getItem(key) || '' : '';
  } catch {
    return '';
  }
}
function remember(key: string, id: string) {
  try {
    if (key) sessionStorage.setItem(key, id);
  } catch {
    /* Browser storage is optional. */
  }
}
function urls(key: MediaField) {
  return media[key].map((v) => v.trim()).filter(Boolean);
}
function request(): IMagiConfig {
  const body: IMagiConfig = {
    model: 'magi-2',
    duration: duration.value,
    ratio: ratio.value,
    generate_audio: audio.value,
    async: true
  };
  if (prompt.value.trim()) body.prompt = prompt.value.trim();
  if (!Number.isInteger(body.duration) || body.duration < 4 || body.duration > 30)
    throw new Error(t('application.message.invalidInput'));
  for (const field of fields.value) {
    const values = urls(field.key);
    if (
      values.length > field.limit ||
      values.some((u) => {
        try {
          return new URL(u).protocol !== 'https:';
        } catch {
          return true;
        }
      })
    )
      throw new Error(t(field.label) + ' · HTTPS (max. ' + field.limit + ')');
  }
  if (mode.value === 'frames') {
    if (!urls('first').length) throw new Error(t('seedance.name.firstFrame') + ' · ' + t('omni.name.required'));
    body.first_frame_url = urls('first')[0];
    body.last_frame_url = urls('last')[0];
  } else if (mode.value === 'refs') {
    if (!(urls('images').length + urls('videos').length + urls('sounds').length))
      throw new Error(t('common.message.generationInputRequired'));
    if (urls('images').length) body.image_urls = urls('images');
    if (urls('videos').length) body.video_urls = urls('videos');
    if (urls('sounds').length) body.audio_urls = urls('sounds');
  } else if (!body.prompt) throw new Error(t('common.message.promptRequired'));
  return body;
}
async function generate() {
  if (submitting.value || uploading.value || !ensureLoggedIn()) return;
  if (!token.value) {
    ElMessage.warning(t('application.message.applicationSelection'));
    return;
  }
  const key = owner.value,
    current = ++generation;
  submitting.value = true;
  try {
    const reply = await magiOperator.generate(request(), { token: token.value });
    const id = reply.data?.task_id;
    if (!id) throw new Error(t('omni.message.startTaskFailed'));
    remember(key, id);
    if (current === generation) track(id);
  } catch (e) {
    if (current === generation && !showQuotaExhausted(e, 'magi'))
      ElMessage.error(e instanceof Error ? e.message : t('omni.message.startTaskFailed'));
  } finally {
    if (current === generation) submitting.value = false;
  }
}
function track(id: string) {
  clearPoll();
  taskId.value = id;
  lookup.value = id;
  error.value = '';
  video.value = '';
  if (!id || !token.value) return;
  remember(owner.value, id);
  const poll = new AbortController();
  controller = poll;
  const read = async () => {
    try {
      const reply = await magiOperator.task(id, { token: token.value, signal: poll.signal });
      if (poll.signal.aborted) return;
      const row = reply.data;
      if (row?.id !== id) {
        error.value = t('common.title.notFound');
        return;
      }
      if (row.response?.success === false) {
        error.value = row.response.error?.message || t('veo.message.generateFailed');
        return;
      }
      if (row.response?.success === true) {
        video.value = row.response.data?.video_url || '';
        if (!video.value) error.value = t('common.message.mediaPreviewUnavailable');
        return;
      }
      timer = setTimeout(read, 6000);
    } catch {
      if (!poll.signal.aborted) error.value = t('common.history.loadFailed');
    }
  };
  void read();
}
watch(
  [owner, token],
  () => {
    generation++;
    submitting.value = false;
    track(saved(owner.value));
  },
  { immediate: true }
);
onMounted(() => store.dispatch('magi/getService'));
onBeforeUnmount(() => {
  generation++;
  clearPoll();
});
</script>
<style scoped>
.magi-workbench {
  width: 100%;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(260px, 320px) minmax(0, 1fr);
  overflow: auto;
  background: var(--app-content-bg);
}
.settings,
.results {
  padding: 24px;
  min-width: 0;
  overflow: auto;
}
.settings {
  display: flex;
  flex-direction: column;
  gap: 16px;
  background: var(--app-sidebar-bg);
  border-inline-end: 1px solid var(--app-border-subtle);
}
.settings label,
.lookup label {
  display: grid;
  gap: 6px;
  font-size: 14px;
}
.settings h1,
.results h2 {
  margin: 0;
  font-weight: 650;
}
.settings small,
.task-id {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
.settings .inline-field,
.lookup {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.lookup {
  align-items: end;
  max-width: 640px;
  margin-bottom: 20px;
}
.lookup label {
  flex: 1;
  min-width: 0;
}
.results video {
  display: block;
  width: 100%;
  max-width: 920px;
  border-radius: 10px;
  margin-top: 12px;
  background: #111;
}
.task-id {
  overflow-wrap: anywhere;
}
@media (max-width: 767px) {
  .magi-workbench {
    display: block;
  }
  .settings,
  .results {
    overflow: visible;
    padding: 16px;
  }
  .settings {
    border: 0;
  }
  .lookup {
    flex-wrap: wrap;
  }
}
</style>
