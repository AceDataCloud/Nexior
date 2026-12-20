<template>
  <el-dropdown trigger="click" @command="onSelect">
    <span class="el-dropdown-link">
      {{ currentLabel }}
      <el-icon class="el-icon--right"><arrow-down :size="'1em' as any" aria-hidden="true" focusable="false" /></el-icon>
    </span>
    <template #dropdown>
      <el-dropdown-menu>
        <el-dropdown-item command="light">{{ $t('common.theme.light') }}</el-dropdown-item>
        <el-dropdown-item command="dark">{{ $t('common.theme.dark') }}</el-dropdown-item>
        <el-dropdown-item command="system">{{ $t('common.theme.system') }}</el-dropdown-item>
      </el-dropdown-menu>
    </template>
  </el-dropdown>
</template>

<script lang="ts">
import { ExpandDownIcon as ArrowDown } from '@acedatacloud/core/icons/components';
import { defineComponent } from 'vue';
import { ElDropdown, ElDropdownMenu, ElDropdownItem, ElIcon } from 'element-plus';
import { applyThemePreference, readThemePreference, saveThemePreference, type ThemePreference } from '@/utils/theme';

export default defineComponent({
  name: 'ThemeSelector',
  components: {
    ArrowDown,
    ElDropdown,
    ElDropdownMenu,
    ElDropdownItem,
    ElIcon
  },
  data() {
    return {
      theme: 'light' as ThemePreference
    };
  },
  computed: {
    currentLabel(): string {
      if (this.theme === 'dark') {
        return this.$t('common.theme.dark') as string;
      }
      if (this.theme === 'system') {
        return this.$t('common.theme.system') as string;
      }
      return this.$t('common.theme.light') as string;
    }
  },
  mounted() {
    this.theme = readThemePreference();
  },
  methods: {
    async onSelect(command: ThemePreference) {
      this.theme = command;
      saveThemePreference(command);
      applyThemePreference(command);
      const { query, hash } = this.$route;
      if ('theme' in query) await this.$router.replace({ query: { ...query, theme: command }, hash });
    }
  }
});
</script>
