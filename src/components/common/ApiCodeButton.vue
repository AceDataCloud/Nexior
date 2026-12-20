<template>
  <template v-if="showViewCode">
    <el-tooltip class="box-item" effect="dark" :content="$t('common.message.viewCodeHint')" placement="top-start">
      <el-button
        :type="buttonType"
        :size="buttonSize"
        :class="['btn-action', 'btn-api-code', buttonClass]"
        @click.stop="onOpen"
      >
        <code-icon class="mr-1" :size="'1em' as any" aria-hidden="true" focusable="false" />
        {{ $t('common.button.viewCode') }}
      </el-button>
    </el-tooltip>
    <api-code-dialog
      v-model:visible="dialogVisible"
      method="POST"
      :path="path"
      :body="cleanedBody"
      :token="resolvedToken"
      :doc-href="docHref"
    />
  </template>
</template>

<script lang="ts">
import { withAppPreferences } from '@/utils/appNavigation';
import { CodeIcon } from '@acedatacloud/core/icons/components';
import { defineComponent, type PropType } from 'vue';
import { ElButton, ElTooltip } from 'element-plus';
import ApiCodeDialog from '@/components/common/ApiCodeDialog.vue';
import { isMainOfficial } from '@/utils';

type ButtonType = '' | 'default' | 'text' | 'primary' | 'success' | 'warning' | 'info' | 'danger';
type ButtonSize = '' | 'small' | 'default' | 'large';

const NOISE_KEYS = new Set(['application_id', 'callback_url']);

// Map the first path segment of a Nexior API path to the Vuex store module
// that owns the matching credential. We derive the token from this so call
// sites do NOT need to pass it manually.
const PATH_TO_STORE: Record<string, string> = {
  midjourney: 'midjourney',
  luma: 'luma',
  sora: 'sora',
  veo: 'veo',
  kling: 'kling',
  hailuo: 'hailuo',
  'nano-banana': 'nanobanana',
  flux: 'flux',
  qrart: 'qrart',
  pika: 'pika',
  pixverse: 'pixverse',
  seedance: 'seedance',
  seedream: 'seedream',
  wan: 'wan',
  fish: 'fish',
  maestro: 'maestro',
  'digital-human': 'digitalhuman',
  // OpenAI image generation paths live under /openai/images/...
  openai: 'openaiimage',
  suno: 'suno',
  producer: 'producer',
  acemusic: 'acemusic',
  serp: 'serp'
};

const PLATFORM_DOCS_BASE = 'https://platform.acedata.cloud/documents';

// The "查看文档" deep-link points at each service's documents landing page,
// whose alias equals the first path segment (e.g. /maestro/videos ->
// documents/maestro).

export default defineComponent({
  name: 'ApiCodeButton',
  components: {
    CodeIcon,
    ElButton,
    ElTooltip,
    ApiCodeDialog
  },
  props: {
    path: {
      type: String,
      required: true
    },
    body: {
      type: Object as PropType<object | null | undefined>,
      default: () => ({})
    },
    /**
     * Optional override. When omitted, the store key is derived from the
     * first segment of `path` (e.g. `/midjourney/imagine` -> `midjourney`).
     */
    tokenKey: {
      type: String,
      default: ''
    },
    buttonType: {
      type: String as PropType<ButtonType>,
      default: 'info'
    },
    buttonSize: {
      type: String as PropType<ButtonSize>,
      default: 'small'
    },
    buttonClass: {
      type: String,
      default: ''
    }
  },
  data() {
    return {
      dialogVisible: false
    };
  },
  computed: {
    showViewCode(): boolean {
      // Only the bare main official host (studio.acedata.cloud) exposes the
      // API host/code; subsites and white-label tenants never show it.
      return isMainOfficial();
    },
    cleanedBody(): Record<string, unknown> {
      const src = (this.body || {}) as Record<string, unknown>;
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(src)) {
        if (NOISE_KEYS.has(k)) continue;
        if (v === null || v === undefined) continue;
        if (typeof v === 'string' && v === '') continue;
        if (Array.isArray(v) && v.length === 0) continue;
        out[k] = v;
      }
      // Advertise + run the request in async mode so the snippet shows
      // `async: true` and 再次运行 returns a fast task_id instead of blocking
      // on a synchronous generation.
      if (!('async' in out)) {
        out.async = true;
      }
      return out;
    },
    docHref(): string {
      const seg = (this.path || '').split('/').filter(Boolean)[0] || '';
      return withAppPreferences(seg ? `${PLATFORM_DOCS_BASE}/${seg}` : PLATFORM_DOCS_BASE);
    },
    resolvedTokenKey(): string {
      if (this.tokenKey) return this.tokenKey;
      const first = (this.path || '').split('/').filter(Boolean)[0] || '';
      return PATH_TO_STORE[first] || '';
    },
    resolvedToken(): string {
      const key = this.resolvedTokenKey;
      if (!key) return '';
      const state = (this.$store?.state ?? {}) as unknown as Record<
        string,
        { credential?: { token?: string } } | undefined
      >;
      return state[key]?.credential?.token || '';
    }
  },
  methods: {
    onOpen() {
      this.dialogVisible = true;
    }
  }
});
</script>

<style lang="scss" scoped>
.btn-api-code {
  // Match the visual footprint of sibling icon-style action buttons so the
  // flex `gap` in the action row reads as uniform.
  min-width: 0;

  // The parent `.operations` flex container uses `align-items: baseline`.
  // Element Plus's `<el-button>` is an inline-flex box, so its baseline is
  // the text baseline of its last line. Sibling buttons (Edit, V1-V4 …) are
  // text-only and have a clean text baseline. This button mixes a
  // `<font-awesome-icon>` SVG with text, which shifts the synthesized
  // baseline and makes the button visually float a few pixels lower than
  // its peers.
  //
  // `align-self: center` was tried first but still produced a visible
  // vertical offset on production (the synthesized baseline of the
  // siblings already sits below their box midpoint, so centering this
  // button puts its midpoint above theirs). Pinning to `flex-start` makes
  // the top edges line up, which is what reviewers expect when comparing a
  // row of equal-height chips.
  align-self: flex-start;
}
</style>
