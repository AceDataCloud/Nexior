<template>
  <div class="field">
    <div class="label">
      <div class="box">
        <h2 class="title font-bold">{{ $t('nanobanana.name.model') }}</h2>
        <info-icon :content="modelDescription" class="info" />
      </div>
    </div>
    <el-select v-model="value" class="value" :placeholder="$t('nanobanana.placeholder.select')">
      <el-option v-for="model in models" :key="model" :label="model" :value="model" />
    </el-select>
  </div>
</template>

<script lang="ts">
import { defineComponent } from 'vue';
import { ElSelect, ElOption } from 'element-plus';
import {
  NANOBANANA_DEFAULT_MODEL,
  NANOBANANA_MODEL_NANO_BANANA,
  NANOBANANA_MODEL_NANO_BANANA_2_LITE,
  NANOBANANA_MODEL_NANO_BANANA_PRO,
  NANOBANANA_MODEL_NANO_BANANA_2,
  NANOBANANA_MODEL_NANO_BANANA_2_1,
  NANOBANANA_MODEL_NANO_BANANA_3
} from '@/constants';
import InfoIcon from '@/components/common/InfoIcon.vue';

export default defineComponent({
  name: 'NanobananaModelSelector',
  components: {
    ElSelect,
    ElOption,
    InfoIcon
  },
  data() {
    return {
      models: [
        NANOBANANA_MODEL_NANO_BANANA,
        NANOBANANA_MODEL_NANO_BANANA_2_LITE,
        NANOBANANA_MODEL_NANO_BANANA_PRO,
        NANOBANANA_MODEL_NANO_BANANA_2,
        NANOBANANA_MODEL_NANO_BANANA_2_1,
        NANOBANANA_MODEL_NANO_BANANA_3
      ]
    };
  },
  computed: {
    value: {
      get() {
        return this.$store.state.nanobanana?.config?.model;
      },
      set(val: string) {
        const config = { ...this.$store.state.nanobanana?.config, model: val };
        if (val !== NANOBANANA_MODEL_NANO_BANANA_3) {
          delete config.layers;
          delete config.background;
        }
        this.$store.commit('nanobanana/setConfig', config);
      }
    },
    modelDescription(): string {
      return this.$t('nanobanana.description.model');
    }
  },
  mounted() {
    if (!this.value) {
      this.value = NANOBANANA_DEFAULT_MODEL;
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

  .label {
    width: 30%;
    display: flex;
    align-items: center;

    .box {
      display: flex;
      flex-direction: row;
      align-items: center;

      .title {
        font-size: 14px;
        margin: 0;
      }

      .info {
        margin-left: 6px;
      }
    }
  }

  .value {
    width: 160px;
  }
}
</style>
