<template>
  <el-tabs
    :model-value="modelValue"
    class="kling-tabs scenario-tabs scenario-tabs--standalone"
    @update:model-value="onUpdate"
  >
    <el-tab-pane v-for="tab in tabs" :key="tab.value" :name="tab.value" :disabled="tab.disabled">
      <template #label>
        <span class="tab-label" :title="tab.disabled ? tab.disabledReason : undefined">
          <span class="text">{{ tab.label }}</span>
          <meta-tag v-if="tab.badge" tone="warning" class="badge" density="compact">{{ tab.badge }}</meta-tag>
        </span>
      </template>
    </el-tab-pane>
  </el-tabs>
</template>

<script lang="ts">
import { MetaTag } from '@acedatacloud/core/components';
import { defineComponent, PropType } from 'vue';
import { ElTabs, ElTabPane } from 'element-plus';
import { IKlingTaskType } from '@/models';

interface ITab {
  value: IKlingTaskType;
  label: string;
  disabled?: boolean;
  disabledReason?: string;
  badge?: string;
}

export default defineComponent({
  name: 'KlingTabSwitcher',
  components: {
    MetaTag,
    ElTabs,
    ElTabPane
  },
  props: {
    modelValue: {
      type: String as PropType<IKlingTaskType>,
      default: 'videos'
    }
  },
  emits: ['update:modelValue'],
  computed: {
    tabs(): ITab[] {
      return [
        {
          value: 'videos',
          label: this.$t('kling.tab.videoGeneration')
        },
        {
          value: 'motion',
          label: this.$t('kling.tab.motionControl')
        },
        {
          value: 'talking-photo',
          label: this.$t('kling.tab.talkingPhoto')
        }
      ];
    }
  },
  methods: {
    onUpdate(value: string | number) {
      this.$emit('update:modelValue', value as IKlingTaskType);
    }
  }
});
</script>

<style lang="scss" scoped>
.kling-tabs {
  .tab-label {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 0;

    .text {
      overflow: hidden;
      text-align: center;
      white-space: nowrap;
      text-overflow: ellipsis;
    }

    .badge {
      flex: none;
      margin-left: 4px;
    }
  }
}
</style>
