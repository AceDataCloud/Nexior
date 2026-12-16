<template>
  <div v-if="modelValue?.type === 'imagine'" class="item">
    <div class="left">
      <capability-presentation capability="midjourney" part="avatar" class="avatar" />
    </div>
    <div class="preview">
      <div class="bot">
        <capability-presentation capability="midjourney" part="name" />
        <span class="datetime">
          {{ $dayjs.format('' + new Date(parseFloat((modelValue?.created_at || '').toString()) * 1000)) }}
        </span>
      </div>
      <div class="info">
        <p v-if="modelValue?.request?.prompt" class="prompt">
          {{ modelValue?.request?.prompt }}
          <span v-if="!modelValue?.response"> - ({{ $t('midjourney.status.pending') }}) </span>
          <span v-if="modelValue?.response?.progress !== undefined && modelValue?.response?.progress !== 100">
            - ({{ modelValue?.response?.progress }}%)
          </span>
          <span>({{ modelValue?.request?.mode }})</span>
        </p>
        <p v-if="modelValue?.request?.image_id" class="prompt">
          {{ modelValue?.request?.image_id }} - {{ modelValue?.request?.action }}
          <span v-if="!modelValue?.response"> - ({{ $t('midjourney.status.pending') }}) </span>
          <span>({{ modelValue?.request?.mode }})</span>
        </p>
      </div>
      <!-- response error -->
      <div v-if="modelValue?.response?.success === false" :class="{ content: true, full: full, failed: true }">
        <el-alert :closable="false" class="mt-2 failure">
          <p class="text-[var(--el-text-color-regular)] text-xs mb-2">
            <magic-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('midjourney.field.taskId') }}:
            {{ modelValue?.id }}
            <copy-to-clipboard :content="modelValue?.id!" />
          </p>
          <p class="text-[var(--el-text-color-regular)] text-xs mb-2">
            <info-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('midjourney.field.failureReason') }}:
            {{ modelValue?.response?.error?.message }}
            <copy-to-clipboard :content="modelValue?.response?.error?.message!" />
          </p>
          <p v-if="modelValue?.elapsed" class="text-[var(--el-text-color-regular)] text-xs mb-2">
            <time-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('midjourney.field.elapsed') }}: {{ modelValue?.elapsed?.toFixed(2) }}s
          </p>
          <p class="text-[var(--el-text-color-regular)] text-xs mb-0">
            <channel-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('midjourney.field.traceId') }}:
            {{ modelValue?.response?.trace_id }}
            <copy-to-clipboard :content="modelValue?.response?.trace_id" />
          </p>
        </el-alert>
      </div>
      <!-- response success -->
      <div v-if="modelValue?.response?.success === true" :class="{ content: true, full: full }">
        <div v-if="v9Images.length" class="mb-4 grid grid-cols-2 gap-2">
          <image-wrapper v-for="(image, index) in v9Images" :key="index" :src="image" :raw-src="image" />
        </div>
        <image-wrapper
          v-if="!v9Images.length && modelValue?.response?.raw_image_url"
          :src="modelValue?.response?.image_url"
          :raw-src="modelValue?.response?.raw_image_url"
          class="mb-4"
        />
        <div v-if="modelValue?.response?.actions" :class="{ operations: true, full }">
          <el-tooltip
            v-for="(action, actionKey) in modelValue?.response?.actions"
            :key="actionKey"
            class="box-item"
            effect="dark"
            :content="getActionDescriptionWithPrice(action, modelValue?.request?.mode)"
            placement="top-start"
          >
            <el-button
              type="info"
              size="small"
              class="btn-action"
              :aria-label="actionIconMapping[action] ? descriptionMapping[action] : undefined"
              @click="onCustom(action)"
            >
              <component
                :is="actionIconMapping[action]"
                v-if="actionIconMapping[action]"
                :size="'1em' as any"
                aria-hidden="true"
                focusable="false"
              />
              <template v-else>{{ actionMapping[action] || action }}</template>
            </el-button>
          </el-tooltip>
          <api-code-button path="/midjourney/imagine" :body="modelValue?.request" />
          <report-button
            service="midjourney"
            :target-id="modelValue?.id"
            :snapshot="{ prompt: modelValue?.request?.prompt }"
          />
        </div>
        <el-alert :closable="false" class="mt-2 success">
          <p class="text-[var(--el-text-color-regular)] text-xs mb-2">
            <magic-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('midjourney.field.taskId') }}:
            {{ modelValue?.id }}
            <copy-to-clipboard :content="modelValue?.id!" />
          </p>
          <p v-if="modelValue?.elapsed" class="text-[var(--el-text-color-regular)] text-xs mb-2">
            <time-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('midjourney.field.elapsed') }}: {{ modelValue?.elapsed?.toFixed(2) }}s
          </p>
          <p class="text-[var(--el-text-color-regular)] text-xs mb-2">
            <channel-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('midjourney.field.traceId') }}:
            {{ modelValue?.trace_id }}
            <copy-to-clipboard :content="modelValue?.trace_id" />
          </p>
          <p class="text-[var(--el-text-color-regular)] text-xs mb-0">
            <image-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('midjourney.field.imageId') }}:
            {{ modelValue?.response?.image_id }}
            <copy-to-clipboard :content="modelValue?.response?.image_id" />
          </p>
        </el-alert>
      </div>
      <!-- response pending -->
      <div v-if="!modelValue?.response">
        <el-alert :closable="false" class="mt-2 info">
          <p class="text-[var(--el-text-color-regular)] text-xs mb-0">
            <magic-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('midjourney.field.taskId') }}:
            {{ modelValue?.id }}
            <copy-to-clipboard :content="modelValue?.id!" />
          </p>
        </el-alert>
      </div>
    </div>
  </div>
  <div v-if="modelValue?.type === 'videos'" class="item">
    <div class="left">
      <capability-presentation capability="midjourney" part="avatar" class="avatar" />
    </div>
    <div class="preview">
      <div class="bot">
        <capability-presentation capability="midjourney" part="name" />
        <span class="datetime">
          {{ $dayjs.format('' + new Date(parseFloat((modelValue?.created_at || '').toString()) * 1000)) }}
        </span>
      </div>
      <div class="info">
        <div
          v-if="modelValue?.request?.image_url || modelValue?.request?.end_image_url"
          class="flex justify-start items-center gap-2 mt-2 w-full overflow-x-auto"
        >
          <image-preview
            v-if="modelValue?.request?.image_url"
            :url="modelValue.request.image_url"
            :name="$t('midjourney.name.imageUrl')"
            :closable="false"
          />
          <image-preview
            v-if="modelValue?.request?.end_image_url"
            :url="modelValue.request.end_image_url"
            :name="$t('midjourney.name.endImageUrl')"
            :closable="false"
          />
        </div>
        <p v-if="modelValue?.request?.prompt" class="prompt">
          {{ modelValue?.request?.prompt }}
          <span v-if="!modelValue?.response"> - ({{ $t('midjourney.status.pending') }}) </span>
          <span v-if="modelValue?.response?.progress !== undefined && modelValue?.response?.progress !== 100">
            - ({{ modelValue?.response?.progress }}%)
          </span>
          <span>({{ modelValue?.request?.mode }})</span>
        </p>
        <p v-if="modelValue?.request?.video_id" class="prompt">
          {{ modelValue?.request?.video_id }} - {{ modelValue?.request?.action }}
          <span v-if="!modelValue?.response"> - ({{ $t('midjourney.status.pending') }}) </span>
          <span>({{ modelValue?.request?.mode }})</span>
        </p>
      </div>
      <!-- response error -->
      <div v-if="modelValue?.response?.success === false" :class="{ content: true, full: full, failed: true }">
        <el-alert :closable="false" class="mt-2 failure">
          <p v-if="modelValue?.request?.action" class="text-[var(--el-text-color-regular)] text-xs mb-2">
            <lightning-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('midjourney.field.action') }}:
            {{ modelValue?.request?.action }}
          </p>
          <p v-if="modelValue?.request?.resolution" class="text-[var(--el-text-color-regular)] text-xs mb-2">
            <performance-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('midjourney.name.resolution') }}:
            {{ modelValue?.request?.resolution }}
          </p>
          <p v-if="modelValue?.request?.mode" class="text-[var(--el-text-color-regular)] text-xs mb-2">
            <time-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('midjourney.name.mode') }}:
            {{ modelValue?.request?.mode }}
          </p>
          <p v-if="modelValue?.request?.loop !== undefined" class="text-[var(--el-text-color-regular)] text-xs mb-2">
            <refresh-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('midjourney.name.loop') }}:
            {{ modelValue?.request?.loop ? $t('midjourney.field.on') : $t('midjourney.field.off') }}
          </p>
          <p class="text-[var(--el-text-color-regular)] text-xs mb-2">
            <magic-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('midjourney.field.taskId') }}:
            {{ modelValue?.id }}
            <copy-to-clipboard :content="modelValue?.id!" />
          </p>
          <p class="text-[var(--el-text-color-regular)] text-xs mb-2">
            <info-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('midjourney.field.failureReason') }}:
            {{ modelValue?.response?.error?.message }}
            <copy-to-clipboard :content="modelValue?.response?.error?.message!" />
          </p>
          <p v-if="modelValue?.elapsed" class="text-[var(--el-text-color-regular)] text-xs mb-2">
            <time-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('midjourney.field.elapsed') }}: {{ modelValue?.elapsed?.toFixed(2) }}s
          </p>
          <p class="text-[var(--el-text-color-regular)] text-xs mb-0">
            <channel-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('midjourney.field.traceId') }}:
            {{ modelValue?.response?.trace_id }}
            <copy-to-clipboard :content="modelValue?.response?.trace_id" />
          </p>
        </el-alert>
      </div>
      <!-- response success -->
      <div v-if="modelValue?.response?.success === true" :class="{ content: true, full: full }">
        <div v-if="modelValue?.response.video_urls" class="mb-4">
          <video-player :src="modelValue?.response.video_urls[0]" />
        </div>
        <div
          v-if="modelValue?.response && modelValue?.response?.video_urls"
          :class="{ operations: true, 'mt-2': true, 'mb-4': true }"
        >
          <el-tooltip class="box-item" effect="dark" :content="$t('luma.message.extendVideo')" placement="top-start">
            <el-button type="info" size="small" class="btn-action" @click.stop="onExtend($event, modelValue?.response)">
              {{ $t('midjourney.button.extend') }}
            </el-button>
          </el-tooltip>
          <el-tooltip class="box-item" effect="dark" :content="$t('luma.message.downloadVideo')" placement="top-start">
            <el-button
              type="info"
              size="small"
              class="btn-action"
              @click.stop="onDownload(modelValue.response.video_urls[0])"
            >
              {{ $t('midjourney.button.download') }}
            </el-button>
          </el-tooltip>
          <api-code-button path="/midjourney/videos" :body="modelValue?.request" />
          <report-button
            service="midjourney"
            :target-id="modelValue?.id"
            :snapshot="{ prompt: modelValue?.request?.prompt }"
          />
        </div>
        <el-alert :closable="false" class="mt-2 success">
          <p v-if="modelValue?.request?.action" class="text-[var(--el-text-color-regular)] text-xs mb-2">
            <lightning-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('midjourney.field.action') }}:
            {{ modelValue?.request?.action }}
          </p>
          <p v-if="modelValue?.request?.resolution" class="text-[var(--el-text-color-regular)] text-xs mb-2">
            <performance-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('midjourney.name.resolution') }}:
            {{ modelValue?.request?.resolution }}
          </p>
          <p v-if="modelValue?.request?.mode" class="text-[var(--el-text-color-regular)] text-xs mb-2">
            <time-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('midjourney.name.mode') }}:
            {{ modelValue?.request?.mode }}
          </p>
          <p v-if="modelValue?.request?.loop !== undefined" class="text-[var(--el-text-color-regular)] text-xs mb-2">
            <refresh-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('midjourney.name.loop') }}:
            {{ modelValue?.request?.loop ? $t('midjourney.field.on') : $t('midjourney.field.off') }}
          </p>
          <p class="text-[var(--el-text-color-regular)] text-xs mb-2">
            <magic-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('midjourney.field.taskId') }}:
            {{ modelValue?.id }}
            <copy-to-clipboard :content="modelValue?.id!" />
          </p>
          <p v-if="modelValue?.elapsed" class="text-[var(--el-text-color-regular)] text-xs mb-2">
            <time-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('midjourney.field.elapsed') }}: {{ modelValue?.elapsed?.toFixed(2) }}s
          </p>
          <p class="text-[var(--el-text-color-regular)] text-xs mb-2">
            <channel-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('midjourney.field.traceId') }}:
            {{ modelValue?.trace_id }}
            <copy-to-clipboard :content="modelValue?.trace_id" />
          </p>
          <p class="text-[var(--el-text-color-regular)] text-xs mb-0">
            <image-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('midjourney.field.videoId') }}:
            {{ modelValue?.response?.video_id }}
            <copy-to-clipboard :content="modelValue?.response?.video_id" />
          </p>
        </el-alert>
      </div>
      <!-- response pending -->
      <div v-if="!modelValue?.response">
        <el-alert :closable="false" class="mt-2 info">
          <p v-if="modelValue?.request?.action" class="text-[var(--el-text-color-regular)] text-xs mb-2">
            <lightning-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('midjourney.field.action') }}:
            {{ modelValue?.request?.action }}
          </p>
          <p v-if="modelValue?.request?.resolution" class="text-[var(--el-text-color-regular)] text-xs mb-2">
            <performance-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('midjourney.name.resolution') }}:
            {{ modelValue?.request?.resolution }}
          </p>
          <p v-if="modelValue?.request?.mode" class="text-[var(--el-text-color-regular)] text-xs mb-2">
            <time-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('midjourney.name.mode') }}:
            {{ modelValue?.request?.mode }}
          </p>
          <p v-if="modelValue?.request?.loop !== undefined" class="text-[var(--el-text-color-regular)] text-xs mb-2">
            <refresh-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('midjourney.name.loop') }}:
            {{ modelValue?.request?.loop ? $t('midjourney.field.on') : $t('midjourney.field.off') }}
          </p>
          <p class="text-[var(--el-text-color-regular)] text-xs mb-0">
            <magic-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('midjourney.field.taskId') }}:
            {{ modelValue?.id }}
            <copy-to-clipboard :content="modelValue?.id!" />
          </p>
        </el-alert>
      </div>
    </div>
  </div>
  <div v-if="modelValue?.type === 'describe'" class="item">
    <div class="left">
      <capability-presentation capability="midjourney" part="avatar" class="avatar" />
    </div>
    <div class="preview">
      <div class="bot">
        <capability-presentation capability="midjourney" part="name" />
        <span class="datetime">
          {{ $dayjs.format('' + new Date(parseFloat((modelValue?.created_at || '').toString()) * 1000)) }}
        </span>
      </div>
      <div class="info">
        <p v-if="modelValue?.request?.image_url" class="prompt">
          {{ modelValue?.request?.image_url }}
          <span v-if="!modelValue?.response?.descriptions"> - ({{ $t('midjourney.status.describePending') }}) </span>
          <span v-if="modelValue?.response?.descriptions"> - ({{ $t('midjourney.status.describeComplete') }}) </span>
        </p>
      </div>
      <!-- response error -->
      <div
        v-if="modelValue?.response && !modelValue?.response?.descriptions"
        :class="{ content: true, full: full, failed: true }"
      >
        <el-alert :closable="false" class="mt-2 failure">
          <p class="text-[var(--el-text-color-regular)] text-xs mb-2">
            <magic-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('midjourney.field.taskId') }}:
            {{ modelValue?.id }}
            <copy-to-clipboard :content="modelValue?.id!" />
          </p>
          <p class="text-[var(--el-text-color-regular)] text-xs mb-2">
            <info-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('midjourney.field.failureReason') }}:
            {{ modelValue?.response?.error?.message }}
            <copy-to-clipboard :content="modelValue?.response?.error?.message!" />
          </p>
          <p v-if="modelValue?.elapsed" class="text-[var(--el-text-color-regular)] text-xs mb-2">
            <time-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('midjourney.field.elapsed') }}: {{ modelValue?.elapsed?.toFixed(2) }}s
          </p>
          <p class="text-[var(--el-text-color-regular)] text-xs mb-0">
            <channel-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('midjourney.field.traceId') }}:
            {{ modelValue?.trace_id }}
            <copy-to-clipboard :content="modelValue?.trace_id" />
          </p>
        </el-alert>
      </div>
      <div v-if="modelValue?.response?.descriptions" :class="{ content: true, full: full }">
        <div class="mb-2">
          <div class="mb-2">
            <div v-for="(description, index) in modelValue.response.descriptions" :key="index" class="flex items-start">
              <div v-if="description !== ''">
                <meta-tag tone="brand" class="mr-1" density="compact">
                  {{ index + 1 }}
                </meta-tag>
                <span class="text-sm text-[var(--el-text-color-primary)]">
                  {{ description }}
                  <copy-to-clipboard :content="description" />
                </span>
              </div>
            </div>
          </div>
          <image-wrapper
            v-if="modelValue?.request?.image_url"
            :src="modelValue?.request?.image_url"
            :raw-src="modelValue?.request?.image_url"
            class="image w-full rounded-lg"
          />
        </div>
        <div :class="{ operations: true, 'mt-2': true, 'mb-2': true, full }">
          <api-code-button path="/midjourney/describe" :body="modelValue?.request" />
          <report-button
            service="midjourney"
            :target-id="modelValue?.id"
            :snapshot="{ image_url: modelValue?.request?.image_url }"
          />
        </div>
        <el-alert :closable="false" class="mt-2 success">
          <p class="text-[var(--el-text-color-regular)] text-xs mb-2">
            <magic-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('midjourney.field.taskId') }}:
            {{ modelValue?.id }}
            <copy-to-clipboard :content="modelValue?.id!" />
          </p>
          <p v-if="modelValue?.elapsed" class="text-[var(--el-text-color-regular)] text-xs mb-2">
            <time-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('midjourney.field.elapsed') }}: {{ modelValue?.elapsed?.toFixed(2) }}s
          </p>
          <p class="text-[var(--el-text-color-regular)] text-xs mb-2">
            <channel-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('midjourney.field.traceId') }}:
            {{ modelValue?.trace_id }}
            <copy-to-clipboard :content="modelValue?.trace_id" />
          </p>
        </el-alert>
      </div>
      <!-- response pending -->
      <div v-if="!modelValue?.response">
        <el-alert :closable="false" class="mt-2 info">
          <p class="text-[var(--el-text-color-regular)] text-xs mb-0">
            <magic-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
            {{ $t('midjourney.field.taskId') }}:
            {{ modelValue?.id }}
            <copy-to-clipboard :content="modelValue?.id!" />
          </p>
        </el-alert>
      </div>
    </div>
  </div>
</template>

<script lang="ts">
import { MetaTag } from '@acedatacloud/core/components';
import {
  BackIcon,
  ChannelIcon,
  ContinueIcon,
  DownIcon,
  ImageIcon,
  InfoIcon,
  LightningIcon,
  MagicIcon,
  PerformanceIcon,
  RefreshIcon,
  TimeIcon,
  UpIcon
} from '@acedatacloud/core/icons/components';
import { defineComponent, markRaw, type Component } from 'vue';
import { ElButton, ElTooltip, ElAlert } from 'element-plus';
import { IMidjourneyTask, MidjourneyImagineAction, MidjourneyImagineState, IMidjourneyVideosResponse } from '@/models';
import CopyToClipboard from '@/components/common/CopyToClipboard.vue';
import ImageWrapper from '@/components/common/ImageWrapper.vue';
import ImagePreview from '@/components/common/ImagePreview.vue';
import VideoPlayer from '@/components/common/VideoPlayer.vue';
import ApiCodeButton from '@/components/common/ApiCodeButton.vue';
import ReportButton from '@/components/common/ReportButton.vue';
import { getConsumption } from '@/utils';
interface IData {
  midjourneyImagineState: typeof MidjourneyImagineState;
  actionMapping: Record<MidjourneyImagineAction, string>;
  actionIconMapping: Partial<Record<MidjourneyImagineAction, Component>>;
  descriptionMapping: Record<MidjourneyImagineAction, string>;
}

export default defineComponent({
  name: 'TaskPreview',
  components: {
    MetaTag,
    ChannelIcon,
    ImageIcon,
    InfoIcon,
    LightningIcon,
    MagicIcon,
    PerformanceIcon,
    RefreshIcon,
    TimeIcon,
    ImageWrapper,
    ImagePreview,
    ElButton,
    ElTooltip,
    ElAlert,
    CopyToClipboard,
    VideoPlayer,
    ApiCodeButton,
    ReportButton
  },
  props: {
    modelValue: {
      type: Object as () => IMidjourneyTask | undefined,
      required: true
    },
    full: {
      type: Boolean,
      default: false
    }
  },
  emits: ['custom'],
  data(): IData {
    return {
      midjourneyImagineState: MidjourneyImagineState,
      actionMapping: {
        [MidjourneyImagineAction.GENERATE]: 'Generate',
        [MidjourneyImagineAction.UPSCALE1]: 'U1',
        [MidjourneyImagineAction.UPSCALE2]: 'U2',
        [MidjourneyImagineAction.UPSCALE3]: 'U3',
        [MidjourneyImagineAction.UPSCALE4]: 'U4',
        [MidjourneyImagineAction.VARIATION1]: 'V1',
        [MidjourneyImagineAction.VARIATION2]: 'V2',
        [MidjourneyImagineAction.VARIATION3]: 'V3',
        [MidjourneyImagineAction.VARIATION4]: 'V4',
        [MidjourneyImagineAction.VARIATION_STRONG]: 'Vary (Strong)',
        [MidjourneyImagineAction.VARIATION_SUBTLE]: 'Vary (Subtle)',
        [MidjourneyImagineAction.UPSCALE_CREATIVE]: 'Upscale (Creative)',
        [MidjourneyImagineAction.UPSCALE_SUBTLE]: 'Upscale (Subtle)',
        [MidjourneyImagineAction.ZOOM_OUT_2X]: 'Zoom Out 2x',
        [MidjourneyImagineAction.ZOOM_OUT_1_5X]: 'Zoom Out 1.5x',
        [MidjourneyImagineAction.UPSCALE_2X]: 'Upscale 2x',
        [MidjourneyImagineAction.UPSCALE_4X]: 'Upscale 4x',
        [MidjourneyImagineAction.REDO_UPSCALE_2X]: 'Redo Upscale 2x',
        [MidjourneyImagineAction.REDO_UPSCALE_4X]: 'Redo Upscale 4x',
        [MidjourneyImagineAction.REDO_UPSCALE_SUBTLE]: 'Redo Upscale (Subtle)',
        [MidjourneyImagineAction.REDO_UPSCALE_CREATIVE]: 'Redo Upscale (Creative)',
        [MidjourneyImagineAction.SQUARE]: 'Make Square',
        [MidjourneyImagineAction.PAN_LEFT]: 'Pan Left',
        [MidjourneyImagineAction.PAN_UP]: 'Pan Up',
        [MidjourneyImagineAction.PAN_DOWN]: 'Pan Down',
        [MidjourneyImagineAction.PAN_RIGHT]: 'Pan Right',
        [MidjourneyImagineAction.REROLL]: 'Reroll'
      },
      actionIconMapping: {
        [MidjourneyImagineAction.PAN_LEFT]: markRaw(BackIcon),
        [MidjourneyImagineAction.PAN_UP]: markRaw(UpIcon),
        [MidjourneyImagineAction.PAN_DOWN]: markRaw(DownIcon),
        [MidjourneyImagineAction.PAN_RIGHT]: markRaw(ContinueIcon),
        [MidjourneyImagineAction.REROLL]: markRaw(RefreshIcon)
      },
      descriptionMapping: {
        [MidjourneyImagineAction.GENERATE]: this.$t('midjourney.action.generate'),
        [MidjourneyImagineAction.UPSCALE1]: this.$t('midjourney.action.upscale1'),
        [MidjourneyImagineAction.UPSCALE2]: this.$t('midjourney.action.upscale2'),
        [MidjourneyImagineAction.UPSCALE3]: this.$t('midjourney.action.upscale3'),
        [MidjourneyImagineAction.UPSCALE4]: this.$t('midjourney.action.upscale4'),
        [MidjourneyImagineAction.VARIATION1]: this.$t('midjourney.action.variation1'),
        [MidjourneyImagineAction.VARIATION2]: this.$t('midjourney.action.variation2'),
        [MidjourneyImagineAction.VARIATION3]: this.$t('midjourney.action.variation3'),
        [MidjourneyImagineAction.VARIATION4]: this.$t('midjourney.action.variation4'),
        [MidjourneyImagineAction.VARIATION_STRONG]: this.$t('midjourney.action.variation_strong'),
        [MidjourneyImagineAction.VARIATION_SUBTLE]: this.$t('midjourney.action.variation_subtle'),
        [MidjourneyImagineAction.ZOOM_OUT_2X]: this.$t('midjourney.action.zoom_out_2x'),
        [MidjourneyImagineAction.ZOOM_OUT_1_5X]: this.$t('midjourney.action.zoom_out_1_5x'),
        [MidjourneyImagineAction.UPSCALE_2X]: this.$t('midjourney.action.upscale_2x'),
        [MidjourneyImagineAction.UPSCALE_4X]: this.$t('midjourney.action.upscale_4x'),
        [MidjourneyImagineAction.UPSCALE_SUBTLE]: this.$t('midjourney.action.upscale_subtle'),
        [MidjourneyImagineAction.UPSCALE_CREATIVE]: this.$t('midjourney.action.upscale_creative'),
        [MidjourneyImagineAction.REDO_UPSCALE_2X]: this.$t('midjourney.action.redo_upscale_2x'),
        [MidjourneyImagineAction.REDO_UPSCALE_4X]: this.$t('midjourney.action.redo_upscale_4x'),
        [MidjourneyImagineAction.REDO_UPSCALE_SUBTLE]: this.$t('midjourney.action.redo_upscale_subtle'),
        [MidjourneyImagineAction.REDO_UPSCALE_CREATIVE]: this.$t('midjourney.action.redo_upscale_creative'),
        [MidjourneyImagineAction.SQUARE]: this.$t('midjourney.action.square'),
        [MidjourneyImagineAction.PAN_LEFT]: this.$t('midjourney.action.pan_left'),
        [MidjourneyImagineAction.PAN_UP]: this.$t('midjourney.action.pan_up'),
        [MidjourneyImagineAction.PAN_DOWN]: this.$t('midjourney.action.pan_down'),
        [MidjourneyImagineAction.PAN_RIGHT]: this.$t('midjourney.action.pan_right'),
        [MidjourneyImagineAction.REROLL]: this.$t('midjourney.action.reroll')
      }
    };
  },
  computed: {
    v9Images(): string[] {
      if (this.modelValue?.type !== 'imagine' || this.modelValue.request?.version !== '9') return [];
      return this.modelValue.response?.sub_image_urls?.filter(Boolean) || [];
    },
    application() {
      return this.$store.state.midjourney.application;
    },
    config() {
      return this.$store.state.midjourney?.config;
    },
    service() {
      return this.$store.state.midjourney?.service;
    }
  },
  methods: {
    getActionDescriptionWithPrice(action: string, mode?: string): string {
      // @ts-ignore
      const baseDescription = this.descriptionMapping[action] || action;
      const source = this.modelValue?.type === 'imagine' ? this.modelValue.request : undefined;
      const price = getConsumption({ ...this.config, ...source, type: 'imagine', action, mode }, this.service?.cost);
      const unit = this.$t(`service.unit.${this.service?.unit || 'credits'}`);
      return `${baseDescription} (${price} ${unit})`;
    },
    onCustom(action: string) {
      if (this.modelValue?.type === 'imagine') {
        this.$emit('custom', {
          action,
          image_id: this.modelValue?.response?.image_id,
          source: this.modelValue.request
        });
      }
    },
    onExtend(_event: MouseEvent, response: IMidjourneyVideosResponse) {
      // extend url here
      console.debug('set config', response);
      this.$store.commit('midjourney/setConfig', {
        ...this.$store.state.midjourney?.config,
        video_id: response.video_id,
        // @ts-ignore
        video_url: response.video_urls?.[0],
        action: 'extend',
        // switch ConfigPanel to the Video Generation tab so the extend form is visible
        type: 'videos',
        is_videos: true
      });
    },
    onDownload(url: string) {
      // download image using javascript
      const link = document.createElement('a');
      link.href = url;
      link.download = url.split('/').pop() as string;
      link.click();
    }
  }
});
</script>

<style lang="scss" scoped>
$left-width: 70px;
.item {
  display: flex;
  flex-direction: row;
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
  .preview {
    flex: 1;
    width: calc(100% - $left-width);
    min-width: 0;
    padding: 10px 10px 0 10px;
    display: flex;
    flex-direction: column;

    .bot {
      font-size: 16px;
      font-weight: bold;
      color: var(--el-color-primary);
      margin-bottom: 10px;
      margin-top: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      .datetime {
        font-size: 12px;
        font-weight: normal;
        color: var(--el-text-color-secondary);
        margin-left: 10px;
      }
    }

    .description {
      font-size: 12px;
      color: var(--el-text-color-regular);
      margin-bottom: 10px;
      text-align: left;
    }

    .info {
      width: 100%;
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

      .mode {
        .icon {
          display: inline-block;
          margin-right: 2px;
          &.turbo {
            color: #ff9900;
          }
          &.fast {
            color: #2dc49c;
          }
          &.relax {
            color: #ce65e6;
          }
        }
      }
    }
    .content {
      width: 100%;
      position: relative;
      margin-bottom: 10px;
      &.full {
        height: 220px;
        display: flex;
        align-items: center;
        .image {
          min-height: 200px;
        }
      }
      .progress {
        position: absolute;
        top: 49%;
        left: 50%;
        transform: translate(-50%, -50%);
        font-size: 20px;
        font-weight: bold;
        color: white;
        text-shadow: 0 0 5px black;
      }
    }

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
    }

    .operations {
      display: flex;
      justify-content: left;
      flex-direction: row;
      width: 100%;
      align-items: baseline;
      flex-wrap: wrap;
      margin-bottom: 15px;
      overflow: hidden;
      text-align: center;
      color: var(--el-text-color-regular);
      font-size: 14px;
      overflow-y: scroll;
      gap: 10px;

      &.full {
        height: 70px;
      }

      .btn-action {
        margin-left: 0;
      }
    }
  }
}
</style>
