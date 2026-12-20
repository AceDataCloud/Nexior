<template>
  <div v-if="capability.acceptsImage" class="scenario-upload-field">
    <div class="flex justify-start items-center">
      <span class="text-sm font-bold">{{ $t('seedance.name.firstFrame') }}</span>
      <meta-tag v-if="capability.requiresImage" class="required-badge" density="compact" tone="warning">
        {{ $t('seedance.name.required') }}
      </meta-tag>
      <info-icon :content="$t('seedance.description.firstFrame')" />
    </div>
    <el-upload
      ref="uploader"
      v-model:file-list="fileList"
      name="file"
      accept=".png,.jpg,.jpeg,.gif,.bmp,.webp"
      :limit="1"
      class="scenario-upload-control"
      :multiple="false"
      :before-upload="onBeforeUpload"
      :action="uploadUrl"
      list-type="picture"
      :on-exceed="onExceed"
      :on-error="onError"
      :on-success="onSuccess"
      :on-remove="onRemove"
      :headers="headers"
    >
      <template #file="{ file }">
        <image-preview
          v-if="file.url && file.percentage !== undefined"
          :url="file.url"
          :name="file.name"
          :percentage="file.percentage"
          @remove="onRemoveFile(file)"
        />
      </template>
      <el-tooltip :content="uploadTooltip" :disabled="!uploadDisabled" placement="top">
        <span>
          <scenario-upload-button :disabled="uploadDisabled">{{ $t('seedance.button.upload') }}</scenario-upload-button>
        </span>
      </el-tooltip>
    </el-upload>
  </div>
</template>

<script lang="ts">
import ScenarioUploadButton from '@/components/common/ScenarioUploadButton.vue';
import { MetaTag } from '@acedatacloud/core/components';

import { defineComponent } from 'vue';
import { ElUpload, ElTooltip, UploadFiles, UploadFile, ElMessage } from 'element-plus';
import {
  getBaseUrlPlatform,
  pasteUploadMixin,
  dropUploadMixin,
  uploadTrackerMixin,
  uploadSizeGuardMixin
} from '@/utils';
import InfoIcon from '@/components/common/InfoIcon.vue';
import ImagePreview from '@/components/common/ImagePreview.vue';
import { ISeedanceImageInput } from '@/models';
import { getSeedanceCapability } from '@/constants';
import { getSeedanceInputModes } from '@/utils/seedance';

interface IData {
  fileList: UploadFiles;
  uploadUrl: string;
}

export default defineComponent({
  name: 'SeedanceFirstFrameImage',
  components: {
    ScenarioUploadButton,
    MetaTag,
    ElUpload,
    ElTooltip,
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
    model(): string | undefined {
      return this.$store.state.seedance?.config?.model;
    },
    capability() {
      return getSeedanceCapability(this.model);
    },
    inputModes() {
      return getSeedanceInputModes(this.$store.state.seedance?.config);
    },
    uploadDisabled(): boolean {
      return this.inputModes.reference;
    },
    dropDisabled(): boolean {
      return this.uploadDisabled;
    },
    uploadTooltip(): string {
      return this.uploadDisabled ? this.$t('seedance.message.frameUploadBlocked') : '';
    },
    urls() {
      // @ts-ignore
      return this.fileList.map((file: UploadFile) => file?.response?.file_url);
    }
  },
  watch: {
    'capability.acceptsImage'(accepts: boolean) {
      if (!accepts) {
        this.fileList = [];
        this.onSetFirstFrameUrl();
      }
    }
  },
  methods: {
    onBeforeUpload(file: File): boolean {
      if (this.uploadDisabled) {
        ElMessage.warning(this.$t('seedance.message.frameUploadBlocked'));
        return false;
      }
      return this.beforeUploadSizeGuard(file);
    },
    onRemoveFile(file: UploadFile) {
      this.fileList.splice(this.fileList.indexOf(file), 1);
      this.onSetFirstFrameUrl();
    },
    onExceed() {
      ElMessage.warning(this.$t('seedance.message.uploadExceed'));
    },
    onError() {
      ElMessage.error(this.$t('seedance.message.uploadError'));
    },
    onSetFirstFrameUrl() {
      const url = this.urls?.[0];
      const existing = (this.$store.state.seedance?.config?.images || []) as ISeedanceImageInput[];
      const next = existing.filter((item) => item?.role !== 'first_frame');
      if (url) {
        next.push({ url, role: 'first_frame' });
      }
      this.$store.commit('seedance/setConfig', {
        ...this.$store.state.seedance?.config,
        images: next.length > 0 ? next : undefined
      });
    },
    async onSuccess() {
      this.onSetFirstFrameUrl();
    },
    async onRemove() {
      this.onSetFirstFrameUrl();
    }
  }
});
</script>

<style lang="scss" scoped>
.required-badge {
  margin-left: var(--adc-space-2);
}
</style>
