<template>
  <el-row class="panel">
    <el-col :span="24">
      <el-row>
        <el-col :span="24">
          <back-navigation :as="backLinkComponent" :to="backRoute" class="mb-4">{{
            $t('common.title.allApplications')
          }}</back-navigation>
          <h2 class="title">{{ $t('common.title.buyMore') }}</h2>
        </el-col>
      </el-row>
      <el-row>
        <el-col :span="24">
          <el-card shadow="never" class="card">
            <el-row>
              <el-col v-if="!showPayment" class="max-w-4xl mx-auto">
                <el-empty :description="$t('common.message.noData')" />
              </el-col>
              <el-col v-else class="max-w-4xl mx-auto">
                <p class="introduction">
                  {{ $t('console.subscription.title') }}
                </p>
                <el-skeleton v-if="loading" />
                <div v-else-if="loadFailed" class="text-center">
                  <el-empty :description="$t('common.message.noData')" />
                  <el-button type="primary" round @click="onInitialize">
                    {{ $t('common.button.refresh') }}
                  </el-button>
                </div>
                <el-row v-else :gutter="15" class="subscriptions card-gap card-section-gap">
                  <el-col
                    v-for="(item, index) in subscriptions"
                    :key="index"
                    :xs="24"
                    :md="24 / (subscriptions?.length || 4)"
                  >
                    <el-card
                      shadow="hover"
                      :class="{
                        subscription: true,
                        active: subscription?.name === item.name,
                        disabled: !item.available
                      }"
                      @click="item.available && (subscription = item)"
                    >
                      <h4 class="name">
                        {{ item.label }}
                        <meta-tag v-if="item.tag" tone="warning">{{ item.tag }}</meta-tag>
                      </h4>
                      <h2 class="price">
                        <template v-if="item.price !== undefined">{{ getPriceString({ value: item.price }) }}</template>
                        <span v-else class="text-[var(--el-text-color-secondary)]">{{
                          $t('common.message.noData')
                        }}</span>
                      </h2>
                      <p class="description">{{ item.description }}</p>
                      <div class="benefits">
                        <div v-for="(benefit, benefitIndex) in item.benefits" :key="benefitIndex" class="benefit">
                          <confirm-icon
                            v-if="benefit.enabled"
                            class="icon icon-check"
                            :size="'1em' as any"
                            aria-hidden="true"
                            focusable="false"
                          />
                          <close-icon
                            v-else
                            class="icon icon-xmark"
                            :size="'1em' as any"
                            aria-hidden="true"
                            focusable="false"
                          />
                          <span> {{ benefit.content }}</span>
                        </div>
                      </div>
                      <div class="operations">
                        <el-button
                          v-if="showPayment"
                          class="btn btn-subscribe"
                          :type="subscription?.name === item?.name ? 'primary' : ''"
                          :disabled="!item.available"
                          round
                          @click="onCreateOrder(item)"
                          >{{ $t('common.button.buy') }}</el-button
                        >
                      </div>
                    </el-card>
                  </el-col>
                </el-row>
                <div v-if="!loading && !loadFailed && showPayment" class="extra">
                  <span>{{ $t('console.message.doNotWantSubscribe') }}</span>
                  <el-button
                    type="primary"
                    class="btn btn-extra"
                    round
                    size="small"
                    :loading="creatingUsageApplication"
                    @click="onBuyExtra"
                  >
                    {{ $t('console.message.buyExtra') }}
                  </el-button>
                </div>
              </el-col>
            </el-row>
          </el-card>
        </el-col>
      </el-row>
    </el-col>
  </el-row>
</template>

<script lang="ts">
import { retiredApplication } from '@/utils/serviceRetirement';
import { RouterLink } from 'vue-router';
import { MetaTag, BackNavigation } from '@acedatacloud/core/components';
import { CloseIcon, ConfirmIcon } from '@acedatacloud/core/icons/components';
import { defineComponent } from 'vue';
import { IService, IApplication, IApplicationType, IOrderDetailResponse, IPackageType, IPackage } from '@/models';
import { ElRow, ElCol, ElCard, ElSkeleton, ElMessage, ElButton, ElEmpty } from 'element-plus';
import { applicationOperator, orderOperator, serviceOperator } from '@/operators';
import { getPriceString, applyMarkup, getApplicationMarkupRatio } from '@/utils';
import { isIOS, isRechargeDisabled } from '@/utils';
import { track } from '@/plugins/telemetry';
import { ERROR_CODE_DUPLICATION } from '@/constants';
import { ROUTE_CONSOLE_APPLICATION_EXTRA, ROUTE_CONSOLE_ORDER_DETAIL, ROUTE_CONSOLE_APPLICATION_LIST } from '@/router';

interface ISubscription {
  name: string;
  label: string;
  tag?: string;
  price?: number;
  duration: number;
  benefits?: { enabled: boolean; content: string }[];
  description?: string;
  available?: boolean;
}

interface IData {
  application: IApplication | undefined;
  application2: IApplication | undefined;
  usageApplication: IApplication | undefined;
  services: IService[];
  type: string;
  loading: boolean;
  loadFailed: boolean;
  creating: boolean;
  creatingUsageApplication: boolean;
  subscription: ISubscription | undefined;
}

export default defineComponent({
  name: 'ConsoleSubscriptionBuy',
  components: {
    BackNavigation,
    MetaTag,
    CloseIcon,
    ConfirmIcon,
    ElSkeleton,
    ElRow,
    ElCol,
    ElCard,
    ElEmpty,
    ElButton
  },
  data(): IData {
    return {
      application: undefined,
      // the application which used for subscription
      application2: undefined,
      usageApplication: undefined,
      type: IApplicationType.PERIOD,
      services: [],
      loading: false,
      loadFailed: false,
      creating: false,
      creatingUsageApplication: false,
      subscription: undefined
    };
  },
  computed: {
    backLinkComponent() {
      return RouterLink;
    },
    backRoute() {
      return { name: ROUTE_CONSOLE_APPLICATION_LIST };
    },
    site() {
      return this.$store.getters.site;
    },
    applicationId() {
      return this.$route.params?.id?.toString();
    },
    // App Store Review Guideline 3.1.1: on iOS the whole paid catalog
    // (packages, prices and buy buttons) is hidden — Apple flags merely
    // displaying non-IAP paid content, not just the purchase action.
    showPayment(): boolean {
      return !isIOS();
    },
    effectiveMarkupRatio(): number | undefined {
      return getApplicationMarkupRatio(this.application2, this.site);
    },
    pricingAvailable(): boolean {
      return this.effectiveMarkupRatio !== undefined;
    },
    subscriptions(): ISubscription[] {
      const items: ISubscription[] = [
        {
          name: 'WEEK',
          label: this.$t('console.subscription.weekly'),
          description: this.$t('console.subscription.weekly.description'),
          duration: 7 * 24 * 60 * 60
        },
        {
          name: 'MONTH',
          label: this.$t('console.subscription.monthly'),
          description: this.$t('console.subscription.monthly.description'),
          duration: 30 * 24 * 60 * 60
        },
        {
          name: 'YEAR',
          tag: this.$t('console.button.suggested'),
          label: this.$t('console.subscription.yearly'),
          description: this.$t('console.subscription.yearly.description'),
          duration: 365 * 24 * 60 * 60
        }
      ];
      for (const item of items) {
        console.log('item', item);
        const pkgs = this.getPackages(item.duration);
        console.log('pkgs', pkgs);
        item.available = pkgs.length > 0 && this.effectiveMarkupRatio !== undefined;
        if (item.available) {
          const subtotal = pkgs.reduce((acc, pkg) => acc + pkg.price, 0);
          item.price = applyMarkup(subtotal, this.effectiveMarkupRatio!);
        }
        for (const pkg of pkgs) {
          if (!item.benefits) {
            item.benefits = [];
          }
          item.benefits.push({
            enabled: true,
            content: `${pkg?.service?.title} - ${pkg.amount} ` + this.$t('service.unit.' + pkg?.service?.unit + 's')
          });
        }
        item.benefits?.push({ enabled: item.name !== 'WEEK', content: this.$t('console.message.benefit1') });
        item.benefits?.push({ enabled: item.name !== 'WEEK', content: this.$t('console.message.benefit2') });
      }
      return items;
    },
    service() {
      return this.application?.service;
    },
    serviceIds(): string[] {
      if (!this.application || !this.application.service) {
        return [];
      }
      return [this.application.service.id];
    }
  },
  async mounted() {
    // Site admin disabled recharge: block the direct/bookmarked subscribe
    // page too, not just the entry buttons.
    if (isRechargeDisabled(this.$store.getters.site)) {
      this.$router.replace({ name: ROUTE_CONSOLE_APPLICATION_LIST });
      return;
    }
    await this.onInitialize();
  },
  methods: {
    async onInitialize() {
      this.loading = true;
      this.loadFailed = false;
      try {
        await this.onFetchApplication();
        if (this.application?.role === 'grantee' || retiredApplication(this.application)) {
          this.$router.replace({ name: ROUTE_CONSOLE_APPLICATION_LIST });
          return;
        }
        // Fetch or create the Period Application used by order creation.
        await this.onFetchApplication2();
        void this.onFetchUsageApplication();
        await this.onCreateApplications();
        this.subscription = this.subscriptions.find((item) => item.available);
      } catch {
        this.loadFailed = true;
      } finally {
        this.loading = false;
      }
    },
    getPriceString,
    async onBuyExtra() {
      if (this.creatingUsageApplication) return;
      if (retiredApplication(this.application)) return;
      this.creatingUsageApplication = true;
      try {
        if (!this.usageApplication?.id && this.service?.id) {
          try {
            const { data } = await applicationOperator.create({
              service_id: this.service.id,
              type: IApplicationType.USAGE
            });
            this.usageApplication = data;
          } catch (error: any) {
            if (error?.response?.data?.code !== ERROR_CODE_DUPLICATION) {
              ElMessage.error(this.$t('application.message.createFailed'));
              return;
            }
            try {
              await this.onFetchUsageApplication();
            } catch {
              ElMessage.error(this.$t('application.message.fetchFailed'));
              return;
            }
          }
        }
        if (!this.usageApplication?.id) {
          ElMessage.error(this.$t('console.message.applicationNotFound'));
          return;
        }
        this.$router.push({
          name: ROUTE_CONSOLE_APPLICATION_EXTRA,
          params: {
            id: this.usageApplication.id
          }
        });
      } finally {
        this.creatingUsageApplication = false;
      }
    },
    getPackages(duration: number): IPackage[] {
      let result = [];
      if (!this.service) {
        return [];
      }
      const services = [this.service];

      const sortedServices = services.sort((a, b) => this.serviceIds.indexOf(a.id) - this.serviceIds.indexOf(b.id));
      for (const service of sortedServices) {
        const packages = service.packages;
        const target = packages?.find((p) => p.type === IPackageType.PERIOD && p.duration === duration);
        if (target) {
          result.push({ ...target, service });
        }
      }
      return result;
    },
    async onCreateApplications() {
      if (retiredApplication(this.application)) return;
      const missingServiceIds = [];
      if (!this.application2) {
        missingServiceIds.push(this.application?.service?.id!);
      }
      if (missingServiceIds.length > 0) {
        for (const serviceId of missingServiceIds) {
          await applicationOperator.create({
            service_id: serviceId,
            type: IApplicationType.PERIOD
          });
        }
        await this.onFetchApplication2();
      }
    },
    onChangeType() {
      console.log('onChangeType', this.type);
      this.$router.push({
        name: ROUTE_CONSOLE_APPLICATION_EXTRA,
        params: this.$route.params
      });
    },
    async onFetchServices() {
      const { data } = await serviceOperator.getAll({
        id: this.serviceIds
      });
      this.services = data.items;
      console.debug('services', this.services);
    },
    async onFetchApplication() {
      const { data } = await applicationOperator.get(this.applicationId);
      this.application = data;
      console.debug('application', this.application);
    },
    async onFetchApplication2() {
      const { data } = await applicationOperator.getAll({
        limit: 100,
        offset: 0,
        user_id: this.$store.getters.user.id,
        ordering: '-created_at',
        service_id: this.serviceIds,
        type: IApplicationType.PERIOD
      });
      this.application2 = data.items?.[0];
      console.debug('application2', this.application2);
    },
    async onFetchUsageApplication() {
      const { data } = await applicationOperator.getAll({
        limit: 1,
        offset: 0,
        user_id: this.$store.getters.user.id,
        ordering: '-created_at',
        service_id: this.serviceIds,
        type: IApplicationType.USAGE
      });
      this.usageApplication = data.items?.[0];
    },
    onCreateOrder(subscription: ISubscription) {
      const packages = this.getPackages(subscription.duration);
      if (!this.pricingAvailable || !subscription.available || packages.length === 0) return;
      this.subscription = subscription;
      this.creating = true;
      if (retiredApplication(this.application2) || !this.application2 || !this.application2.id) {
        ElMessage.error(this.$t('console.message.applicationNotFound'));
        this.creating = false;
        return;
      }
      track('payment_initiated', {
        service: this.service?.alias,
        action: 'subscribe',
        duration: subscription.duration
      });
      orderOperator
        .create({
          application_ids: [this.application2.id],
          package_ids: packages.map((p) => p.id),
          description: this.service?.title + ' - ' + subscription.label
        })
        .then(({ data: data }: { data: IOrderDetailResponse }) => {
          this.creating = false;
          this.$router.push({
            name: ROUTE_CONSOLE_ORDER_DETAIL,
            params: {
              id: data.id
            }
          });
        })
        .catch((error) => {
          ElMessage.error(this.$t('order.message.createFailed'));
          this.creating = false;
          track('payment_failed', {
            service: this.service?.alias,
            action: 'subscribe',
            error: error?.response?.data?.error?.message ?? String(error)
          });
        });
    }
  }
});
</script>

<style lang="scss" scoped>
.panel {
  .card {
    padding: 50px 0 100px 0;
    cursor: pointer;
  }

  .introduction {
    font-size: 16px;
    margin-bottom: 20px;
  }

  .name {
    font-size: 16px;
    font-weight: bold;
    margin-bottom: 10px;
    color: var(--el-color-primary);
  }

  .price {
    font-size: 35px;
    font-weight: bold;
    margin: 0 auto;
  }

  .description {
    font-size: 13px;
    color: var(--el-text-color-secondary);
    margin-bottom: 20px;
  }

  .benefits {
    margin-top: 20px;
    .benefit {
      font-size: 14px;
      color: var(--el-text-color-primary);
    }
  }

  .subscriptions {
    .subscription {
      border: 1px solid transparent !important;
      .benefits {
        .benefit {
          margin-bottom: 10px;
          .icon {
            color: var(--el-color-primary);
            margin-right: 5px;
            width: 15px;
            text-align: center;
          }
        }
      }
      &.active {
        border-color: var(--el-color-primary) !important;
      }
      .operations {
        .btn {
          width: 100%;
          margin-top: 20px;
        }
      }
    }
  }

  .extra {
    font-size: 14px;
  }
}
</style>
