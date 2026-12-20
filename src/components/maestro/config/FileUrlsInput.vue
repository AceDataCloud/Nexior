<template>
  <div>
    <el-upload
      ref="uploader"
      v-model:file-list="fileList"
      :accept="MAESTRO_FILE_ACCEPT"
      name="file"
      class="w-full"
      :limit="MAESTRO_FILE_LIMIT"
      :multiple="true"
      :before-upload="beforeUploadSizeGuard"
      :action="uploadUrl"
      :headers="headers"
      :on-exceed="onExceed"
      :on-error="onError"
      :on-success="onChange"
      :on-remove="onChange"
    >
      <scenario-upload-button>{{ $t('maestro.button.uploadFiles') }}</scenario-upload-button>
    </el-upload>
  </div>
</template>

<script lang="ts">
import ScenarioUploadButton from '@/components/common/ScenarioUploadButton.vue';
import { defineComponent } from 'vue';
import { ElUpload, ElMessage, UploadFiles, UploadFile } from 'element-plus';
import { getBaseUrlPlatform, dropUploadMixin, uploadSizeGuardMixin } from '@/utils';
import { MAESTRO_FILE_ACCEPT, MAESTRO_FILE_LIMIT } from '@/constants';

interface IData {
  fileList: UploadFiles;
  uploadUrl: string;
  MAESTRO_FILE_ACCEPT: string;
  MAESTRO_FILE_LIMIT: number;
}

export default defineComponent({
  name: 'MaestroFileUrlsInput',
  components: {
    ScenarioUploadButton,
    ElUpload
  },
  mixins: [dropUploadMixin, uploadSizeGuardMixin],
  data(): IData {
    return {
      fileList: [],
      uploadUrl: getBaseUrlPlatform() + '/api/v1/files/',
      MAESTRO_FILE_ACCEPT,
      MAESTRO_FILE_LIMIT
    };
  },
  computed: {
    headers() {
      return {
        Authorization: `Bearer ${this.$store.state.token.access}`
      };
    },
    value(): string[] {
      return this.$store.state.maestro?.config?.file_urls || [];
    }
  },
  watch: {
    value: {
      immediate: true,
      handler(urls: string[]) {
        const existingByUrl = new Map(
          this.fileList.map((file) => [((file?.response as any)?.file_url as string) || file.url, file])
        );
        const synced = urls.map(
          (url) =>
            existingByUrl.get(url) ||
            ({
              name: url.split('/').pop() || url,
              url,
              status: 'success',
              percentage: 100,
              response: { file_url: url }
            } as UploadFile)
        );
        const uploading = this.fileList.filter((file) => !((file?.response as any)?.file_url || file.url));
        this.fileList = [...synced, ...uploading];
      }
    }
  },
  methods: {
    onExceed() {
      ElMessage.warning(this.$t('maestro.message.uploadExceed'));
    },
    onError() {
      ElMessage.error(this.$t('maestro.message.uploadError'));
    },
    onChange() {
      // Only files that finished uploading have a response.file_url.
      const urls = this.fileList
        .map((file: UploadFile) => ((file?.response as any)?.file_url as string | undefined) || file.url)
        .filter((url: string | undefined): url is string => !!url);
      this.$store.commit('maestro/setConfig', {
        ...this.$store.state.maestro?.config,
        file_urls: urls
      });
    }
  }
});
</script>
