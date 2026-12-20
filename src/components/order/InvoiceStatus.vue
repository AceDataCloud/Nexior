<template>
  <status-badge v-if="invoice.status !== 'Issued' || redLabel" :tone="tone" density="compact">
    {{ $t(redLabel || `invoice.status.${invoice.status}`) }}
  </status-badge>
  <el-button v-if="invoice.status === 'Issued'" size="small" type="success" plain :loading="opening" @click="view">
    {{ $t('invoice.button.view') }}
  </el-button>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { ElButton, ElMessage } from 'element-plus';
import { StatusBadge } from '@acedatacloud/core/components';
import { isAxiosError } from 'axios';
import { t } from '@/i18n';
import type { IOrderInvoice } from '@/models/invoice';
import { isOpenInvoice, openInvoice } from '@/utils/invoice';

const props = defineProps<{ invoice: IOrderInvoice }>();
const opening = ref(false);
const redLabel = computed(() => {
  const state = props.invoice.red_state;
  return props.invoice.status === 'Issued' && state && !['completed', 'cancelled'].includes(state)
    ? `invoice.automation.red.${state}`
    : undefined;
});
const tone = computed(() => {
  if (redLabel.value)
    return ['manual_review', 'manual_takeover'].includes(props.invoice.red_state!) ? 'danger' : 'warning';
  if (isOpenInvoice(props.invoice.status)) return 'warning';
  return props.invoice.status === 'Cancelled' ? 'info' : 'danger';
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
