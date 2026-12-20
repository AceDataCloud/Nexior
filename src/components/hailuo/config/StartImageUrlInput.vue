<template>
  <div class="scenario-upload-field">
    <div class="flex justify-start items-center">
      <span class="text-sm font-bold">{{ $t('hailuo.name.startImageUrl') }}</span>
      <info-icon :content="$t('hailuo.description.startImageUrl')" class="info" />
    </div>
    <el-upload
      ref="uploader"
      v-model:file-list="fileList"
      class="scenario-upload-control"
      accept=".png,.jpg,.jpeg,.gif,.bmp,.webp"
      name="file"
      :show-file-list="true"
      :limit="1"
      :multiple="false"
      list-type="picture"
      :before-upload="beforeUploadSizeGuard"
      :action="uploadUrl"
      :on-exceed="onExceed"
      :on-error="onError"
      :on-remove="onRemove"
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
      <scenario-upload-button>{{ $t('hailuo.button.uploadStartImageUrl') }}</scenario-upload-button>
    </el-upload>
  </div>
</template>

<script lang="ts">
import ScenarioUploadButton from '@/components/common/ScenarioUploadButton.vue';
import { defineComponent } from 'vue';
import { ElUpload, ElMessage, UploadFiles, UploadFile } from 'element-plus';
import {
  getBaseUrlPlatform,
  pasteUploadMixin,
  dropUploadMixin,
  uploadTrackerMixin,
  uploadSizeGuardMixin
} from '@/utils';
import InfoIcon from '@/components/common/InfoIcon.vue';
import ImagePreview from '@/components/common/ImagePreview.vue';

export const DEFAULT_CONTENT = '';

interface IData {
  fileList: UploadFiles;
  uploadUrl: string;
}

export default defineComponent({
  name: 'StartImageUrlInput',
  components: {
    ScenarioUploadButton,
    ElUpload,
    InfoIcon,
    ImagePreview
  },
  mixins: [pasteUploadMixin, dropUploadMixin, uploadTrackerMixin, uploadSizeGuardMixin],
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
      return this.fileList.map((file: UploadFile) => file.url).filter((url: string | undefined) => url !== undefined);
    },
    value: {
      get() {
        return this.$store.state.hailuo?.config?.first_image_url;
      },
      set() {
        const url = this.urls?.[0];
        this.$store.commit('hailuo/setConfig', {
          ...this.$store.state.hailuo?.config,
          first_image_url: url
        });
      }
    }
  },
  mounted() {
    if (!this.value) {
      this.value = undefined;
    }
    this.onSetStartImageUrl();
  },
  methods: {
    onExceed() {
      ElMessage.warning(this.$t('hailuo.message.uploadStartImageExceed'));
    },
    onError() {
      ElMessage.error(this.$t('hailuo.message.uploadStartImageError'));
    },
    async onRemove() {
      ElMessage.error(this.$t('hailuo.message.uploadStartImageError'));
    },
    onSetStartImageUrl() {
      const url = this.urls?.[0];
      this.$store.commit('hailuo/setConfig', {
        ...this.$store.state.hailuo?.config,
        first_image_url: url
      });
    },
    async onSuccess() {
      this.onSetStartImageUrl();
    }
  }
});
</script>
