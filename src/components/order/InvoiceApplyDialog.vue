<template>
  <el-dialog
    :model-value="modelValue"
    :title="$t('invoice.title.apply')"
    width="min(520px, calc(100% - 24px))"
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
    <el-form v-else-if="preview" label-position="top" :disabled="submitting">
      <el-form-item :label="$t('invoice.field.region')">
        {{ $t(`invoice.tab.${region}`) }}
      </el-form-item>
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
      <template v-if="region === 'china'">
        <el-form-item :label="$t('invoice.field.invoiceType')">
          <el-radio-group v-model="invoiceType">
            <el-radio-button value="general">{{ $t('invoice.type.general') }}</el-radio-button>
            <el-radio-button value="special" :disabled="!selectedProfile?.tax_number || taxNumberTooLong">
              {{ $t('invoice.type.special') }}
            </el-radio-button>
          </el-radio-group>
        </el-form-item>
        <el-form-item v-if="invoiceType === 'general'" :label="$t('invoice.field.itemType')">
          <el-select v-model="itemType">
            <el-option value="technical_service" :label="$t('invoice.item.technical_service')" />
            <el-option value="information_system_service" :label="$t('invoice.item.information_system_service')" />
          </el-select>
        </el-form-item>
        <el-form-item :label="$t('invoice.field.taxRate')">{{ $t('invoice.message.taxRateFixed') }}</el-form-item>
      </template>
      <el-form-item :label="$t('invoice.field.amount')">
        <strong dir="auto">
          {{ preview.estimated ? '≈ ' : '' }}{{ Number(preview.amount).toFixed(2) }} {{ preview.currency }}
        </strong>
      </el-form-item>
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
.profile-actions {
  width: 100%;
  color: var(--el-text-color-secondary);
}
.profile-actions p {
  margin: 4px 0;
  font-size: 13px;
  line-height: 1.5;
}
</style>
