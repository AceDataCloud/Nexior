<template>
  <div class="scenario-field-header">
    <div class="flex items-center">
      <h2 class="scenario-field-label">{{ $t('midjourney.name.translation') }}</h2>
      <info-icon :content="$t('midjourney.description.translation')" />
    </div>
    <el-switch v-model="value" :aria-label="$t('midjourney.name.translation')" />
  </div>
</template>

<script lang="ts">
import { defineComponent } from 'vue';
import { ElSwitch } from 'element-plus';
import InfoIcon from '@/components/common/InfoIcon.vue';

const DEFAULT_TRANSLATION = true;

export default defineComponent({
  name: 'TranslationSelector',
  components: {
    ElSwitch,
    InfoIcon
  },
  computed: {
    value: {
      get() {
        return this.$store.state.midjourney.config.translation;
      },
      set(val: boolean) {
        this.$store.commit('midjourney/setConfig', {
          ...this.$store.state.midjourney.config,
          translation: val
        });
      }
    }
  },
  mounted() {
    if (this.value === undefined) {
      this.value = DEFAULT_TRANSLATION;
    }
  }
});
</script>
