<template>
  <div class="preview">
    <div class="left">
      <capability-presentation capability="seedance" part="avatar" class="avatar" />
    </div>
    <div class="main">
      <div class="bot">
        <capability-presentation capability="seedance" part="name" />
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
      <div class="info">
        <div
          v-if="referenceImages.length > 0 || referenceAudios.length > 0 || referenceVideos.length > 0"
          class="flex justify-start items-center gap-2 mt-2 w-full overflow-x-auto"
        >
          <image-preview
            v-for="(image, idx) in referenceImages"
            :key="`image-${idx}`"
            :url="image.url"
            :name="image.name"
            :closable="false"
          />
          <audio-preview
            v-for="(url, idx) in referenceAudios"
            :key="`audio-${idx}`"
            :url="url"
            :name="`audio-${idx + 1}`"
          />
          <video-preview
            v-for="(url, idx) in referenceVideos"
            :key="`video-${idx}`"
            :url="url"
            :name="`video-${idx + 1}`"
          />
        </div>
        <p v-if="promptText" class="prompt mt-2">
          {{ promptText }}
          <span v-if="!modelValue?.response"> - ({{ $t('seedance.status.pending') }}) </span>
          <span v-else-if="video?.status === 'processing' || video?.status === 'pending'">
            - ({{ $t('seedance.status.processing') }})
          </span>
        </p>
      </div>
      <div v-if="!modelValue?.response" :class="{ content: true }">
        <el-alert :closable="false" class="info">
          <template #template>
            <time-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('seedance.status.pending') }}
          </template>
          <p class="text-[var(--el-text-color-regular)] text-xs mb-0">
            <magic-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('seedance.name.taskId') }}:
            {{ modelValue?.id }}
            <copy-to-clipboard :content="modelValue?.id!" class="btn-copy inline-block" />
          </p>
        </el-alert>
      </div>
      <div v-else-if="modelValue?.response?.success === true" :class="{ content: true }">
        <div v-if="video?.video_url" class="mb-4">
          <video-player :src="video?.video_url" />
        </div>
        <div v-if="video?.last_frame_url" class="mb-4">
          <image-wrapper :src="video?.last_frame_url" :raw-src="video?.last_frame_url" />
        </div>
        <div v-if="video?.video_url" :class="{ operations: true, 'mt-2': true, 'mb-2': true }">
          <el-tooltip
            class="box-item"
            effect="dark"
            :content="$t('seedance.message.downloadVideo')"
            placement="top-start"
          >
            <el-button type="info" size="small" class="btn-action" @click.stop="onDownload(video?.video_url)">
              {{ $t('seedance.button.download') }}
            </el-button>
          </el-tooltip>
          <api-code-button path="/seedance/videos" :body="apiCodeBody" />
          <report-button
            service="seedance"
            :target-id="modelValue?.id"
            :snapshot="{
              input_image_urls: referenceImages.map((image) => image.url),
              input_audio_urls: referenceAudios,
              input_video_urls: referenceVideos,
              prompt: promptText,
              video_url: video?.video_url
            }"
          />
        </div>
        <el-alert :closable="false" class="mt-2 success">
          <p v-if="modelValue?.request?.model" class="text-[var(--el-text-color-regular)] text-xs mb-2">
            <application-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('seedance.name.model') }}:
            {{ modelValue?.request?.model }}
          </p>
          <p v-if="video?.duration" class="text-[var(--el-text-color-regular)] text-xs mb-2">
            <time-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('seedance.name.duration') }}: {{ video?.duration }}s
          </p>
          <p v-if="video?.resolution" class="text-[var(--el-text-color-regular)] text-xs mb-2">
            <fullscreen-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('seedance.name.resolution') }}:
            {{ video?.resolution }}
            <span v-if="video?.ratio"> · {{ video?.ratio }}</span>
            <span v-if="video?.framespersecond"> · {{ video?.framespersecond }}fps</span>
          </p>
          <p v-if="modelValue?.request?.generate_audio" class="text-[var(--el-text-color-regular)] text-xs mb-2">
            <volume-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('seedance.name.generateAudio') }}:
            {{ $t('seedance.button.on') }}
          </p>
          <p class="text-[var(--el-text-color-regular)] text-xs mb-2">
            <magic-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('seedance.name.taskId') }}:
            {{ modelValue?.id }}
            <copy-to-clipboard :content="modelValue?.id!" class="btn-copy inline-block" />
          </p>
          <p v-if="modelValue?.elapsed" class="text-[var(--el-text-color-regular)] text-xs mb-2">
            <time-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('seedance.name.elapsed') }}: {{ modelValue?.elapsed?.toFixed(2) }}s
          </p>
          <p v-if="modelValue?.response?.trace_id" class="text-[var(--el-text-color-regular)] text-xs mb-0">
            <channel-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('seedance.name.traceId') }}:
            {{ modelValue?.response?.trace_id }}
            <copy-to-clipboard :content="modelValue?.response?.trace_id" class="btn-copy inline-block" />
          </p>
        </el-alert>
      </div>
      <div v-else-if="modelValue?.response?.success === false" :class="{ content: true }">
        <el-alert :closable="false" class="failure">
          <template #template>
            <warning-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('seedance.name.failure') }}
          </template>
          <p class="text-[var(--el-text-color-regular)] text-xs mb-2">
            <magic-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('seedance.name.taskId') }}:
            {{ modelValue?.id }}
            <copy-to-clipboard :content="modelValue?.id!" class="btn-copy inline-block" />
          </p>
          <p v-if="modelValue?.response?.error?.message" class="text-[var(--el-text-color-regular)] text-xs mb-2">
            <info-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('seedance.name.failureReason') }}:
            {{ modelValue?.response?.error?.message }}
            <copy-to-clipboard :content="modelValue?.response?.error?.message!" class="btn-copy inline-block" />
          </p>
          <p v-if="modelValue?.elapsed" class="text-[var(--el-text-color-regular)] text-xs mb-2">
            <time-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('seedance.name.elapsed') }}: {{ modelValue?.elapsed?.toFixed(2) }}s
          </p>
          <p v-if="modelValue?.response?.trace_id" class="text-[var(--el-text-color-regular)] text-xs mb-0">
            <channel-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('seedance.name.traceId') }}:
            {{ modelValue?.response?.trace_id }}
            <copy-to-clipboard :content="modelValue?.response?.trace_id" class="btn-copy inline-block" />
          </p>
        </el-alert>
      </div>
      <div v-else :class="{ content: true }">
        <el-alert :closable="false" class="info">
          <template #template>
            <info-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('seedance.name.status') }}
          </template>
          <p class="text-[var(--el-text-color-regular)] text-xs mb-2">
            <magic-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('seedance.name.taskId') }}:
            {{ modelValue?.id }}
            <copy-to-clipboard :content="modelValue?.id!" class="btn-copy inline-block" />
          </p>
          <p v-if="modelValue?.response?.trace_id" class="text-[var(--el-text-color-regular)] text-xs mb-0">
            <channel-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('seedance.name.traceId') }}:
            {{ modelValue?.response?.trace_id }}
            <copy-to-clipboard :content="modelValue?.response?.trace_id" class="btn-copy inline-block" />
          </p>
        </el-alert>
      </div>
    </div>
  </div>
</template>

<script lang="ts">
import {
  ApplicationIcon,
  ChannelIcon,
  DeleteIcon,
  FullscreenIcon,
  InfoIcon,
  MagicIcon,
  TimeIcon,
  VolumeIcon,
  WarningIcon
} from '@acedatacloud/core/icons/components';
import { defineComponent } from 'vue';
import { ElAlert, ElButton, ElTooltip, ElMessageBox, ElMessage } from 'element-plus';
import { ISeedanceTask, ISeedanceVideo, SeedanceImageRole } from '@/models';
import CopyToClipboard from '@/components/common/CopyToClipboard.vue';
import VideoPlayer from '@/components/common/VideoPlayer.vue';
import ImageWrapper from '@/components/common/ImageWrapper.vue';
import ImagePreview from '@/components/common/ImagePreview.vue';
import AudioPreview from '@/components/common/AudioPreview.vue';
import VideoPreview from '@/components/common/VideoPreview.vue';
import ApiCodeButton from '@/components/common/ApiCodeButton.vue';
import ReportButton from '@/components/common/ReportButton.vue';

export default defineComponent({
  name: 'SeedanceTaskPreview',
  components: {
    DeleteIcon,
    ApplicationIcon,
    ChannelIcon,
    FullscreenIcon,
    InfoIcon,
    MagicIcon,
    TimeIcon,
    VolumeIcon,
    WarningIcon,
    CopyToClipboard,
    ElAlert,
    VideoPlayer,
    ElTooltip,
    ElButton,
    ImageWrapper,
    ImagePreview,
    AudioPreview,
    VideoPreview,
    ApiCodeButton,
    ReportButton
  },
  props: {
    modelValue: {
      type: Object as () => ISeedanceTask | undefined,
      required: true
    }
  },
  computed: {
    video(): ISeedanceVideo | undefined {
      const video = this.modelValue?.response?.data;
      if (!video) return undefined;
      return {
        ...video,
        video_url: video.video_url || video.content?.video_url,
        last_frame_url: video.last_frame_url || video.content?.last_frame_url
      };
    },
    // Drop the deprecated Ark `service_tier` from the copy/run "API code" body:
    // an old task may have stored `flex`, which batch-queues and times out on
    // re-run. Everything else is shown as-is.
    apiCodeBody(): Record<string, any> | undefined {
      const request = this.modelValue?.request as Record<string, any> | undefined;
      if (!request) {
        return request;
      }
      const { service_tier: _serviceTier, ...rest } = request;
      return rest;
    },
    // Audio/video requests fold the prompt into `content[]` and drop the flat
    // `prompt` field (see seedanceOperator.buildRequest), so fall back to the
    // content text item, then to the prompt echoed back on the response.
    promptText(): string | undefined {
      const request = this.modelValue?.request;
      if (request?.prompt) {
        return request.prompt;
      }
      const textItem = request?.content?.find((item) => item?.type === 'text' && item?.text);
      if (textItem?.text) {
        return textItem.text;
      }
      return this.video?.prompt;
    },
    referenceImages(): { url: string; name: string }[] {
      const images = this.collectImages();
      if (images.length === 0) {
        return [];
      }
      const ordered: { url: string; name: string }[] = [];
      const firstFrame = images.find((img) => img?.role === 'first_frame');
      if (firstFrame?.url) {
        ordered.push({ url: firstFrame.url, name: 'first-frame' });
      }
      const lastFrame = images.find((img) => img?.role === 'last_frame');
      if (lastFrame?.url) {
        ordered.push({ url: lastFrame.url, name: 'last-frame' });
      }
      images.forEach((img, idx) => {
        if (img?.url && img.role !== 'first_frame' && img.role !== 'last_frame') {
          ordered.push({ url: img.url, name: img.role || `image-${idx}` });
        }
      });
      return ordered;
    },
    // Reference media is folded into content[] for audio/video requests, so
    // gather urls from both the flat fields and the content items.
    referenceAudios(): string[] {
      const request = this.modelValue?.request;
      const urls = (request?.audios ?? []).map((a) => a?.url).filter(Boolean) as string[];
      (request?.content ?? []).forEach((item) => {
        if (item?.type === 'audio_url' && item?.audio_url?.url) {
          urls.push(item.audio_url.url);
        }
      });
      return urls;
    },
    referenceVideos(): string[] {
      const request = this.modelValue?.request;
      const urls = (request?.videos ?? []).map((v) => v?.url).filter(Boolean) as string[];
      (request?.content ?? []).forEach((item) => {
        if (item?.type === 'video_url' && item?.video_url?.url) {
          urls.push(item.video_url.url);
        }
      });
      return urls;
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
        await this.$store.dispatch('seedance/deleteTask', { id });
        ElMessage.success(this.$t('common.message.deleteTaskSuccess'));
      } catch {
        ElMessage.error(this.$t('common.message.deleteTaskFailed'));
      }
    },
    // Merge flat request.images with content[] image_url items (folded requests).
    collectImages(): { url?: string; role?: SeedanceImageRole }[] {
      const request = this.modelValue?.request;
      const images: { url?: string; role?: SeedanceImageRole }[] = Array.isArray(request?.images)
        ? [...request!.images]
        : [];
      (request?.content ?? []).forEach((item) => {
        if (item?.type === 'image_url' && item?.image_url?.url) {
          images.push({ url: item.image_url.url, role: item.role as SeedanceImageRole | undefined });
        }
      });
      return images;
    },
    onDownload(videoUrl: string) {
      window.open(videoUrl, '_blank');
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
      box-shadow: var(--app-shadow-xs);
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
      overflow: hidden;
      .prompt {
        font-size: 14px;
        font-weight: bold;
        color: var(--el-text-color-regular);
        margin-bottom: 10px;
        white-space: normal;
        word-break: break-word;
        overflow-wrap: anywhere;
      }
    }

    .content {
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
  }

  // Reveal the trash icon when hovering anywhere on the card.
  &:hover .main .bot .btn-delete {
    opacity: 1;
  }
}
</style>
