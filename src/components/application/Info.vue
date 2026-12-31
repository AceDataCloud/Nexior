<template>
  <div class="item" :class="{ active: selected }" @click="$emit('select', application)">
    <label class="balance-title" @click.stop>
      <input type="radio" :name="groupName" :checked="selected" @change="$emit('select', application)" />
      <span>
        <span v-if="!application.service">{{ $t('application.title.globalBalance') }}</span>
        <span v-else>{{ $t('application.title.applicationBalance', { service: application.service?.title }) }}</span>
        <meta-tag v-if="application.role === 'grantee'" class="shared-badge" tone="warning" density="compact">
          {{ $t('application.badge.shared') }}
        </meta-tag>
      </span>
    </label>
    <div class="balance-row">
      <div class="min-w-0">
        <p class="value">
          {{ remainingAmountText }}
          <span class="unit">{{ $t(`service.unit.` + (application?.service?.unit || 'credit') + 's') }}</span>
        </p>
        <p class="expiry">
          <span v-if="application.type === 'Period'">
            {{ $t('application.field.expiredAt') }}: {{ $dayjs.format(application.expired_at) }}
          </span>
          <span v-else>
            {{ $t('application.message.neverExpire') }}
          </span>
        </p>
      </div>
      <div class="actions">
        <el-button v-if="showUsage" size="small" round @click.stop="$emit('usage', application)">
          <analytics-icon class="mr-1 text-[11px]" :size="'1em' as any" aria-hidden="true" focusable="false" />
          {{ $t('application.button.usage') }}
        </el-button>
        <el-button v-if="showPayment" type="primary" round size="small" @click.stop="$emit('buy', application)">
          <credits-icon class="mr-1 text-[11px]" :size="'1em' as any" aria-hidden="true" focusable="false" />
          {{ $t('application.button.buyMore') }}
        </el-button>
      </div>
    </div>
    <div v-if="showId" class="app-id-line">
      <span class="app-id-label">{{ $t('application.field.id') }}:</span>
      <span class="app-id-value">{{ application.id }}</span>
      <copy-to-clipboard v-if="application.id" :content="application.id" class="copy-small" />
    </div>
  </div>
</template>

<script lang="ts">
import { MetaTag } from '@acedatacloud/core/components';
import { IApplication, IServiceType } from '@/models';
import { defineComponent } from 'vue';
import { ElButton } from 'element-plus';
import { AnalyticsIcon, CreditsIcon } from '@acedatacloud/core/icons/components';
import CopyToClipboard from '@/components/common/CopyToClipboard.vue';
import { canPurchaseApplication, isIOS } from '@/utils';

export default defineComponent({
  name: 'ApplicationInfo',
  components: {
    MetaTag,
    AnalyticsIcon,
    CreditsIcon,
    ElButton,
    CopyToClipboard
  },
  props: {
    application: {
      type: Object as () => IApplication,
      required: true
    },
    groupName: {
      type: String,
      required: true
    },
    selected: {
      type: Boolean,
      default: false
    },
    showId: {
      type: Boolean,
      default: false
    }
  },
  emits: ['select', 'buy', 'usage'],
  computed: {
    showUsage(): boolean {
      return !this.application?.service || this.application.service.type === IServiceType.API;
    },
    showPayment(): boolean {
      return canPurchaseApplication(this.application, this.$store.getters.site, { ios: isIOS() });
    },
    remainingAmountText(): string {
      const amount = Number(this.application?.remaining_amount ?? 0);
      if (!Number.isFinite(amount) || amount < 0) {
        return '0.00';
      }
      return amount.toFixed(2);
    }
  }
});
</script>

<style lang="scss" scoped>
.item {
  cursor: pointer;
  padding: 16px 20px;
  background-color: var(--el-bg-color);
  border-radius: 16px;
  border: 1px solid var(--app-border-subtle);
  text-align: start;
  transition:
    background-color 0.2s ease,
    border-color 0.2s ease;

  &:hover {
    border-color: var(--el-color-primary-light-7);
  }

  &.active {
    border-color: var(--el-color-primary);
    background-color: var(--el-color-primary-light-9);
  }
}

.balance-title {
  display: flex;
  align-items: flex-start;
  line-height: 20px;
  gap: 8px;
  cursor: pointer;
  font-size: 14px;
  font-weight: 500;
  overflow-wrap: anywhere;

  input {
    margin-top: 2px;
    width: 16px;
    height: 16px;
    flex-shrink: 0;
    accent-color: var(--el-color-primary);
    cursor: pointer;
  }
}

.shared-badge {
  margin-inline-start: 8px;
}

.balance-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  margin-top: 10px;
}

.value {
  font-weight: 600;
  font-size: 30px;
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}

.unit {
  font-size: 16px;
  font-weight: 500;
}

.expiry {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.actions {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  margin-inline-start: auto;
  gap: 8px;

  .el-button {
    margin: 0;
  }
}

@media (max-width: 400px) {
  .value {
    font-size: 24px;
  }
}

@media (max-width: 340px) {
  .actions {
    flex-flow: row wrap;
  }
}

.app-id-line {
  margin-top: 10px;
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--el-text-color-regular);
  font-size: 12px;
  line-height: 18px;
}

.app-id-label {
  white-space: nowrap;
}

.app-id-value {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.copy-small {
  display: inline-flex;
  align-items: center;
  color: inherit;
  margin-inline-start: 0;
}
</style>
