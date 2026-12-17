<template>
  <div class="field">
    <span class="text-sm font-bold">{{ $t('midjourney.name.version') }}</span>
    <el-select v-model="value" class="value" :placeholder="$t('midjourney.placeholder.select')">
      <el-option v-for="item in options" :key="item.value" :label="item.label" :value="item.value" />
    </el-select>
  </div>
</template>

<script lang="ts">
import { defineComponent } from 'vue';
import { ElSelect, ElOption } from 'element-plus';

const DEFAULT_VERSION = '8.2';

export default defineComponent({
  name: 'VersionSelector',
  components: {
    ElSelect,
    ElOption
  },
  props: {
    modelValue: {
      type: String,
      default: undefined
    }
  },
  emits: ['update:modelValue'],
  data() {
    return {
      options: [
        { value: '9', label: '9' },
        {
          value: '8.2',
          label: '8.2'
        },
        {
          value: '8.1',
          label: '8.1'
        },
        {
          value: '8',
          label: '8'
        },
        {
          value: '7',
          label: '7'
        },
        {
          value: '6.1',
          label: '6.1'
        },
        {
          value: '6.0',
          label: '6.0'
        },
        {
          value: '5.2',
          label: '5.2'
        },
        {
          value: '5.1',
          label: '5.1'
        },
        {
          value: '5.0',
          label: '5'
        },
        {
          value: '4',
          label: '4'
        },
        {
          value: '3',
          label: '3'
        },
        {
          value: '2',
          label: '2'
        },
        {
          value: '1',
          label: '1'
        }
      ]
    };
  },
  computed: {
    value: {
      get() {
        return this.$store.state.midjourney.config.version;
      },
      set(val: string) {
        const config = this.$store.state.midjourney.config;
        this.$store.commit('midjourney/setConfig', {
          ...config,
          version: val,
          ...(['8.1', '9'].includes(val)
            ? { quality: undefined, mode: config.mode === 'turbo' ? 'fast' : config.mode }
            : {})
        });
      }
    }
  },
  watch: {
    value: {
      immediate: true,
      handler(val: string) {
        const config = this.$store.state.midjourney.config;
        if (['8.1', '9'].includes(val) && (config.quality || config.mode === 'turbo')) {
          this.value = val;
        }
      }
    }
  },
  mounted() {
    if (!this.value) {
      this.value = DEFAULT_VERSION;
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
    width: 80px;
  }
}
</style>
