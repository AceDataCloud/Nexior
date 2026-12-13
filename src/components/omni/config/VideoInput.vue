<template>
  <div>
    <div class="field flex min-h-8 w-full items-center justify-between gap-3">
      <div class="flex min-w-0 items-center">
        <h2 class="title m-0 text-[14px] font-bold">{{ $t('omni.name.referenceVideo') }}</h2>
        <info-icon
          :content="
            omni12
              ? $t('omni.name.referenceVideo') + ' (1 MP4/MOV) · edit / extend'
              : $t('omni.description.referenceVideo')
          "
        />
      </div>
      <el-upload
        ref="uploader"
        v-model:file-list="fileList"
        accept=".mp4,.mov"
        name="file"
        class="value shrink-0"
        :show-file-list="false"
        :limit="1"
        :multiple="false"
        :action="uploadUrl"
        :before-upload="beforeUpload"
        :on-exceed="onExceed"
        :on-error="onError"
        :on-success="onSuccess"
        :headers="headers"
      >
        <el-button size="small" type="primary" round>
          <upload-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
          {{ $t('omni.button.uploadVideo') }}
        </el-button>
      </el-upload>
    </div>
    <div v-if="videoUrl" class="file-list flex flex-wrap gap-[10px]">
      <file-preview :url="videoUrl" :name="videoName" :percentage="100" @remove="onRemove" />
    </div>
  </div>
</template>

<script lang="ts">
import { UploadIcon } from '@acedatacloud/core/icons/components';
import { defineComponent } from 'vue';
import { OMNI_12_MODEL } from '@/constants';
import { ElButton, ElUpload, ElMessage, UploadFiles, UploadFile } from 'element-plus';
import {
  getBaseUrlPlatform,
  uploadTrackerMixin,
  dropUploadMixin,
  isUploadSizeAllowed,
  formatBytes,
  MAX_UPLOAD_BYTES
} from '@/utils';
import InfoIcon from '@/components/common/InfoIcon.vue';
import FilePreview from '@/components/common/FilePreview.vue';

interface IData {
  fileList: UploadFiles;
  uploadUrl: string;
}

export default defineComponent({
  name: 'OmniVideoInput',
  components: {
    ElUpload,
    ElButton,
    InfoIcon,
    FilePreview,
    UploadIcon
  },
  mixins: [dropUploadMixin, uploadTrackerMixin],
  data(): IData {
    return {
      fileList: [],
      uploadUrl: getBaseUrlPlatform() + '/api/v1/files/'
    };
  },
  computed: {
    omni12(): boolean {
      return this.$store.state.omni?.config?.model === OMNI_12_MODEL;
    },
    headers() {
      return {
        Authorization: `Bearer ${this.$store.state.token.access}`
      };
    },
    videoUrl(): string | undefined {
      return this.$store.state.omni?.config?.video_urls?.[0];
    },
    videoName(): string {
      const url = this.videoUrl || '';
      return url.split('/').pop() || url;
    }
  },
  methods: {
    onExceed() {
      ElMessage.warning(this.$t('omni.message.uploadVideoExceed'));
    },
    onError() {
      ElMessage.error(this.$t('omni.message.uploadVideoError'));
    },
    beforeUpload(file: File) {
      const isMP4orMOV = file.type === 'video/mp4' || file.type === 'video/quicktime';
      // Capped at the platform upload limit: a larger file cannot reach COS at
      // all, and the request hangs rather than failing. See utils/uploadSize.ts.
      const withinLimit = isUploadSizeAllowed(file.size);
      if (!isMP4orMOV) {
        ElMessage.error(this.$t('omni.message.uploadVideoTypeFailed'));
        return false;
      }
      if (!withinLimit) {
        ElMessage.error(this.$t('omni.message.uploadVideoSizeExceed', { max: formatBytes(MAX_UPLOAD_BYTES) }));
        return false;
      }
      return true;
    },
    setVideoUrls(url?: string) {
      this.$store.commit('omni/setConfig', {
        ...this.$store.state.omni?.config,
        video_urls: url ? [url] : undefined
      });
    },
    onRemove() {
      this.fileList = [];
      this.setVideoUrls(undefined);
    },
    async onSuccess(response: any, file: UploadFile) {
      const url = response?.file_url || (file?.response as any)?.file_url;
      this.setVideoUrls(url || undefined);
    }
  }
});
</script>

<style lang="scss" scoped>
.title {
  font-size: 14px;
}
</style>
