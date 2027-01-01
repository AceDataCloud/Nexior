<template>
  <div class="field">
    <div class="label">
      <div class="box">
        <h2 class="title font-bold">{{ $t('grokvideo.name.model') }}</h2>
        <info-icon :content="$t('grokvideo.description.model')" class="info" />
      </div>
    </div>
    <el-select v-model="value" class="value" :placeholder="$t('grokvideo.placeholder.select')">
      <el-option
        v-for="item in options"
        :key="item.value"
        :label="item.value"
        :value="item.value"
        :title="item.description"
      />
    </el-select>
  </div>
</template>

<script lang="ts">
import { defineComponent } from 'vue';
import { ElSelect, ElOption } from 'element-plus';
import InfoIcon from '@/components/common/InfoIcon.vue';
import {
  isSelectableGrokVideoModel,
  GROKVIDEO_MODEL_REVERSE,
  GROKVIDEO_MODEL_OFFICIAL,
  GROKVIDEO_MODEL_1_5_OFFICIAL
} from '@/constants';

export default defineComponent({
  name: 'GrokVideoModelSelector',
  components: {
    ElSelect,
    ElOption,
    InfoIcon
  },
  data() {
    return {
      options: [
        { value: GROKVIDEO_MODEL_REVERSE, description: this.$t('grokvideo.model.reverse') },
        { value: GROKVIDEO_MODEL_OFFICIAL, description: this.$t('grokvideo.model.official') },
        { value: GROKVIDEO_MODEL_1_5_OFFICIAL, description: this.$t('grokvideo.model.official15') }
      ]
    };
  },
  computed: {
    value: {
      get() {
        const model = this.$store.state.grokvideo?.config?.model;
        return isSelectableGrokVideoModel(model) ? model : undefined;
      },
      set(val: string) {
        this.$store.commit('grokvideo/setConfig', {
          ...this.$store.state.grokvideo?.config,
          model: val
        });
      }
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
    width: 200px;
  }
}
</style>
