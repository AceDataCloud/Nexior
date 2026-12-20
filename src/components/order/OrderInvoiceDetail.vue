<template>
  <div class="invoice-row">
    <span class="invoice-label">{{ $t('invoice.title.invoice') }}</span>
    <div class="invoice-actions">
      <span v-if="loading">{{ $t('common.status.loading') }}</span>
      <template v-else-if="loadFailed">
        <span role="alert">{{ $t('invoice.message.loadFailed') }}</span>
        <el-button size="small" @click="refresh()">{{ $t('common.button.refresh') }}</el-button>
      </template>
      <template v-else>
        <span v-if="automationLabel" role="status">{{ $t(automationLabel) }}</span>
        <invoice-status v-else-if="invoice" :invoice="invoice" />
        <span v-else-if="!region">{{ $t('invoice.message.notEligible') }}</span>
        <el-button v-if="canApply" size="small" @click="showApply = true">
          {{ $t(invoice ? 'invoice.button.reapply' : 'invoice.button.apply') }}
        </el-button>
        <el-button v-if="canCancel" size="small" :loading="cancelling" @click="cancel">
          {{ $t('invoice.button.cancel') }}
        </el-button>
        <el-button v-if="pollingPaused" size="small" @click="refresh()">{{ $t('common.button.refresh') }}</el-button>
      </template>
    </div>
  </div>
  <el-alert
    v-if="!loadFailed && invoice?.status === 'Failed'"
    class="mt-3"
    type="error"
    :title="$t('invoice.field.failureReason')"
    :description="invoice.failure_reason || $t('invoice.message.failureReasonUnknown')"
    :closable="false"
    show-icon
  />
  <invoice-apply-dialog
    v-if="region && order.id"
    v-model="showApply"
    :order-id="order.id"
    :region="region"
    @applied="refresh()"
  />
</template>

<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref } from 'vue';
import { isAxiosError } from 'axios';
import { ElAlert, ElButton, ElMessage, ElMessageBox } from 'element-plus';
import InvoiceApplyDialog from './InvoiceApplyDialog.vue';
import InvoiceStatus from './InvoiceStatus.vue';
import { t } from '@/i18n';
import type { IInvoice } from '@/models/invoice';
import type { IOrder } from '@/models/order';
import { invoiceOperator } from '@/operators/invoice';
import { orderOperator } from '@/operators/order';
import { invoiceRegionForOrder, isOpenInvoice } from '@/utils/invoice';

const props = defineProps<{ order: IOrder }>();
const invoice = ref<IInvoice>();
const automation = ref(props.order.invoice_automation);
const region = computed(() => invoiceRegionForOrder(props.order));
const loading = ref(true);
const loadFailed = ref(false);
const pollingPaused = ref(false);
const cancelling = ref(false);
const showApply = ref(false);
const canApply = computed(
  () => region.value && !automation.value?.automatic && (!invoice.value || invoice.value.status === 'Failed')
);
const canCancel = computed(() => !automation.value?.automatic && invoice.value && isOpenInvoice(invoice.value.status));
const automationLabel = computed(() => {
  if (!automation.value?.automatic || (invoice.value && !isOpenInvoice(invoice.value.status))) return;
  const state = automation.value.state;
  if (state === 'manual_review') return 'invoice.automation.state.manual_review';
  return state === 'retry_pending' ? 'invoice.automation.state.retry_pending' : 'invoice.automation.state.processing';
});

const POLL_INTERVAL_MS = 5000;
const MAX_POLLS = 18;
let timer: ReturnType<typeof setTimeout>;
let generation = 0;
let disposed = false;

async function findInvoice(orderId: string): Promise<IInvoice | undefined> {
  try {
    return (await invoiceOperator.forOrder(orderId)).data;
  } catch (error) {
    if (isAxiosError(error) && error.response?.status === 404) return;
    throw error;
  }
}

function refresh(refreshOrder = true) {
  clearTimeout(timer);
  const orderId = props.order.id;
  if (!orderId || disposed) return;
  const current = ++generation;
  loading.value = true;
  pollingPaused.value = false;
  const poll = async (attempt: number) => {
    try {
      const [result, orderResponse] = await Promise.all([
        findInvoice(orderId),
        automation.value?.automatic && (refreshOrder || attempt > 0) ? orderOperator.get(orderId) : undefined
      ]);
      if (current !== generation) return;
      if (orderResponse) automation.value = orderResponse.data.invoice_automation;
      invoice.value = result;
      loadFailed.value = false;
    } catch {
      if (current !== generation) return;
      loadFailed.value = true;
    }
    loading.value = false;
    const automatic = automationLabel.value && automation.value?.state !== 'manual_review';
    const chinaIssuing = invoice.value?.source === 'china_auto' && isOpenInvoice(invoice.value.status);
    if (!automatic && !chinaIssuing) return;
    if (attempt < MAX_POLLS) timer = setTimeout(() => void poll(attempt + 1), POLL_INTERVAL_MS);
    else pollingPaused.value = true;
  };
  void poll(0);
}

async function cancel() {
  const invoiceId = invoice.value?.id;
  if (!invoiceId || cancelling.value) return;
  try {
    await ElMessageBox.confirm(t('invoice.message.confirmCancel'), {
      customClass: 'studio-console-dialog',
      confirmButtonText: t('common.button.confirm'),
      cancelButtonText: t('common.button.cancel')
    });
  } catch {
    return;
  }
  if (disposed || invoice.value?.id !== invoiceId || !canCancel.value || cancelling.value) return;
  cancelling.value = true;
  try {
    await invoiceOperator.cancel(invoiceId);
    if (!disposed) ElMessage.success(t('invoice.message.cancelled'));
  } catch (error) {
    const data = isAxiosError(error) ? error.response?.data : undefined;
    const reason = Array.isArray(data?.status) ? data.status[0] : data?.detail || data?.status;
    if (!disposed) ElMessage.error(typeof reason === 'string' ? reason : t('invoice.message.cancelFailed'));
  } finally {
    cancelling.value = false;
    refresh();
  }
}

onMounted(() => refresh(false));
onBeforeUnmount(() => {
  disposed = true;
  generation++;
  clearTimeout(timer);
});
</script>

<style scoped>
.invoice-row {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  align-items: start;
  gap: 12px;
}
.invoice-label {
  line-height: 24px;
}
.invoice-actions {
  display: flex;
  min-height: 24px;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.invoice-actions :deep(.el-button + .el-button) {
  margin-inline-start: 0;
}
</style>
