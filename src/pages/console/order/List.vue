<template>
  <section class="orders-page">
    <header class="orders-heading">
      <h2>{{ $t('common.title.allOrders') }}</h2>
      <el-button size="small" round class="!m-0 !px-2" :loading="exporting" @click="onExport">
        <export-icon v-if="!exporting" class="me-1" :size="12" aria-hidden="true" focusable="false" />
        {{ $t('order.button.export') }}
      </el-button>
    </header>

    <el-row :gutter="15" class="card-gap card-section-gap">
      <el-col v-for="item in summaryItems" :key="item.label" :md="6" :sm="12" :xs="24">
        <el-card class="summary-card" shadow="never">
          <el-skeleton v-if="summaryLoading" />
          <template v-else>
            <div class="summary-icon">
              <component :is="item.icon" :size="16" aria-hidden="true" focusable="false" />
            </div>
            <dl>
              <dt>{{ $t(item.label) }}</dt>
              <dd>{{ item.value }}</dd>
            </dl>
          </template>
        </el-card>
      </el-col>
    </el-row>

    <div class="order-surface">
      <div class="order-filters">
        <el-select
          v-model="filterState"
          clearable
          :aria-label="$t('order.field.state')"
          :placeholder="$t('order.field.state')"
          @change="onFilterChange"
        >
          <el-option v-for="s in stateOptions" :key="s.value" :label="s.label" :value="s.value" />
        </el-select>
        <el-select
          v-model="filterPayWay"
          clearable
          :aria-label="$t('order.field.payWay')"
          :placeholder="$t('order.field.payWay')"
          @change="onFilterChange"
        >
          <el-option v-for="p in payWayOptions" :key="p.value" :label="p.label" :value="p.value" />
        </el-select>
        <el-date-picker
          v-model="createdAtRange"
          type="datetimerange"
          :shortcuts="shortcuts"
          :range-separator="$t('usage.placeholder.to')"
          :start-placeholder="$t('usage.placeholder.startDate')"
          :end-placeholder="$t('usage.placeholder.endDate')"
          @change="onFilterChange"
        />
      </div>
      <div v-loading="loading" :aria-busy="loading">
        <table v-if="orders.length" class="order-table" :aria-label="$t('common.title.allOrders')">
          <thead>
            <tr>
              <th scope="col" class="order-info">{{ $t('common.entity.order') }}</th>
              <th scope="col" class="order-amount">{{ $t('order.field.price') }}</th>
              <th scope="col" class="order-state">{{ $t('order.field.state') }}</th>
              <th scope="col" class="order-method">{{ $t('order.field.payWay') }}</th>
              <th scope="col" class="order-date">{{ $t('order.field.createdAt') }}</th>
              <th scope="col" class="order-invoice">{{ $t('invoice.title.invoice') }}</th>
              <th scope="col" class="order-action">{{ $t('order.field.actions') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="order in orders" :key="order.id">
              <td class="order-info">
                <div v-if="order.description" class="order-description">{{ order.description }}</div>
                <div v-if="order.id" class="order-id">
                  <span :title="order.id">{{ order.id }}</span>
                  <copy-to-clipboard :content="order.id" />
                </div>
              </td>
              <td class="order-amount">{{ getPriceString({ value: order.price }) }}</td>
              <td class="order-state">
                <status-badge :tone="stateTagType(order.state || '')" density="compact">
                  {{ stateLabel(order.state || '') }}
                </status-badge>
              </td>
              <td class="order-method">{{ payWayLabel(order.pay_way) }}</td>
              <td class="order-date">
                <time :datetime="order.created_at">
                  <span>{{ $dayjs.format(order.created_at, 'YYYY-MM-DD') }}</span>
                  <span>{{ $dayjs.format(order.created_at, 'HH:mm:ss') }}</span>
                </time>
              </td>
              <td class="order-invoice">
                <invoice-status v-if="order.invoice" :invoice="order.invoice" />
                <el-button
                  v-else-if="invoiceRegionForOrder(order)"
                  type="primary"
                  size="small"
                  round
                  class="!m-0 !px-3 sm:!px-2"
                  @click="openInvoiceDialog(order)"
                >
                  <receipt-icon class="me-1" :size="12" aria-hidden="true" focusable="false" />
                  {{ $t('invoice.button.apply') }}
                </el-button>
                <span v-else class="not-applicable">—</span>
              </td>
              <td class="order-action">
                <el-button
                  v-if="order.id"
                  :type="isPendingAction(order.state || '') ? 'primary' : undefined"
                  size="small"
                  round
                  class="!m-0 !px-3 sm:!px-2"
                  @click="goToDetail(order.id)"
                >
                  <component
                    :is="isPendingAction(order.state || '') ? 'CreditsIcon' : 'ViewIcon'"
                    class="me-1"
                    :size="12"
                    aria-hidden="true"
                    focusable="false"
                  />
                  {{ $t(isPendingAction(order.state || '') ? 'order.button.continuePay' : 'order.button.checkDetail') }}
                </el-button>
              </td>
            </tr>
          </tbody>
        </table>
        <el-skeleton v-else-if="loading" :rows="3" animated class="orders-loading" />
        <el-empty v-else :description="$t('common.message.noData')" />
      </div>

      <div v-if="total" class="orders-pagination">
        <pagination :current-page="page" :page-size="limit" :total="total" @change="onPageChange" />
      </div>
    </div>

    <invoice-apply-dialog
      v-if="invoiceOrder"
      v-model="invoiceDialogVisible"
      :order-id="invoiceOrder.id"
      :region="invoiceOrder.region"
      @applied="onInvoiceApplied"
    />
  </section>
</template>

<script lang="ts">
import { StatusBadge } from '@acedatacloud/core/components';
import {
  CreditsIcon,
  ExportIcon,
  MoneyIcon,
  ReceiptIcon,
  SuccessIcon,
  TimeIcon,
  ViewIcon
} from '@acedatacloud/core/icons/components';
import { defineComponent } from 'vue';
import { orderOperator, IOrderSummary } from '@/operators/order';
import { Pagination } from '@acedatacloud/core/components';
import CopyToClipboard from '@/components/common/CopyToClipboard.vue';
import { ElCard, ElCol, ElRow, ElButton, ElSelect, ElOption, ElDatePicker, ElSkeleton, ElEmpty } from 'element-plus';
import { IOrder, IOrderListResponse, OrderState } from '@/models';
import InvoiceApplyDialog from '@/components/order/InvoiceApplyDialog.vue';
import InvoiceStatus from '@/components/order/InvoiceStatus.vue';
import type { IInvoice, InvoiceRegion } from '@/models/invoice';
import { invoiceRegionForOrder } from '@/utils/invoice';
import { getPriceString } from '@/utils';

interface IData {
  orders: IOrder[];
  invoiceDialogVisible: boolean;
  invoiceOrder?: { id: string; region: InvoiceRegion };
  loading: boolean;
  total: number | undefined;
  limit: number;
  OrderState: typeof OrderState;
  filterState: string;
  filterPayWay: string;
  createdAtRange: [Date, Date] | undefined;
  summary: IOrderSummary;
  summaryLoading: boolean;
  exporting: boolean;
  shortcuts: { text: string; value: () => [Date, Date] }[];
}

const DEFAULT_SUMMARY: IOrderSummary = { total_count: 0, total_spent: 0, state_counts: {} };

export default defineComponent({
  name: 'ConsoleOrderList',
  components: {
    StatusBadge,
    InvoiceStatus,
    InvoiceApplyDialog,
    CreditsIcon,
    ExportIcon,
    ViewIcon,
    ElRow,
    ElCol,
    ElCard,
    MoneyIcon,
    ReceiptIcon,
    SuccessIcon,
    TimeIcon,
    Pagination,
    CopyToClipboard,
    ElButton,
    ElSelect,
    ElOption,
    ElDatePicker,
    ElEmpty,
    ElSkeleton
  },
  data(): IData {
    return {
      OrderState: OrderState,
      orders: [],
      invoiceDialogVisible: false,
      invoiceOrder: undefined,
      loading: false,
      total: undefined,
      limit: 10,
      filterState: this.$route.query.state?.toString() || '',
      filterPayWay: this.$route.query.pay_way?.toString() || '',
      createdAtRange: (() => {
        const fromStr = this.$route.query.created_at_from?.toString();
        const toStr = this.$route.query.created_at_to?.toString();
        if (fromStr && toStr) {
          return [new Date(fromStr), new Date(toStr)] as [Date, Date];
        }
        return undefined;
      })(),
      summary: { ...DEFAULT_SUMMARY },
      summaryLoading: false,
      exporting: false,
      shortcuts: [
        {
          text: this.$t('usage.shortcuts.today'),
          value: () => {
            const end = new Date();
            const start = new Date();
            start.setHours(0, 0, 0, 0);
            return [start, end];
          }
        },
        {
          text: this.$t('usage.shortcuts.last7Days'),
          value: () => {
            const end = new Date();
            const start = new Date();
            start.setDate(start.getDate() - 7);
            return [start, end];
          }
        },
        {
          text: this.$t('usage.shortcuts.last1Month'),
          value: () => {
            const end = new Date();
            const start = new Date();
            start.setMonth(start.getMonth() - 1);
            return [start, end];
          }
        }
      ]
    };
  },
  computed: {
    summaryItems() {
      return [
        { label: 'order.title.totalOrders', icon: 'ReceiptIcon', value: this.summary.total_count },
        {
          label: 'order.title.totalSpent',
          icon: 'MoneyIcon',
          value: getPriceString({ value: this.summary.total_spent })
        },
        { label: 'order.title.finishedOrders', icon: 'SuccessIcon', value: this.summary.state_counts?.Finished || 0 },
        { label: 'order.title.pendingOrders', icon: 'TimeIcon', value: this.summary.state_counts?.Pending || 0 }
      ];
    },
    page() {
      return parseInt(this.$route.query.page?.toString() || '1');
    },
    stateOptions() {
      return [
        { value: OrderState.PENDING, label: this.$t('order.state.pending') },
        { value: OrderState.FINISHED, label: this.$t('order.state.finished') },
        { value: OrderState.PAID, label: this.$t('order.state.paid') },
        { value: OrderState.EXPIRED, label: this.$t('order.state.expired') },
        { value: OrderState.FAILED, label: this.$t('order.state.failed') },
        { value: OrderState.REFUNDED, label: this.$t('order.state.refunded') }
      ];
    },
    payWayOptions() {
      return [
        { value: 'WechatPay', label: this.$t('order.title.wechatPay') },
        { value: 'Stripe', label: this.$t('order.title.stripe') },
        { value: 'Card', label: this.$t('order.title.card') },
        { value: 'Airwallex', label: this.$t('order.title.card') },
        { value: 'AliPay', label: this.$t('order.title.aliPay') },
        { value: 'X402', label: this.$t('order.title.x402') },
        { value: 'PayPal', label: this.$t('order.title.paypal') }
      ];
    },
    filterQuery(): Record<string, any> {
      const q: Record<string, any> = {
        user_id: this.$store.getters.user?.id
      };
      if (this.filterState) q.state = this.filterState;
      if (this.filterPayWay) q.pay_way = this.filterPayWay;
      if (this.createdAtRange?.[0]) q.created_at_from = this.createdAtRange[0];
      if (this.createdAtRange?.[1]) q.created_at_to = this.createdAtRange[1];
      return q;
    }
  },
  watch: {
    page: {
      handler() {
        this.onFetchData();
      }
    }
  },
  mounted() {
    this.onFetchData();
    this.onFetchSummary();
  },
  methods: {
    payWayLabel(payWay?: string): string {
      return this.payWayOptions.find((option) => option.value === payWay)?.label || payWay || '—';
    },
    getPriceString,
    stateTagType(state: string) {
      if (state === OrderState.FINISHED || state === OrderState.PAID) return 'success';
      if (state === OrderState.FAILED) return 'danger';
      if (state === OrderState.EXPIRED || state === OrderState.REFUNDED) return 'warning';
      return 'info';
    },
    stateLabel(state: string) {
      const map: Record<string, string> = {
        [OrderState.PENDING]: this.$t('order.state.pending'),
        [OrderState.PAID]: this.$t('order.state.paid'),
        [OrderState.FINISHED]: this.$t('order.state.finished'),
        [OrderState.EXPIRED]: this.$t('order.state.expired'),
        [OrderState.FAILED]: this.$t('order.state.failed'),
        [OrderState.REFUNDED]: this.$t('order.state.refunded')
      };
      return map[state] || state;
    },
    isPendingAction(state: string) {
      return (
        state !== OrderState.PAID &&
        state !== OrderState.FINISHED &&
        state !== OrderState.EXPIRED &&
        state !== OrderState.FAILED &&
        state !== OrderState.REFUNDED
      );
    },
    invoiceRegionForOrder,
    openInvoiceDialog(order: IOrder) {
      const region = invoiceRegionForOrder(order);
      if (!region || !order.id || order.invoice) return;
      this.invoiceOrder = { id: order.id, region };
      this.invoiceDialogVisible = true;
    },
    onInvoiceApplied(invoice: IInvoice) {
      const order = this.orders.find((row) => row.id === this.invoiceOrder?.id);
      if (order) order.invoice = invoice;
      this.onFetchData();
    },
    goToDetail(id: string) {
      this.$router.push({ name: 'console-order-detail', params: { id } });
    },
    async onFilterChange() {
      await this.$router.push({
        name: this.$route.name?.toString(),
        query: {
          page: 1,
          ...(this.filterState ? { state: this.filterState } : {}),
          ...(this.filterPayWay ? { pay_way: this.filterPayWay } : {}),
          ...(this.createdAtRange?.[0] ? { created_at_from: this.createdAtRange[0].toISOString() } : {}),
          ...(this.createdAtRange?.[1] ? { created_at_to: this.createdAtRange[1].toISOString() } : {})
        }
      });
      this.onFetchData();
      this.onFetchSummary();
    },
    onPageChange(page: number) {
      this.$router.push({
        name: this.$route.name?.toString(),
        query: {
          ...this.$route.query,
          page
        }
      });
    },
    onFetchData() {
      this.loading = true;
      orderOperator
        .getAll({
          ordering: '-created_at',
          limit: this.limit,
          offset: (this.page - 1) * this.limit,
          ...this.filterQuery
        })
        .then(({ data }: { data: IOrderListResponse }) => {
          this.orders = data.items;
          this.total = data.count;
        })
        .catch(() => {})
        .finally(() => {
          this.loading = false;
        });
    },
    onFetchSummary() {
      this.summaryLoading = true;
      orderOperator
        .getSummary(this.filterQuery)
        .then(({ data }: { data: IOrderSummary }) => {
          this.summary = data;
        })
        .catch(() => {
          this.summary = { ...DEFAULT_SUMMARY };
        })
        .finally(() => {
          this.summaryLoading = false;
        });
    },
    onExport() {
      this.exporting = true;
      orderOperator
        .exportCsv(this.filterQuery)
        .then(({ data }: { data: Blob }) => {
          const url = window.URL.createObjectURL(data);
          const a = document.createElement('a');
          a.href = url;
          a.download = 'orders.csv';
          a.click();
          window.URL.revokeObjectURL(url);
        })
        .catch(() => {})
        .finally(() => {
          this.exporting = false;
        });
    }
  }
});
</script>

<style scoped lang="scss">
.orders-page {
  container-type: inline-size;
  min-width: 0;
  width: 100%;
  color: var(--el-text-color-primary);
}
.orders-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 18px;
  h2 {
    margin: 0;
    font-size: 22px;
    font-weight: 600;
  }
}
.order-surface {
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 14px;
}
.summary-card {
  dt {
    font-size: 13px;
    color: var(--el-text-color-regular);
  }
  dd {
    font-size: 24px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    color: var(--el-text-color-primary);
    overflow-wrap: anywhere;
  }
}
.summary-icon {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  margin-bottom: 8px;
  border-radius: 50%;
  color: var(--el-color-primary);
  background: var(--el-bg-color-page);
}
.order-surface {
  overflow: hidden;
}
.order-filters {
  display: grid;
  grid-template-columns: minmax(120px, 160px) minmax(140px, 190px) minmax(220px, 310px);
  align-items: center;
  gap: 10px;
  padding: 15px 16px;
  :deep(.el-date-editor) {
    width: 100%;
    min-width: 0;
  }
}
.order-table {
  width: 100%;
  border-collapse: collapse;
  table-layout: fixed;
  font-size: 13px;
  th,
  td {
    padding: 11px 8px;
    text-align: start;
    vertical-align: middle;
  }
  th:first-child,
  td:first-child {
    padding-inline-start: 16px;
  }
  th:last-child,
  td:last-child {
    padding-inline-end: 16px;
  }
  th {
    font-size: 12px;
    font-weight: 500;
    color: var(--el-text-color-regular);
    background: var(--el-fill-color-lighter);
    border-block: 1px solid var(--el-border-color-lighter);
  }
  tr + tr td {
    border-top: 1px solid var(--el-border-color-lighter);
  }
  td {
    overflow-wrap: anywhere;
  }
  :deep(.el-button) {
    max-width: 100%;
    height: auto;
    min-height: var(--el-component-size-small);
    white-space: normal;
  }
  .order-amount {
    width: 11%;
    text-align: end;
  }
  .order-state {
    width: 10%;
    text-align: center;
  }
  .order-method {
    width: 11%;
  }
  .order-date {
    width: 13%;
  }
  .order-invoice {
    width: 148px;
  }
  .order-action {
    width: 168px;
    text-align: end;
  }
}
td.order-amount {
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.order-description {
  font-weight: 500;
  line-height: 1.45;
}
.order-id {
  margin-top: 3px;
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  font-size: 12px;
  color: var(--el-text-color-regular);
  > span:first-child {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  :deep(.copy-control) {
    flex-shrink: 0;
  }
}
td.order-date {
  color: var(--el-text-color-regular);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  span {
    display: block;
  }
}
.not-applicable {
  color: var(--el-text-color-placeholder);
}
.orders-pagination {
  display: flex;
  justify-content: flex-end;
  padding: 12px 16px;
  border-top: 1px solid var(--el-border-color-lighter);
}
.orders-loading {
  padding: 24px;
}

@container (max-width: 820px) {
  .order-table {
    display: block;
    thead {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
    tbody {
      display: block;
    }
    tbody tr {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      grid-template-areas: 'info amount' 'info state' 'date method' 'action invoice';
      align-items: center;
      gap: 4px 14px;
      padding: 14px 16px;
      border-top: 1px solid var(--el-border-color-lighter);
    }
    tbody tr > td[class] {
      display: block;
      width: auto;
      min-width: 0;
      padding: 0;
      border: 0;
    }
    .order-info {
      grid-area: info;
      min-width: 0;
      align-self: start;
    }
    .order-amount {
      grid-area: amount;
      text-align: end;
    }
    .order-state {
      grid-area: state;
      text-align: end;
    }
    .order-date {
      grid-area: date;
    }
    .order-method {
      grid-area: method;
      text-align: end;
      font-size: 12px;
      color: var(--el-text-color-regular);
    }
    .order-action {
      grid-area: action;
      text-align: start;
    }
    .order-invoice {
      grid-area: invoice;
      text-align: end;
    }
    .order-action,
    .order-invoice {
      margin-top: 6px;
    }
  }
  td.order-date time {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }
  .not-applicable {
    display: none;
  }
}
@container (max-width: 620px) {
  .orders-heading {
    margin-bottom: 12px;
    h2 {
      font-size: 20px;
    }
  }
  .order-filters {
    padding: 12px 14px;
    grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr);
    :deep(.el-date-editor) {
      grid-column: 1 / -1;
    }
  }
  .orders-pagination {
    justify-content: center;
  }
}
</style>
