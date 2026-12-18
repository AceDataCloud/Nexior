<template>
  <div class="media-input">
    <label
      >{{ label }} <span v-if="limit > 1">({{ modelValue.length }}/{{ limit }})</span>
      <el-input
        :model-value="modelValue.join('\n')"
        :type="limit > 1 ? 'textarea' : 'text'"
        :rows="2"
        placeholder="https://…"
        @update:model-value="updateText"
      />
    </label>
    <el-upload
      :show-file-list="false"
      :accept="accept"
      :multiple="limit > 1"
      :action="getBaseUrlPlatform() + '/api/v1/files/'"
      :headers="{ Authorization: 'Bearer ' + $store.state.token?.access }"
      :before-upload="beforeUpload"
      :on-success="onSuccess"
      :on-error="onError"
    >
      <el-button size="small">{{ $t('common.button.upload') }}</el-button>
    </el-upload>
  </div>
</template>
<script lang="ts">
import { defineComponent, type PropType } from 'vue';
import { ElInput, ElButton, ElUpload, ElMessage } from 'element-plus';
import { ensureLoggedIn, getBaseUrlPlatform } from '@/utils';

import { MAX_UPLOAD_BYTES, formatBytes, isUploadSizeAllowed } from '@/utils/uploadSize';

export default defineComponent({
  components: { ElInput, ElButton, ElUpload },

  props: {
    modelValue: { type: Array as PropType<string[]>, required: true },
    label: { type: String, required: true },
    accept: { type: String, required: true },
    limit: { type: Number, required: true }
  },
  emits: ['update:modelValue', 'uploading'],
  data: () => ({ pending: 0, uploaded: [] as string[] }),
  watch: {
    modelValue: {
      immediate: true,
      handler(values: string[]) {
        this.uploaded = [...values];
      }
    }
  },
  methods: {
    getBaseUrlPlatform,
    updateText(value: string) {
      this.uploaded = value.split(/\r?\n/);
      this.$emit('update:modelValue', this.uploaded);
    },
    beforeUpload(file: File) {
      if (!ensureLoggedIn()) return false;
      if (!isUploadSizeAllowed(file.size)) {
        ElMessage.error(
          this.$t('common.message.uploadTooLarge', { size: formatBytes(file.size), max: formatBytes(MAX_UPLOAD_BYTES) })
        );
        return false;
      }
      if (this.uploaded.filter(Boolean).length + this.pending >= this.limit) {
        ElMessage.warning(this.label + ' (max. ' + this.limit + ')');
        return false;
      }
      this.pending++;
      this.$emit('uploading', this.pending);
      return true;
    },
    finish() {
      this.pending--;
      this.$emit('uploading', this.pending);
    },
    onSuccess(result: { file_url?: string }) {
      if (result.file_url) {
        this.uploaded = [...this.uploaded.filter(Boolean), result.file_url];
        this.$emit('update:modelValue', this.uploaded);
      } else ElMessage.error(this.$t('minimax.message.uploadError'));
      this.finish();
    },
    onError() {
      this.finish();
      ElMessage.error(this.$t('minimax.message.uploadError'));
    }
  }
});
</script>
<style scoped>
.media-input {
  display: grid;
  gap: 0.4rem;
}
</style>
