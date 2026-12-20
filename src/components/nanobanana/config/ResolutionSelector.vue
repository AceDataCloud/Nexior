<template>
  <div class="scenario-option-row">
    <div class="flex items-center">
      <h2 class="scenario-field-label">{{ $t('nanobanana.name.resolution') }}</h2>
    </div>
    <el-select
      v-model="value"
      :aria-label="$t('nanobanana.name.resolution')"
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
