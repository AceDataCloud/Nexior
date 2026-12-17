<template>
  <el-dropdown trigger="click" @command="onCommand">
    <el-button round>
      <component
        :is="activeOption?.icon"
        v-if="activeOption?.icon"
        :style="{
          color: activeOption?.color
        }"
        :size="'1em' as any"
        aria-hidden="true"
        focusable="false"
      />
      <span class="ml-2">
        {{ activeOption?.label }}
      </span>
      <el-icon class="el-icon--right"><arrow-down :size="'1em' as any" aria-hidden="true" focusable="false" /></el-icon>
    </el-button>
    <template #dropdown>
      <el-dropdown-menu>
        <el-dropdown-item
          v-for="(option, index) in options"
          :key="index"
          class="flex items-center justify-between"
          :command="option.value"
        >
          <component
            :is="option.icon"
            v-if="option.icon"
            :style="{
              color: option.color
            }"
            :size="'1em' as any"
            aria-hidden="true"
            focusable="false"
          />
          <span class="ml-1 text-sm">
            {{ option.label }}
          </span>
        </el-dropdown-item>
      </el-dropdown-menu>
    </template>
  </el-dropdown>
</template>

<script lang="ts">
import { ExpandDownIcon as ArrowDown, FastIcon, LightningIcon, RelaxIcon } from '@acedatacloud/core/icons/components';
import { defineComponent, markRaw } from 'vue';
import { ElDropdown, ElDropdownItem, ElDropdownMenu, ElButton, ElIcon } from 'element-plus';

export const DEFAULT_MODE = 'fast';

export default defineComponent({
  name: 'ModeSelector',
  components: {
    ElButton,
    ElDropdown,
    ElDropdownMenu,
    ArrowDown,
    ElIcon,
    ElDropdownItem
  },
  data() {
    return {
      allOptions: [
        {
          label: this.$t('midjourney.button.fast'),
          value: 'fast',
          icon: markRaw(FastIcon),
          color: '#2dc49c'
        },
        {
          label: this.$t('midjourney.button.relax'),
          value: 'relax',
          icon: markRaw(RelaxIcon),
          color: '#ce65e6'
        },
        {
          label: this.$t('midjourney.button.turbo'),
          value: 'turbo',
          icon: markRaw(LightningIcon),
          color: '#ff9900'
        }
      ]
    };
  },
  computed: {
    version(): string {
      return this.$store.state.midjourney.config.version || '';
    },
    type(): string {
      return this.$store.state.midjourney.config.type || 'imagine';
    },
    limitedSpeedImagine(): boolean {
      return this.type === 'imagine' && ['8.1', '9'].includes(this.version);
    },
    options() {
      return this.limitedSpeedImagine ? this.allOptions.filter((option) => option.value !== 'turbo') : this.allOptions;
    },
    activeOption() {
      return this.options.find((option) => option.value === this.value);
    },
    value: {
      get() {
        return this.$store.state.midjourney.config.mode;
      },
      set(val: string) {
        this.$store.commit('midjourney/setConfig', {
          ...this.$store.state.midjourney.config,
          mode: val
        });
      }
    }
  },
  watch: {
    limitedSpeedImagine: {
      immediate: true,
      handler(val: boolean) {
        if (val && this.value === 'turbo') {
          this.value = DEFAULT_MODE;
        }
      }
    }
  },
  mounted() {
    if (!this.value) {
      this.value = DEFAULT_MODE;
    }
  },
  methods: {
    onCommand(command: string) {
      console.log('command', command);
      this.value = command;
    }
  }
});
</script>

<style lang="scss" scoped>
.field {
  display: flex;
  flex-direction: row;
  align-items: center;

  .title {
    font-size: 14px;
    margin: 0;
    width: 30%;
  }
  .value {
    flex: 1;
  }
}
</style>

<style lang="scss">
.mode {
  .el-radio-button--small .el-radio-button__inner {
    padding: 8px 11px;
  }
}
</style>
