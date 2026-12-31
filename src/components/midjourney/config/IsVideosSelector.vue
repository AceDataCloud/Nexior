<template>
  <div class="scenario-field-header">
    <h2 class="scenario-field-label">{{ $t('midjourney.name.isVideos') }}</h2>
    <el-switch v-model="value" :aria-label="$t('midjourney.name.isVideos')" />
  </div>
</template>

<script lang="ts">
import { defineComponent } from 'vue';
import { ElSwitch } from 'element-plus';

const DEFAULT_IS_VIDEOS = false;

export default defineComponent({
  name: 'IsVideosSelector',
  components: {
    ElSwitch
  },
  computed: {
    value: {
      get() {
        return this.$store.state.midjourney.config.is_videos;
      },
      set(val: boolean) {
        console.debug('set is_videos', val);
        this.$store.commit('midjourney/setConfig', {
          ...this.$store.state.midjourney.config,
          is_videos: val
        });
      }
    }
  },
  mounted() {
    if (this.value === undefined) {
      this.value = DEFAULT_IS_VIDEOS;
    }
  }
});
</script>
