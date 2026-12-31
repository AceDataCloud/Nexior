<template>
  <layout>
    <template #config>
      <div class="flex flex-col h-full">
        <tab-switcher />
        <div class="flex-1 min-h-0">
          <config-panel @generate="onGenerate" />
        </div>
      </div>
    </template>
    <template #result>
      <showcase-result-tabs service="fish">
        <template #task-actions>
          <task-history-toolbar
            :date="historyDate"
            :busy="historyBusy"
            :has-more="historyHasMore"
            :error="historyError"
            @date-change="onHistoryDateChange"
            @load-more="onReachTop"
          />
        </template>
        <template #tasks>
          <recent-panel ref="recentPanel" :loading="loadingMore || historyChanging" @reach-top="onReachTop" />
        </template>
      </showcase-result-tabs>
    </template>
  </layout>
</template>

<script lang="ts">
import { showQuotaExhausted } from '@/utils/quotaExhausted';
import { defineComponent } from 'vue';
import Layout from '@/layouts/Hailuo.vue';
import ConfigPanel from '@/components/fish/ConfigPanel.vue';
import RecentPanel from '@/components/fish/RecentPanel.vue';
import ShowcaseResultTabs from '@/components/common/ShowcaseResultTabs.vue';
import TabSwitcher from '@/components/fish/TabSwitcher.vue';
import { fishOperator } from '@/operators';
import { instrumentGeneration } from '@/plugins/telemetry';
import { IFishTask, IFishTtsConfig, IFishTtsRequest, Status } from '@/models';
import { ElMessage } from 'element-plus';
import { FISH_DEFAULT_TTS_MODEL } from '@/constants';
import { taskHistoryMixin } from '@/utils/taskHistoryMixin';
import { uploadTrackerProviderMixin, ensureNoPendingUpload, ensureLoggedIn } from '@/utils';
import { showcaseRecreateMixin } from '@/utils/showcaseRecreateMixin';
import { taskPollingMixin } from '@/utils/taskPollingMixin';

export function buildFishTtsRequest(config: IFishTtsConfig, text: string): IFishTtsRequest {
  const request: IFishTtsRequest = { text, async: true };
  if (config.voiceMode === 'instant' && config.references?.[0]) {
    request.references = config.references;
  } else if (config.reference_id) {
    request.reference_id = config.reference_id;
  }
  if (config.format) request.format = config.format;
  if (config.prosody && Object.keys(config.prosody).length > 0) request.prosody = config.prosody;
  return request;
}

interface IData {
  task: IFishTask | undefined;
  job: number;
  loadingMore: boolean;
  fetchingTasks: boolean;
}

export default defineComponent({
  name: 'FishTtsIndex',
  components: {
    ConfigPanel,
    Layout,
    RecentPanel,
    ShowcaseResultTabs,
    TabSwitcher
  },
  mixins: [
    taskHistoryMixin('fish'),
    uploadTrackerProviderMixin,
    showcaseRecreateMixin('fish'),
    taskPollingMixin('fish')
  ],
  inject: ['initialized'],
  data(): IData {
    return {
      task: undefined,
      job: 0,
      loadingMore: false,
      fetchingTasks: false
    };
  },
  computed: {
    applicationsLoading() {
      return this.$store.state.fish?.status?.getApplications === Status.Request;
    },
    tasksLoading() {
      return this.$store.state.fish?.status?.getTasks === Status.Request || this.fetchingTasks;
    },
    credential() {
      return this.$store.state.fish?.credential;
    },
    config() {
      return this.$store.state.fish?.config;
    },
    application() {
      return this.$store.state.fish?.application;
    },
    tasks() {
      return this.$store.state.fish?.tasks;
    }
  },
  watch: {
    initialized: {
      async handler(newValue) {
        if (newValue) {
          await this.onGetTasks({ replace: true });
          await this.onScrollDown();
          this.job = window.setInterval(() => {
            void this.onPollTasks();
          }, 5000);
        }
      },
      immediate: true
    }
  },
  async mounted() {
    await this.onGetService();
    // Pre-fetch the user's voice clones so the VoicePicker dropdown has
    // entries on first paint — without this, users had to navigate to
    // /fish/model first to populate state.fish.voices, and the dropdown
    // would otherwise sit on 'No voice models yet' even when the user
    // already had voices in the backend.
    await this.$store.dispatch('fish/getVoices');
  },
  async unmounted() {
    window.clearInterval(this.job);
  },
  methods: {
    async onGetService() {
      await this.$store.dispatch('fish/getService');
    },
    async onScrollDown() {
      await this.$nextTick();
      const el = this.getTasksScrollElement();
      if (el) {
        el.scrollTop = el.scrollHeight;
      }
    },
    async onGetTasks(payload?: {
      limit?: number;
      createdAtMin?: number;
      createdAtMax?: number;
      cursor?: string;
      replace?: boolean;
    }) {
      if (this.applicationsLoading || this.fetchingTasks) {
        return;
      }
      const { limit = 5, createdAtMin, createdAtMax, cursor, replace } = this.historyQuery(payload);
      this.fetchingTasks = true;
      try {
        return await this.$store.dispatch('fish/getTasks', {
          limit,
          createdAtMin,
          createdAtMax,
          cursor,
          replace
        });
      } finally {
        this.fetchingTasks = false;
      }
    },
    async onGenerate() {
      if (
        !ensureNoPendingUpload(
          this.uploadTracker,
          (k) => this.$t(k) as string,
          (m) => ElMessage.warning(m)
        )
      ) {
        return;
      }
      const cfg = this.config ?? {};
      const text = cfg.text?.trim();
      if (!text) {
        ElMessage.warning(this.$t('fish.message.textRequired'));
        return;
      }
      if (!ensureLoggedIn()) {
        return;
      }
      const token = this.credential?.token;
      if (!token) {
        console.error('no token specified');
        return;
      }
      const headerModel = (cfg.model || FISH_DEFAULT_TTS_MODEL) as string;
      const request = buildFishTtsRequest(cfg, text);
      ElMessage.info(this.$t('fish.message.startingTask'));
      instrumentGeneration('fish', fishOperator.generateTts(request, { token, model: headerModel }))
        .then(() => {
          ElMessage.success(this.$t('fish.message.startTaskSuccess'));
        })
        .catch((error) => {
          if (showQuotaExhausted(error, 'fish')) return;
          ElMessage.error(this.$t('fish.message.startTaskFailed'));
        })
        .finally(async () => {
          setTimeout(async () => {
            await this.onGetTasks();
            await this.onScrollDown();
          }, 1000);
        });
    },
    getTasksScrollElement(): HTMLElement | undefined {
      const panel = this.$refs.recentPanel as any;
      return panel?.getScrollElement?.();
    }
  }
});
</script>
