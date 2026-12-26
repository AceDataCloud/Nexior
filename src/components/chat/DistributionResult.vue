<template>
  <div class="delivery" :class="status" role="status">
    <strong>{{ names[String(item.input?.channel)] }} · {{ item.input?.account }}</strong>
    <span>{{ $t('chat.distribution.' + status) }}</span>
    <small v-if="result.reason">{{ $t('chat.distribution.' + result.reason) }}</small>
    <small v-if="result.id">{{ result.id }}</small>
    <a v-if="status === 'published' && link" :href="link" target="_blank" rel="noopener noreferrer"
      >{{ $t('chat.distribution.verified') }} ↗</a
    >
    <button
      v-if="status === 'failed' && !readonly"
      type="button"
      :disabled="answering"
      @click="$emit('retry', String(item.input?.channel))"
    >
      {{ $t('chat.distribution.retry') }}
    </button>
  </div>
</template>
<script setup lang="ts">
import { computed } from 'vue';
import type { IChatMessageContentItem } from '@/models';
const props = defineProps<{ item: IChatMessageContentItem; readonly?: boolean; answering?: boolean }>();
defineEmits<{ retry: [channel: string] }>();
const names: Record<string, string> = {
  douyin: '抖音',
  xiaohongshu: '小红书',
  wechat: '微信公众号',
  facebook: 'Facebook',
  x: 'X',
  weibo: '微博'
};
const result = computed(() => {
  try {
    return JSON.parse(props.item.output || '{}') ?? {};
  } catch {
    return {};
  }
});
const status = computed(() =>
  props.item.status === 'running' && props.answering
    ? 'submitting'
    : ['failed', 'published', 'pending'].includes(result.value.status)
      ? result.value.status
      : 'unknown'
);
const link = computed(() => (/^https:\/\//i.test(result.value.url) ? result.value.url : ''));
</script>
<style scoped>
.delivery {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid var(--el-border-color-light);
  border-radius: 12px;
  margin: 6px 0;
  font-size: 13px;
  overflow-wrap: anywhere;
}
strong {
  margin-inline-end: auto;
}
.published span {
  color: var(--el-color-success);
}
.failed span,
.unknown span {
  color: var(--el-color-warning);
}
a,
button {
  color: var(--el-color-primary);
  background: none;
  border: 0;
  cursor: pointer;
}
</style>
