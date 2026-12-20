<template>
  <div class="scenario-upload-field">
    <div class="flex justify-start items-center">
      <span class="text-sm font-bold">
        {{ $t('midjourney.name.imageUrl') }}
        <span class="text-red-500" aria-hidden="true">*</span>
      </span>
      <info-icon :content="$t('midjourney.description.imageUrl')" />
    </div>
    <el-upload
      ref="uploader"
      v-model:file-list="fileList"
      name="file"
      :limit="5"
      class="scenario-upload-control"
      accept=".png,.jpg,.jpeg,.gif,.bmp,.webp"
      :multiple="true"
      list-type="picture"
      :before-upload="beforeUploadSizeGuard"
      :action="uploadUrl"
      :on-exceed="onExceed"
      :on-error="onError"
      :headers="headers"
    >
      <template #file="{ file }">
        <image-preview
          :url="file.url || (file.response as any)?.file_url"
          :name="file.name"
          :percentage="file.percentage"
          @remove="fileList.splice(fileList.indexOf(file), 1)"
        />
      </template>
      <scenario-upload-button>{{ $t('midjourney.button.uploadImageUrl') }}</scenario-upload-button>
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
  name: 'ReferenceImage',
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
    }
  },
  watch: {
    urls: {
      handler(val) {
        console.debug('URLs changed:', val);
        this.$store.commit('midjourney/setConfig', {
          ...this.$store.state.midjourney.config,
          image_url: val[0]
        });
      }
    }
  },
  methods: {
    onExceed() {
      ElMessage.warning(this.$t('midjourney.message.uploadStartImageExceed'));
    },
    onError() {
      ElMessage.error(this.$t('midjourney.message.uploadStartImageError'));
    }
  }
});
</script>
