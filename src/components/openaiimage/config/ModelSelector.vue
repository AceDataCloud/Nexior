<template>
  <div class="scenario-option-row">
    <div class="flex items-center">
      <h2 class="scenario-field-label">{{ $t('openaiimage.name.model') }}</h2>
      <info-icon :content="modelDescription" />
    </div>
    <el-select
      v-model="value"
      :aria-label="$t('openaiimage.name.model')"
      class="value"
      :placeholder="$t('openaiimage.placeholder.select')"
      :title="value"
    >
      <el-option v-for="model in OPENAIIMAGE_MODELS" :key="model" :label="model" :value="model" />
    </el-select>
  </div>
</template>

<script lang="ts">
import { defineComponent } from 'vue';
import { ElSelect, ElOption } from 'element-plus';
import { OPENAIIMAGE_DEFAULT_MODEL, OPENAIIMAGE_MODELS } from '@/constants';
import InfoIcon from '@/components/common/InfoIcon.vue';

export default defineComponent({
  name: 'OpenAIImageModelSelector',
  components: {
    ElSelect,
    ElOption,
    InfoIcon
  },
  data() {
    return { OPENAIIMAGE_MODELS };
  },
  computed: {
    value: {
      get() {
        return this.$store.state.openaiimage?.config?.model;
      },
      set(val: string) {
        this.$store.commit('openaiimage/setConfig', {
          ...this.$store.state.openaiimage?.config,
          model: val
        });
      }
    },
    modelDescription(): string {
      return this.$t('openaiimage.description.model');
    }
  },
  mounted() {
    if (!this.value) {
      this.value = OPENAIIMAGE_DEFAULT_MODEL;
    }
  }
});
</script>

<style lang="scss" scoped>
.value :deep(.el-select__selected-item),
.value :deep(.el-select__selected-item span) {
  min-width: 0;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
