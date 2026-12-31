<template>
  <div class="flex flex-col h-full">
    <div class="flex-1 overflow-y-auto p-5 space-y-4">
      <label class="scenario-option-row">
        <span class="scenario-field-label">{{ $t('qwenimage.name.model') }}</span>
        <el-select v-model="model" :aria-label="$t('qwenimage.name.model')">
          <el-option value="qwen-image-3.0" label="qwen-image-3.0" />
          <el-option value="qwen-image-3.0-pro" label="qwen-image-3.0-pro" />
        </el-select>
      </label>
      <prompt-input />
      <image-input />
      <label class="scenario-option-row">
        <span class="scenario-field-label">{{ $t('qwenimage.name.size') }}</span>
        <el-input v-model="size" placeholder="1024*1024" />
      </label>
      <label class="scenario-option-row">
        <span class="scenario-field-label">{{ $t('qwenimage.name.count') }}</span>
        <el-input-number v-model="n" class="!w-full" :min="1" :max="6" />
      </label>
      <label class="scenario-field-header">
        <span class="scenario-field-label">{{ $t('qwenimage.name.thinking') }}</span>
        <el-switch v-model="thinking" :aria-label="$t('qwenimage.name.thinking')" />
      </label>
    </div>
    <div class="px-5 pb-5">
      <service-pricing-summary :value="consumption" :service="service" /><el-button
        type="primary"
        class="w-full"
        round
        :disabled="!canGenerate"
        @click="$emit('generate')"
        >{{ $t('qwenimage.button.generate') }}</el-button
      >
    </div>
  </div>
</template>
<script lang="ts">
import { defineComponent } from 'vue';
import { ElButton, ElSelect, ElOption, ElInput, ElInputNumber, ElSwitch } from 'element-plus';
import PromptInput from './config/PromptInput.vue';
import ImageInput from './config/ImageInput.vue';
import ServicePricingSummary from '../common/ServicePricingSummary.vue';
import { getConsumption } from '@/utils';
import { buildQwenImageRequest } from '@/utils/qwenimage/request';
import { canSubmitGeneration } from '@/utils/generationInput';
export default defineComponent({
  name: 'QwenImageConfigPanel',
  components: {
    ElButton,
    ElSelect,
    ElOption,
    ElInput,
    ElInputNumber,
    ElSwitch,
    PromptInput,
    ImageInput,
    ServicePricingSummary
  },
  emits: ['generate'],
  computed: {
    canGenerate(): boolean {
      return canSubmitGeneration('qwenimage', buildQwenImageRequest(this.config));
    },
    config() {
      return this.$store.state.qwenimage?.config;
    },
    service() {
      return this.$store.state.qwenimage?.service;
    },
    consumption() {
      return getConsumption(buildQwenImageRequest(this.config), this.service?.cost);
    },
    model: {
      get(): string {
        return this.config?.model || 'qwen-image-3.0';
      },
      set(model: string) {
        this.set({ model });
      }
    },
    size: {
      get(): string {
        return this.config?.size || '1024*1024';
      },
      set(size: string) {
        this.set({ size });
      }
    },
    n: {
      get(): number {
        return this.config?.n || 1;
      },
      set(n: number) {
        this.set({ n });
      }
    },
    thinking: {
      get(): boolean {
        return this.config?.enable_thinking !== false;
      },
      set(enable_thinking: boolean) {
        this.set({ enable_thinking });
      }
    }
  },
  methods: {
    set(value: object) {
      this.$store.commit('qwenimage/setConfig', { ...this.config, ...value });
    }
  }
});
</script>
