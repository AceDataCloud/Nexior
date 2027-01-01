<template>
  <layout>
    <template #config>
      <config-panel @generate="onGenerate" />
    </template>
    <template #result>
      <showcase-result-tabs service="grok">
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
import Layout from '@/layouts/GrokVideo.vue';
import ConfigPanel from '@/components/grokvideo/ConfigPanel.vue';
import RecentPanel from '@/components/grokvideo/RecentPanel.vue';
import ShowcaseResultTabs from '@/components/common/ShowcaseResultTabs.vue';
import { buildGrokVideoRequest, grokvideoOperator } from '@/operators/grokvideo';
import { instrumentGeneration } from '@/plugins/telemetry';
import { IGrokVideoTask, Status } from '@/models';
import { ElMessage, ElMessageBox } from 'element-plus';
import { isGrokVideoImageOnlyModel, isSelectableGrokVideoModel } from '@/constants';
import { taskHistoryMixin } from '@/utils/taskHistoryMixin';
import { uploadTrackerProviderMixin, ensureNoPendingUpload, ensureLoggedIn } from '@/utils';
import { showcaseRecreateMixin } from '@/utils/showcaseRecreateMixin';
import { isScenarioX402Enabled, scenarioPaymentState } from '@/utils/x402/scenarioPayment';
import {
  X402PaymentCancelledError,
  type X402PaymentQuote,
  type X402WalletContext,
  resolveX402WalletContext
} from '@/operators/x402';
import { taskPollingMixin } from '@/utils/taskPollingMixin';

interface IData {
  task: IGrokVideoTask | undefined;
  job: number;
  loadingMore: boolean;
  fetchingTasks: boolean;
  walletTaskIds: string[];
}

export default defineComponent({
  name: 'GrokVideoIndex',
  components: {
    ConfigPanel,
    Layout,
    RecentPanel,
    ShowcaseResultTabs
  },
  mixins: [
    taskHistoryMixin('grokvideo'),
    uploadTrackerProviderMixin,
    showcaseRecreateMixin('grokvideo'),
    taskPollingMixin('grokvideo')
  ],
  inject: ['initialized'],
  data(): IData {
    return {
      task: undefined,
      job: 0,
      loadingMore: false,
      fetchingTasks: false,
      walletTaskIds: []
    };
  },
  computed: {
    applicationsLoading() {
      return this.$store.state.grokvideo?.status?.getApplications === Status.Request;
    },
    tasksLoading() {
      return this.$store.state.grokvideo?.status?.getTasks === Status.Request || this.fetchingTasks;
    },
    credential() {
      return this.$store.state.grokvideo?.credential;
    },
    config() {
      return this.$store.state.grokvideo?.config;
    },
    tasks() {
      return this.$store.state.grokvideo?.tasks;
    },
    walletMode(): boolean {
      return isScenarioX402Enabled() && scenarioPaymentState('grokvideo').mode === 'wallet';
    }
  },
  watch: {
    walletMode: {
      async handler(value: boolean, oldValue: boolean | undefined) {
        if (oldValue === undefined || value === oldValue) return;
        this.$store.commit('grokvideo/setTasks', undefined);
        if (value && !this.job) this.job = window.setInterval(this.onPollTasks, 5000);
        if (!value && !this.credential?.token) {
          window.clearInterval(this.job);
          this.job = 0;
          await this.onScrollDown();
          return;
        }
        await this.onGetTasks();
        await this.onScrollDown();
      }
    },
    initialized: {
      async handler(newValue) {
        if (newValue) {
          await this.onGetTasks({ replace: true });
          await this.onScrollDown();
          if (!this.job) this.job = window.setInterval(this.onPollTasks, 5000);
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
      await this.$store.dispatch('grokvideo/getService');
    },
    async onScrollDown() {
      await this.$nextTick();
      const el = this.getTasksScrollElement();
      if (el) {
        el.scrollTop = el.scrollHeight;
      }
    },
    async onGetTasks(payload?: { limit?: number; createdAtMin?: number; createdAtMax?: number; replace?: boolean }) {
      if (this.applicationsLoading || this.fetchingTasks) {
        return;
      }
      const { limit = 5, createdAtMin, createdAtMax, replace } = this.historyQuery(payload);
      this.fetchingTasks = true;
      try {
        return await this.$store.dispatch('grokvideo/getTasks', {
          limit,
          createdAtMin,
          createdAtMax,
          replace,
          ...(this.walletMode && !this.credential?.token ? { mode: 'x402', ids: this.walletTaskIds } : {})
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
      // Replaying a retired model requires an explicit new choice, never a paid substitution.
      if (!isSelectableGrokVideoModel(this.config?.model)) {
        ElMessage.warning(this.$t('grokvideo.description.model'));
        return;
      }
      const request = buildGrokVideoRequest(this.config);
      const hasImage = !!request.image_url;
      // grok-imagine-video-1.5:official is image-to-video only.
      if (isGrokVideoImageOnlyModel(request.model) && !hasImage) {
        ElMessage.warning(this.$t('grokvideo.message.modelRequiresImage'));
        return;
      }
      // Text-to-video needs a prompt when no image is provided.
      if (!hasImage && !request.prompt) {
        ElMessage.warning(this.$t('grokvideo.message.promptOrImageRequired'));
        return;
      }

      let operation: Promise<unknown>;
      if (this.walletMode) {
        const wallet = this.getWalletContext();
        if (!wallet) {
          ElMessage.warning(this.$t('common.x402Scenario.connectWalletFirst'));
          return;
        }
        operation = grokvideoOperator.generate(request, {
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
        if (!token) return;
        operation = grokvideoOperator.generate(request, { token });
      }
      ElMessage.info(this.$t('grokvideo.message.startingTask'));
      instrumentGeneration('grokvideo', operation)
        .then((response: any) => {
          const taskId = response?.data?.task_id;
          if (this.walletMode && !this.credential?.token && taskId && !this.walletTaskIds.includes(taskId)) {
            this.walletTaskIds.unshift(taskId);
          }
          ElMessage.success(this.$t('grokvideo.message.startTaskSuccess'));
        })
        .catch((error) => {
          const response = error?.response?.data;
          if (error instanceof X402PaymentCancelledError) return;
          if (showQuotaExhausted(error, 'grokvideo')) return;
          if (this.walletMode) {
            ElMessage.error(this.$t('common.x402Scenario.paymentFailed'));
          } else {
            ElMessage.error(this.$t('grokvideo.message.startTaskFailed') + (response?.error?.message || ''));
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
    }
  }
});
</script>
