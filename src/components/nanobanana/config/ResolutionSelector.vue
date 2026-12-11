<template>
  <div class="field">
    <div class="label">
      <div class="box">
        <h2 class="title font-bold">{{ $t('nanobanana.name.resolution') }}</h2>
      </div>
    </div>
    <el-select
      v-model="value"
      class="value"
      :placeholder="$t('nanobanana.placeholder.select')"
      :disabled="options.length === 1"
    >
      <el-option v-for="item in options" :key="item" :label="item" :value="item" />
    </el-select>
  </div>
</template>

<script lang="ts">
import { defineComponent } from 'vue';
import { ElSelect, ElOption } from 'element-plus';
import { getNanobananaResolutions, NANOBANANA_DEFAULT_RESOLUTION } from '@/constants';

export default defineComponent({
  name: 'NanobananaResolutionSelector',
  components: {
    ElSelect,
    ElOption
  },
  data() {
    return {
      cachedResolution: NANOBANANA_DEFAULT_RESOLUTION
    };
  },
  computed: {
    options(): readonly string[] {
      return getNanobananaResolutions(this.$store.state.nanobanana?.config?.model);
    },
    value: {
      get() {
        return this.$store.state.nanobanana?.config?.resolution;
      },
      set(val: string | undefined) {
        this.$store.commit('nanobanana/setConfig', {
          ...this.$store.state.nanobanana?.config,
          resolution: val
        });
      }
    }
  },
  watch: {
    value(newValue?: string) {
      if (newValue && this.options.length > 1 && this.options.includes(newValue)) {
        this.cachedResolution = newValue;
      }
    },
    options: {
      immediate: true,
      handler(options: readonly string[]) {
        const current = this.value;
        if (options.length === 1) {
          if (current) {
            this.cachedResolution = current;
            this.value = undefined;
          }
        } else if (!current || !options.includes(current)) {
          this.value = options.includes(this.cachedResolution) ? this.cachedResolution : NANOBANANA_DEFAULT_RESOLUTION;
        }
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
    width: 160px;
  }
}
</style>
