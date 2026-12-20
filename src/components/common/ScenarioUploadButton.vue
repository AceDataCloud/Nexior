<template>
  <el-button type="primary" size="small" native-type="button" round :loading="loading">
    <upload-icon v-if="!loading" class="mr-1" :size="14" aria-hidden="true" focusable="false" />
    <slot />
  </el-button>
</template>

<script setup lang="ts">
import { UploadIcon } from '@acedatacloud/core/icons/components';
import { ElButton } from 'element-plus';

defineProps<{ loading?: boolean }>();
</script>
