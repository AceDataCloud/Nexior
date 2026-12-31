<template>
  <main class="history">
    <h1>{{ definition.name }}</h1>
    <el-alert :title="$t('common.message.serviceRetired')" type="info" :closable="false" show-icon />
    <template v-if="definition.path">
      <div class="actions">
        <label v-if="applications.length">
          {{ $t('application.field.id') }}
          <select v-model="selected" :disabled="loading" @change="load(false)">
            <option v-for="app in applications" :key="app.id" :value="app.id">{{ app.id }}</option>
          </select>
        </label>
        <el-button :loading="loading" @click="initialize">{{ $t('common.button.refresh') }}</el-button>
      </div>
      <el-alert v-if="failed" type="warning" :closable="false" :title="$t('application.message.fetchFailed')" />
      <p v-else-if="!loading && !tasks.length">{{ $t('common.message.noData') }}</p>
      <article v-for="task in tasks" :key="task.id">
        <code>{{ task.id }}</code>
        <span v-if="task.created_at">{{ new Date(task.created_at * 1000).toLocaleString() }}</span>
        <span>{{ task.response?.state || task.state }}</span>
        <code v-if="task.response?.voice_id">{{ task.response.voice_id }}</code>
        <a
          v-for="(url, i) in deliveredFiles(task)"
          :key="url"
          :href="url"
          download
          target="_blank"
          rel="noopener noreferrer"
          >{{ $t('common.button.download') }} {{ i + 1 }}</a
        >
      </article>
      <el-button v-if="more" :loading="loading" @click="load(true)">{{ $t('common.history.loadEarlier') }}</el-button>
    </template>
  </main>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { ElAlert, ElButton } from 'element-plus';
import store from '@/store';
import { applicationOperator } from '@/operators';
import { IApplicationScope, IApplicationType, type IApplication, type ICredential } from '@/models';
import { setApplication } from '@/utils/tokenExchange';
import {
  historyServices,
  deliveredFiles,
  historyApps,
  readHistory,
  type HistoryService,
  type HistoryTask
} from '@/utils/retiredHistory';

const props = defineProps<{ service: HistoryService }>();
const definition = computed(() => historyServices[props.service]);
const applications = ref<IApplication[]>([]);
const selected = ref('');
const tasks = ref<HistoryTask[]>([]);
const loading = ref(false);
const failed = ref(false);
const more = ref(false);
let version = 0;
const state: { application?: IApplication; credential?: ICredential } = {};
const selection = {
  state,
  rootState: store.state,
  commit(key: string, value: unknown) {
    if (key === 'setApplication') state.application = value as IApplication;
    if (key === 'setCredential') state.credential = value as ICredential;
  },
  async dispatch() {
    throw new Error('Read-only history');
  }
};

async function initialize() {
  const run = ++version;
  const previous = selected.value;
  const user = store.state.user?.id;
  selected.value = '';
  applications.value = [];
  tasks.value = [];
  more.value = false;
  failed.value = false;
  loading.value = false;
  await setApplication(selection, undefined);
  if (run !== version || !definition.value.path || !user || !store.state.token?.access) return;
  loading.value = true;
  try {
    const common = { user_id: 'me', limit: 100, affiliation: ['owner', 'granted'] as ('owner' | 'granted')[] };
    const [own, global] = await Promise.all([
      applicationOperator.getAll({ ...common, service_id: definition.value.id }),
      applicationOperator.getAll({ ...common, scope: IApplicationScope.GLOBAL, type: IApplicationType.USAGE })
    ]);
    if (run !== version) return;
    applications.value = historyApps([...own.data.items, ...global.data.items], user, window.location.origin);
    selected.value = (applications.value.find((app) => app.id === previous) || applications.value[0])?.id || '';
    if (selected.value) await load(false);
  } catch {
    if (run === version) failed.value = true;
  } finally {
    if (run === version) loading.value = false;
  }
}

async function load(earlier: boolean) {
  const app = applications.value.find((value) => value.id === selected.value);
  const user = store.state.user?.id;
  if (!app?.id || !user) return;
  const run = ++version;
  loading.value = true;
  failed.value = false;
  if (!earlier) {
    tasks.value = [];
    more.value = false;
  }
  try {
    await setApplication(selection, app, false, false);
    if (run !== version) return;
    if (!state.credential?.token) throw new Error('Credential unavailable');
    const before = tasks.value.at(-1)?.created_at;
    const items = await readHistory(props.service, user, app.id, state.credential.token, before);
    if (run !== version) return;
    const known = new Set(tasks.value.map((task) => task.id));
    const next = items.filter((task) => !known.has(task.id));
    tasks.value.push(...next);
    more.value = !!next.length && !!next.at(-1)?.created_at && items.length >= 20;
  } catch {
    if (run === version) failed.value = true;
  } finally {
    if (run === version) loading.value = false;
  }
}

watch(() => [props.service, store.state.user?.id, store.state.token?.access], initialize, { immediate: true });
onBeforeUnmount(() => {
  version++;
  void setApplication(selection, undefined);
});
</script>
<style scoped>
.history {
  max-width: 900px;
  margin: 0 auto;
  padding: 48px 20px 96px;
  overflow: auto;
}
h1 {
  font-size: 24px;
  font-weight: 600;
  margin-bottom: 15px;
}
.actions,
article {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  margin: 16px 0;
}
article {
  border-bottom: 1px solid var(--el-border-color);
  padding-bottom: 16px;
  overflow-wrap: anywhere;
}
label,
select {
  max-width: 100%;
  background: var(--el-bg-color);
  color: inherit;
}
select {
  border: 1px solid var(--el-border-color);
  padding: 8px;
  border-radius: 6px;
}
a {
  color: var(--el-color-primary);
}
</style>
