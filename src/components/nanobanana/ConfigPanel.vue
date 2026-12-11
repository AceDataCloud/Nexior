<template>
  <div class="flex flex-col h-full">
    <div class="flex-1 overflow-y-auto p-5">
      <model-selector class="mb-4" />
      <resolution-selector class="mb-4" />
      <div v-if="config?.model === advancedModel" class="mb-4 flex flex-col gap-3">
        <label class="flex items-center justify-between gap-2">
          <span>{{ $t('seedream.name.layerDecomposition') }}</span>
          <el-switch v-model="layers" :aria-label="$t('seedream.name.layerDecomposition')" />
        </label>
        <label v-if="!layers" class="flex items-center justify-between gap-2">
          <span>{{ $t('seedream.name.background') }}</span>
          <el-select v-model="background" class="w-40" :aria-label="$t('seedream.name.background')">
            <el-option value="auto" :label="$t('openaiimage.size.auto')" />
            <el-option value="opaque" :label="$t('seedream.background.opaque')" />
            <el-option value="transparent" :label="$t('seedream.background.transparent')" />
          </el-select>
        </label>
      </div>
      <prompt-input class="mb-4" />
      <aspect-ratio-selector class="mb-4" />
      <image-urls-input class="mb-4" />
    </div>
    <div class="flex flex-col items-center justify-center px-5 pb-5">
      <scenario-payment-mode scenario="nanobanana" />
      <service-pricing-summary
        v-if="!walletMode"
        :value="consumption"
        :service="service"
        :pricing-unit-aliases="{ count: 'image' }"
      />
      <el-button type="primary" class="btn w-full" round :disabled="!canGenerate" @click="onGenerate">
        <magic-icon class="mr-2" :size="'1em' as any" aria-hidden="true" focusable="false" />
        {{ $t('nanobanana.button.generate') }}
      </el-button>
    </div>
  </div>
</template>

<script lang="ts">
import { MagicIcon } from '@acedatacloud/core/icons/components';
import { defineComponent } from 'vue';
import { ElButton, ElOption, ElSelect, ElSwitch } from 'element-plus';
import { NANOBANANA_MODEL_NANO_BANANA_3 } from '@/constants';
import type { INanobananaConfig } from '@/models';
import PromptInput from './config/PromptInput.vue';
import ImageUrlsInput from './config/ImageUrlsInput.vue';
import AspectRatioSelector from './config/AspectRatioSelector.vue';
import ServicePricingSummary from '../common/ServicePricingSummary.vue';
import { getConsumption, hasMeaningfulText } from '@/utils';
import ModelSelector from './config/ModelSelector.vue';
import ResolutionSelector from './config/ResolutionSelector.vue';
import ScenarioPaymentMode from '../common/ScenarioPaymentMode.vue';
import { isScenarioX402Enabled, scenarioPaymentState } from '@/utils/x402/scenarioPayment';
import { buildNanobananaRequest } from '@/utils/x402/imageRequests';
import { nanobananaOperator } from '@/operators';

const QUOTE_DEBOUNCE_MS = 350;

export default defineComponent({
  name: 'ConfigPanel',
  components: {
    MagicIcon,
    ElButton,
    ElOption,
    ElSelect,
    ElSwitch,
    PromptInput,
    ServicePricingSummary,
    ImageUrlsInput,
    AspectRatioSelector,
    ModelSelector,
    ResolutionSelector,
    ScenarioPaymentMode
  },
  props: {
    identityToken: { type: String, default: undefined }
  },
  emits: ['generate'],
  data() {
    return {
      advancedModel: NANOBANANA_MODEL_NANO_BANANA_3,
      quoteTimer: 0,
      quoteRunId: 0
    };
  },
  computed: {
    config() {
      return this.$store.state.nanobanana?.config;
    },
    layers: {
      get(): boolean {
        return this.config?.layers === true;
      },
      set(value: boolean) {
        const next = { ...this.config };
        if (value) {
          next.layers = true;
          next.count = 1;
          delete next.background;
        } else {
          delete next.layers;
        }
        this.$store.commit('nanobanana/setConfig', next);
      }
    },
    background: {
      get(): INanobananaConfig['background'] {
        return this.config?.background || 'auto';
      },
      set(value: INanobananaConfig['background']) {
        this.$store.commit('nanobanana/setConfig', { ...this.config, background: value });
      }
    },
    canGenerate(): boolean {
      return hasMeaningfulText(this.config?.prompt) || (this.layers && !!this.config?.image_urls?.length);
    },
    consumption() {
      return getConsumption(buildNanobananaRequest(this.config), this.service?.cost);
    },
    service() {
      return this.$store.state.nanobanana?.service;
    },
    walletMode(): boolean {
      return isScenarioX402Enabled() && scenarioPaymentState('nanobanana').mode === 'wallet';
    }
  },
  watch: {
    walletMode: {
      handler(enabled: boolean) {
        if (enabled) this.scheduleQuote();
        else this.clearQuote();
      },
      immediate: true
    },
    config: {
      handler() {
        if (this.walletMode) this.scheduleQuote();
      },
      deep: true
    },
    identityToken() {
      if (this.walletMode) this.scheduleQuote();
    }
  },
  beforeUnmount() {
    this.clearQuote();
  },
  methods: {
    clearQuote() {
      window.clearTimeout(this.quoteTimer);
      this.quoteRunId += 1;
      const state = scenarioPaymentState('nanobanana');
      state.quoteUsdc = undefined;
      state.quoteLoading = false;
    },
    scheduleQuote() {
      this.clearQuote();
      if (!this.walletMode || !this.canGenerate) return;
      this.quoteTimer = window.setTimeout(this.refreshQuote, QUOTE_DEBOUNCE_MS);
    },
    async refreshQuote() {
      if (!this.walletMode || !this.canGenerate) {
        this.clearQuote();
        return;
      }
      const state = scenarioPaymentState('nanobanana');
      const runId = ++this.quoteRunId;
      state.quoteLoading = true;
      state.quoteUsdc = undefined;
      try {
        const quote = await nanobananaOperator.quote(buildNanobananaRequest(this.config), this.identityToken);
        if (runId === this.quoteRunId && state.mode === 'wallet' && this.canGenerate) {
          state.quoteUsdc = quote.amountUsdc;
        }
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
