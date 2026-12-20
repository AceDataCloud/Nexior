<template>
  <div class="scenario-option-row">
    <h2 class="scenario-field-label">{{ $t('fish.name.model') }}</h2>
    <el-select v-model="value" :aria-label="$t('fish.name.model')" :placeholder="$t('fish.placeholder.select')">
      <el-option v-for="model in models" :key="model" :label="model" :value="model" />
    </el-select>
  </div>
</template>

<script lang="ts">
import { defineComponent } from 'vue';
import { ElSelect, ElOption } from 'element-plus';
import { FISH_DEFAULT_TTS_MODEL, FISH_TTS_MODEL_S1, FISH_TTS_MODEL_S21_PRO, FISH_TTS_MODEL_S2_PRO } from '@/constants';
import { IFishTtsModel } from '@/models';

export default defineComponent({
  name: 'FishModelSelector',
  components: {
    ElSelect,
    ElOption
  },
  data() {
    return { models: [FISH_TTS_MODEL_S21_PRO, FISH_TTS_MODEL_S2_PRO, FISH_TTS_MODEL_S1] };
  },
  computed: {
    value: {
      get(): IFishTtsModel | undefined {
        return this.$store.state.fish?.config?.model;
      },
      set(val: IFishTtsModel) {
        this.$store.commit('fish/setConfig', {
          ...this.$store.state.fish?.config,
          model: val
        });
      }
    }
  },
  mounted() {
    if (!this.value) {
      this.value = FISH_DEFAULT_TTS_MODEL as IFishTtsModel;
    }
  }
});
</script>
