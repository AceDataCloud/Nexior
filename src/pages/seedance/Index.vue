<template>
  <layout>
    <template #config>
      <config-panel @generate="onGenerate" />
    </template>
    <template #result>
      <showcase-result-tabs service="seedance">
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
import { defineComponent } from 'vue';
import Layout from '@/layouts/Seedance.vue';
import ConfigPanel from '@/components/seedance/ConfigPanel.vue';
import RecentPanel from '@/components/seedance/RecentPanel.vue';
import ShowcaseResultTabs from '@/components/common/ShowcaseResultTabs.vue';
import { seedanceOperator } from '@/operators/seedance';
import { instrumentGeneration } from '@/plugins/telemetry';
import { Status } from '@/models';
import { ElMessage, ElMessageBox } from 'element-plus';
import { ISeedanceTask } from '@/models';
import { taskHistoryMixin } from '@/utils/taskHistoryMixin';
import { normalizeSeedanceRequest } from '@/utils/seedance';
import { showcaseRecreateMixin } from '@/utils/showcaseRecreateMixin';
import { ensureLoggedIn, ensureNoPendingUpload, uploadTrackerProviderMixin } from '@/utils';
import { showQuotaExhausted } from '@/utils/quotaExhausted';
import { isScenarioX402Enabled, scenarioPaymentState } from '@/utils/x402/scenarioPayment';
import {
  X402PaymentCancelledError,
  type X402PaymentQuote,
  type X402WalletContext,
  resolveX402WalletContext
} from '@/operators/x402';
import { taskPollingMixin } from '@/utils/taskPollingMixin';

interface IData {
  task: ISeedanceTask | undefined;
  job: number;
  loadingMore: boolean;
  fetchingTasks: boolean;
  walletTaskIds: string[];
}

export default defineComponent({
  name: 'SeedanceIndex',
  components: {
    ConfigPanel,
    Layout,
    RecentPanel,
    ShowcaseResultTabs
  },
  mixins: [
    taskHistoryMixin('seedance'),
    uploadTrackerProviderMixin,
    showcaseRecreateMixin('seedance'),
    taskPollingMixin('seedance')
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
      return this.$store.state.seedance?.status?.getApplications === Status.Request;
    },
    tasksLoading() {
      return this.$store.state.seedance?.status?.getTasks === Status.Request || this.fetchingTasks;
    },
    credential() {
      return this.$store.state.seedance?.credential;
    },
    config() {
      return this.$store.state.seedance?.config;
    },
    tasks() {
      return this.$store.state.seedance?.tasks;
    },
    walletMode(): boolean {
      return isScenarioX402Enabled() && scenarioPaymentState('seedance').mode === 'wallet';
    }
  },
  watch: {
    walletMode: {
      async handler(value: boolean, oldValue: boolean | undefined) {
        if (oldValue === undefined || value === oldValue) return;
        this.$store.commit('seedance/setTasks', undefined);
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
      await this.$store.dispatch('seedance/getService');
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
        return await this.$store.dispatch('seedance/getTasks', {
          limit,
          createdAtMin,
          createdAtMax,
          cursor,
          replace,
          ...(this.walletMode && !this.credential?.token ? { mode: 'x402', ids: this.walletTaskIds } : {})
        });
      } finally {
        this.fetchingTasks = false;
      }
    },
    async onGenerate(estimatedConsumption?: number) {
      const { request, reject } = normalizeSeedanceRequest(this.config);
      if (reject) {
        const key =
          reject === 'generationInputRequired'
            ? 'common.message.generationInputRequired'
            : `seedance.message.${reject}`;
        ElMessage.warning(this.$t(key));
        return;
      }
      if (
        !ensureNoPendingUpload(
          this.uploadTracker,
          (k) => this.$t(k) as string,
          (m) => ElMessage.warning(m)
        )
      ) {
        return;
      }
      if (!request) {
        return;
      }

      let operation: Promise<unknown>;
      if (this.walletMode) {
        const wallet = this.getWalletContext();
        if (!wallet) {
          ElMessage.warning(this.$t('common.x402Scenario.connectWalletFirst'));
          return;
        }
        operation = seedanceOperator.generate(request, {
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
        operation = seedanceOperator.generate(request, { token });
      }
      const startingMessage = ElMessage.info(this.$t('seedance.message.startingTask'));
      instrumentGeneration('seedance', operation)
        .then((response: any) => {
          startingMessage.close();
          const taskId = response?.data?.task_id;
          if (this.walletMode && !this.credential?.token && taskId && !this.walletTaskIds.includes(taskId)) {
            this.walletTaskIds.unshift(taskId);
          }
          ElMessage.success(this.$t('seedance.message.startTaskSuccess'));
        })
        .catch((error) => {
          startingMessage.close();
          const response = error?.response?.data;
          if (error instanceof X402PaymentCancelledError) return;
          if (showQuotaExhausted(error, 'seedance', estimatedConsumption)) return;
          if (this.walletMode) {
            ElMessage.error(this.$t('common.x402Scenario.paymentFailed'));
          } else {
            ElMessage.error(this.$t('seedance.message.startTaskFailed') + (response?.error?.message || ''));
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
