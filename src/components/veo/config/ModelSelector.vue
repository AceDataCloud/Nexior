<template>
  <div class="field">
    <h2 class="title font-bold">
      {{ $t('veo.name.model') }}<small v-if="value && value !== lite" class="block font-normal">→ Veo 3.1 Lite</small>
    </h2>
    <el-select v-model="value" class="value" :placeholder="$t('veo.placeholder.select')">
      <el-option v-for="model in options" :key="model" :label="model" :value="model" />
    </el-select>
  </div>
</template>

<script lang="ts">
import { defineComponent } from 'vue';
import { ElSelect, ElOption } from 'element-plus';
import { VEO_DEFAULT_MODEL, VEO_LITE_MODEL } from '@/constants';
import { VEO_GENERATION_MODELS, VEO_INGREDIENTS_MODEL } from '@/utils/veo/config';

export default defineComponent({
  name: 'ModelSelector',
  components: {
    ElSelect,
    ElOption
  },
  computed: {
    lite: () => VEO_LITE_MODEL,
    isIngredients() {
      return this.$store.state.veo?.config?.action === 'ingredients2video';
    },
    options() {
      if (this.isIngredients) {
        return [VEO_LITE_MODEL, VEO_INGREDIENTS_MODEL];
      }
      return VEO_GENERATION_MODELS;
    },
    value: {
      get() {
        return this.$store.state.veo?.config?.model;
      },
      set(val: string) {
        this.$store.commit('veo/setConfig', {
          ...this.$store.state.veo.config,
          model: val
        });
      }
    }
  },
  mounted() {
    if (!this.value) {
      this.value = VEO_DEFAULT_MODEL;
    }
  }
});
</script>

<style lang="scss" scoped>
.field {
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: space-between;

  .title {
    font-size: 14px;
    margin: 0;
    width: 30%;
  }
  .value {
    flex: 1;
  }
}
</style>
