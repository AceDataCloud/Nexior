<template>
  <div class="summary-chip">
    <span class="part" :title="$t('kling.name.model')">{{ modelLabel }}</span>
    <span class="dot">·</span>
    <span class="part" :title="$t('kling.name.duration')">{{ durationLabel }}</span>
    <span class="dot">·</span>
    <span class="part" :title="$t('kling.name.ratio')">{{ aspectRatio || '16:9' }}</span>
    <span class="dot">·</span>
    <span class="part" :title="$t('kling.name.mode')">{{ modeLabel }}</span>
    <span v-if="generateAudio" class="audio" :title="$t('kling.name.generateAudio')">
      <audio-icon :size="'1em' as any" aria-hidden="true" focusable="false" />
    </span>
  </div>
</template>

<script lang="ts">
import { AudioIcon } from '@acedatacloud/core/icons/components';
import { defineComponent } from 'vue';
import { KLING_DEFAULT_MODEL } from '@/constants';

const MODE_RESOLUTION: Record<string, string> = {
  std: '720p',
  pro: '1080p',
  '4k': '4K'
};

export default defineComponent({
  name: 'SummaryChip',
  components: {
    AudioIcon
  },
  computed: {
    config() {
      return this.$store.state.kling?.config || {};
    },
    modelLabel(): string {
      return this.config?.model || KLING_DEFAULT_MODEL;
    },
    durationLabel(): string {
      const d = this.config?.duration ?? 5;
      return `${d}s`;
    },
    aspectRatio(): string {
      return this.config?.aspect_ratio || '';
    },
    modeLabel(): string {
      const m = this.config?.mode || 'std';
      return MODE_RESOLUTION[m] || m;
    },
    generateAudio(): boolean {
      return this.config?.model === 'kling-v3-turbo' || Boolean(this.config?.generate_audio);
    }
  }
});
</script>

<style lang="scss" scoped>
.summary-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 12px;
  margin-bottom: 10px;
  border-radius: 999px;
  background-color: var(--el-fill-color-light);
  color: var(--el-text-color-regular);
  font-size: 12px;
  user-select: none;

  .part {
    white-space: nowrap;
  }
  .dot {
    color: var(--el-text-color-disabled);
  }
  .audio {
    margin-left: 4px;
    color: var(--el-color-primary);
    font-size: 11px;
  }
}
</style>
