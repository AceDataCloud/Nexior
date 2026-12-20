<template>
  <div class="scenario-upload-field">
    <div class="flex justify-start items-center">
      <span class="text-sm font-bold">{{ $t('sora.name.startEndImage') }}</span>
      <info-icon :content="$t('sora.description.uploadStartEndImage')" />
    </div>
    <el-upload
      ref="uploader"
      v-model:file-list="fileList"
      name="file"
      accept=".png,.jpg,.jpeg,.gif,.bmp,.webp"
      :limit="2"
      class="scenario-upload-control"
      :multiple="false"
      :before-upload="beforeUploadSizeGuard"
      :action="uploadUrl"
      list-type="picture"
      :on-exceed="onExceed"
      :on-error="onError"
      :on-success="onSuccess"
      :headers="headers"
    >
      <template #file="{ file }">
        <image-preview
          v-if="file.url && file.percentage !== undefined"
          :url="file.url"
          :name="file.name"
          :percentage="file.percentage"
          @remove="fileList.splice(fileList.indexOf(file), 1)"
        />
      </template>
      <scenario-upload-button>{{ $t('sora.button.uploadReferences') }}</scenario-upload-button>
    </el-upload>
  </div>
</template>

<script lang="ts">
import ScenarioUploadButton from '@/components/common/ScenarioUploadButton.vue';
import { defineComponent } from 'vue';
import { ElUpload, UploadFiles, UploadFile, ElMessage } from 'element-plus';
import {
  getBaseUrlPlatform,
  pasteUploadMixin,
  dropUploadMixin,
  uploadTrackerMixin,
  uploadSizeGuardMixin
} from '@/utils';
import InfoIcon from '@/components/common/InfoIcon.vue';
import ImagePreview from '@/components/common/ImagePreview.vue';

interface IData {
  fileList: UploadFiles;
  uploadUrl: string;
}

export default defineComponent({
  name: 'StartEndImage',
  components: {
    ScenarioUploadButton,
    ElUpload,
    InfoIcon,
    ImagePreview
  },
  mixins: [pasteUploadMixin, dropUploadMixin, uploadTrackerMixin, uploadSizeGuardMixin],
  emits: ['change'],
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
    urls() {
      // @ts-ignore
      return this.fileList.map((file: UploadFile) => file?.response?.file_url);
    },
    value: {
      get() {
        return this.$store.state?.sora?.config?.image_urls;
      },
      set() {
        // this.$store.commit('sora/setConfig', {
        //   ...this.$store.state?.sora?.config,
        //   image_urls: val
        // });
      }
    }
  },
  mounted() {
    if (!this.value) {
      this.value = undefined;
    }
    this.onSetStartEndImageUrl();
  },
  methods: {
    onExceed() {
      ElMessage.warning(this.$t('sora.message.uploadReferencesExceed'));
    },
    onError() {
      ElMessage.error(this.$t('sora.message.uploadReferencesError'));
    },
    onSetStartEndImageUrl() {
      const urls = this.urls;
      this.$store.commit('sora/setConfig', {
        ...this.$store.state?.sora?.config,
        image_urls: urls
      });
    },
    async onSuccess() {
      this.onSetStartEndImageUrl();
    }
  }
});
</script>
