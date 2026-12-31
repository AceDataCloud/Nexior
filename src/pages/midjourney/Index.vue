<template>
  <layout>
    <template #config>
      <config-panel @generate="onGenerate" />
    </template>
    <template #results>
      <task-history-toolbar
        :date="historyDate"
        :busy="historyBusy"
        :has-more="historyHasMore"
        :error="historyError"
        @date-change="onHistoryDateChange"
        @load-more="onReachTop"
      />
      <task-list ref="taskList" :loading="loadingMore || historyChanging" @custom="onCustom" @reach-top="onReachTop" />
    </template>
  </layout>
</template>

<script lang="ts">
import { showQuotaExhausted } from '@/utils/quotaExhausted';
import { defineComponent } from 'vue';
import Layout from '@/layouts/Midjourney.vue';
import ConfigPanel from '@/components/midjourney/ConfigPanel.vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import {
  buildMidjourneyCustomRequest,
  buildMidjourneyDescribeRequest,
  buildMidjourneyImagineRequest,
  buildMidjourneyVideosRequest,
  midjourneyOperator
} from '@/operators/midjourney';
import { instrumentGeneration } from '@/plugins/telemetry';
import TaskList from '@/components/midjourney/tasks/TaskList.vue';

import { MidjourneyVideosAction, Status } from '@/models';
import {
  IMidjourneyImagineRequest,
  IMidjourneyVideosRequest,
  MidjourneyImagineAction,
  IMidjourneyDescribeRequest
} from '@/models';

import { taskHistoryMixin } from '@/utils/taskHistoryMixin';
import { uploadTrackerProviderMixin, ensureNoPendingUpload, ensureLoggedIn } from '@/utils';
import { isScenarioX402Enabled, scenarioPaymentState } from '@/utils/x402/scenarioPayment';
import {
  X402PaymentCancelledError,
  type OperatorRequestOptions,
  type X402PaymentQuote,
  type X402WalletContext,
  resolveX402WalletContext
} from '@/operators/x402';
import { taskPollingMixin } from '@/utils/taskPollingMixin';

interface IData {
  operating: boolean;
  job: number;
  loadingMore: boolean;
  fetchingTasks: boolean;
  walletTaskIds: string[];
}

export default defineComponent({
  name: 'MidjourneyIndex',
  components: {
    ConfigPanel,
    TaskList,
    Layout
  },
  mixins: [taskHistoryMixin('midjourney'), uploadTrackerProviderMixin, taskPollingMixin('midjourney')],
  inject: ['initialized'],
  data(): IData {
    return {
      operating: false,
      job: 0,
      loadingMore: false,
      fetchingTasks: false,
      walletTaskIds: []
    };
  },
  computed: {
    tasks() {
      return this.$store.state.midjourney.tasks;
    },
    credential() {
      return this.$store.state.midjourney.credential;
    },
    config() {
      return this.$store.state.midjourney.config;
    },
    loading() {
      return this.$store.state.midjourney.status.getApplications === Status.Request;
    },
    tasksLoading() {
      return this.$store.state.midjourney.status.getTasks === Status.Request || this.fetchingTasks;
    },
    application() {
      return this.$store.state.midjourney.application;
    },
    walletMode(): boolean {
      return isScenarioX402Enabled() && scenarioPaymentState('midjourney').mode === 'wallet';
    }
  },
  watch: {
    walletMode: {
      async handler(value: boolean, oldValue: boolean | undefined) {
        if (oldValue === undefined || value === oldValue) return;
        this.$store.commit('midjourney/setTasks', undefined);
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
    tasks: {
      handler(value, oldValue) {
        // scroll down if new tasks are added
        if (value?.items?.length > oldValue?.items?.length) {
          console.debug('new tasks detected');
          // this.onScrollDown();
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
      console.debug('start onGetService');
      await this.$store.dispatch('midjourney/getService');
      console.debug('end onGetService');
    },
    async onGetApplication() {
      console.debug('start onGetApplications');
      await this.$store.dispatch('midjourney/getApplications');
      console.debug('end onGetApplications');
      await this.onGetTasks();
    },
    async onStartImagineTask(request: IMidjourneyImagineRequest) {
      if (!request.prompt?.trim() && request.action === MidjourneyImagineAction.GENERATE) {
        ElMessage.error(this.$t('midjourney.message.promptRequired'));
        return;
      }
      await this.startPaidTask(
        (options) => midjourneyOperator.imagine(request, options),
        'midjourney.message.startTaskSuccess',
        'midjourney.message.startTaskFailed'
      );
    },
    async onStartVideosTask(request: IMidjourneyVideosRequest) {
      if (!request.prompt?.trim()) {
        ElMessage.error(this.$t('midjourney.message.promptRequired'));
        return;
      }
      // Midjourney video generation is image-to-video only; pure text-to-video is not supported.
      // For action=extend, image_url is replaced by video_id.
      if (request.action !== MidjourneyVideosAction.EXTEND && !request.image_url) {
        ElMessage.error(this.$t('midjourney.message.imageUrlRequired'));
        return;
      }
      await this.startPaidTask(
        (options) => midjourneyOperator.videos(request, options),
        'midjourney.message.startVideosTaskSuccess',
        'midjourney.message.startVideosTaskFailed'
      );
    },
    async onStartDescribeTask(request: IMidjourneyDescribeRequest) {
      await this.startPaidTask(
        (options) => midjourneyOperator.describe(request, options),
        'midjourney.message.startDescribeTaskSuccess',
        'midjourney.message.startDescribeTaskFailed'
      );
    },
    async onCustom(payload: { image_id: string; action: MidjourneyImagineAction }) {
      const request = buildMidjourneyCustomRequest(this.config, payload);
      this.onStartImagineTask(request);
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
      console.debug('onGenerate', this.config);
      if (this.config?.type === 'videos') {
        const request = buildMidjourneyVideosRequest(this.config);
        await this.onStartVideosTask(request);
      } else if (this.config?.type === 'imagine') {
        const request = buildMidjourneyImagineRequest(this.config);
        await this.onStartImagineTask(request);
      } else if (this.config?.type === 'describe') {
        if (!this.config?.image_url) {
          ElMessage.error(this.$t('midjourney.message.imageUrlRequired'));
          return;
        }
        const request = buildMidjourneyDescribeRequest(this.config);
        await this.onStartDescribeTask(request);
      }
    },
    paymentOptions(): OperatorRequestOptions | undefined {
      if (!this.walletMode) {
        if (!ensureLoggedIn()) return undefined;
        const token = this.credential?.token;
        return token ? { token } : undefined;
      }
      const wallet = this.getWalletContext();
      if (!wallet) {
        ElMessage.warning(this.$t('common.x402Scenario.connectWalletFirst'));
        return undefined;
      }
      return {
        mode: 'x402',
        x402: {
          wallet,
          confirm: (quote) => this.confirmWalletPayment(quote),
          identityToken: this.credential?.token
        }
      };
    },
    async startPaidTask(
      submit: (options: OperatorRequestOptions) => Promise<unknown>,
      successKey: string,
      failureKey: string
    ) {
      const options = this.paymentOptions();
      if (!options) return;
      ElMessage.info(this.$t('midjourney.message.startingTask'));
      try {
        const response: any = await instrumentGeneration('midjourney', submit(options));
        const taskId = response?.data?.task_id;
        if (this.walletMode && !this.credential?.token && taskId && !this.walletTaskIds.includes(taskId)) {
          this.walletTaskIds.unshift(taskId);
        }
        ElMessage.success(this.$t(successKey));
      } catch (error: any) {
        if (error instanceof X402PaymentCancelledError) return;
        if (showQuotaExhausted(error, 'midjourney')) return;
        if (this.walletMode) {
          ElMessage.error(this.$t('common.x402Scenario.paymentFailed'));
        } else {
          ElMessage.error(this.$t(failureKey) + (error?.response?.data?.error?.message || ''));
        }
      } finally {
        setTimeout(async () => {
          await this.onGetTasks();
          await this.onScrollDown();
        }, 1000);
      }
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
      if (this.loading || this.fetchingTasks) {
        console.debug('loading');
        return;
      }
      console.debug('start onGetTasks', payload);
      const { limit = 5, createdAtMin, createdAtMax, cursor, replace } = this.historyQuery(payload);
      console.debug('limit', limit, 'createdAtMin', createdAtMin, 'createdAtMax', createdAtMax);
      this.fetchingTasks = true;
      try {
        return await this.$store.dispatch('midjourney/getTasks', {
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
      // return await this.$store.dispatch('midjourney/getTasks', {
      //   limit: 30,
      //   offset: 0
      // });
    },
    getTasksScrollElement(): HTMLElement | undefined {
      const list = this.$refs.taskList as any;
      return list?.getScrollElement?.();
    }
  }
});
</script>
