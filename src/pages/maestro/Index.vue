<template>
  <layout>
    <template #config>
      <config-panel @generate="onGenerate" />
    </template>
    <template #result>
      <showcase-result-tabs service="maestro">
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
import Layout from '@/layouts/Maestro.vue';
import ConfigPanel from '@/components/maestro/ConfigPanel.vue';
import RecentPanel from '@/components/maestro/RecentPanel.vue';
import ShowcaseResultTabs from '@/components/common/ShowcaseResultTabs.vue';
import { buildMaestroRequest, maestroOperator } from '@/operators/maestro';
import { ensureLoggedIn } from '@/utils';
import { showcaseRecreateMixin } from '@/utils/showcaseRecreateMixin';
import { instrumentGeneration } from '@/plugins/telemetry';
import { Status } from '@/models';
import { ElMessage, ElMessageBox } from 'element-plus';

import { taskHistoryMixin } from '@/utils/taskHistoryMixin';
import { isScenarioX402Enabled, scenarioPaymentState } from '@/utils/x402/scenarioPayment';
import {
  X402PaymentCancelledError,
  type X402PaymentQuote,
  type X402WalletContext,
  resolveX402WalletContext
} from '@/operators/x402';
import { getGenerationInputError } from '@/utils/generationInput';
import { taskPollingMixin } from '@/utils/taskPollingMixin';

interface IData {
  job: number;
  loadingMore: boolean;
  fetchingTasks: boolean;
  walletTaskIds: string[];
}

export default defineComponent({
  name: 'MaestroIndex',
  components: {
    ConfigPanel,
    Layout,
    RecentPanel,
    ShowcaseResultTabs
  },
  mixins: [taskHistoryMixin('maestro'), showcaseRecreateMixin('maestro'), taskPollingMixin('maestro', false)],
  inject: ['initialized'],
  data(): IData {
    return {
      job: 0,
      loadingMore: false,
      fetchingTasks: false,
      walletTaskIds: []
    };
  },
  computed: {
    applicationsLoading() {
      return this.$store.state.maestro?.status?.getApplications === Status.Request;
    },
    tasksLoading() {
      return this.$store.state.maestro?.status?.getTasks === Status.Request || this.fetchingTasks;
    },
    credential() {
      return this.$store.state.maestro.credential;
    },
    config() {
      return this.$store.state.maestro.config;
    },
    tasks() {
      return this.$store.state.maestro.tasks;
    },
    walletMode(): boolean {
      return isScenarioX402Enabled() && scenarioPaymentState('maestro').mode === 'wallet';
    }
  },
  watch: {
    walletMode: {
      async handler(value: boolean, oldValue: boolean | undefined) {
        if (oldValue === undefined || value === oldValue) return;
        this.$store.commit('maestro/setTasks', undefined);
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
      await this.$store.dispatch('maestro/getService');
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
        return await this.$store.dispatch('maestro/getTasks', {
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
    async onGenerate() {
      const request = buildMaestroRequest(this.config);
      const inputError = getGenerationInputError('maestro', request);
      if (inputError) {
        ElMessage.error(this.$t(`common.message.${inputError}`));
        return;
      }
      let operation: Promise<unknown>;
      if (this.walletMode) {
        const wallet = this.getWalletContext();
        if (!wallet) {
          ElMessage.warning(this.$t('common.x402Scenario.connectWalletFirst'));
          return;
        }
        operation = maestroOperator.generate(request, {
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
        operation = maestroOperator.generate(request, { token });
      }
      ElMessage.info(this.$t('maestro.message.startingTask'));
      instrumentGeneration('maestro', operation)
        .then((response: any) => {
          const taskId = response?.data?.task_id;
          if (this.walletMode && !this.credential?.token && taskId && !this.walletTaskIds.includes(taskId)) {
            this.walletTaskIds.unshift(taskId);
          }
          ElMessage.success(this.$t('maestro.message.startTaskSuccess'));
        })
        .catch((error) => {
          if (error instanceof X402PaymentCancelledError) return;
          if (showQuotaExhausted(error, 'maestro')) return;
          if (this.walletMode) {
            ElMessage.error(this.$t('common.x402Scenario.paymentFailed'));
          } else {
            ElMessage.error(this.$t('maestro.message.startTaskFailed'));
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
