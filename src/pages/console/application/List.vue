<template>
  <el-row class="application-list">
    <el-col :span="24">
      <el-row>
        <el-col :span="24">
          <h2 class="title">{{ $t('common.title.allApplications') }}</h2>
        </el-col>
      </el-row>
      <el-row :gutter="15" class="card-gap card-section-gap">
        <el-col :md="12" :xs="24">
          <el-card shadow="never" class="relative min-h-[180px]" :body-style="{ padding: '18px 20px' }">
            <el-skeleton v-if="loading" />
            <div v-else class="summary-card">
              <div class="icon-wrapper">
                <applications-icon :size="'1em' as any" aria-hidden="true" focusable="false" />
              </div>
              <p class="label">
                {{ $t('application.title.count') }}
              </p>
              <p class="value">{{ individualApplicationsTotal }}</p>
              <p class="description">
                {{ $t('application.message.countDescription') }}
              </p>
            </div>
          </el-card>
        </el-col>
        <el-col v-if="showGlobalPayment && globalApplications?.length > 0" :md="12" :xs="24">
          <el-card shadow="never" class="relative min-h-[180px]" :body-style="{ padding: '18px 20px' }">
            <el-skeleton v-if="loading" />
            <div v-else class="flex flex-row justify-between items-center gap-3">
              <div class="summary-card min-w-0 flex-1">
                <div class="flex justify-start items-center gap-2 mb-2 w-full">
                  <div class="icon-wrapper !mb-0">
                    <wallet-icon :size="'1em' as any" aria-hidden="true" focusable="false" />
                  </div>
                  <span class="text-[var(--el-text-color-regular)] text-[14px] truncate">
                    {{ $t('application.field.id') }}: {{ globalApplications?.[0]?.id }}
                    <copy-to-clipboard
                      v-if="globalApplications?.[0]?.id"
                      :content="globalApplications?.[0]?.id"
                      class="inline-block"
                    />
                  </span>
                </div>
                <p class="label">{{ $t('application.title.globalBalance') }}</p>
                <p class="value">
                  {{ globalApplications?.[0]?.remaining_amount?.toFixed(6) || '0.000000' }}
                  {{ $t('service.unit.credits') }}
                </p>
                <p class="description">
                  {{ $t('application.message.globalBalanceDescription') }}
                </p>
              </div>
              <div class="flex flex-col items-end gap-2 shrink-0">
                <el-button class="!m-0 !px-2" size="small" round @click="onGoUsage(globalApplications?.[0])">
                  <analytics-icon class="mr-1 text-[12px]" :size="'1em' as any" aria-hidden="true" focusable="false" />
                  {{ $t('application.button.usage') }}
                </el-button>
                <el-button
                  v-if="showGlobalPayment"
                  class="!m-0 !px-2"
                  type="primary"
                  round
                  size="small"
                  @click="onBuyMore(globalApplications?.[0])"
                >
                  <credits-icon class="mr-1 text-[12px]" :size="'1em' as any" aria-hidden="true" focusable="false" />
                  {{ $t('application.button.buyMore') }}
                </el-button>
              </div>
            </div>
          </el-card>
        </el-col>
      </el-row>
      <el-row>
        <el-col :span="24">
          <el-card shadow="never" class="applications-table-card hidden sm:block">
            <el-table
              v-loading="loading"
              :data="individualApplications"
              stripe
              class="applications-table !min-h-[calc(100vh-420px)]"
              table-layout="fixed"
              :empty-text="$t('common.message.noData')"
            >
              <el-table-column prop="id" :label="$t('application.field.id')" width="200px" class-name="text-center">
                <template #default="scope">
                  <span>{{ scope.row.id }}</span>
                  <span class="copy">
                    <copy-to-clipboard :content="scope?.row?.id" class="inline-block" />
                  </span>
                </template>
              </el-table-column>
              <el-table-column
                :label="$t('application.field.type')"
                width="90px"
                class-name="hidden sm:table-cell"
                label-class-name="hidden sm:table-cell"
              >
                <template #default="scope">
                  <meta-tag v-if="scope.row?.type === 'Period'" tone="success" density="compact">
                    {{ $t('application.type.period') }}
                  </meta-tag>
                  <meta-tag v-else-if="scope.row?.type === 'Usage'" density="compact">
                    {{ $t('application.type.usage') }}
                  </meta-tag>
                </template>
              </el-table-column>
              <el-table-column :label="$t('application.field.name')" width="180px">
                <template #default="scope">
                  <span>{{ scope.row?.service?.title }}</span>
                  <meta-tag v-if="scope.row?.role === 'grantee'" tone="info" class="ml-2" density="compact">
                    {{ $t('application.badge.shared') }}
                  </meta-tag>
                </template>
              </el-table-column>
              <el-table-column
                prop="remaining_amount"
                :label="$t('application.field.remainingAmount')"
                width="150px"
                class-name="text-center"
              >
                <template #default="scope">
                  <span>{{ getRemainingAmount(scope.row) }}</span>
                </template>
              </el-table-column>
              <el-table-column
                prop="used_amount"
                :label="$t('application.field.usedAmount')"
                width="150px"
                class-name="hidden sm:table-cell text-center"
                label-class-name="hidden sm:table-cell"
              >
                <template #default="scope">
                  <span>{{ getUsedAmount(scope.row) }}</span>
                </template>
              </el-table-column>
              <el-table-column
                prop="allow_consume_global"
                :label="$t('application.field.allowConsumeGlobal')"
                width="120px"
                class-name="hidden sm:table-cell text-center"
                label-class-name="hidden sm:table-cell"
              >
                <template #default="scope">
                  <el-switch
                    v-if="scope.row.service?.type === serviceType.API && scope.row.type === applicationType.USAGE"
                    v-model="scope.row.allow_consume_global"
                    :active-value="true"
                    :inactive-value="false"
                    @change="updateAllowConsumeGlobal(scope.row, $event)"
                  />
                </template>
              </el-table-column>
              <el-table-column
                :label="$t('application.field.expiredAt')"
                width="180px"
                class-name="hidden sm:table-cell"
                label-class-name="hidden sm:table-cell"
              >
                <template #default="scope">
                  <span v-if="scope.row.expired_at" class="expired-at">{{ $dayjs.format(scope.row.expired_at) }}</span>
                </template>
              </el-table-column>
              <el-table-column fixed="right" width="200px">
                <template #default="scope">
                  <div class="flex flex-wrap items-center justify-end gap-1">
                    <el-button
                      v-if="scope.row?.service?.type === serviceType.API"
                      class="!m-0 !px-2"
                      size="small"
                      round
                      @click="onGoUsage(scope?.row)"
                    >
                      <analytics-icon
                        class="mr-1 text-[12px]"
                        :size="'1em' as any"
                        aria-hidden="true"
                        focusable="false"
                      />
                      {{ $t('application.button.usage') }}
                    </el-button>
                    <el-button
                      v-if="rowCanPay(scope?.row)"
                      class="!m-0 !px-2"
                      type="primary"
                      round
                      size="small"
                      @click="onBuyMore(scope?.row)"
                    >
                      <credits-icon
                        class="mr-1 text-[12px]"
                        :size="'1em' as any"
                        aria-hidden="true"
                        focusable="false"
                      />
                      {{ $t('application.button.buyMore') }}
                    </el-button>
                  </div>
                </template>
              </el-table-column>
            </el-table>
          </el-card>
          <div class="application-cards grid card-gap sm:hidden">
            <el-skeleton v-if="loading" :rows="4" animated />
            <template v-else>
              <el-empty v-if="!individualApplications?.length" :description="$t('common.message.noData')" />
              <el-card
                v-for="app in individualApplications"
                v-else
                :key="app.id"
                shadow="never"
                class="application-card"
                :body-style="{ padding: '14px 16px' }"
              >
                <div class="flex items-center gap-2 flex-wrap">
                  <span class="application-card__name">{{ app?.service?.title }}</span>
                  <meta-tag v-if="app?.type === 'Period'" tone="success" density="compact">
                    {{ $t('application.type.period') }}
                  </meta-tag>
                  <meta-tag v-else-if="app?.type === 'Usage'" density="compact">
                    {{ $t('application.type.usage') }}
                  </meta-tag>
                  <meta-tag v-if="app?.role === 'grantee'" tone="info" density="compact">
                    {{ $t('application.badge.shared') }}
                  </meta-tag>
                </div>
                <div class="application-card__id">
                  <span class="truncate">{{ $t('application.field.id') }}: {{ app.id }}</span>
                  <copy-to-clipboard :content="app.id" class="inline-block shrink-0" />
                </div>
                <div v-if="hasBalance(app)" class="application-card__row">
                  <span class="label">{{ $t('application.field.remainingAmount') }}</span>
                  <span class="value">{{ getRemainingAmount(app) }}</span>
                </div>
                <div v-if="app?.expired_at" class="application-card__row">
                  <span class="label">{{ $t('application.field.expiredAt') }}</span>
                  <span class="value">{{ $dayjs.format(app.expired_at) }}</span>
                </div>
                <div
                  v-if="app.service?.type === serviceType.API && app.type === applicationType.USAGE"
                  class="application-card__row"
                >
                  <span class="label">{{ $t('application.field.allowConsumeGlobal') }}</span>
                  <el-switch
                    v-model="app.allow_consume_global"
                    :active-value="true"
                    :inactive-value="false"
                    @change="updateAllowConsumeGlobal(app, $event)"
                  />
                </div>
                <div class="flex items-center justify-end gap-2 mt-3">
                  <el-button
                    v-if="app?.service?.type === serviceType.API"
                    class="!m-0 !px-3"
                    size="small"
                    round
                    @click="onGoUsage(app)"
                  >
                    <analytics-icon
                      class="mr-1 text-[12px]"
                      :size="'1em' as any"
                      aria-hidden="true"
                      focusable="false"
                    />
                    {{ $t('application.button.usage') }}
                  </el-button>
                  <el-button
                    v-if="rowCanPay(app)"
                    class="!m-0 !px-3"
                    type="primary"
                    round
                    size="small"
                    @click="onBuyMore(app)"
                  >
                    <credits-icon class="mr-1 text-[12px]" :size="'1em' as any" aria-hidden="true" focusable="false" />
                    {{ $t('application.button.buyMore') }}
                  </el-button>
                </div>
              </el-card>
            </template>
          </div>
        </el-col>
      </el-row>
      <el-row>
        <el-col :span="24">
          <div class="pagination">
            <pagination
              :current-page="page"
              :page-size="limit"
              :total="individualApplicationsTotal"
              @change="onPageChange"
            >
            </pagination>
          </div>
        </el-col>
      </el-row>
    </el-col>
  </el-row>
</template>

<script lang="ts">
import { retiredApplication } from '@/utils/serviceRetirement';
import { MetaTag } from '@acedatacloud/core/components';
import { AnalyticsIcon, ApplicationsIcon, CreditsIcon, WalletIcon } from '@acedatacloud/core/icons/components';
import { defineComponent } from 'vue';
import { applicationOperator } from '@/operators';
import { Pagination } from '@acedatacloud/core/components';
import CopyToClipboard from '@/components/common/CopyToClipboard.vue';
import {
  ElTable,
  ElRow,
  ElCol,
  ElTableColumn,
  ElCard,
  ElButton,
  ElSkeleton,
  ElSwitch,
  ElEmpty,
  ElMessage
} from 'element-plus';
import { ROUTE_CONSOLE_USAGE_LIST } from '@/router/constants';
import { getApplicationPurchaseRoute, isIOS, isRechargeDisabled } from '@/utils';
import {
  IApplication,
  IApplicationListResponse,
  IApplicationScope,
  IApplicationType,
  ICredentialType,
  IPackageType,
  IService,
  IServiceType
} from '@/models';

interface IData {
  individualApplications: IApplication[];
  globalApplications: IApplication[];
  loading: boolean;
  individualApplicationsTotal: number | undefined;
  globalApplicationsTotal: number | undefined;
  limit: number;
  buying: boolean;
  applicationType: typeof IApplicationType;
  form: {
    amount: number | undefined;
  };
  active: {
    service: IService | undefined;
    application: IApplication | undefined;
  };
  credentialType: typeof ICredentialType;
  serviceType: typeof IServiceType;
}

export default defineComponent({
  name: 'ConsoleApplicationList',
  components: {
    MetaTag,
    AnalyticsIcon,
    ApplicationsIcon,
    CreditsIcon,
    WalletIcon,
    Pagination,
    CopyToClipboard,
    ElTable,
    ElRow,
    ElButton,
    ElCol,
    ElSkeleton,
    ElSwitch,
    ElEmpty,
    ElTableColumn,
    ElCard
  },
  data(): IData {
    return {
      credentialType: ICredentialType,
      serviceType: IServiceType,
      applicationType: IApplicationType,
      individualApplications: [],
      globalApplications: [],
      individualApplicationsTotal: undefined,
      globalApplicationsTotal: undefined,
      loading: false,
      buying: false,
      limit: 10,
      form: {
        amount: 1
      },
      active: {
        service: undefined,
        application: undefined
      }
    };
  },
  computed: {
    redirect() {
      return this.$route.query?.redirect;
    },
    page() {
      return parseInt(this.$route.query.page?.toString() || '1');
    },
    // The global 积分 wallet IS buyable on iOS via Apple IAP (it always has
    // the mapped consumable packages), so its top-up entry is shown on every
    // surface. The card itself is still gated on having a global application.
    showGlobalPayment(): boolean {
      if (isRechargeDisabled(this.$store.getters.site)) {
        return false;
      }
      return true;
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
    this.onInitializeGlobalApplication();
    this.onFetchData();
  },
  methods: {
    // A per-service app row shows "Buy More" on every surface, but on iOS
    // only when it has an Apple-buyable package (apple_product_id mapped).
    rowCanPay(application: IApplication): boolean {
      if (
        retiredApplication(application) ||
        application.role === 'grantee' ||
        isRechargeDisabled(this.$store.getters.site)
      ) {
        return false;
      }
      if (!isIOS()) {
        return true;
      }
      if (application.type === IApplicationType.PERIOD) {
        return false;
      }
      return ((application as any)?.packages || []).some(
        (p: any) => p.type === IPackageType.USAGE && p?.metadata?.apple_product_id
      );
    },
    updateAllowConsumeGlobal(application: IApplication, value: any) {
      if (!application || !application.id) {
        return;
      }
      applicationOperator
        .updateAllConsumeGlobal(application.id, { ...application, allow_consume_global: !!value })
        .then(() => {
          ElMessage.success(this.$t('application.message.updateSuccessfully').toString());
        })
        .catch(() => {
          ElMessage.error(this.$t('application.message.updateFailed').toString());
        });
    },
    onGoUsage(application: IApplication) {
      this.$router.push({
        name: ROUTE_CONSOLE_USAGE_LIST,
        query: {
          application_id: application.id
        }
      });
    },
    onBuyMore(application: IApplication | undefined) {
      const target = getApplicationPurchaseRoute(application);
      if (target) this.$router.push(target);
    },
    onPageChange(page: number) {
      this.$router.push({
        name: this.$route.name?.toString(),
        query: {
          ...this.$route.query,
          page: page
        }
      });
    },
    onFetchApplications(scope: IApplicationScope = IApplicationScope.INDIVIDUAL) {
      return new Promise((resolve, reject) => {
        applicationOperator
          .getAll({
            limit: this.limit,
            ...(scope === IApplicationScope.INDIVIDUAL
              ? {
                  offset: (this.page - 1) * this.limit
                }
              : {}),
            user_id: this.$store.getters.user.id,
            ordering: '-created_at',
            type:
              scope === IApplicationScope.INDIVIDUAL
                ? [IApplicationType.USAGE, IApplicationType.PERIOD]
                : IApplicationType.USAGE,
            scope: scope
          })
          .then(({ data }: { data: IApplicationListResponse }) => {
            if (scope === IApplicationScope.INDIVIDUAL) {
              this.individualApplications = data.items;
              this.individualApplicationsTotal = data.count;
            } else {
              this.globalApplications = data.items;
              this.globalApplicationsTotal = data.count;
            }
            resolve(data);
          })
          .catch((error) => {
            ElMessage.error(this.$t('application.message.fetchFailed').toString());
            reject(error);
          });
      });
    },
    onFetchData() {
      this.loading = true;
      Promise.all([
        this.onFetchApplications(IApplicationScope.INDIVIDUAL),
        this.onFetchApplications(IApplicationScope.GLOBAL)
      ])
        .then(() => {
          this.loading = false;
        })
        .catch(() => {
          this.loading = false;
        });
    },
    onInitializeGlobalApplication() {
      applicationOperator
        .create({
          type: IApplicationType.USAGE,
          scope: IApplicationScope.GLOBAL,
          user_id: this.$store.getters.user.id
        })
        .finally(() => {
          this.onFetchApplications(IApplicationScope.GLOBAL);
        });
    },
    hasBalance(application: IApplication): boolean {
      return (
        application.service?.type !== IServiceType.Dataset && application.service?.type !== IServiceType.Deployment
      );
    },
    getRemainingAmount(application: IApplication) {
      if (!this.hasBalance(application)) return '-';
      if (application.remaining_amount === undefined || application.remaining_amount === null) {
        return '';
      }
      const unit = this.$t(`service.unit.${application?.service?.unit || 'credit'}s`);
      return `${application.remaining_amount?.toFixed(6)} ${unit}`;
    },
    getUsedAmount(application: IApplication) {
      if (!this.hasBalance(application)) return '-';
      if (application.used_amount === undefined || application.used_amount === null) {
        return '';
      }
      const unit = this.$t(`service.unit.${application?.service?.unit || 'credit'}s`);
      return `${application.used_amount?.toFixed(6)} ${unit}`;
    }
  }
});
</script>

<style lang="scss" scoped>
.summary-card {
  display: flex;
  flex-direction: column;
  gap: 4px;
  align-items: flex-start;
  .icon-wrapper {
    height: 40px;
    width: 40px;
    display: grid;
    place-items: center;
    border-radius: 50%;
    background-color: var(--el-bg-color-page);
    margin-bottom: 6px;
    color: var(--el-color-primary);
    flex-shrink: 0;

    :deep(svg) {
      display: block;
      width: 18px;
      height: 18px;
    }
  }
  .label {
    color: var(--el-text-color-regular);
    font-size: 14px;
    margin: 0;
    line-height: 20px;
  }
  .value {
    font-weight: 600;
    font-size: 30px;
    margin: 0;
    line-height: 36px;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .description {
    color: var(--el-text-color-secondary);
    font-size: 12px;
    margin: 4px 0 0 0;
  }
}

.application-list {
  width: 100%;
  margin: 0;
}

// Tablet/desktop table can exceed the viewport — let it scroll horizontally
// instead of squashing columns.
.applications-table-card {
  :deep(.el-card__body) {
    overflow-x: auto;
  }
}

.application-card {
  &__name {
    font-weight: 600;
    font-size: 15px;
    color: var(--el-text-color-primary);
    word-break: break-word;
  }
  &__id {
    display: flex;
    align-items: center;
    gap: 4px;
    margin-top: 6px;
    color: var(--el-text-color-secondary);
    font-size: 12px;
    .truncate {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  }
  &__row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-top: 8px;
    .label {
      color: var(--el-text-color-regular);
      font-size: 13px;
      flex-shrink: 0;
    }
    .value {
      color: var(--el-text-color-primary);
      font-size: 14px;
      font-weight: 500;
      text-align: right;
      word-break: break-all;
    }
  }
}

@media screen and (max-width: 767px) {
  .application-list {
    display: block;
  }

  .summary-card {
    .value {
      font-size: 24px;
      line-height: 30px;
    }
  }
}
</style>
