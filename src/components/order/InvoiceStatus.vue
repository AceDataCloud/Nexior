<template>
  <span v-if="invoice.status !== 'Issued' || redLabel" class="invoice-status">
    {{ $t(redLabel || `invoice.status.${invoice.status}`) }}
  </span>
  <el-button v-if="invoice.status === 'Issued'" type="success" size="small" :loading="opening" @click="view">
    {{ $t('invoice.button.view') }}
  </el-button>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { ElButton, ElMessage } from 'element-plus';
import { isAxiosError } from 'axios';
import { t } from '@/i18n';
import type { IOrderInvoice } from '@/models/invoice';
import { openInvoice } from '@/utils/invoice';

const props = defineProps<{ invoice: IOrderInvoice }>();
const opening = ref(false);
const redLabel = computed(() => {
  const state = props.invoice.red_state;
  return props.invoice.status === 'Issued' && state && !['completed', 'cancelled'].includes(state)
    ? `invoice.automation.red.${state}`
    : undefined;
});
async function view() {
  if (opening.value) return;
  opening.value = true;
  try {
    await openInvoice(props.invoice.id);
  } catch (error) {
    ElMessage.error((isAxiosError(error) && error.response?.data?.detail) || t('invoice.message.downloadFailed'));
  } finally {
    opening.value = false;
  }
}
</script>

<style scoped>
.invoice-status {
  color: var(--el-text-color-regular);
  font-size: var(--el-font-size-extra-small);
  line-height: 1.5;
}
</style>
