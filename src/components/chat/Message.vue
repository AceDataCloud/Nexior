<template>
  <div
    :class="{
      message: true,
      [message.role as string]: true
    }"
    :role="message.role"
  >
    <div class="author">
      <el-image v-if="message.role === 'assistant'" :src="assistantAvatar" fit="cover" class="avatar" />
    </div>
    <div v-if="!errorText || hasRenderableAssistantContent" class="main">
      <div
        v-motion
        :initial="{ opacity: 0, y: 5 }"
        :enter="{ opacity: 1, y: 0, scale: 1 }"
        :delay="300"
        :duration="400"
        :layout="true"
        :transition="{
          enter: { delay: 0.3, duration: 0.5 },
          layout: { duration: 0.4, easing: 'ease-in-out' }
        }"
        class="content"
      >
        <div v-if="!isEditing && !waitingOnly" class="message-content">
          <thinking-block
            v-if="message.role === 'assistant' && message.thinking"
            :content="message.thinking"
            :done="
              message.state === messageState.FINISHED || message.state === messageState.FAILED || !!copyableText.trim()
            "
          />
          <div v-if="!Array.isArray(message.content)">
            <markdown-renderer
              v-if="message.role === 'assistant'"
              :content="message?.content"
              :citations="message.citations"
            />
            <pre v-else class="whitespace-pre-wrap break-words w-fit max-w-full py-1">{{ message.content }}</pre>
          </div>
          <div v-else>
            <div v-for="(item, index) in message.content" :key="index">
              <img
                v-if="item.type === 'image_url'"
                :src="typeof item?.image_url === 'string' ? item.image_url : item.image_url?.url"
                fit="cover"
                class="image"
              />
              <file-preview
                v-if="item.file_url"
                :name="item.name || (typeof item?.file_url === 'string' ? item.file_url : item.file_url?.url)"
                :percentage="0"
                :closable="false"
                class="mt-2"
              />
              <div v-if="item.type === 'text'">
                <markdown-renderer
                  v-if="message.role === 'assistant'"
                  :content="item.text"
                  :citations="message.citations"
                />
                <pre v-else class="whitespace-pre-wrap break-words w-fit max-w-full py-1">{{ item.text?.trim() }}</pre>
              </div>
              <tool-activity
                v-if="
                  item.type === 'tool_use' &&
                  item.execution !== 'browser' &&
                  item.tool_name !== 'prepare_distribution' &&
                  item.tool_name !== 'distribution_delivery' &&
                  !(
                    item.tool_name === 'ask_user_question' &&
                    (item.status === 'awaiting_input' || item.status === 'done')
                  ) &&
                  !(
                    item.tool_name === 'request_user_consent' &&
                    (item.status === 'awaiting_input' || item.status === 'done')
                  ) &&
                  !(
                    item.tool_name === 'request_action_confirmation' &&
                    (item.status === 'awaiting_input' || item.status === 'done')
                  )
                "
                :item="item"
              />
              <distribution-card
                v-if="
                  item.type === 'tool_use' &&
                  item.tool_name === 'prepare_distribution' &&
                  item.pending_action_confirmation?.kind === 'social.distribute'
                "
                :key="item.pending_action_confirmation.action_confirmation_id + item.status"
                :payload="item.pending_action_confirmation"
                :resolved="readonly || item.status !== 'awaiting_input'"
                :previous-output="item.output"
                @submit="onActionConfirmationSubmit(item, $event)"
              />
              <distribution-result
                v-if="item.type === 'tool_use' && item.tool_name === 'distribution_delivery'"
                :item="item"
                :readonly="readonly"
                :answering="answering"
                @retry="$emit('retryDistribution', $event, item.input?.batch)"
              />
              <tripo-result
                v-if="item.type === 'tool_use' && item.status === 'done' && !item.is_error"
                :output="item.output"
              />
              <browser-tool-activity
                v-if="item.type === 'tool_use' && item.execution === 'browser'"
                :item="item"
                @stop-session="$emit('stopBrowserSession', $event)"
                @recovery="$emit('browserRecovery', $event)"
              />
              <ask-user-question-card
                v-if="
                  item.type === 'tool_use' &&
                  item.tool_name === 'ask_user_question' &&
                  item.status === 'awaiting_input' &&
                  item.pending_question
                "
                :tool-use-id="item.tool_id || ''"
                :payload="item.pending_question"
                :collapsed="false"
                @submit="onAskUserQuestionSubmit"
                @skip="onAskUserQuestionSkip"
              />
              <ask-user-question-card
                v-if="item.type === 'tool_use' && item.tool_name === 'ask_user_question' && item.status === 'done'"
                :tool-use-id="item.tool_id || ''"
                :payload="askUserQuestionPayloadFromBlock(item)"
                :collapsed="true"
                :previous-output="item.output || ''"
              />
              <connector-consent-card
                v-if="
                  item.type === 'tool_use' &&
                  item.tool_name === 'request_user_consent' &&
                  item.status === 'awaiting_input' &&
                  item.pending_consent_request
                "
                :tool-use-id="item.tool_id || ''"
                :payload="item.pending_consent_request"
                :resolved="false"
                @submit="onConnectorConsentSubmit"
                @authorize="onConnectorConsentAuthorize"
              />
              <connector-consent-card
                v-if="
                  item.type === 'tool_use' &&
                  item.tool_name === 'request_user_consent' &&
                  item.status === 'done' &&
                  consentPayloadFromBlock(item)
                "
                :tool-use-id="item.tool_id || ''"
                :payload="consentPayloadFromBlock(item)!"
                :resolved="true"
                :previous-output="item.output || ''"
              />
              <action-confirmation-card
                v-if="
                  item.type === 'tool_use' &&
                  item.tool_name === 'request_action_confirmation' &&
                  item.status === 'awaiting_input' &&
                  item.pending_action_confirmation
                "
                :payload="item.pending_action_confirmation"
                :resolved="false"
                @submit="onActionConfirmationSubmit(item, $event)"
              />
              <action-confirmation-card
                v-if="
                  item.type === 'tool_use' &&
                  item.tool_name === 'request_action_confirmation' &&
                  item.status === 'done' &&
                  actionConfirmationPayloadFromBlock(item)
                "
                :payload="actionConfirmationPayloadFromBlock(item)!"
                :resolved="true"
                :previous-output="item.output || ''"
              />
              <entity-card v-if="item.type === 'card' && item.card" :card="item.card" />
            </div>
          </div>
        </div>
        <div v-else-if="isEditing" class="edits">
          <el-input
            v-model="questionValue"
            type="textarea"
            class="mb-2"
            @keydown.enter.exact="onEditEnterKey"
          ></el-input>
          <div class="flex justify-end">
            <el-button round @click="cancelEdit">{{ $t('common.button.cancel') }}</el-button>
            <el-button type="primary" class="btn-confirm" round @click="onEdit">{{
              $t('common.button.confirm')
            }}</el-button>
          </div>
        </div>
        <answering-mark v-if="waitingOnly" />
        <div v-if="errorText && hasRenderableAssistantContent" class="partial-error" role="alert">
          <error-icon class="error-icon" :size="'1em' as any" aria-hidden="true" focusable="false" />
          <span class="error-text">{{ partialErrorText }}</span>
          <a
            v-if="isEarlyAccessError && !readonly"
            class="ace-access-link"
            :href="aceIntegrationUrl"
            target="_blank"
            rel="noopener noreferrer"
          >
            {{ $t('chat.earlyAccess.openIntegration') }}
          </a>
          <el-button
            v-if="canRetry"
            class="btn-retry"
            round
            type="primary"
            size="small"
            :loading="retrying"
            :disabled="answering || retrying"
            @click="onRestart"
          >
            <refresh-icon v-if="!retrying" :size="14" class="mr-1" aria-hidden="true" />
            {{ $t('chat.message.retry') }}
          </el-button>
          <el-button v-if="showBuyMore && !readonly" round type="primary" size="small" @click="onBuyMore">
            {{ $t('common.button.buyMore') }}
          </el-button>
        </div>
      </div>
      <div
        v-motion
        :initial="{ opacity: 0, y: 5 }"
        :enter="{ opacity: 1, y: 0, scale: 1 }"
        :delay="300"
        :duration="400"
        :layout="true"
        :transition="{
          enter: { delay: 0.3, duration: 0.5 },
          layout: { duration: 0.4, easing: 'ease-in-out' }
        }"
        class="operations"
      >
        <edit-message
          v-if="!readonly && message.role === 'user' && !isEditing && !Array.isArray(message.content)"
          class="btn-edit"
          @click="startEditing"
        />
        <copy-to-clipboard
          v-if="copyableText && message.state !== messageState.PENDING && message.state !== messageState.ANSWERING"
          :content="copyableText"
          class="btn-copy"
        />
        <restart-to-generate
          v-if="canRestart && !canRetry && !answering && !retrying"
          class="btn-restart"
          :messages="messages"
          @restart="onRestart"
        />
        <report-button
          v-if="
            message.role === 'assistant' &&
            message.state !== messageState.PENDING &&
            message.state !== messageState.ANSWERING
          "
          class="btn-report"
          service="chat"
          :snapshot="{ answer: copyableText }"
        />
      </div>
    </div>
    <div v-else class="error-card" role="alert">
      <div class="error-content">
        <error-icon class="error-icon" :size="'1em' as any" aria-hidden="true" focusable="false" />
        <div class="error-text">
          <strong v-if="isEarlyAccessError" class="access-title">{{ $t('chat.earlyAccess.requestDenied') }}</strong>
          <span>{{ errorText }}</span>
          <p v-if="isEarlyAccessError" class="access-help">{{ $t('chat.earlyAccess.recoveryHint') }}</p>
        </div>
      </div>
      <a
        v-if="isEarlyAccessError && !readonly"
        class="ace-access-link"
        :href="aceIntegrationUrl"
        target="_blank"
        rel="noopener noreferrer"
      >
        {{ $t('chat.earlyAccess.openIntegration') }}
      </a>
      <el-button
        v-if="canRetry"
        class="btn-retry"
        round
        type="primary"
        size="small"
        :loading="retrying"
        :disabled="answering || retrying"
        @click="onRestart"
      >
        <refresh-icon v-if="!retrying" :size="14" class="mr-1" aria-hidden="true" />
        {{ $t('chat.message.retry') }}
      </el-button>
      <el-button v-if="showBuyMore && !readonly" round type="primary" class="btn-topup" size="small" @click="onBuyMore">
        {{ $t('common.button.buyMore') }}
      </el-button>
    </div>
  </div>
</template>

<script lang="ts">
import { withAppPreferences } from '@/utils/appNavigation';
import { ErrorIcon, RefreshIcon } from '@acedatacloud/core/icons/components';
import { defineComponent } from 'vue';
import AnsweringMark from './AnsweringMark.vue';
import { ElButton, ElImage, ElInput } from 'element-plus';
import MarkdownRenderer from '@/components/common/MarkdownRenderer.vue';
import { IApplication, IChatMessage, IChatMessageState, IChatModelGroup } from '@/models';
import type {
  IActionConfirmationPayload,
  IActionConfirmationResult,
  IAskUserQuestionPayload,
  IChatMessageContentItem,
  IConsentRequestPayload
} from '@/models';
import CopyToClipboard from '@/components/common/CopyToClipboard.vue';
import RestartToGenerate from './RestartToGenerate.vue';
import ReportButton from '@/components/common/ReportButton.vue';
import EditMessage from './EditMessage.vue';
import FilePreview from '@/components/common/FilePreview.vue';
import ToolActivity from './ToolActivity.vue';
import TripoResult from './TripoResult.vue';
import BrowserToolActivity from './BrowserToolActivity.vue';
import EntityCard from './EntityCard.vue';
import ThinkingBlock from './ThinkingBlock.vue';
import AskUserQuestionCard from './AskUserQuestionCard.vue';
import ConnectorConsentCard from './ConnectorConsentCard.vue';
import DistributionCard from './DistributionCard.vue';
import DistributionResult from './DistributionResult.vue';
import ActionConfirmationCard from './ActionConfirmationCard.vue';
import {
  ERROR_CODE_API_ERROR,
  ERROR_CODE_API_EARLY_ACCESS_REQUIRED,
  BASE_URL_PLATFORM,
  ERROR_CODE_BAD_REQUEST,
  ERROR_CODE_CONTENT_TOO_LARGE,
  ERROR_CODE_NOT_APPLIED,
  ERROR_CODE_TIMEOUT,
  ERROR_CODE_TOO_MANY_REQUESTS,
  ERROR_CODE_UNKNOWN,
  ERROR_CODE_USED_UP,
  ERROR_CODE_CANCELED,
  ROLE_ASSISTANT,
  ERROR_CODE_BUSY
} from '@/constants';

import { canPurchaseApplication, getApplicationPurchaseRoute, isIOS } from '@/utils';
import { resolveAssistantAvatar } from '@/utils/modelPresentation';

interface IData {
  isEditing: boolean;
  questionValue: string;
  messageState: typeof IChatMessageState;
}

export default defineComponent({
  name: 'Message',
  components: {
    ErrorIcon,
    RefreshIcon,
    EditMessage,
    CopyToClipboard,
    RestartToGenerate,
    ReportButton,
    AnsweringMark,
    MarkdownRenderer,
    FilePreview,
    ToolActivity,
    TripoResult,
    BrowserToolActivity,
    EntityCard,
    ThinkingBlock,
    AskUserQuestionCard,
    ConnectorConsentCard,
    DistributionCard,
    DistributionResult,
    ActionConfirmationCard,
    ElButton,
    ElImage,
    ElInput
  },
  props: {
    messages: {
      type: Array,
      required: false,
      default: () => []
    },
    message: {
      type: Object as () => IChatMessage,
      required: true
    },
    application: {
      type: Object as () => IApplication | undefined,
      required: true
    },
    /**
     * Read-only rendering for the public /share/:id page: hides the
     * owner-only actions (edit, regenerate, top-up) so an anonymous viewer
     * sees the transcript but cannot act on it.
     */
    readonly: {
      type: Boolean,
      default: false
    },
    answering: {
      type: Boolean,
      default: false
    },
    retrying: {
      type: Boolean,
      default: false
    },
    modelName: {
      type: String,
      default: undefined
    },
    /**
     * Assistant-avatar model group for contexts where the chat store isn't
     * the source of truth (the shared page has no active chat session).
     * Live chats fall back to the store when absent; read-only shares do not.
     */
    modelGroupOverride: {
      type: Object as () => IChatModelGroup | undefined,
      required: false,
      default: undefined
    }
  },
  emits: [
    'stop',
    'edit',
    'restart',
    'answerAskUserQuestion',
    'skipAskUserQuestion',
    'respondConnectorConsent',
    'respondActionConfirmation',
    'retryDistribution',
    'authorizeConnector',
    'stopBrowserSession',
    'browserRecovery'
  ],
  data(): IData {
    return {
      isEditing: false,
      questionValue: this.message.content as string,
      messageState: IChatMessageState
    };
  },
  computed: {
    waitingOnly(): boolean {
      return (
        this.message.role === ROLE_ASSISTANT &&
        this.message.state === IChatMessageState.PENDING &&
        !this.hasRenderableAssistantContent
      );
    },
    isEarlyAccessError(): boolean {
      return this.message.error?.code === ERROR_CODE_API_EARLY_ACCESS_REQUIRED;
    },
    aceIntegrationUrl(): string {
      return withAppPreferences(`${BASE_URL_PLATFORM}/console/coin`);
    },
    canRestart(): boolean {
      return (
        !this.readonly &&
        this.message.role === ROLE_ASSISTANT &&
        this.message === this.messages[this.messages.length - 1] &&
        !(
          Array.isArray(this.message.content) &&
          this.message.content.some(
            (item: IChatMessageContentItem) =>
              item.tool_name === 'distribution_delivery' || item.tool_name === 'prepare_distribution'
          )
        ) &&
        (this.message.state === IChatMessageState.FINISHED || this.message.state === IChatMessageState.FAILED)
      );
    },
    canRetry(): boolean {
      return (
        this.canRestart &&
        this.message.state === IChatMessageState.FAILED &&
        !!this.errorText &&
        this.message.error?.code !== ERROR_CODE_USED_UP &&
        this.message.error?.code !== ERROR_CODE_NOT_APPLIED
      );
    },
    modelGroup() {
      // Public shares must not inherit the viewer's active chat group.
      if (this.readonly) return this.modelGroupOverride;
      return this.modelGroupOverride || this.$store.state.chat?.modelGroup;
    },
    assistantAvatar(): string {
      return resolveAssistantAvatar(this.$store.getters?.site, this.modelGroup, this.modelName);
    },
    // Plain-text view of `message.content` for the copy button. Assistant
    // messages are now stored as IChatMessageContentItem[] (text + tool_use
    // + card + artifact parts) even for plain prose answers, so we collect
    // the text fragments here so copy still works.
    copyableText(): string {
      const c = this.message.content;
      if (!c) return '';
      if (typeof c === 'string') return c;
      if (Array.isArray(c)) {
        return c
          .filter((item) => item && item.type === 'text' && typeof item.text === 'string')
          .map((item) => item.text as string)
          .join('\n\n')
          .trim();
      }
      return '';
    },
    hasRenderableAssistantContent(): boolean {
      if (this.message.role !== ROLE_ASSISTANT) return false;
      if (this.copyableText.trim() || this.message.thinking?.trim()) return true;
      if (!Array.isArray(this.message.content)) return false;
      return this.message.content.some((item) => ['image_url', 'file_url', 'tool_use', 'card'].includes(item.type));
    },
    partialErrorText(): string | undefined {
      if (!this.errorText) return undefined;
      const message = this.message.error?.message?.trim().toLowerCase();
      const interrupted =
        this.message.error?.code === 'stream_interrupted' ||
        message === 'aborted' ||
        message === 'llm stream ended without a terminal event';
      return interrupted ? (this.$t('chat.message.responseInterrupted') as string) : this.errorText;
    },
    errorText() {
      console.debug('error', this.message.error);
      if (!this.message.error || !this.message.error?.code) {
        return undefined;
      }
      if (this.message.error.code === ERROR_CODE_USED_UP) {
        return this.$t('common.quotaDialog.message');
      }
      if (this.message.error.message) {
        return this.message.error.message;
      }
      switch (this.message.error.code) {
        case ERROR_CODE_API_ERROR:
          return this.$t('chat.message.errorApiError');
        case ERROR_CODE_BAD_REQUEST:
          return this.$t('chat.message.errorBadRequest');
        case ERROR_CODE_TIMEOUT:
          return this.$t('chat.message.errorTimeout');
        case ERROR_CODE_BUSY:
          return this.$t('chat.message.errorBusy');
        case ERROR_CODE_CONTENT_TOO_LARGE:
          return this.$t('chat.message.errorContentTooLarge');
        case ERROR_CODE_TOO_MANY_REQUESTS:
          return this.$t('chat.message.errorTooManyRequests');
        case ERROR_CODE_NOT_APPLIED:
          return this.$t('chat.message.errorNotApplied');
        case ERROR_CODE_CANCELED:
          return undefined;
        case ERROR_CODE_UNKNOWN:
        default:
          return this.$t('chat.message.errorUnknown');
      }
    },
    showBuyMore() {
      // Payment flows live on the web, not inside the iOS bundle. Hide the
      // in-chat "Top Up" entry on iOS so it never routes to a payment page
      // that renders empty there (matches showPayment in the console pages).
      // Also hidden when the site admin disabled recharge entirely.
      return (
        !isIOS() &&
        canPurchaseApplication(this.application, this.$store.getters.site) &&
        this.message.role === ROLE_ASSISTANT &&
        this.message.error?.code === ERROR_CODE_USED_UP
      );
    }
  },
  watch: {},
  methods: {
    startEditing() {
      this.isEditing = true;
      this.questionValue = this.message.content as string;
      console.debug('start to get answer', this.message);
    },
    cancelEdit() {
      this.isEditing = false;
    },
    onRestart() {
      if (!this.canRestart || this.answering || this.retrying) return;
      this.$emit('restart', this.message);
    },
    onEdit() {
      this.isEditing = false;
      this.onSubmit();
    },
    onEditEnterKey(evt: Event) {
      // Skip IME composition: pressing Enter to commit a Chinese/Japanese/Korean
      // candidate must NOT submit the edit. See Composer.vue for full rationale.
      // ElInput types this event as `Event | KeyboardEvent`, hence the cast.
      const e = evt as KeyboardEvent;
      if (e.isComposing || e.keyCode === 229) {
        return;
      }
      e.preventDefault();
      this.onEdit();
    },
    onSubmit() {
      this.$emit('edit', this.message, this.questionValue);
    },
    onBuyMore() {
      const target = getApplicationPurchaseRoute(this.application);
      if (target) this.$router.push(target);
    },
    onAskUserQuestionSubmit(payload: { tool_use_id: string; output: string }) {
      this.$emit('answerAskUserQuestion', payload);
    },
    onAskUserQuestionSkip(payload: { tool_use_id: string }) {
      this.$emit('skipAskUserQuestion', payload);
    },
    askUserQuestionPayloadFromBlock(item: IChatMessageContentItem): IAskUserQuestionPayload {
      // Done blocks shouldn't carry `pending_question` per the contract,
      // but we still want a payload to render the collapsed summary against.
      // Reconstruct it from `input.questions` (the model's tool input).
      if (item.pending_question) return item.pending_question;
      const input = item.input as { questions?: unknown } | undefined;
      const qs = (input?.questions as IAskUserQuestionPayload['questions']) || [];
      return { questions: qs };
    },
    onConnectorConsentSubmit(payload: { tool_use_id: string; output: string }) {
      this.$emit('respondConnectorConsent', payload);
    },
    onConnectorConsentAuthorize(payload: { tool_use_id: string; entry: { connector: string; install_url?: string } }) {
      this.$emit('authorizeConnector', payload);
    },
    consentPayloadFromBlock(item: IChatMessageContentItem): IConsentRequestPayload | null {
      // Done blocks shouldn't carry `pending_consent_request` per the
      // contract, but the resolved summary still needs a payload. We can't
      // reconstruct one from `input` (which only carries `requirements`),
      // so if it's already been stripped we return null and the template
      // suppresses the collapsed card.
      return item.pending_consent_request ?? null;
    },
    onActionConfirmationSubmit(item: IChatMessageContentItem, result: IActionConfirmationResult) {
      this.$emit('respondActionConfirmation', { tool_use_id: item.tool_id || '', result });
    },
    actionConfirmationPayloadFromBlock(item: IChatMessageContentItem): IActionConfirmationPayload | null {
      return item.pending_action_confirmation ?? null;
    }
  }
});
</script>

<style lang="scss" scoped>
.access-title {
  display: block;
  margin-bottom: 8px;
  color: var(--el-text-color-primary);
  font-size: 15px;
}
.access-help {
  margin-top: 8px;
  color: var(--el-text-color-secondary);
}
.ace-access-link {
  display: inline-flex;
  align-items: center;
  padding: 8px 14px;
  border-radius: 8px;
  background: var(--el-color-primary);
  color: var(--el-color-white);
  font-weight: 500;
  text-decoration: none;
  &:hover {
    opacity: 0.9;
  }
  &:focus-visible {
    outline: 2px solid var(--el-color-primary);
    outline-offset: 3px;
  }
}

.partial-error {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 12px;
  padding: 8px 12px;
  border-radius: 10px;
  color: var(--el-color-danger);
  background-color: var(--el-color-danger-light-9);
  border: 1px solid var(--el-color-danger-light-7);
  font-size: 13px;
  line-height: 1.5;

  .error-icon {
    flex-shrink: 0;
  }
  .error-text {
    flex: 1 1 180px;
    overflow-wrap: anywhere;
  }
}

.btn-retry {
  flex-shrink: 0;
  min-height: 32px;
  margin-left: auto;
}

.error-card {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  padding: 12px 16px;
  border-radius: 12px;
  background-color: var(--el-color-danger-light-9);
  border: 1px solid var(--el-color-danger-light-7);
  width: fit-content;
  max-width: 100%;
  min-width: 0;
  .error-content {
    display: flex;
    flex: 1 1 220px;
    min-width: 0;
    align-items: center;
    gap: 8px;
    .error-icon {
      color: var(--el-color-danger);
      font-size: 16px;
      flex-shrink: 0;
    }
    .error-text {
      font-size: 14px;
      color: var(--el-color-danger);
      line-height: 1.5;
      overflow-wrap: anywhere;
    }
  }
  .btn-topup {
    flex-shrink: 0;
    border-radius: 20px;
    font-size: 13px;
    --el-button-bg-color: var(--el-color-primary);
    --el-button-border-color: var(--el-color-primary);
    --el-button-hover-bg-color: var(--el-color-primary-dark-2);
    --el-button-hover-border-color: var(--el-color-primary-dark-2);
  }
}

.message {
  --chat-avatar-size: 32px;
  display: flex;
  flex-direction: row;
  margin-bottom: 24px;

  &[role='system'] {
    display: none;
  }

  &.hidden {
    display: none;
  }

  .author {
    width: 44px;
    padding: 4px 8px 4px 0;
    flex-shrink: 0;
    .avatar {
      width: var(--chat-avatar-size);
      height: var(--chat-avatar-size);
      border-radius: 50%;
      box-shadow: var(--app-shadow-xs);
    }
  }

  .main {
    flex: 1;
    width: calc(100% - 44px);
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  // Below `sm` (640px) tighten the author gutter and bubble padding so
  // assistant/user content has more horizontal room on narrow phones.
  // `.author` width drops 44 -> 36 (12px gained back, including its
  // 8px right padding -> 4px). `.content` horizontal padding drops
  // 20 -> 14 (12px gained inside the bubble). Net ~24px of extra text
  // width on a 360px viewport, which gets rid of the awkward 1-2 word
  // last line that the audit flagged on iPhone SE.
  @media (max-width: 640px) {
    --chat-avatar-size: 28px;
    .author {
      width: 36px;
      padding-right: 4px;
    }
    .main {
      width: calc(100% - 36px);
    }
  }

  &.assistant {
    align-items: start;
    .content {
      color: var(--el-text-color-primary);
      // Avatar (32px) sits flush at the top of the row; drop the bubble
      // padding/border-radius for assistant turns so the first text line
      // top-aligns with the avatar instead of being pushed ~10px down.
      padding: 0;
      border-radius: 0;
      background-color: transparent;
    }
  }
  &.user {
    .main {
      align-items: flex-end;
    }
    .content {
      background-color: var(--el-color-primary-light-9);
      color: var(--el-text-color-primary);
      position: relative;
      width: fit-content;
      max-width: 85%;
      .edits {
        background-color: transparent;
        padding: 0;
        min-width: 500px;
        width: 100%;
        height: 100%;
        font-size: 15px;
        .btn-confirm {
          background-color: var(--el-color-primary);
          border-color: var(--el-color-primary);
          color: #fff;
        }
      }
      @media (max-width: 767px) {
        max-width: 90%;
        .edits {
          min-width: 280px;
        }
      }
    }
  }
  .content {
    border-radius: 18px;
    padding: 10px 20px;
    width: 100%;
    max-width: 800px;
    margin-bottom: 4px;
    line-height: 1.6;
    @media (max-width: 640px) {
      // Pair the tighter author gutter above with a tighter bubble so
      // the gain is visible — drops the user-bubble side padding from
      // 20 to 14 (~12px more text width on a 360px screen).
      padding: 10px 14px;
    }
    .image {
      max-width: 100%;
      max-height: 300px;
      margin: 5px 0;
      border-radius: 12px;
    }
    .edit-area {
      width: 100%;
      min-height: 100px;
      border-radius: 12px;
      padding: 8px;
      margin-bottom: 10px;
    }
    .edit-buttons {
      display: flex;
      justify-content: flex-end;
      gap: 10px;
    }
  }

  .operations {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-left: 4px;
    margin-top: 4px;
    color: var(--el-text-color-placeholder);
    // Keep all action icons at the same size so they vertically align.
    font-size: 14px;
    .btn-edit {
      visibility: hidden;
    }
    // The toolbar gap owns spacing between controls.
    :deep(.copy-control),
    :deep(.icon-sync),
    :deep(.btn-report) {
      margin-inline-start: 0;
    }
    // ReportButton is sized for the 24px action chips on result cards; here
    // the row is icon-only, so drop that sizing and inherit this row's.
    :deep(.report-entry) {
      min-height: 0;
      margin-bottom: 0;
      opacity: 0;
      pointer-events: none;
      transition: opacity 0.15s ease;
    }
    :deep(.btn-report) {
      padding: 0;
      font-size: inherit;
      color: inherit;
    }
  }

  &:hover,
  &:focus-within {
    .operations {
      color: var(--el-text-color-regular);
      .btn-edit {
        visibility: visible;
      }
      :deep(.report-entry) {
        opacity: 1;
        pointer-events: auto;
      }
    }
  }

  @media (hover: none) {
    .operations :deep(.report-entry) {
      opacity: 1;
      pointer-events: auto;
    }
  }
}
</style>

<style lang="scss">
.message {
  &.user {
    .content {
      .edits {
        textarea {
          outline: none;
          box-shadow: none;
          border-radius: 0;
          resize: none;
          font-size: 16px;
          border-color: var(--el-bg-color-page);
          resize: none;
          background-color: var(--el-bg-color-page);
          color: var(--el-text-color-primary);
        }
      }
    }
  }
}
</style>
