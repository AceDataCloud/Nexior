<template>
  <div class="preview">
    <div class="left">
      <capability-presentation capability="kling" part="avatar" class="avatar" />
    </div>
    <div class="main">
      <div class="bot">
        <capability-presentation capability="kling" part="name" />
        <span class="datetime">
          {{ $dayjs.format('' + new Date(parseFloat((modelValue?.created_at || '').toString()) * 1000)) }}
        </span>
        <el-tooltip effect="dark" :content="$t('common.button.delete')" placement="top">
          <button
            v-if="modelValue?.id"
            type="button"
            class="btn-delete"
            :aria-label="$t('common.button.delete')"
            @click.stop="onDelete"
          >
            <delete-icon :size="'1em' as any" aria-hidden="true" focusable="false" />
          </button>
        </el-tooltip>
      </div>
      <div
        v-if="referenceImages.length > 0 || referenceVideos.length > 0 || referenceAudios.length > 0 || displayText"
        class="info"
      >
        <div
          v-if="referenceImages.length > 0 || referenceVideos.length > 0 || referenceAudios.length > 0"
          class="request-media flex justify-start items-center gap-2 w-full overflow-x-auto"
        >
          <image-preview
            v-for="(image, idx) in referenceImages"
            :key="`image-${idx}`"
            :url="image.url"
            :name="image.name"
            :closable="false"
          />
          <video-preview
            v-for="(video, idx) in referenceVideos"
            :key="`video-${idx}`"
            :url="video.url"
            :name="video.name"
          />
          <audio-preview
            v-for="(audio, idx) in referenceAudios"
            :key="`audio-${idx}`"
            :url="audio.url"
            :name="audio.name"
          />
        </div>
        <p v-if="displayText" class="prompt">
          {{ displayText }}
          <span v-if="!modelValue?.response"> - ({{ $t('kling.status.pending') }}) </span>
          <span v-else-if="isWaiting"> - ({{ $t('kling.status.processing') }}) </span>
        </p>
      </div>
      <!-- Display success message -->
      <div v-if="modelValue?.response?.success === true && !isFailure" :class="{ content: true, failed: true }">
        <div v-if="modelValue?.response.video_url" class="mb-4">
          <video-player :src="modelValue?.response.video_url" />
        </div>
        <div v-if="modelValue?.response.success" :class="{ operations: true, 'mt-2': true }">
          <el-tooltip class="box-item" effect="dark" :content="$t('kling.message.downloadVideo')" placement="top-start">
            <el-button
              v-if="modelValue?.response.video_url"
              type="info"
              size="small"
              class="btn-action"
              @click="onDownload($event, modelValue?.response.video_url)"
            >
              {{ $t('kling.button.download') }}
            </el-button>
          </el-tooltip>
          <api-code-button path="/kling/videos" :body="modelValue?.request" />
          <report-button
            service="kling"
            :target-id="modelValue?.id"
            :snapshot="{
              input_image_urls: referenceImages.map((image) => image.url),
              input_video_urls: referenceVideos.map((video) => video.url),
              prompt: displayText,
              video_url: modelValue?.response?.video_url
            }"
          />
        </div>
        <el-alert :closable="false" class="mt-2 success">
          <p class="text-[var(--el-text-color-regular)] text-xs mb-2">
            <channel-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('kling.name.model') }}:
            {{ modelValue?.request?.model }}
          </p>
          <p class="text-[var(--el-text-color-regular)] text-xs mb-2">
            <magic-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('kling.name.taskId') }}:
            {{ modelValue?.id }}
            <copy-to-clipboard :content="modelValue?.id!" />
          </p>
          <p v-if="modelValue?.elapsed" class="text-[var(--el-text-color-regular)] text-xs mb-0">
            <time-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('kling.name.elapsed') }}: {{ modelValue?.elapsed?.toFixed(2) }}s
          </p>
        </el-alert>
      </div>
      <!-- Display error message -->
      <div v-if="isFailure" :class="{ content: true }">
        <el-alert :closable="false" class="failure">
          <template #template>
            <warning-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('kling.name.failure') }}
          </template>
          <p class="text-[var(--el-text-color-regular)] text-xs mb-2">
            <magic-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('kling.name.taskId') }}:
            {{ modelValue?.id }}
            <copy-to-clipboard :content="modelValue?.id!" />
          </p>
          <p class="text-[var(--el-text-color-regular)] text-xs mb-2">
            <info-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('kling.name.failureReason') }}:
            {{ modelValue?.response?.error?.message }}
            <copy-to-clipboard :content="modelValue?.response?.error?.message!" />
          </p>
          <p v-if="modelValue?.elapsed" class="text-[var(--el-text-color-regular)] text-xs mb-2">
            <time-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('kling.name.elapsed') }}: {{ modelValue?.elapsed?.toFixed(2) }}s
          </p>
          <p v-if="modelValue?.response?.trace_id" class="text-[var(--el-text-color-regular)] text-xs mb-0">
            <channel-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('kling.name.traceId') }}:
            {{ modelValue?.response?.trace_id }}
            <copy-to-clipboard :content="modelValue?.response?.trace_id" />
          </p>
        </el-alert>
      </div>
      <!-- Display error message -->
      <div v-if="isWaiting" :class="{ content: true }">
        <el-alert :closable="false" class="info">
          <template #template>
            <time-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t(modelValue?.response ? 'kling.status.processing' : 'kling.status.pending') }}
          </template>
          <p class="text-[var(--el-text-color-regular)] text-xs mb-2">
            <magic-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('kling.name.taskId') }}:
            {{ modelValue?.id }}
            <copy-to-clipboard :content="modelValue?.id!" />
          </p>
          <p v-if="modelValue?.response?.trace_id" class="text-[var(--el-text-color-regular)] text-xs mb-0">
            <channel-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('kling.name.traceId') }}:
            {{ modelValue?.response?.trace_id }}
            <copy-to-clipboard :content="modelValue?.response?.trace_id" />
          </p>
        </el-alert>
      </div>
    </div>
  </div>
</template>

<script lang="ts">
import {
  ChannelIcon,
  DeleteIcon,
  InfoIcon,
  MagicIcon,
  TimeIcon,
  WarningIcon
} from '@acedatacloud/core/icons/components';
import { defineComponent } from 'vue';
import { ElAlert, ElButton, ElTooltip, ElMessageBox, ElMessage } from 'element-plus';
import { IKlingTask } from '@/models';
import CopyToClipboard from '@/components/common/CopyToClipboard.vue';
import VideoPlayer from '@/components/common/VideoPlayer.vue';
import ImagePreview from '@/components/common/ImagePreview.vue';
import VideoPreview from '@/components/common/VideoPreview.vue';
import AudioPreview from '@/components/common/AudioPreview.vue';
import ApiCodeButton from '@/components/common/ApiCodeButton.vue';
import ReportButton from '@/components/common/ReportButton.vue';

export default defineComponent({
  name: 'TaskPreview',
  components: {
    DeleteIcon,
    ChannelIcon,
    InfoIcon,
    MagicIcon,
    TimeIcon,
    WarningIcon,
    CopyToClipboard,
    ElAlert,
    VideoPlayer,
    ElTooltip,
    ElButton,
    ImagePreview,
    VideoPreview,
    AudioPreview,
    ApiCodeButton,
    ReportButton
  },
  props: {
    modelValue: {
      type: Object as () => IKlingTask | undefined,
      required: true
    }
  },
  data() {
    return {};
  },
  computed: {
    isFailure(): boolean {
      const response = this.modelValue?.response;
      return (
        response?.success === false ||
        !!response?.error ||
        response?.state === 'failed' ||
        response?.state === 'cancelled'
      );
    },
    isWaiting(): boolean {
      const response = this.modelValue?.response;
      return !response || (!this.isFailure && response.success !== true && !response.video_url);
    },
    application() {
      return this.$store.state.kling?.application;
    },
    config() {
      return this.$store.state.kling?.config;
    },
    displayText(): string {
      return this.modelValue?.request?.prompt?.trim() || this.modelValue?.request?.text?.trim() || '';
    },
    referenceImages(): { url: string; name: string }[] {
      const images: { url: string; name: string }[] = [];
      const startImageUrl = this.modelValue?.request?.start_image_url;
      const endImageUrl = this.modelValue?.request?.end_image_url;
      const imageUrl = this.modelValue?.request?.image_url;
      if (startImageUrl) {
        images.push({ url: startImageUrl, name: 'start-image' });
      }
      if (endImageUrl) {
        images.push({ url: endImageUrl, name: 'end-image' });
      }
      if (imageUrl) {
        images.push({ url: imageUrl, name: 'reference-image' });
      }
      return images;
    },
    referenceVideos(): { url: string; name: string }[] {
      const videos: { url: string; name: string }[] = [];
      const videoUrl = this.modelValue?.request?.video_url;
      if (videoUrl) {
        videos.push({ url: videoUrl, name: 'reference-video' });
      }
      const videoList = this.modelValue?.request?.video_list;
      (Array.isArray(videoList) ? videoList : []).forEach((video, idx) => {
        if (video?.video_url) {
          videos.push({ url: video.video_url, name: `reference-video-${idx + 1}` });
        }
      });
      return videos;
    },
    referenceAudios(): { url: string; name: string }[] {
      const audioUrl = this.modelValue?.request?.audio_url;
      return audioUrl ? [{ url: audioUrl, name: 'reference-audio' }] : [];
    }
  },
  methods: {
    async onDelete() {
      const id = this.modelValue?.id;
      if (!id) return;
      try {
        await ElMessageBox.confirm(this.$t('common.message.deleteTaskConfirm'), this.$t('common.button.delete'), {
          type: 'warning',
          confirmButtonText: this.$t('common.button.delete'),
          cancelButtonText: this.$t('common.button.cancel'),
          confirmButtonClass: 'el-button--danger'
        });
      } catch {
        return; // user cancelled
      }
      try {
        await this.$store.dispatch('kling/deleteTask', { id });
        ElMessage.success(this.$t('common.message.deleteTaskSuccess'));
      } catch {
        ElMessage.error(this.$t('common.message.deleteTaskFailed'));
      }
    },
    onDownload(event: MouseEvent, video_url: string) {
      event?.stopPropagation();
      console.log('on download');
      // download url here
      window.open(video_url, '_blank');
    },
    onOpenVideo(url: string) {
      window.open(url, '_blank');
    }
  }
});
</script>

<style lang="scss" scoped>
$left-width: 70px;
.preview {
  width: 100%;
  height: fit-content;
  text-align: left;
  display: flex;
  flex-direction: row;
  margin-bottom: 15px;
  .left {
    width: $left-width;
    .avatar {
      width: 50px;
      height: 50px;
      margin: 10px;
      border-radius: 50%;
    }
  }

  .main {
    flex: 1;
    width: calc(100% - $left-width);
    min-width: 0;
    padding: 10px 10px 0 10px;

    .bot {
      display: flex;
      align-items: center;
      font-size: 16px;
      font-weight: bold;
      color: var(--el-color-primary);
      margin-bottom: 0;
      margin-top: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      .datetime {
        font-size: 12px;
        overflow: hidden;
        text-overflow: ellipsis;
        font-weight: normal;
        color: var(--el-text-color-secondary);
        margin-left: 10px;
      }
      .btn-delete {
        margin-left: auto;
        padding: 4px 6px;
        border: none;
        background: transparent;
        cursor: pointer;
        line-height: 1;
        color: var(--el-text-color-secondary);
        // Hover-reveal on pointer devices; keep it out of the way until wanted.
        opacity: 0;
        transition:
          opacity 0.15s ease,
          color 0.15s ease;
        &:hover {
          color: var(--el-color-danger);
        }
        // Touch devices have no hover — always show the control.
        @media (hover: none) {
          opacity: 1;
        }
      }
    }

    .info {
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin-top: 8px;
      overflow: hidden;
      .prompt {
        font-size: 16px;
        font-weight: bold;
        color: var(--el-text-color-regular);
        margin: 0;
        white-space: normal;
        word-break: break-word;
        overflow-wrap: anywhere;
      }
    }

    .content {
      margin-top: 8px;
      word-break: break-word;
      overflow-wrap: anywhere;
      .el-alert {
        border-left-width: 2px;
        border-left-style: solid;
        &.failure {
          border-color: var(--el-color-danger);
        }
        &.success {
          border-color: var(--el-color-success);
        }
        &.info {
          border-color: var(--el-color-info);
        }
        // Drop the trailing `mb-2` on whichever `<p>` ends up rendered
        // last (trace_id / elapsed are conditional — e.g. pending tasks).
        :deep(p:last-child) {
          margin-bottom: 0;
        }
      }
    }

    .operations {
      display: flex;
      justify-content: left;
      flex-direction: row;
      width: 100%;
      align-items: baseline;
      flex-wrap: wrap;
      overflow: hidden;
      text-align: center;
      color: var(--el-text-color-regular);
      font-size: 14px;
      overflow-y: scroll;

      &.full {
        height: 70px;
      }

      .btn-action {
        margin-bottom: 10px;
      }
    }
  }

  // Reveal the trash icon when hovering anywhere on the card.
  &:hover .main .bot .btn-delete {
    opacity: 1;
  }
}
</style>
