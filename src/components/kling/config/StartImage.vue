<template>
  <div class="scenario-upload-field">
    <div class="flex justify-start items-center">
      <span class="text-sm font-bold">{{ $t('kling.name.startImage') }}</span>
      <info-icon :content="$t('kling.description.uploadStartImage')" />
    </div>
    <el-upload
      ref="uploader"
      v-model:file-list="fileList"
      name="file"
      accept=".png,.jpg,.jpeg,.gif,.bmp,.webp"
      :limit="1"
      :disabled="reachedLimit"
      class="scenario-upload-control"
      :multiple="false"
      :action="uploadUrl"
      list-type="picture"
      :before-upload="onBeforeUpload"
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
          @remove="onRemove(file)"
        />
      </template>
      <el-tooltip :content="$t('kling.message.uploadReferencesExceed')" :disabled="!reachedLimit" placement="top">
        <span>
          <scenario-upload-button :disabled="reachedLimit">{{
            $t('kling.button.uploadReferences')
          }}</scenario-upload-button>
        </span>
      </el-tooltip>
    </el-upload>
  </div>
</template>

<script lang="ts">
import ScenarioUploadButton from '@/components/common/ScenarioUploadButton.vue';
import { defineComponent } from 'vue';
import { ElUpload, ElTooltip, UploadFiles, UploadFile, ElMessage } from 'element-plus';
import { getBaseUrlPlatform, pasteUploadMixin, dropUploadMixin, uploadTrackerMixin } from '@/utils';
import InfoIcon from '@/components/common/InfoIcon.vue';
import ImagePreview from '@/components/common/ImagePreview.vue';

interface IData {
  fileList: UploadFiles;
  uploadUrl: string;
}

export default defineComponent({
  name: 'StartImage',
  components: {
    ScenarioUploadButton,
    ElUpload,
    ElTooltip,
    InfoIcon,
    ImagePreview
  },
  mixins: [pasteUploadMixin, dropUploadMixin, uploadTrackerMixin],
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
    reachedLimit(): boolean {
      return (this.fileList?.length || 0) >= 1;
    },
    value: {
      get() {
        return this.$store.state?.kling?.config?.start_image_url;
      },
      set() {
        // this.$store.commit('kling/setConfig', {
        //   ...this.$store.state?.kling?.config,
        //   start_image_url: val
        // });
      }
    }
  },
  watch: {
    value(val: string | undefined) {
      if (!val && this.fileList.length > 0) {
        this.fileList = [];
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
      ElMessage.warning(this.$t('kling.message.uploadReferencesExceed'));
    },
    onError() {
      ElMessage.error(this.$t('kling.message.uploadReferencesError'));
    },
    onBeforeUpload(): boolean {
      const config = this.$store.state.kling?.config || {};
      if (config.video_list?.[0]?.refer_type === 'base') {
        ElMessage.warning(this.$t('kling.message.baseVideoFrameConflict'));
        return false;
      }
      const maxImages = config.video_list?.length ? 4 : 7;
      const total = (config.image_list?.length || 0) + Number(Boolean(config.end_image_url)) + 1;
      if (total > maxImages) {
        ElMessage.warning(this.$t('kling.message.referenceImagesTotalLimit', { count: maxImages }));
        return false;
      }
      return true;
    },
    onSetStartImageUrl() {
      const url = this.urls?.[0];
      this.$store.commit('kling/setConfig', {
        ...this.$store.state?.kling?.config,
        start_image_url: url
      });
    },
    async onSuccess() {
      this.onSetStartImageUrl();
    },
    onRemove(file: UploadFile) {
      this.fileList.splice(this.fileList.indexOf(file), 1);
      this.onSetStartImageUrl();
    }
  }
});
</script>
