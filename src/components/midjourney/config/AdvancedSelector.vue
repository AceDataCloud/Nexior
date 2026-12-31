<template>
  <div class="scenario-field-header">
    <h2 class="scenario-field-label">{{ $t('midjourney.name.advanced') }}</h2>
    <el-switch v-model="value" :aria-label="$t('midjourney.name.advanced')" />
  </div>
</template>

<script lang="ts">
import { defineComponent } from 'vue';
import { ElSwitch } from 'element-plus';

const DEFAULT_ADVANCED = false;

export default defineComponent({
  name: 'AdvancedSelector',
  components: {
    ElSwitch
  },
  computed: {
    value: {
      get() {
        return this.$store.state.midjourney.config.advanced;
      },
      set(val: boolean) {
        console.debug('set advanced', val);
        this.$store.commit('midjourney/setConfig', {
          ...this.$store.state.midjourney.config,
          advanced: val
        });
      }
    }
  },
  mounted() {
    if (this.value === undefined) {
      this.value = DEFAULT_ADVANCED;
    }
  }
});
</script>
