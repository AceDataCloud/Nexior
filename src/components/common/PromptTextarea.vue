<template>
  <div class="prompt-textarea">
    <div class="header">
      <div class="heading">
        <label :for="inputId" class="scenario-field-label">{{ title }}</label>
        <info-icon v-if="info" :content="info" />
      </div>
      <div class="actions">
        <slot name="actions" />
        <el-tooltip v-if="expandable" :content="$t('common.button.expand')" placement="top">
          <el-button
            size="small"
            text
            circle
            class="expand-btn"
            :aria-label="$t('common.button.expand')"
            :title="$t('common.button.expand')"
            @click="onExpand"
          >
            <fullscreen-icon :size="14" aria-hidden="true" focusable="false" />
          </el-button>
        </el-tooltip>
      </div>
    </div>
    <slot name="before" />
    <el-input
      :id="inputId"
      v-model="text"
      type="textarea"
      class="textarea"
      :autosize="{ minRows, maxRows }"
      resize="vertical"
      :placeholder="placeholder"
      :maxlength="effectiveMaxlength"
      :show-word-limit="hasMaxlength"
    />
    <slot name="after" />

    <el-dialog
      v-if="expandable"
      v-model="expanded"
      :title="dialogTitle || title"
      width="720px"
      top="5vh"
      :close-on-click-modal="false"
      class="prompt-expand-dialog"
      append-to-body
    >
      <el-input
        v-model="text"
        type="textarea"
        :aria-label="dialogTitle || title"
        :autosize="{ minRows: 14, maxRows: 28 }"
        :placeholder="placeholder"
        :maxlength="effectiveMaxlength"
        :show-word-limit="hasMaxlength"
        autofocus
      />
      <template #footer>
        <el-button type="primary" @click="expanded = false">
          {{ $t('common.button.confirm') }}
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script lang="ts">
import { FullscreenIcon } from '@acedatacloud/core/icons/components';
import { defineComponent, useId, type PropType } from 'vue';
import { ElInput, ElButton, ElTooltip, ElDialog } from 'element-plus';
import InfoIcon from '@/components/common/InfoIcon.vue';

export default defineComponent({
  name: 'PromptTextarea',
  components: {
    FullscreenIcon,
    ElInput,
    ElButton,
    ElTooltip,
    ElDialog,
    InfoIcon
  },
  props: {
    modelValue: {
      type: String as PropType<string>,
      default: ''
    },
    title: {
      type: String,
      required: true
    },
    info: {
      type: String,
      default: ''
    },
    placeholder: {
      type: String,
      default: ''
    },
    minRows: {
      type: Number,
      default: 4
    },
    maxRows: {
      type: Number,
      default: 12
    },
    maxlength: {
      type: Number,
      default: 0
    },
    expandable: {
      type: Boolean,
      default: true
    },
    dialogTitle: {
      type: String,
      default: ''
    }
  },
  emits: ['update:modelValue', 'expand'],
  setup() {
    return { inputId: useId() };
  },
  data() {
    return {
      expanded: false
    };
  },
  computed: {
    text: {
      get(): string {
        return this.modelValue ?? '';
      },
      set(val: string) {
        this.$emit('update:modelValue', val);
      }
    },
    hasMaxlength(): boolean {
      return typeof this.maxlength === 'number' && this.maxlength > 0;
    },
    effectiveMaxlength(): number | undefined {
      return this.hasMaxlength ? this.maxlength : undefined;
    }
  },
  methods: {
    onExpand() {
      this.expanded = true;
      this.$emit('expand');
    }
  }
});
</script>

<style lang="scss" scoped>
.prompt-textarea {
  .header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--adc-space-2);
    margin-bottom: var(--adc-space-2);
    .heading {
      display: inline-flex;
      min-width: 0;
      align-items: center;
    }
    .actions {
      display: inline-flex;
      align-items: center;
      gap: var(--adc-space-1);
    }
    .expand-btn {
      width: var(--adc-button-height-sm);
      height: var(--adc-button-height-sm);
      margin-inline-start: 0;
      color: var(--el-text-color-regular);
    }
  }
  .textarea :deep(.el-textarea__inner) {
    padding: var(--adc-space-2) var(--adc-space-3);
  }
}
</style>

<style lang="scss">
.prompt-expand-dialog {
  .el-dialog__body {
    padding-top: 8px;
  }
  .el-textarea__inner {
    font-size: 14px;
    line-height: 1.6;
  }
}
</style>
