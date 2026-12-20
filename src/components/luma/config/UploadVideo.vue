<template>
  <div class="scenario-upload-field">
    <div class="flex justify-start items-center">
      <span class="text-sm font-bold">{{ $t('luma.name.videoUrl') }}</span>
      <info-icon :content="$t('luma.description.videoUrl')" />
    </div>
    <el-upload
      ref="uploader"
      v-model:file-list="fileList"
      accept=".mp4"
      name="file"
      class="scenario-upload-control"
      :show-file-list="true"
      :limit="1"
      :multiple="false"
      :action="uploadUrl"
      :before-upload="beforeUpload"
      :on-exceed="onExceed"
      :on-error="onError"
      :on-success="onSuccess"
      :headers="headers"
    >
      <template #file="{ file }">
        <file-preview
          v-if="file.percentage != undefined"
          :url="file.url || (file.response as any)?.file_url"
          :name="file.name"
          :percentage="file.percentage"
          @remove="fileList.splice(fileList.indexOf(file), 1)"
        />
      </template>
      <scenario-upload-button>{{ $t('luma.button.uploadVideoUrl') }}</scenario-upload-button>
    </el-upload>
  </div>
</template>

<script lang="ts">
import ScenarioUploadButton from '@/components/common/ScenarioUploadButton.vue';
import { defineComponent } from 'vue';
import { ElUpload, ElMessage, UploadFiles } from 'element-plus';
import { getBaseUrlPlatform, uploadTrackerMixin, dropUploadMixin } from '@/utils';
import InfoIcon from '@/components/common/InfoIcon.vue';
import FilePreview from '@/components/common/FilePreview.vue';

export const DEFAULT_CONTENT = '';

interface IData {
  fileList: UploadFiles;
  uploadUrl: string;
}

export default defineComponent({
  name: 'UploadVideo',
  components: {
    ScenarioUploadButton,
    ElUpload,
    InfoIcon,
    FilePreview
  },
  mixins: [dropUploadMixin, uploadTrackerMixin],
  data(): IData {
    return {
      fileList: [],
      uploadUrl: getBaseUrlPlatform() + '/api/v1/files/'
    };
  },
  computed: {
    headers() {
      return {
        Authorization: `Bearer ${this.$store.state.token.access}`
      };
    },
    urls(): string[] {
      // @ts-ignore
      return this.fileList.map((file: UploadFile) => file?.response?.file_url);
    },
    value: {
      get() {
        return this.$store.state.luma?.config?.video_url;
      },
      set() {
        const url = this.urls?.[0];
        this.$store.commit('luma/setConfig', {
          ...this.$store.state.luma?.config,
          video_url: url
        });
      }
    }
  },
  mounted() {
    if (!this.value) {
      this.value = undefined;
    }
    // this.onSetVideoUrl();
  },
  methods: {
    onExceed() {
      ElMessage.warning(this.$t('luma.message.uploadVideoExceed'));
    },
    onError() {
      ElMessage.error(this.$t('luma.message.uploadVideoError'));
    },
    beforeUpload(file: File) {
      const isMP4 = file.type === 'video/mp4';
      const isLt10M = file.size / 1024 / 1024 < 10;

      if (!isMP4) {
        ElMessage.error(this.$t('luma.message.uploadVideoTypeFailed'));
        return false;
      }
      if (!isLt10M) {
        ElMessage.error(this.$t('luma.message.uploadVideoSizeExceed'));
        return false;
      }
      return true;
    },
    onSetVideoUrl() {
      const url = this.urls?.[0];
      this.$store.commit('luma/setConfig', {
        ...this.$store.state.luma?.config,
        video_url: url,
        action: 'extend'
      });
    },
    async onSuccess() {
      this.onSetVideoUrl();
    }
  }
});
</script>
