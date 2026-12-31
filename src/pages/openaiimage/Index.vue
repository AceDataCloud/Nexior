<template>
  <layout>
    <template #config>
      <config-panel :identity-token="credential?.token" @generate="onGenerate" />
    </template>
    <template #result>
      <showcase-result-tabs service="openai">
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
          <recent-panel ref="recentPanel" :loading="loading" @reach-top="onReachTop" />
        </template>
      </showcase-result-tabs>
    </template>
  </layout>
</template>

<script lang="ts">
import { showQuotaExhausted } from '@/utils/quotaExhausted';
import { defineComponent } from 'vue';
import Layout from '@/layouts/OpenAIImage.vue';
import ConfigPanel from '@/components/openaiimage/ConfigPanel.vue';
import { openaiimageOperator } from '@/operators';
import { instrumentGeneration } from '@/plugins/telemetry';
import { IOpenAIImageEditRequest, Status } from '@/models';
import { ElMessage, ElMessageBox } from 'element-plus';

import RecentPanel from '@/components/openaiimage/RecentPanel.vue';
import ShowcaseResultTabs from '@/components/common/ShowcaseResultTabs.vue';
import { taskHistoryMixin } from '@/utils/taskHistoryMixin';
import { uploadTrackerProviderMixin, ensureNoPendingUpload, ensureLoggedIn } from '@/utils';
import { IOpenAIImageTask } from '@/models';
import { isScenarioX402Enabled, scenarioPaymentState, setScenarioWalletAvailable } from '@/utils/x402/scenarioPayment';
import {
  X402PaymentCancelledError,
  type X402PaymentQuote,
  type X402WalletContext,
  resolveX402WalletContext
} from '@/operators/x402';
import { buildOpenAIImageGenerateRequest } from '@/utils/x402/imageRequests';
import { showcaseRecreateMixin } from '@/utils/showcaseRecreateMixin';
import { taskPollingMixin } from '@/utils/taskPollingMixin';

interface IData {
  task: IOpenAIImageTask | undefined;
  job: number;
  loading: boolean;
  walletTaskIds: string[];
}

export default defineComponent({
  name: 'OpenAIImageIndex',
  components: {
    ConfigPanel,
    Layout,
    RecentPanel,
    ShowcaseResultTabs
  },
  mixins: [
    taskHistoryMixin('openaiimage'),
    uploadTrackerProviderMixin,
    showcaseRecreateMixin('openaiimage'),
    taskPollingMixin('openaiimage')
  ],
  inject: ['initialized'],
  data(): IData {
    return {
      task: undefined,
      job: 0,
      loading: false,
      walletTaskIds: []
    };
  },
  computed: {
    applicationsLoading() {
      return this.$store.state.openaiimage?.status?.getApplications === Status.Request;
    },
    tasksLoading() {
      return this.$store.state.openaiimage?.status?.getTasks === Status.Request;
    },
    credential() {
      return this.$store.state.openaiimage?.credential;
    },
    config() {
      return this.$store.state.openaiimage?.config;
    },
    application() {
      return this.$store.state.openaiimage?.application;
    },
    tasks() {
      return this.$store.state.openaiimage?.tasks;
    },
    walletMode(): boolean {
      return isScenarioX402Enabled() && scenarioPaymentState('openaiimage').mode === 'wallet';
    }
  },
  watch: {
    config: {
      handler(value) {
        const hasReferenceImages = Array.isArray(value?.image_urls) && value.image_urls.length > 0;
        setScenarioWalletAvailable('openaiimage', !hasReferenceImages);
      },
      deep: true,
      immediate: true
    },
    walletMode: {
      async handler(value: boolean, oldValue: boolean | undefined) {
        if (oldValue === undefined || value === oldValue) return;
        this.$store.commit('openaiimage/setTasks', undefined);
        await this.onGetTasks();
        await this.onScrollDown();
      }
    },
    tasks: {
      handler(value, oldValue) {
        if (value?.items?.length > oldValue?.items?.length) {
          console.debug('new tasks detected');
        }
      },
      deep: true
    },
    initialized: {
      async handler(newValue) {
        if (newValue) {
          console.debug('layout initialized');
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
  },
  async unmounted() {
    window.clearInterval(this.job);
  },
  methods: {
    async onGetService() {
      console.debug('start onGetService');
      await this.$store.dispatch('openaiimage/getService');
      console.debug('end onGetService');
    },
    async onGetApplication() {
      console.debug('start onGetApplication');
      await this.$store.dispatch('openaiimage/getApplications');
      console.debug('end onGetApplication');
      await this.onGetTasks();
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
      if (this.applicationsLoading || this.tasksLoading) {
        console.debug('loading');
        return;
      }
      const { limit = 20, createdAtMin, createdAtMax, cursor, replace } = this.historyQuery(payload);
      return await this.$store.dispatch('openaiimage/getTasks', {
        limit,
        createdAtMin,
        createdAtMax,
        cursor,
        replace,
        ...(this.walletMode && !this.credential?.token ? { mode: 'x402', ids: this.walletTaskIds } : {})
      });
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
      const cfg: any = { ...(this.config || {}) };
      const hasReferenceImages = Array.isArray(cfg?.image_urls) && cfg.image_urls.length > 0;
      setScenarioWalletAvailable('openaiimage', !hasReferenceImages);
      const paymentMode = scenarioPaymentState('openaiimage').mode;

      if (!this.hasText(cfg.prompt)) {
        ElMessage.error(this.$t('openaiimage.message.promptRequired'));
        return;
      }
      cfg.prompt = cfg.prompt.trim();

      if (!hasReferenceImages && 'image_urls' in cfg) {
        delete cfg.image_urls;
      }
      if (!cfg.size) {
        delete cfg.size;
      }

      const generateRequest = buildOpenAIImageGenerateRequest(cfg);

      const editRequest = {
        action: 'edit',
        model: cfg?.model,
        prompt: cfg?.prompt,
        size: cfg?.size,
        quality: cfg?.quality,
        complexity: cfg?.complexity,
        markup: cfg?.markup,
        output_format: cfg?.output_format,
        frame_count: cfg?.frame_count,
        frame_duration_ms: cfg?.frame_duration_ms,
        image_urls: cfg?.image_urls || [],
        async: true
      } as IOpenAIImageEditRequest;

      let operation: Promise<unknown>;
      if (paymentMode === 'wallet') {
        const wallet = this.getWalletContext();
        if (!wallet) {
          ElMessage.warning(this.$t('common.x402Scenario.connectWalletFirst'));
          return;
        }
        operation = openaiimageOperator.generate(generateRequest, {
          mode: 'x402',
          x402: {
            wallet,
            confirm: (quote) => this.confirmWalletPayment(quote),
            identityToken: this.credential?.token
          }
        });
      } else {
        if (!ensureLoggedIn()) return;
        const token = this.credential?.token;
        if (!token) {
          console.error('no token specified');
          return;
        }
        operation = hasReferenceImages
          ? openaiimageOperator.edit(editRequest, { token })
          : openaiimageOperator.generate(generateRequest, { token });
      }

      ElMessage.info(this.$t('openaiimage.message.startingTask'));
      instrumentGeneration('openaiimage', operation)
        .then((response: any) => {
          const taskId = response?.data?.task_id;
          console.debug('task accepted', taskId);
          if (paymentMode === 'wallet' && !this.credential?.token && taskId && !this.walletTaskIds.includes(taskId)) {
            this.walletTaskIds.unshift(taskId);
          }
          ElMessage.success(this.$t('openaiimage.message.startTaskSuccess'));
        })
        .catch((error) => {
          if (error instanceof X402PaymentCancelledError) return;
          const response = error?.response?.data;
          if (showQuotaExhausted(error, 'openaiimage')) return;
          if (paymentMode === 'wallet') {
            ElMessage.error(this.$t('common.x402Scenario.paymentFailed'));
          } else {
            ElMessage.error(this.$t('openaiimage.message.startTaskFailed') + (response?.error?.message || ''));
          }
        })
        .finally(async () => {
          setTimeout(async () => {
            await this.onGetTasks();
            await this.onScrollDown();
          }, 1000);
        });
    },
    getWalletContext(): X402WalletContext | undefined {
      return resolveX402WalletContext((this as any).$wallet);
    },
    async confirmWalletPayment(quote: X402PaymentQuote): Promise<boolean> {
      return ElMessageBox.confirm(
        this.$t('common.x402Scenario.confirmPayment', { amount: quote.amountUsdc }),
        this.$t('order.message.x402ConfirmTitle'),
        {
          confirmButtonText: this.$t('order.message.x402WalletPayCta'),
          cancelButtonText: this.$t('common.button.cancel'),
          type: 'warning'
        }
      )
        .then(() => true)
        .catch(() => false);
    },
    getTasksScrollElement(): HTMLElement | undefined {
      const panel = this.$refs.recentPanel as any;
      return panel?.getScrollElement?.();
    },
    hasText(value: unknown): value is string {
      return typeof value === 'string' && value.trim().length > 0;
    }
  }
});
</script>
