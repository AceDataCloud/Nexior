<template>
  <div class="flex flex-col h-full">
    <div class="flex-1 min-h-0 overflow-hidden">
      <el-tabs v-model="type" class="demo-tabs scenario-tabs scenario-tabs--scrollable">
        <el-tab-pane :label="$t('midjourney.tab.images')" name="imagine">
          <div class="p-5">
            <model-selector class="mb-2" />
            <prompt-input class="mb-4" />
            <reference-image class="mb-4" />
            <ratio-selector class="mb-4" />
            <quality-selector v-if="!['8.1', '9'].includes(config?.version || '')" class="mb-4" />
            <version-selector v-if="!isNiji" class="mb-4" />
            <hd-selector v-if="usesHd && !isNiji" class="mb-4" />
            <elements-selector class="mb-2" />
            <advanced-selector class="mb-2" />
            <div v-show="config?.advanced">
              <stylize-selector class="mb-2" />
              <weird-selector class="mb-2" />
              <chaos-selector class="mb-2" />
              <image-weight-selector v-if="!usesHd" class="mb-2" />
              <style-selector class="mb-2" />
            </div>
          </div>
        </el-tab-pane>
        <el-tab-pane :label="$t('midjourney.tab.videos')" name="videos">
          <div class="p-5">
            <video-from-input v-show="config?.action === 'extend'" class="mb-4" />
            <image-url-input class="mb-4" />
            <end-image-url-input class="mb-4" />
            <loop-selector class="mb-2" />
            <resolution-selector class="mb-4" />
            <prompt-input class="mb-4" />
          </div>
        </el-tab-pane>
        <el-tab-pane :label="$t('midjourney.tab.describe')" name="describe">
          <div class="p-5">
            <image-url-input2 class="mb-4" />
          </div>
        </el-tab-pane>
      </el-tabs>
    </div>
    <div class="flex flex-col px-5 pb-5">
      <scenario-payment-mode scenario="midjourney" />
      <service-pricing-summary v-if="!walletMode" :value="consumption" :service="service" />
      <div class="flex gap-1">
        <mode-selector v-if="type !== 'describe'" />
        <el-button
          v-if="config.action === 'extend'"
          type="primary"
          class="btn w-full"
          round
          :disabled="!canGenerate"
          @click="$emit('generate')"
        >
          {{ $t('midjourney.button.extend') }}
        </el-button>
        <el-button v-else type="primary" class="btn w-full" round :disabled="!canGenerate" @click="$emit('generate')">
          {{ $t('midjourney.button.generate') }}
        </el-button>
      </div>
    </div>
  </div>
</template>

<script lang="ts">
import { defineComponent } from 'vue';
import RatioSelector from './config/RatioSelector.vue';
import AdvancedSelector from './config/AdvancedSelector.vue';
import LoopSelector from './config/LoopSelector.vue';
import VersionSelector from './config/VersionSelector.vue';
import HdSelector from './config/HdSelector.vue';
import ImageUrlInput from './config/ImageUrlInput.vue';
import EndImageUrlInput from './config/EndImageUrlInput.vue';
import ImageUrlInput2 from './config/ImageUrlInput2.vue';
import StylizeSelector from './config/StylizeSelector.vue';
import ChaosSelector from './config/ChaosSelector.vue';
import ModelSelector from './config/ModelSelector.vue';
import QualitySelector from './config/QualitySelector.vue';
import ResolutionSelector from './config/ResolutionSelector.vue';
import ImageWeightSelector from './config/ImageWeightSelector.vue';
import WeirdSelector from './config/WeirdSelector.vue';
import VideoFromInput from './config/VideoFromInput.vue';
import StyleSelector from './config/StyleSelector.vue';
import ElementsSelector from './config/ElementsSelector.vue';
import ModeSelector from './config/ModeSelector2.vue';
import PromptInput from './config/PromptInput.vue';
import ReferenceImage from './config/ReferenceImage.vue';
import { ElButton, ElTabs, ElTabPane } from 'element-plus';
import ServicePricingSummary from '../common/ServicePricingSummary.vue';
import { getConsumption } from '@/utils';
import { MIDJOURNEY_DEFAULT_TYPE } from '@/constants';
import ScenarioPaymentMode from '../common/ScenarioPaymentMode.vue';
import { isScenarioX402Enabled, scenarioPaymentState } from '@/utils/x402/scenarioPayment';
import {
  buildMidjourneyDescribeRequest,
  buildMidjourneyImagineRequest,
  buildMidjourneyVideosRequest,
  midjourneyOperator
} from '@/operators/midjourney';
import { canSubmitGeneration } from '@/utils/generationInput';

export default defineComponent({
  name: 'ConfigPanel',
  components: {
    ElButton,
    PromptInput,
    ModeSelector,
    ModelSelector,
    ElementsSelector,
    StyleSelector,
    QualitySelector,
    RatioSelector,
    VersionSelector,
    HdSelector,
    StylizeSelector,
    AdvancedSelector,
    ChaosSelector,
    WeirdSelector,
    ImageWeightSelector,
    ReferenceImage,
    ImageUrlInput,
    EndImageUrlInput,
    LoopSelector,
    ResolutionSelector,
    ImageUrlInput2,
    ServicePricingSummary,
    VideoFromInput,
    ElTabs,
    ElTabPane,
    ScenarioPaymentMode
  },
  emits: ['generate'],
  data() {
    return { quoteTimer: 0, quoteRunId: 0 };
  },
  computed: {
    canGenerate(): boolean {
      if (this.type === 'describe') return Boolean(this.config?.image_url);
      if (this.type === 'videos') {
        return canSubmitGeneration('midjourney-videos', buildMidjourneyVideosRequest(this.config));
      }
      return canSubmitGeneration('midjourney-imagine', buildMidjourneyImagineRequest(this.config));
    },
    config() {
      return this.$store.state.midjourney.config;
    },
    usesHd(): boolean {
      return ['8', '8.1', '8.2', '9'].includes(this.config?.version || '');
    },
    isNiji(): boolean {
      return !!this.config?.model?.includes('niji');
    },
    type: {
      get() {
        return this.$store.state.midjourney.config.type || MIDJOURNEY_DEFAULT_TYPE;
      },
      set(val: string) {
        console.debug('set type', val);
        this.$store.commit('midjourney/setConfig', {
          ...this.$store.state.midjourney.config,
          type: val
        });
      }
    },
    consumption() {
      return getConsumption(
        this.type === 'imagine' ? buildMidjourneyImagineRequest(this.config) : this.config,
        this.service?.cost
      );
    },
    service() {
      return this.$store.state.midjourney?.service;
    },
    walletMode(): boolean {
      return isScenarioX402Enabled() && scenarioPaymentState('midjourney').mode === 'wallet';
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
  mounted() {
    if (!this.config.type) this.type = MIDJOURNEY_DEFAULT_TYPE;
  },
  beforeUnmount() {
    window.clearTimeout(this.quoteTimer);
    this.quoteRunId += 1;
  },
  methods: {
    scheduleQuote() {
      window.clearTimeout(this.quoteTimer);
      this.quoteRunId += 1;
      const state = scenarioPaymentState('midjourney');
      state.quoteUsdc = undefined;
      state.quoteLoading = false;
      if (!this.canGenerate) return;
      this.quoteTimer = window.setTimeout(this.refreshQuote, 350);
    },
    async refreshQuote() {
      if (!this.canGenerate) return;
      const state = scenarioPaymentState('midjourney');
      const runId = ++this.quoteRunId;
      state.quoteLoading = true;
      state.quoteUsdc = undefined;
      try {
        const quote =
          this.type === 'videos'
            ? await midjourneyOperator.quoteVideos(buildMidjourneyVideosRequest(this.config))
            : this.type === 'describe'
              ? await midjourneyOperator.quoteDescribe(buildMidjourneyDescribeRequest(this.config))
              : await midjourneyOperator.quoteImagine(buildMidjourneyImagineRequest(this.config));
        if (runId === this.quoteRunId && state.mode === 'wallet' && this.canGenerate)
          state.quoteUsdc = quote.amountUsdc;
      } catch (error) {
        console.warn('x402 quote failed', error);
      } finally {
        if (runId === this.quoteRunId) state.quoteLoading = false;
      }
    }
  }
});
</script>

<style lang="scss" scoped>
.demo-tabs {
  :deep(.el-tabs__item) {
    // Width follows the label with fixed whitespace; no wrap.
    padding: 0 16px;
    white-space: nowrap;
  }
}
</style>
