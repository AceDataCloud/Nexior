<template>
  <div class="grid gap-4">
    <div class="grid gap-2">
      <div class="scenario-field-header">
        <h2 class="scenario-field-label">
          {{ $t('fish.name.referenceAudio') }} <span class="text-[var(--el-color-danger)]">*</span>
        </h2>
        <el-upload
          v-if="!value?.audio"
          v-model:file-list="fileList"
          name="file"
          :limit="1"
          :action="uploadUrl"
          accept=".mp3,.wav,audio/mpeg,audio/wav"
          :show-file-list="false"
          :on-exceed="onExceed"
          :on-error="onUploadError"
          :on-success="onUploadSuccess"
          :before-upload="onBeforeUpload"
          :headers="uploadHeaders"
        >
          <scenario-upload-button :loading="uploading">{{ $t('fish.button.uploadAudio') }}</scenario-upload-button>
        </el-upload>
        <el-button v-else link size="small" @click="clear">
          <undo-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
          {{ $t('fish.button.replaceAudio') }}
        </el-button>
      </div>
      <p class="hint">{{ $t('fish.description.instantReferenceAudio') }}</p>
      <audio v-if="value?.audio" :src="value.audio" controls preload="metadata" class="w-full" />
    </div>
    <div class="grid gap-2">
      <h2 class="scenario-field-label">
        {{ $t('fish.name.referenceTranscript') }} <span class="text-[var(--el-color-danger)]">*</span>
      </h2>
      <el-input
        :model-value="value?.text || ''"
        type="textarea"
        :rows="2"
        maxlength="10000"
        :aria-label="$t('fish.name.referenceTranscript')"
        :placeholder="$t('fish.placeholder.referenceTranscript')"
        @update:model-value="updateText"
      />
      <p class="hint">{{ $t('fish.description.referenceTranscript') }}</p>
    </div>
  </div>
</template>

<script lang="ts">
import ScenarioUploadButton from '@/components/common/ScenarioUploadButton.vue';
import { UndoIcon } from '@acedatacloud/core/icons/components';
import { defineComponent, PropType } from 'vue';
import { ElButton, ElInput, ElMessage, ElUpload, UploadFile, UploadFiles } from 'element-plus';
import { IFishReference } from '@/models';
import { getBaseUrlPlatform, uploadTrackerMixin } from '@/utils';

const MAX_AUDIO_SIZE_BYTES = 50 * 1024 * 1024;

export default defineComponent({
  name: 'FishReferenceAudioInput',
  components: {
    ScenarioUploadButton,
    ElButton,
    ElInput,
    ElUpload,
    UndoIcon
  },
  mixins: [uploadTrackerMixin],
  props: {
    modelValue: { type: Object as PropType<IFishReference | undefined>, default: undefined }
  },
  emits: ['update:modelValue'],
  data() {
    return { fileList: [] as UploadFiles, uploading: false };
  },
  computed: {
    value(): IFishReference | undefined {
      return this.modelValue;
    },
    uploadUrl(): string {
      return `${getBaseUrlPlatform()}/api/v1/files/`;
    },
    uploadHeaders(): Record<string, string> {
      return { Authorization: `Bearer ${this.$store.state.token?.access}` };
    }
  },
  methods: {
    onBeforeUpload(file: File): boolean {
      const validType = /\.(mp3|wav)$/i.test(file.name);
      if (!validType) {
        ElMessage.warning(this.$t('fish.message.instantAudioFormat'));
        return false;
      }
      if (file.size > MAX_AUDIO_SIZE_BYTES) {
        ElMessage.warning(this.$t('fish.message.audioSizeExceed'));
        return false;
      }
      this.uploading = true;
      return true;
    },
    onExceed() {
      ElMessage.warning(this.$t('fish.message.audioOnlyOne'));
    },
    onUploadError() {
      this.uploading = false;
      ElMessage.error(this.$t('fish.message.uploadError'));
    },
    onUploadSuccess(response: { file_url?: string } | undefined, _file: UploadFile, files: UploadFiles) {
      this.uploading = false;
      if (!response?.file_url) {
        this.fileList = [];
        ElMessage.error(this.$t('fish.message.uploadError'));
        return;
      }
      this.fileList = files;
      this.emitValue(response.file_url, this.value?.text || '');
    },
    updateText(text: string) {
      this.emitValue(this.value?.audio || '', text);
    },
    clear() {
      this.fileList = [];
      this.$emit('update:modelValue', undefined);
    },
    emitValue(audio: string, text: string) {
      this.$emit('update:modelValue', { audio, text });
    }
  }
});
</script>

<style scoped>
.hint {
  color: var(--el-text-color-secondary);
  font-size: var(--adc-font-size-xs);
  line-height: var(--adc-line-height-normal);
}
</style>
