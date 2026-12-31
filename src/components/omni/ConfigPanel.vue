<template>
  <div class="flex flex-col h-full">
    <div class="flex-1 overflow-y-auto p-5">
      <prompt-input class="mb-4" />
      <label class="scenario-option-row mb-4">
        <span class="scenario-field-label">{{ $t('omni.name.model') }}</span>
        <el-select v-model="selectedModel" :aria-label="$t('omni.name.model')">
          <el-option v-for="model in models" :key="model" :label="model" :value="model" />
        </el-select>
      </label>
      <label v-if="omni12 && config?.video_urls?.length" class="scenario-option-row mb-4">
        <span class="scenario-field-label">{{ $t('veo.name.action') }}</span>
        <el-select v-model="videoMode" :aria-label="$t('veo.name.action')">
          <el-option label="edit" value="edit" /><el-option label="extend" value="extend" />
        </el-select>
      </label>
      <label v-if="omni12 && (!config?.video_urls?.length || videoMode === 'extend')" class="scenario-option-row mb-4">
        <span class="scenario-field-label">{{ $t('omni.name.duration') }} (s)</span>
        <el-input-number
          v-model="duration"
          class="!w-full"
          :min="3"
          :max="config?.video_urls?.length ? 10 : 15"
          :precision="0"
        />
      </label>
      <ratio-selector class="mb-4" />
      <resolution-selector class="mb-4" />
      <reference-images-input v-if="!omni12 || !config?.video_urls?.length" class="mb-4" />
      <video-input v-if="!omni12 || !config?.image_urls?.length" class="mb-4" />
    </div>
    <div class="flex flex-col items-center justify-center px-5 pb-5">
      <scenario-payment-mode scenario="omni" />
      <service-pricing-summary v-if="!walletMode" :value="consumption" :service="service" />
      <el-button type="primary" class="btn w-full" round @click="onGenerate">
        <magic-icon class="mr-2" :size="'1em' as any" aria-hidden="true" focusable="false" />
        {{ $t('omni.button.generate') }}
      </el-button>
    </div>
  </div>
</template>

<script lang="ts">
import { MagicIcon } from '@acedatacloud/core/icons/components';
import { defineComponent } from 'vue';
import { ElButton, ElInputNumber, ElOption, ElSelect } from 'element-plus';
import { OMNI_12_MODEL, OMNI_DEFAULT_MODEL, OMNI_MODELS } from '@/constants';
import PromptInput from './config/PromptInput.vue';
import ResolutionSelector from './config/ResolutionSelector.vue';
import RatioSelector from './config/RatioSelector.vue';
import ReferenceImagesInput from './config/ReferenceImagesInput.vue';
import VideoInput from './config/VideoInput.vue';
import ServicePricingSummary from '../common/ServicePricingSummary.vue';
import { getConsumption } from '@/utils';
import ScenarioPaymentMode from '../common/ScenarioPaymentMode.vue';
import { isScenarioX402Enabled, scenarioPaymentState } from '@/utils/x402/scenarioPayment';
import { buildOmniRequest, omniOperator } from '@/operators/omni';

export default defineComponent({
  name: 'OmniConfigPanel',
  components: {
    ElButton,
    ElInputNumber,
    ElOption,
    ElSelect,
    MagicIcon,
    PromptInput,
    ResolutionSelector,
    RatioSelector,
    ReferenceImagesInput,
    VideoInput,
    ServicePricingSummary,
    ScenarioPaymentMode
  },
  emits: ['generate'],
  data() {
    return { quoteTimer: 0, quoteRunId: 0 };
  },
  computed: {
    models: () => OMNI_MODELS,
    omni12(): boolean {
      return this.selectedModel === OMNI_12_MODEL;
    },
    selectedModel: {
      get(): string {
        return this.config?.model || OMNI_DEFAULT_MODEL;
      },
      set(model: string) {
        const config = { ...this.config, model };
        if (model === OMNI_12_MODEL && config.image_urls?.length) delete config.video_urls;
        if (model !== OMNI_12_MODEL && !['720p', '1080p'].includes(config.resolution || '720p'))
          config.resolution = '720p';
        if (model !== OMNI_12_MODEL && config.image_urls) config.image_urls = config.image_urls.slice(0, 4);
        this.$store.commit('omni/setConfig', config);
      }
    },
    duration: {
      get(): number {
        return this.config?.duration ?? 10;
      },
      set(duration: number) {
        this.$store.commit('omni/setConfig', { ...this.config, duration });
      }
    },
    videoMode: {
      get(): string {
        return this.config?.generation_type === 'extend' ? 'extend' : 'edit';
      },
      set(generation_type: string) {
        this.$store.commit('omni/setConfig', {
          ...this.config,
          generation_type,
          duration: Math.min(this.duration, 10)
        });
      }
    },
    config() {
      return this.$store.state.omni?.config;
    },
    consumption() {
      return getConsumption(buildOmniRequest(this.config), this.service?.cost);
    },
    service() {
      return this.$store.state.omni?.service;
    },
    walletMode(): boolean {
      return isScenarioX402Enabled() && scenarioPaymentState('omni').mode === 'wallet';
    }
  },
  watch: {
    walletMode: {
      handler(enabled: boolean) {
        if (enabled) this.scheduleQuote();
      },
      immediate: true
    },
    config: {
      handler() {
        if (this.walletMode) this.scheduleQuote();
      },
      deep: true
    }
  },
  beforeUnmount() {
    window.clearTimeout(this.quoteTimer);
    this.quoteRunId += 1;
  },
  methods: {
    scheduleQuote() {
      window.clearTimeout(this.quoteTimer);
      this.quoteTimer = window.setTimeout(this.refreshQuote, 350);
    },
    async refreshQuote() {
      const state = scenarioPaymentState('omni');
      const runId = ++this.quoteRunId;
      state.quoteLoading = true;
      state.quoteUsdc = undefined;
      try {
        const quote = await omniOperator.quote(buildOmniRequest(this.config));
        if (runId === this.quoteRunId && state.mode === 'wallet') state.quoteUsdc = quote.amountUsdc;
      } catch (error) {
        console.warn('x402 quote failed', error);
      } finally {
        if (runId === this.quoteRunId) state.quoteLoading = false;
      }
    },
    onGenerate() {
      this.$emit('generate');
    }
  }
});
</script>
