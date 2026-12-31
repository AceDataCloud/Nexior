<template>
  <el-dialog
    :model-value="Boolean(item)"
    :width="dialogWidth"
    :title="item?.title"
    align-center
    append-to-body
    destroy-on-close
    class="showcase-detail-dialog"
    :show-close="false"
    @close="emit('close')"
  >
    <div
      v-if="item"
      class="detail-layout"
      :class="[`layout-${item.layout.toLowerCase()}`, `media-${item.mediaType.toLowerCase()}`]"
    >
      <button
        type="button"
        class="detail-close"
        :aria-label="$t('common.button.close')"
        :title="$t('common.button.close')"
        @click="emit('close')"
      >
        <close-icon aria-hidden="true" />
      </button>
      <section class="media-stage">
        <img v-if="item.mediaType === 'Image'" :src="item.posterUrl" :alt="item.altText" />
        <video-player v-else-if="item.mediaType === 'Video'" :src="item.previewUrl" />
        <showcase-audio-player
          v-else
          ref="audioPlayer"
          :src="item.previewUrl"
          :cover="item.posterUrl"
          :title="item.title"
        />
      </section>
      <aside class="detail-copy">
        <div class="detail-scroll">
          <div class="service">
            <img :src="item.icon" alt="" />
            <div class="service-copy">
              <span class="service-name">{{ item.name }}</span>
              <span v-if="item.model" class="model adc-badge">{{ item.model }}</span>
            </div>
          </div>
          <h2>{{ item.title }}</h2>
          <section v-if="item.prompt" class="prompt">
            <div class="prompt-header">
              <h3 class="scenario-field-label">{{ $t('intro.inspiration.prompt') }}</h3>
              <button
                v-if="promptOverflowing"
                ref="promptToggle"
                type="button"
                class="prompt-toggle"
                aria-haspopup="dialog"
                :aria-controls="promptDialogId"
                :aria-label="$t('intro.inspiration.showMore')"
                :title="$t('intro.inspiration.showMore')"
                @click="promptDialogVisible = true"
              >
                <fullscreen-icon :size="14" aria-hidden="true" />
              </button>
            </div>
            <div class="prompt-preview">
              <p ref="promptElement" class="collapsed" dir="auto">{{ item.prompt }}</p>
            </div>
          </section>
          <section v-if="parameters.length" class="parameters">
            <h3 class="scenario-field-label">{{ $t('intro.inspiration.parameters') }}</h3>
            <dl>
              <template v-for="{ key, value, valueLabel } in parameters" :key="key">
                <dt>{{ parameterLabels[key] ? $t(parameterLabels[key]) : key }}</dt>
                <dd>{{ valueLabel ? $t(valueLabel) : value }}</dd>
              </template>
            </dl>
          </section>
          <a v-if="publicExampleUrl" :href="publicExampleUrl" class="public-example">
            {{ $t('service.button.learnMore') }}
          </a>
        </div>
        <footer class="detail-actions">
          <el-button type="primary" round size="large" class="create-similar w-full" @click="createSimilar">
            <magic-icon class="mr-2" :size="16" aria-hidden="true" />
            {{ $t('intro.home.showcase.createSimilar') }}
          </el-button>
        </footer>
      </aside>
    </div>
  </el-dialog>
  <el-dialog
    :id="promptDialogId"
    v-model="promptDialogVisible"
    width="min(760px, calc(100vw - 24px))"
    align-center
    append-to-body
    class="showcase-prompt-dialog"
    :title="$t('intro.inspiration.prompt')"
    @closed="restorePromptFocus"
  >
    <div class="full-prompt" dir="auto">{{ item?.prompt }}</div>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { ElButton, ElDialog } from 'element-plus';
import { CloseIcon, FullscreenIcon, MagicIcon } from '@acedatacloud/core/icons/components';
import { OPENAIIMAGE_25_QUALITIES } from '@/constants/openaiimage';
import type { ResolvedShowcase } from '@/models';
import { isMainOfficial } from '@/utils/is';
import { isWeb } from '@/utils/surface';
import studioExamples from '@/data/studioExamples.json';
import VideoPlayer from '@/components/common/VideoPlayer.vue';
import ShowcaseAudioPlayer from './ShowcaseAudioPlayer.vue';

const props = defineProps<{ item?: ResolvedShowcase }>();
const emit = defineEmits<{ close: [] }>();
const router = useRouter();
const promptElement = ref<HTMLElement>();
const promptToggle = ref<HTMLButtonElement>();
const promptDialogVisible = ref(false);
const promptOverflowing = ref(false);
let resizeObserver: ResizeObserver | undefined;

const publicExampleUrl = computed(() => {
  if (!isMainOfficial() || !isWeb()) return undefined;
  const example = studioExamples.find(({ id }) => id === props.item?.id);
  return example ? `https://studio.acedata.cloud/examples/${example.slug}` : undefined;
});

const promptDialogId = computed(() => `showcase-prompt-dialog-${props.item?.id || 'empty'}`);
const dialogWidth = computed(() => {
  if (!props.item) return 'min(1180px, calc(100vw - 32px))';
  if (props.item.mediaType === 'Audio') return 'min(920px, calc(100vw - 32px))';
  if (props.item.layout === 'Portrait') return 'min(880px, calc(100vw - 32px))';
  if (props.item.layout === 'Square') return 'min(1020px, calc(100vw - 32px))';
  return 'min(1180px, calc(100vw - 32px))';
});

function measurePrompt(): void {
  const element = promptElement.value;
  if (!element) return;
  promptOverflowing.value = element.scrollHeight > element.clientHeight + 1;
}

function observePrompt(): void {
  resizeObserver?.disconnect();
  const element = promptElement.value;
  if (!element || typeof ResizeObserver === 'undefined') return;
  resizeObserver = new ResizeObserver(measurePrompt);
  resizeObserver.observe(element);
}

watch(
  () => props.item?.id,
  async () => {
    promptDialogVisible.value = false;
    promptOverflowing.value = false;
    await nextTick();
    measurePrompt();
    observePrompt();
  },
  { immediate: true }
);

onBeforeUnmount(() => resizeObserver?.disconnect());

function restorePromptFocus(): void {
  promptToggle.value?.focus();
}

async function createSimilar(): Promise<void> {
  const item = props.item;
  if (!item) return;
  await router.push({ name: item.routeName, query: { showcase: item.id } });
  emit('close');
}

const parameterLabels: Record<string, string> = {
  size: 'service.condition.size',
  aspect_ratio: 'nanobanana.name.aspectRatio',
  ratio: 'seedance.name.ratio',
  aspect: 'maestro.name.aspect',
  resolution: 'service.condition.resolution',
  quality: 'openaiimage.name.quality',
  scenario: 'maestro.name.scenario',
  voice: 'maestro.name.voice',
  langs: 'maestro.name.langs',
  duration: 'service.condition.duration',
  output_format: 'openaiimage.name.outputFormat',
  seed: 'seedream.name.seed',
  instrumental: 'suno.name.instrumental',
  custom: 'suno.name.type',
  style: 'suno.name.style'
};

const parameters = computed(() => {
  const item = props.item;
  if (!item) return [];
  return item.parameters
    .filter(({ key }) => key !== 'model')
    .map(({ key, value }) => {
      let valueLabel: string | undefined;
      if (
        key === 'quality' &&
        item.capability === 'openaiimage' &&
        OPENAIIMAGE_25_QUALITIES.some((level) => level === value)
      ) {
        valueLabel = `openaiimage.quality.${value}`;
      } else if ((key === 'instrumental' || key === 'custom') && (value === 'true' || value === 'false')) {
        valueLabel = value === 'true' ? 'seedance.button.on' : 'seedance.button.off';
      }
      return { key, value: key === 'output_format' ? value.toUpperCase() : value, valueLabel };
    });
});
</script>

<style lang="scss">
.showcase-detail-dialog {
  overflow: hidden;
  padding: 0;

  .el-dialog__header {
    display: none;
  }

  .el-dialog__body {
    padding: 0;
  }
}

.showcase-prompt-dialog {
  display: flex;
  max-height: calc(100dvh - 24px);
  flex-direction: column;
  overflow: hidden;

  .el-dialog__header {
    flex: none;
    padding-right: 52px;
  }

  .el-dialog__body {
    min-height: 0;
    overflow: hidden;
    padding-top: 8px;
  }
}
</style>

<style lang="scss" scoped>
.detail-layout {
  position: relative;
  display: grid;
  max-height: calc(100dvh - 48px);
  grid-template-columns: minmax(0, 1.65fr) minmax(320px, 0.85fr);
  overflow: hidden;
  background: var(--adc-color-surface-overlay);

  &.layout-square {
    grid-template-columns: minmax(0, 1.15fr) minmax(320px, 0.85fr);
  }

  &.layout-portrait {
    grid-template-columns: minmax(280px, 0.9fr) minmax(320px, 1fr);
  }

  &.media-audio {
    grid-template-columns: minmax(0, 1fr) minmax(320px, 0.9fr);
  }
}

.detail-close,
.prompt-toggle {
  display: grid;
  place-items: center;
  padding: 0;
  border: none;
  border-radius: var(--adc-radius-round);
  color: var(--adc-color-text-regular);
  background: transparent;
  cursor: pointer;

  &:hover {
    color: var(--adc-color-text-primary);
    background: var(--el-fill-color);
  }
}

.detail-close {
  position: absolute;
  z-index: 5;
  top: var(--adc-space-3);
  right: var(--adc-space-3);
  width: var(--adc-icon-target-size);
  height: var(--adc-icon-target-size);
  background: var(--adc-color-surface-overlay);

  :deep(svg) {
    width: 18px;
    height: 18px;
  }
}

.media-stage {
  display: grid;
  min-width: 0;
  min-height: 0;
  place-items: center;
  overflow: hidden;
  background: #070a0f;

  > img {
    display: block;
    width: 100%;
    height: auto;
    max-height: calc(100dvh - 48px);
    object-fit: contain;
  }

  :deep(.video) {
    width: 100%;
    max-width: none;
    max-height: none;
    border-radius: 0;
  }
}

.detail-copy {
  display: flex;
  min-width: 0;
  min-height: 0;
  flex-direction: column;
  font-size: var(--adc-font-size-sm);
  line-height: var(--adc-line-height-normal);
  overflow-wrap: anywhere;

  h2 {
    margin: 0;
    font-size: var(--adc-font-size-lg);
    font-weight: var(--adc-font-weight-semibold);
    line-height: var(--adc-line-height-normal);
  }
}

.detail-scroll {
  display: flex;
  min-height: 0;
  flex: 1;
  flex-direction: column;
  gap: var(--adc-space-4);
  overflow-y: auto;
  padding: var(--adc-space-5);
}

.public-example {
  width: fit-content;
  color: var(--adc-color-primary);
  text-decoration: underline;
  text-underline-offset: 3px;
}

.service,
.service-copy {
  display: flex;
  align-items: center;
  gap: var(--adc-space-2);
  min-width: 0;
}

.service {
  padding-right: var(--adc-icon-target-size);

  img {
    width: var(--adc-space-6);
    height: var(--adc-space-6);
    flex: none;
    border-radius: var(--adc-radius-sm);
    object-fit: cover;
  }
}

.service-copy {
  flex-wrap: wrap;
  color: var(--adc-color-text-regular);
  font-weight: var(--adc-font-weight-medium);
}

.prompt-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--adc-space-2);
  margin-bottom: var(--adc-space-2);
}

.prompt-toggle {
  flex: none;
  width: var(--adc-button-height-sm);
  height: var(--adc-button-height-sm);
}

.prompt-preview {
  padding: var(--adc-space-3);
  border-radius: var(--adc-radius-control);
  background: var(--el-fill-color-light);
}

.collapsed,
.full-prompt {
  margin: 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font-size: var(--adc-font-size-sm);
  line-height: 1.6;
}

.collapsed {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 6;
}

.full-prompt {
  max-height: calc(100dvh - 156px);
  overflow-y: auto;
  padding-inline-end: var(--adc-space-2);
  overscroll-behavior: contain;
}

.parameters dl {
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
  gap: var(--adc-space-2) var(--adc-space-4);
  margin: var(--adc-space-2) 0 0;

  dt {
    color: var(--adc-color-text-regular);
  }

  dd {
    margin: 0;
    text-align: end;
  }
}

.detail-actions {
  flex: none;
  padding: var(--adc-space-4) var(--adc-space-5);
  border-top: 1px solid var(--adc-color-border-lighter);
  background: var(--adc-color-surface-overlay);
}

@media (max-width: 760px) {
  .detail-layout,
  .detail-layout.layout-square,
  .detail-layout.layout-portrait,
  .detail-layout.media-audio {
    max-height: calc(100dvh - 32px);
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: max-content max-content;
    overflow-y: auto;
  }

  .detail-close {
    top: max(var(--adc-space-2), env(safe-area-inset-top));
    right: var(--adc-space-2);
  }

  .media-stage > img {
    max-height: 44dvh;
  }

  .collapsed {
    -webkit-line-clamp: 4;
  }

  @media (max-height: 680px) {
    .media-stage > img {
      max-height: 36dvh;
    }

    .collapsed {
      -webkit-line-clamp: 3;
    }

    .detail-scroll {
      gap: var(--adc-space-3);
    }
  }

  .service {
    padding-right: 0;
  }

  .detail-scroll {
    overflow: visible;
    padding: var(--adc-space-4);
  }

  .detail-actions {
    position: sticky;
    bottom: 0;
    z-index: 2;
    padding: var(--adc-space-3) var(--adc-space-4) max(var(--adc-space-3), env(safe-area-inset-bottom));
  }
}
</style>
