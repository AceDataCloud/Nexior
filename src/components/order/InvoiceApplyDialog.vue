<template>
  <el-dialog
    :model-value="modelValue"
    :title="$t('invoice.title.apply')"
    class="invoice-apply-dialog studio-console-dialog"
    width="min(560px, calc(100% - 24px))"
    align-center
    append-to-body
    :show-close="!submitting"
    :close-on-press-escape="!submitting"
    :close-on-click-modal="!submitting"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <el-skeleton v-if="loading" :rows="4" animated />
    <div v-else-if="loadError" role="alert">
      <p>{{ loadError }}</p>
      <el-button @click="refresh++">{{ $t('common.button.refresh') }}</el-button>
    </div>
    <el-form v-else-if="preview" class="invoice-form" label-position="top" :disabled="submitting">
      <el-form-item :label="$t('invoice.field.billingProfile')">
        <el-select v-if="profiles.length" v-model="profileId" :placeholder="$t('invoice.field.billingProfile')">
          <el-option v-for="profile in profiles" :key="profile.id" :value="profile.id" :label="profileLabel(profile)" />
        </el-select>
        <div v-if="profileHint" class="profile-actions">
          <p>{{ $t(profileHint) }}</p>
          <el-button type="primary" link @click="manageProfile">
            {{ $t(selectedProfile ? 'invoice.button.editProfile' : 'invoice.message.goRegister') }}
          </el-button>
          <el-button link @click="refresh++">{{ $t('common.button.refresh') }}</el-button>
        </div>
      </el-form-item>
      <div v-if="region === 'china'" class="invoice-options">
        <el-form-item class="type-field" :label="$t('invoice.field.invoiceType')">
          <el-radio-group v-model="invoiceType">
            <el-radio-button value="general">{{ $t('invoice.type.general') }}</el-radio-button>
            <el-radio-button value="special" :disabled="!selectedProfile?.tax_number || taxNumberTooLong">
              {{ $t('invoice.type.special') }}
            </el-radio-button>
          </el-radio-group>
        </el-form-item>
        <el-form-item v-if="invoiceType === 'general'" class="item-field" :label="$t('invoice.field.itemType')">
          <el-select v-model="itemType">
            <el-option value="technical_service" :label="$t('invoice.item.technical_service')" />
            <el-option value="information_system_service" :label="$t('invoice.item.information_system_service')" />
          </el-select>
        </el-form-item>
      </div>
      <dl class="invoice-summary">
        <div>
          <dt>{{ $t('invoice.field.region') }}</dt>
          <dd>{{ $t(`invoice.tab.${region}`) }}</dd>
        </div>
        <div class="summary-amount">
          <dt>{{ $t('invoice.field.amount') }}</dt>
          <dd>
            <strong dir="ltr">
              {{ preview.estimated ? '≈ ' : '' }}{{ Number(preview.amount).toFixed(2) }} {{ preview.currency }}
            </strong>
            <small v-if="region === 'china'">{{ $t('invoice.message.taxRateFixed') }}</small>
          </dd>
        </div>
      </dl>
    </el-form>
    <template #footer>
      <el-button :disabled="submitting" @click="emit('update:modelValue', false)">
        {{ $t('common.button.cancel') }}
      </el-button>
      <el-button type="primary" :loading="submitting" :disabled="!canSubmit" @click="submit">
        {{ $t('invoice.button.submit') }}
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { isAxiosError } from 'axios';
import {
  ElButton,
  ElDialog,
  ElForm,
  ElFormItem,
  ElMessage,
  ElOption,
  ElRadioButton,
  ElRadioGroup,
  ElSelect,
  ElSkeleton
} from 'element-plus';
import { t } from '@/i18n';
import type {
  ChinaInvoiceType,
  IBillingProfileBrief,
  IInvoice,
  IInvoicePreview,
  InvoiceItemType,
  InvoiceRegion
} from '@/models/invoice';
import { invoiceOperator } from '@/operators/invoice';
import { extractApiErrorMessage } from '@/utils/apiError';
import { openAuthAccountPage } from '@/utils/authAccount';

const props = defineProps<{ modelValue: boolean; orderId: string; region: InvoiceRegion }>();
const emit = defineEmits<{ 'update:modelValue': [boolean]; applied: [IInvoice] }>();
const profiles = ref<IBillingProfileBrief[]>([]);
const profileId = ref('');
const preview = ref<IInvoicePreview>();
const invoiceType = ref<ChinaInvoiceType>('general');
const itemType = ref<InvoiceItemType>('technical_service');
const loading = ref(false);
const loadError = ref('');
const submitting = ref(false);
const refresh = ref(0);

const selectedProfile = computed(() => profiles.value.find((profile) => profile.id === profileId.value));
const taxNumberTooLong = computed(
  () => props.region === 'china' && (selectedProfile.value?.tax_number?.length || 0) > 20
);
const profileHint = computed(() => {
  if (!selectedProfile.value) return 'invoice.message.noProfile';
  if (taxNumberTooLong.value) return 'invoice.message.taxNumberTooLong';
  if (props.region === 'china' && !selectedProfile.value.tax_number) return 'invoice.message.specialNeedsTaxNumber';
  return '';
});
const canSubmit = computed(
  () => !!preview.value && !!selectedProfile.value && !taxNumberTooLong.value && !submitting.value
);

watch(selectedProfile, (profile) => {
  if (!profile?.tax_number || taxNumberTooLong.value) invoiceType.value = 'general';
});

watch(
  [() => props.modelValue, () => props.orderId, () => props.region, refresh],
  async ([open, orderId, region], _, onCleanup) => {
    if (!open || !orderId) return;
    let active = true;
    onCleanup(() => {
      active = false;
    });
    loading.value = true;
    loadError.value = '';
    profiles.value = [];
    profileId.value = '';
    preview.value = undefined;
    invoiceType.value = 'general';
    itemType.value = 'technical_service';
    try {
      const [titles, amount] = await Promise.all([
        invoiceOperator.getBillingProfiles(region),
        invoiceOperator.preview(region, [orderId])
      ]);
      if (!active) return;
      profiles.value = titles.data;
      profileId.value = (titles.data.find((profile) => profile.is_default) || titles.data[0])?.id || '';
      preview.value = amount.data;
    } catch (error) {
      if (active) loadError.value = errorMessage(error, 'invoice.message.loadFailed');
    } finally {
      if (active) loading.value = false;
    }
  },
  { immediate: true }
);

function errorMessage(error: unknown, fallback: string): string {
  const message = isAxiosError(error) && extractApiErrorMessage(error.response?.data);
  if (message === '$t(invoice.failure.reason.tax_number)') return t('invoice.message.taxNumberTooLong');
  return message || t(fallback);
}

function profileLabel(profile: IBillingProfileBrief): string {
  const extra = profile.tax_number || profile.country;
  return extra ? `${profile.title} (${extra})` : profile.title;
}

function manageProfile() {
  void openAuthAccountPage(`/user/billing?tab=${props.region}`);
}

async function submit() {
  if (!canSubmit.value) return;
  const { orderId, region } = props;
  submitting.value = true;
  try {
    const { data } = await invoiceOperator.apply({
      order_ids: [orderId],
      region,
      billing_profile_id: profileId.value,
      ...(region === 'china'
        ? {
            invoice_type: invoiceType.value,
            ...(invoiceType.value === 'general' ? { item_type: itemType.value } : {})
          }
        : {})
    });
    if (props.orderId !== orderId || !props.modelValue) return;
    emit('applied', data);
    emit('update:modelValue', false);
    ElMessage.success(t('invoice.message.applied'));
  } catch (error) {
    ElMessage.error(errorMessage(error, 'invoice.message.submitFailed'));
  } finally {
    submitting.value = false;
  }
}
</script>

<style scoped>
:global(.el-dialog.invoice-apply-dialog) {
  --el-dialog-padding-primary: clamp(16px, 4vw, 24px);
  display: flex;
  flex-direction: column;
  max-height: calc(100dvh - 32px);
}
:global(.invoice-apply-dialog .el-dialog__body) {
  overflow-y: auto;
}
:global(.invoice-apply-dialog .el-dialog__title) {
  font-weight: 600;
}
.invoice-form {
  display: grid;
  gap: 18px;
}
.invoice-form :deep(.el-form-item) {
  margin-bottom: 0;
  min-width: 0;
}
.invoice-form :deep(.el-form-item__label) {
  margin-bottom: 6px;
}
.invoice-options {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
}
.type-field {
  flex: 1 1 max-content;
}
.item-field {
  flex: 1 1 192px;
}
.invoice-summary {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr);
  align-items: flex-start;
  gap: 16px;
  overflow-wrap: anywhere;
  margin: 0;
  padding: 14px 16px;
  border-radius: var(--el-border-radius-base);
  background: var(--el-fill-color-light);
}
.invoice-summary dt,
.invoice-summary small {
  color: var(--el-text-color-regular);
  font-size: 12px;
}
.invoice-summary dd {
  margin: 3px 0 0;
  line-height: 1.4;
  color: var(--el-text-color-primary);
}
.summary-amount {
  text-align: end;
}
.summary-amount strong {
  font-size: 18px;
  font-variant-numeric: tabular-nums;
}
.summary-amount small {
  display: block;
  margin-top: 2px;
}
.type-field :deep(.el-radio-button) {
  --el-button-bg-color: var(--el-fill-color-dark);
}
.profile-actions {
  width: 100%;
  color: var(--el-text-color-secondary);
}
.profile-actions p {
  margin: 4px 0;
  font-size: 13px;
  line-height: 1.5;
}
@media (max-width: 540px) {
  .invoice-form,
  .invoice-options {
    display: grid;
    gap: 14px;
  }
  .type-field :deep(.el-radio-group) {
    display: inline-grid;
    align-items: stretch;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    max-width: 100%;
  }
  .type-field :deep(.el-radio-button__inner) {
    display: grid;
    align-items: center;
    height: 100%;
    padding-inline: 8px;
    white-space: normal;
  }
}
</style>
