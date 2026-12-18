<template>
  <div class="field">
    <h2 class="title font-bold">{{ $t('wan.name.model') }}</h2>
    <el-select v-model="value" class="value" :placeholder="$t('wan.placeholder.select')" clearable>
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
import {
  HAPPYWAN_MODEL,
  HAPPYWAN_PRIME,
  WAN3_PRIME,
  WAN_DEFAULT_MODEL,
  WAN_MEDIA_MODELS,
  isWan27OrFlash
} from '@/constants';

export default defineComponent({
  name: 'ModelSelector',
  components: {
    ElSelect,
    ElOption
  },
  data() {
    return {};
  },
  computed: {
    options() {
      return [
        {
          value: 'wan2.6-t2v',
          description: this.$t('wan.button.modelT2v')
        },
        {
          value: 'wan2.6-i2v',
          description: this.$t('wan.button.modelI2v')
        },
        {
          value: 'wan2.6-i2v-flash',
          description: this.$t('wan.button.modelI2vFlash')
        },
        {
          value: 'wan2.6-r2v',
          description: this.$t('wan.button.modelR2v')
        },
        {
          value: 'wan3.0-video',
          description: this.$t('wan.button.modelWan3')
        },
        ...Object.keys(WAN_MEDIA_MODELS).map((value) => ({ value, description: value })),
        { value: HAPPYWAN_MODEL, description: 'HappyWan Standard' },
        { value: HAPPYWAN_PRIME, description: 'HappyWan Prime' },
        { value: WAN3_PRIME, description: 'Wan 3 Prime' }
      ];
    },
    value: {
      get() {
        return this.$store.state.wan?.config?.model;
      },
      set(val: string) {
        this.$store.commit('wan/setConfig', {
          ...this.$store.state.wan?.config,
          ...(isWan27OrFlash(val)
            ? {
                resolution: this.$store.state.wan?.config?.resolution?.toLowerCase() === '1080p' ? '1080p' : '720p',
                duration: val === 'wan2.7-videoedit' ? 0 : 5,
                ratio: undefined,
                audio: false,
                media_text: '',
                media: undefined
              }
            : {}),
          model: val
        });
      }
    }
  },
  mounted() {
    if (!this.value) {
      this.value = WAN_DEFAULT_MODEL;
    }
  }
});
</script>

<style lang="scss" scoped>
.field {
  display: flex;
  flex-direction: row;
  align-items: center;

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
