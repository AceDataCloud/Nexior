<template>
  <layout>
    <template #config>
      <config-panel @generate="onGenerateAudio" />
    </template>
    <template #result>
      <showcase-result-tabs service="suno">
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
          <recent-panel
            ref="recentPanel"
            class="panel recent"
            :loading="loadingMore || loadingAll || historyChanging"
            @reach-top="onReachTop"
            @load-all="onLoadAll"
            @wallet-task="onWalletTask"
          />
        </template>
      </showcase-result-tabs>
    </template>
    <template #preview>
      <preview-panel />
    </template>
  </layout>
</template>

<script lang="ts">
import { defineComponent } from 'vue';
import Layout from '@/layouts/Suno.vue';
import { applicationOperator } from '@/operators';
import { buildSunoAudioRequest, sunoOperator } from '@/operators/suno';
import { IApplicationDetailResponse, ISunoAudioRequest, Status } from '@/models';
import { ElMessage, ElMessageBox } from 'element-plus';
import { ISunoTask } from '@/models';
import { ERROR_CODE_DUPLICATION } from '@/constants';
import { instrumentGeneration } from '@/plugins/telemetry';
import ConfigPanel from '@/components/suno/ConfigPanel.vue';
import RecentPanel from '@/components/suno/RecentPanel.vue';
import ShowcaseResultTabs from '@/components/common/ShowcaseResultTabs.vue';
import PreviewPanel from '@/components/suno/PreviewPanel.vue';
import { taskHistoryMixin } from '@/utils/taskHistoryMixin';
import { uploadTrackerProviderMixin, ensureNoPendingUpload, ensureLoggedIn } from '@/utils';
import { showcaseRecreateMixin } from '@/utils/showcaseRecreateMixin';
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
  task: ISunoTask | undefined;
  job: number;
  loadingMore: boolean;
  loadingAll: boolean;
  fetchingTasks: boolean;
  walletTaskIds: string[];
}

export default defineComponent({
  name: 'SunoIndex',
  components: {
    Layout,
    ConfigPanel,
    RecentPanel,
    ShowcaseResultTabs,
    PreviewPanel
  },
  mixins: [
    taskHistoryMixin('suno'),
    uploadTrackerProviderMixin,
    showcaseRecreateMixin('suno'),
    taskPollingMixin('suno')
  ],
  inject: ['initialized'],
  data(): IData {
    return {
      task: undefined,
      job: 0,
      loadingMore: false,
      loadingAll: false,
      fetchingTasks: false,
      walletTaskIds: []
    };
  },
  computed: {
    applicationsLoading() {
      return this.$store.state.suno?.status?.getApplications === Status.Request;
    },
    tasksLoading() {
      return this.$store.state.suno?.status?.getTasks === Status.Request || this.fetchingTasks;
    },
    service() {
      return this.$store.state.suno.service;
    },
    credential() {
      return this.$store.state.suno.credential;
    },
    config() {
      return this.$store.state.suno.config;
    },
    initializing() {
      return this.$store.state.suno.status.getApplications === Status.Request;
    },
    needApply() {
      return this.$store.state.suno.status.getApplications === Status.Success && !this.application;
    },
    application() {
      return this.$store.state.suno.application;
    },
    tasks() {
      return this.$store.state.suno.tasks;
    },
    applications() {
      return this.$store.state.suno.applications;
    },
    walletMode(): boolean {
      return isScenarioX402Enabled() && scenarioPaymentState('suno').mode === 'wallet';
    }
  },
  watch: {
    walletMode: {
      async handler(value: boolean, oldValue: boolean | undefined) {
        if (oldValue === undefined || value === oldValue) return;
        this.$store.commit('suno/setTasks', undefined);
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
          // this.onScrollDown();
        }
      },
      deep: true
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
    // Pull the user's full task history (older pages) so client-side
    // search/filter cover everything, not just the loaded pages. Triggered
    // once when the user first searches/filters.
    async onLoadAll() {
      if (this.walletMode && !this.credential?.token) return;
      if (this.loadingAll) {
        return;
      }
      this.loadingAll = true;
      try {
        // Bounded loop — each pass fetches the page older than the current
        // oldest item; stop when no progress is made or at the cap.
        for (let guard = 0; guard < 100; guard++) {
          // Wait for any in-flight fetch (the 5s poll or pagination) to settle,
          // otherwise onGetTasks early-returns on its fetchingTasks guard and we
          // would mistake the no-op for end-of-history.
          for (let waits = 0; (this.fetchingTasks || this.applicationsLoading) && waits < 50; waits++) {
            await new Promise((resolve) => setTimeout(resolve, 100));
          }
          const items = this.tasks?.items ?? [];
          const oldest = items[0];
          if (!oldest?.created_at) {
            break;
          }
          const before = items.length;
          const cursor = this.$store.state.suno?.tasks?.nextCursor;
          if (cursor === null) {
            this.historyExhausted = true;
            break;
          }
          await this.onGetTasks(cursor ? { cursor } : { createdAtMax: oldest.created_at });
          const next = this.$store.state.suno?.tasks?.nextCursor;
          if (cursor ? !next || next === cursor : (this.tasks?.items?.length ?? 0) <= before) {
            this.historyExhausted = true;
            break;
          }
        }
      } finally {
        this.loadingAll = false;
      }
    },
    async onGetService() {
      await this.$store.dispatch('suno/getService');
    },
    async onGetApplication() {
      await this.$store.dispatch('suno/getApplications');
      await this.onGetTasks();
    },
    onApply() {
      applicationOperator
        .create({
          // @ts-ignore
          application: this.application
        })
        .then(({ data: data }: { data: IApplicationDetailResponse }) => {
          this.application = data;
          ElMessage.success(this.$t('application.message.applySuccessfully'));
        })
        .catch((error) => {
          if (error?.response?.data?.code === ERROR_CODE_DUPLICATION) {
            ElMessage.error(this.$t('application.message.alreadyApplied'));
          }
        });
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
        return await this.$store.dispatch('suno/getTasks', {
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
    async onGenerateAudio() {
      if (
        !ensureNoPendingUpload(
          this.uploadTracker,
          (k) => this.$t(k) as string,
          (m) => ElMessage.warning(m)
        )
      ) {
        return;
      }
      const request = buildSunoAudioRequest(this.config);
      if (
        request.action === 'inspo' &&
        (!request.audio_urls?.length ||
          request.audio_urls.length > 4 ||
          request.audio_urls.some((url) => !/^https?:\/\/\S+$/i.test(url)))
      ) {
        ElMessage.error(this.$t('suno.message.inspoReferencesRequired'));
        return;
      }
      if (
        request.action === 'mashup' &&
        (request.mashup_audio_ids?.length !== 2 || new Set(request.mashup_audio_ids).size !== 2)
      ) {
        ElMessage.error(this.$t('suno.message.mashupReferencesRequired'));
        return;
      }
      if (!this.hasSunoInput(request)) {
        ElMessage.error(this.$t('suno.message.promptRequired'));
        return;
      }
      if (this.hasText(request.prompt)) {
        request.prompt = request.prompt.trim();
      }
      const customModelId = this.config?.custom_model_id;
      const usesCustomModel =
        !!this.config?.custom && !!customModelId && (!this.config?.action || this.config.action === 'generate');
      const operation = usesCustomModel
        ? this.createCustomModelOperation(customModelId, request)
        : this.createPaymentOperation((options) => sunoOperator.audio(request, options));
      if (!operation) return;
      ElMessage.info(this.$t('suno.message.startingTask'));
      try {
        const response = await instrumentGeneration('suno', operation);
        this.onWalletTask(response?.data?.task_id);
        ElMessage.success(this.$t('suno.message.startTaskSuccess'));
      } catch (error: any) {
        if (error instanceof X402PaymentCancelledError) return;
        if (this.walletMode) ElMessage.error(this.$t('common.x402Scenario.paymentFailed'));
        else ElMessage.error(error?.response?.data?.error?.message || this.$t('suno.message.startTaskFailed'));
      } finally {
        setTimeout(async () => {
          await this.onGetTasks();
          await this.onScrollDown();
        }, 1000);
      }
    },
    createCustomModelOperation(customModelId: string, request: ISunoAudioRequest): Promise<any> | undefined {
      if (this.walletMode) {
        ElMessage.error(this.$t('suno.customModel.creditsOnly'));
        return undefined;
      }
      if (!ensureLoggedIn()) return undefined;
      const token = this.credential?.token;
      if (!token) return undefined;
      return sunoOperator.generateWithCustomModel(
        {
          action: 'generate',
          id: customModelId,
          lyric: request.lyric,
          lyric_prompt: request.lyric_prompt,
          style: request.style,
          negative_tags: request.negative_tags,
          title: request.title,
          instrumental: request.instrumental,
          vocal_gender: request.vocal_gender,
          weirdness: request.weirdness,
          style_influence: request.style_influence,
          duration: request.duration,
          async: true
        },
        { token }
      );
    },
    createPaymentOperation(submit: (options: OperatorRequestOptions) => Promise<any>): Promise<any> | undefined {
      if (!this.walletMode) {
        if (!ensureLoggedIn()) return undefined;
        const token = this.credential?.token;
        return token ? submit({ token }) : undefined;
      }
      const wallet = this.getWalletContext();
      if (!wallet) {
        ElMessage.warning(this.$t('common.x402Scenario.connectWalletFirst'));
        return undefined;
      }
      return submit({
        mode: 'x402',
        x402: { wallet, confirm: (quote) => this.confirmWalletPayment(quote), identityToken: this.credential?.token }
      });
    },
    onWalletTask(taskId: string | undefined) {
      if (this.walletMode && !this.credential?.token && taskId && !this.walletTaskIds.includes(taskId))
        this.walletTaskIds.unshift(taskId);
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
    },
    hasSunoInput(request: ISunoAudioRequest): boolean {
      const textFields = [request.prompt, request.lyric, request.lyric_prompt, request.style, request.title];
      return (
        textFields.some((value) => this.hasText(value)) ||
        this.hasText(request.audio_id) ||
        (Array.isArray(request.mashup_audio_ids) && request.mashup_audio_ids.length > 0) ||
        (Array.isArray(request.audio_urls) && request.audio_urls.length > 0)
      );
    }
  }
});
</script>

<style lang="scss" scoped>
.status {
  margin-bottom: 10px;
}

.panel {
  &.detail {
    width: 100%;
    flex: 1;
    overflow-y: scroll;
  }
  &.recent {
    height: 100%;
    width: 100%;
    margin-bottom: 10px;
    position: relative;
    justify-content: initial;
  }
  &.operation {
    position: relative;
  }
}
</style>
