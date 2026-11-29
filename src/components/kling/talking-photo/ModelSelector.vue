<template>
  <div class="field">
    <h2 class="title font-bold">{{ $t('kling.name.model') }}</h2>
    <el-select v-model="value" class="value" :placeholder="$t('kling.placeholder.select')">
      <el-option v-for="model in options" :key="model" :label="model" :value="model" />
    </el-select>
  </div>
</template>

<script lang="ts">
import { defineComponent } from 'vue';
import { ElSelect, ElOption } from 'element-plus';
import { KLING_TALKING_PHOTO_MODELS, KLING_TALKING_PHOTO_DEFAULT_MODEL } from '@/constants';

export default defineComponent({
  name: 'TalkingPhotoModelSelector',
  components: {
    ElSelect,
    ElOption
  },
  data() {
    return {
      options: KLING_TALKING_PHOTO_MODELS
    };
  },
  computed: {
    value: {
      get(): string {
        return this.$store.state.kling?.talkingPhotoConfig?.model || KLING_TALKING_PHOTO_DEFAULT_MODEL;
      },
      set(val: string) {
        this.$store.commit('kling/setTalkingPhotoConfig', {
          ...this.$store.state.kling?.talkingPhotoConfig,
          model: val
        });
      }
    }
  },
  mounted() {
    if (!this.$store.state.kling?.talkingPhotoConfig?.model) {
      this.value = KLING_TALKING_PHOTO_DEFAULT_MODEL;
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
    width: 160px;
  }
}
</style>
