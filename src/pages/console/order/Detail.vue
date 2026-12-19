<template>
  <el-row class="panel">
    <el-col :span="24">
      <el-row>
        <el-col :span="24">
          <back-navigation :as="backLinkComponent" :to="backRoute" class="mb-4">{{
            $t('common.title.allOrders')
          }}</back-navigation>
          <h2 class="title">{{ $t('order.title.info') }}</h2>
        </el-col>
      </el-row>
      <el-row>
        <el-col :span="24">
          <el-card shadow="never">
            <el-row>
              <el-col :span="16" :offset="4">
                <div v-if="loading" class="pt-5">
                  <el-skeleton animated />
                </div>
                <div v-else-if="order" class="order">
                  <el-descriptions :column="1">
                    <el-descriptions-item :label="$t('order.field.id')">
                      <span>{{ order?.id }} </span>
                      <copy-to-clipboard v-if="order?.id" :content="order?.id" class="inline-block" />
                    </el-descriptions-item>
                    <el-descriptions-item :label="$t('order.field.description')">
                      {{ order?.description }}
                    </el-descriptions-item>
                    <el-descriptions-item v-if="order?.application?.service" :label="$t('order.field.api')">
                      {{ order?.application?.service?.title }}
                    </el-descriptions-item>
                    <el-descriptions-item v-if="order?.pay_way" :label="$t('order.field.payWay')">
                      <meta-tag :tone="payWayTagType(order.pay_way)" density="compact">
                        {{ payWayLabel(order.pay_way) }}
                      </meta-tag>
                    </el-descriptions-item>
                    <el-descriptions-item v-if="order?.amount && order.amount > 0" :label="$t('order.field.amount')">
                      {{ $t('order.message.creditsValue', { value: formatCredits(order.amount) }) }}
                    </el-descriptions-item>
                    <el-descriptions-item :label="$t('order.field.createdAt')">
                      {{ $dayjs.format(order?.created_at) }}
                    </el-descriptions-item>
                    <el-descriptions-item :label="$t('order.field.price')">
                      <div v-if="shouldShowPriceBlock" class="price-block">
                        <div class="price-line">
                          <span v-if="showOriginalPrice" class="price original">
                            {{
                              getPriceString({
                                value: finalOriginalPrice
                              })
                            }}
                          </span>
                          <span class="price current unfree">
                            {{
                              getPriceString({
                                value: finalDiscountedPrice
                              })
                            }}
                          </span>
                          <meta-tag
                            v-for="badge in discountBadges"
                            :key="badge.key"
                            class="discount-tag"
                            :tone="badge.type"
                            density="compact"
                          >
                            {{ badge.text }}
                          </meta-tag>
                        </div>
                        <p v-for="(hint, index) in discountHints" :key="index" class="discount-hint">
                          {{ hint }}
                        </p>
                      </div>
                      <span v-else class="price free"> {{ $t('order.message.free') }} </span>
                    </el-descriptions-item>
                  </el-descriptions>
                </div>
                <el-empty v-else :description="$t('common.message.noData')" />
              </el-col>
            </el-row>
            <el-row v-if="order?.state === OrderState.PAID || order?.state === OrderState.FINISHED" class="mb-5">
              <el-col :span="16" :offset="4">
                <el-divider border-style="dashed" />
                <el-alert
                  :title="
                    $t(order.state === OrderState.FINISHED ? 'order.message.paidSuccessfully' : 'order.state.paid')
                  "
                  :type="order.state === OrderState.FINISHED ? 'success' : 'info'"
                  show-icon
                  :closable="false"
                />
              </el-col>
            </el-row>
            <el-row v-if="order?.state === OrderState.EXPIRED || order?.state === OrderState.REFUNDED" class="mb-5">
              <el-col :span="16" :offset="4">
                <el-divider border-style="dashed" />
                <el-alert
                  :title="
                    $t(order.state === OrderState.REFUNDED ? 'order.state.refunded' : 'order.message.orderExpired')
                  "
                  :type="order.state === OrderState.REFUNDED ? 'info' : 'error'"
                  show-icon
                  :closable="false"
                />
              </el-col>
            </el-row>
            <el-row v-if="order?.state === OrderState.FAILED" class="mb-5">
              <el-col :span="16" :offset="4">
                <el-divider border-style="dashed" />
                <el-alert
                  :title="orderPaymentError?.title || $t('order.state.failed')"
                  :type="orderPaymentError?.severity || 'error'"
                  show-icon
                  :closable="false"
                  role="alert"
                >
                  <template v-if="orderPaymentError" #default>
                    <p>{{ orderPaymentError.description }}</p>
                    <p v-if="orderPaymentError.safety" class="x402-error-safety">{{ orderPaymentError.safety }}</p>
                    <p>{{ orderPaymentError.nextStep }}</p>
                    <code class="x402-error-code">{{ orderPaymentError.technicalCode }}</code>
                  </template>
                </el-alert>
              </el-col>
            </el-row>
            <el-row v-if="order?.state === OrderState.PENDING && !pastDeadline && !confirmationRequired">
              <el-col :span="16" :offset="4">
                <el-divider border-style="dashed" />
                <div
                  v-if="!isIos && showPayment && showPayWays && order.price && order.price > 0 && !order.pay_way"
                  class="payways mb-6"
                >
                  <div
                    :class="{
                      payway: true,
                      wechatpay: true,
                      active: payWay === PayWay.WechatPay
                    }"
                    @click="payWay = PayWay.WechatPay"
                  >
                    <span class="payicon wechatpay"></span>
                    <span class="payname">{{ $t('order.title.wechatPay') }}</span>
                  </div>
                  <div
                    :class="{
                      payway: true,
                      alipay: true,
                      active: payWay === PayWay.AliPay
                    }"
                    @click="payWay = PayWay.AliPay"
                  >
                    <span class="payicon alipay"></span>
                    <span class="payname">{{ $t('order.title.aliPay') }}</span>
                  </div>
                  <div
                    :class="{
                      payway: true,
                      creditcard: true,
                      active: payWay === PayWay.Card
                    }"
                    @click="payWay = PayWay.Card"
                  >
                    <span class="payicon card" aria-hidden="true"></span>
                    <span class="payname">{{ $t('order.title.card') }}</span>
                  </div>
                  <div
                    :class="{
                      payway: true,
                      x402: true,
                      relative: true,
                      active: payWay === PayWay.X402
                    }"
                    @click="payWay = PayWay.X402"
                  >
                    <span class="payicon x402"></span>
                    <span class="payname">{{ $t('order.title.x402') }}</span>
                    <meta-tag
                      v-if="x402DiscountRate > 0"
                      class="absolute -top-2 right-0"
                      tone="success"
                      density="compact"
                    >
                      {{ $t('order.message.x402DiscountTag', { percent: x402BadgePercent }) }}
                    </meta-tag>
                  </div>
                  <div
                    v-if="enablePaypal"
                    :class="{
                      payway: true,
                      paypal: true,
                      active: payWay === PayWay.PayPal
                    }"
                    @click="payWay = PayWay.PayPal"
                  >
                    <span class="payicon paypal"></span>
                    <span class="payname">{{ $t('order.title.paypal') }}</span>
                  </div>
                </div>
                <div v-if="showPayment && (!order?.pay_way || (isIos && payWay === PayWay.Apple))">
                  <el-button :loading="prepaying" round type="primary" size="large" class="btn-pay" @click="onPay">{{
                    $t('common.button.pay')
                  }}</el-button>
                </div>
                <div v-else-if="showPayment && !isIos && order?.pay_way !== PayWay.Apple">
                  <el-button type="primary" round size="large" class="btn-repay" @click="onRepay">{{
                    $t('common.button.repay')
                  }}</el-button>
                </div>
              </el-col>
            </el-row>
            <el-row v-if="showConfirmation" class="mb-5">
              <el-col :span="16" :offset="4">
                <el-button :loading="!!confirmation" :disabled="prepaying" @click="onConfirm">
                  {{ $t('common.button.refresh') }}
                </el-button>
              </el-col>
            </el-row>
          </el-card>
        </el-col>
      </el-row>
      <el-row :key="id">
        <el-col :span="24">
          <wechat-pay-order
            v-if="order && payWay === PayWay.WechatPay"
            :model-value="order"
            :visible="paying"
            @hide="stopOrderPolling"
          />
          <stripe-pay-order
            v-if="order && (payWay === PayWay.Stripe || payWay === PayWay.Card)"
            :model-value="order"
            :visible="paying"
            @confirm="pollPayment"
            @hide="stopOrderPolling"
          />
          <alipay-pay-order
            v-if="order && payWay === PayWay.AliPay"
            :model-value="order"
            :visible="paying"
            @hide="stopOrderPolling"
          />
          <paypal-pay-order
            v-if="order && payWay === PayWay.PayPal"
            :model-value="order"
            :visible="paying"
            @hide="stopOrderPolling"
          />
          <x402-pay-order
            v-if="order && payWay === PayWay.X402"
            v-model="order"
            :session="x402Session"
            :visible="paying"
            @hide="stopOrderPolling"
          />
          <apple-pay-order
            v-if="order && payWay === PayWay.Apple"
            :model-value="order"
            :visible="paying"
            @verified="startOrderPolling(0)"
            @hide="stopOrderPolling"
          />
        </el-col>
      </el-row>
    </el-col>
  </el-row>
</template>

<script lang="ts">
import { RouterLink } from 'vue-router';
import { ROUTE_CONSOLE_ORDER_LIST } from '@/router';
import { MetaTag, BackNavigation } from '@acedatacloud/core/components';
import { defineComponent } from 'vue';
import { isAxiosError } from 'axios';
import { orderOperator } from '@/operators/order';
import {
  ElRow,
  ElCol,
  ElSkeleton,
  ElDivider,
  ElAlert,
  ElDescriptions,
  ElDescriptionsItem,
  ElButton,
  ElCard,
  ElEmpty,
  ElMessage
} from 'element-plus';
import WechatPayOrder from '@/components/order/WechatPay.vue';
import StripePayOrder from '@/components/order/StripePay.vue';
import AlipayPayOrder from '@/components/order/AliPay.vue';
import X402PayOrder from '@/components/order/X402Pay.vue';
import PaypalPayOrder from '@/components/order/PaypalPay.vue';
import ApplePayOrder from '@/components/order/ApplePay.vue';
import {
  IConfigResponse,
  IOrder,
  IOrderDetailResponse,
  IOrderPayRequest,
  IOrderPayResponse,
  OrderState
} from '@/models';
import { getPriceString } from '@/utils';
import { redirectToAirwallexCheckout } from '@/utils/airwallexCheckout';
import { getPaymentSurface, isAndroid, isIOS, supportsAirwallexPaymentIntent } from '@/utils';
import { track } from '@/plugins/telemetry';
import CopyToClipboard from '@/components/common/CopyToClipboard.vue';
import { isX402Challenge, resolveX402PaymentError, type X402ErrorPresentation } from '@acedatacloud/core/x402';

const POLL_INTERVAL_MS = 7000;
const POLL_INITIAL_DELAY_MS = 2000;
const MAX_ORDER_POLL_ATTEMPTS = 18;

function awaitingPayment(state?: OrderState): boolean {
  return state === OrderState.PENDING || state === OrderState.PAID;
}

enum PayWay {
  WechatPay = 'WechatPay',
  Stripe = 'Stripe',
  AliPay = 'AliPay',
  X402 = 'X402',
  PayPal = 'PayPal',
  Apple = 'AppleIAP',
  Card = 'Card',
  Airwallex = 'Airwallex'
}

interface IData {
  PayWay: typeof PayWay;
  OrderState: typeof OrderState;
  payWay: PayWay | undefined;
  order: IOrder | undefined;
  x402Session: Record<string, any> | undefined;
  loading: boolean;
  paying: boolean;
  showPayWays: boolean;
  prepaying: boolean;
  confirmationRequired: boolean;
  confirmation?: Promise<IOrderDetailResponse>;
  orderVersion: number;
  polling: boolean;
  pollAttempts: number;
  pollVersion: number;
  pollTimer?: number;
}

export default defineComponent({
  name: 'ConsoleOrderDetail',
  components: {
    BackNavigation,
    MetaTag,
    ElButton,
    CopyToClipboard,
    ElRow,
    ElCard,
    ElCol,
    ElSkeleton,
    ElDivider,
    ElAlert,
    ElDescriptions,
    ElDescriptionsItem,
    ElEmpty,
    WechatPayOrder,
    StripePayOrder,
    AlipayPayOrder,
    X402PayOrder,
    PaypalPayOrder,
    ApplePayOrder
  },
  data(): IData {
    return {
      PayWay: PayWay,
      // iOS must use Apple IAP (Guideline 3.1.1); everyone else defaults to WeChat.
      payWay: isIOS() ? PayWay.Apple : PayWay.WechatPay,
      OrderState: OrderState,
      order: undefined,
      x402Session: undefined,
      showPayWays: true,
      loading: false,
      paying: false,
      prepaying: false,
      confirmationRequired: false,
      confirmation: undefined,
      orderVersion: 0,
      polling: false,
      pollAttempts: 0,
      pollVersion: 0,
      pollTimer: undefined
    };
  },
  computed: {
    backLinkComponent() {
      return RouterLink;
    },
    backRoute() {
      return { name: ROUTE_CONSOLE_ORDER_LIST };
    },
    config(): IConfigResponse | undefined {
      return this.$store.getters.config as IConfigResponse | undefined;
    },
    enablePaypal(): boolean {
      return !!this.config?.features?.ENABLE_PAYPAL;
    },
    isIos(): boolean {
      return isIOS();
    },
    id() {
      return this.$route.params?.id?.toString() || '';
    },
    accountToken(): string | undefined {
      return this.$store.getters.token?.access;
    },
    paypalPayerId(): string | undefined {
      const { PayerID, paymentId } = this.$route.query;
      return this.order?.pay_way === PayWay.PayPal &&
        typeof PayerID === 'string' &&
        (!paymentId || paymentId === this.order.pay_id)
        ? PayerID
        : undefined;
    },
    pastDeadline(): boolean {
      return !!this.order?.expired_at && Date.parse(this.order.expired_at) < Date.now();
    },
    showConfirmation(): boolean {
      const order = this.order;
      if (!order || order.state === OrderState.REFUNDED) return false;
      if (this.confirmationRequired) return true;
      if (order.state === OrderState.FINISHED) return false;
      return (
        this.pastDeadline ||
        order.state === OrderState.PAID ||
        (!!order.pay_way && order.pay_way !== PayWay.X402 && order.pay_way !== PayWay.Apple)
      );
    },
    redirect() {
      return this.$route.query?.redirect;
    },
    // Payment is available on all surfaces. On iOS the only method is Apple
    // IAP (Guideline 3.1.1) — the non-IAP selector grid is hidden separately
    // (see the grid v-if), so iOS users get the single Apple Pay button.
    showPayment(): boolean {
      return true;
    },
    pricingInfo(): {
      original: number;
      discounted: number;
      discountRate: number;
      discountedMethods: string[];
      discountRateVip?: number;
      discountRateX402?: number;
    } {
      const metadataPricing = (this.order?.metadata?.pricing || {}) as Record<string, any>;
      const safeNumber = (value: unknown): number | undefined =>
        typeof value === 'number' && Number.isFinite(value) ? value : undefined;
      const originalCandidate = safeNumber(metadataPricing?.original_price);
      const discountedCandidate = safeNumber(metadataPricing?.discounted_price);
      const discountRateCandidate = safeNumber(metadataPricing?.discount_rate);
      const discountRateVipCandidate = safeNumber(metadataPricing?.discount_rate_vip);
      const discountRateX402Candidate = safeNumber(metadataPricing?.discount_rate_x402);
      const basePrice = safeNumber(this.order?.price);
      const original = originalCandidate ?? basePrice ?? 0;
      const discounted = discountedCandidate ?? basePrice ?? original;
      const discountRate = safeNumber((this.order as any)?.discount) ?? discountRateCandidate ?? 0;
      const discountedMethods = Array.isArray(metadataPricing?.discounted_methods)
        ? (metadataPricing.discounted_methods as unknown[]).filter(
            (method): method is string => typeof method === 'string' && method.length > 0
          )
        : [];
      return {
        original,
        discounted,
        discountRate,
        discountedMethods,
        discountRateVip: discountRateVipCandidate,
        discountRateX402: discountRateX402Candidate
      };
    },
    appliedDiscountMethods(): string[] {
      return this.pricingInfo.discountedMethods || [];
    },
    hasVipApplied(): boolean {
      return this.appliedDiscountMethods.includes('vip');
    },
    hasX402Applied(): boolean {
      return this.appliedDiscountMethods.includes('x402');
    },
    pendingX402Preview(): boolean {
      return this.payWay === PayWay.X402 && this.order?.pay_way !== PayWay.X402 && this.x402DiscountRate > 0;
    },
    finalOriginalPrice(): number {
      return this.pricingInfo.original || 0;
    },
    baseEffectivePrice(): number {
      const price = this.order?.price;
      if (typeof price === 'number' && Number.isFinite(price)) {
        return price;
      }
      return this.pricingInfo.discounted;
    },
    previewX402Price(): number {
      const base = this.baseEffectivePrice || 0;
      const rate = this.x402DiscountRate;
      if (!rate || rate <= 0) {
        return base;
      }
      return base * (1 - rate);
    },
    finalDiscountedPrice(): number {
      if (this.pendingX402Preview) {
        return this.previewX402Price;
      }
      return this.baseEffectivePrice;
    },
    showOriginalPrice(): boolean {
      if (this.finalOriginalPrice <= 0) {
        return false;
      }
      return this.finalOriginalPrice > this.finalDiscountedPrice;
    },
    totalDiscountRate(): number {
      const appliedRate = this.pricingInfo.discountRate ?? 0;
      if (this.pendingX402Preview) {
        const multiplier = 1 - appliedRate;
        const combined = multiplier * (1 - this.x402DiscountRate);
        return 1 - combined;
      }
      return appliedRate;
    },
    hasAnyDiscount(): boolean {
      return this.totalDiscountRate > 0;
    },
    discountBadges(): { key: string; text: string; type: 'success' | 'warning' }[] {
      const badges: { key: string; text: string; type: 'success' | 'warning' }[] = [];
      if (this.hasVipApplied && this.vipDiscountPercent) {
        badges.push({
          key: 'vip',
          text: this.$t('order.message.discountTag', { percent: this.vipDiscountPercent }).toString(),
          type: 'success'
        });
      }
      if (this.shouldDisplayX402Badge && this.x402BadgePercent) {
        badges.push({
          key: 'x402',
          text: this.$t('order.message.x402DiscountTag', { percent: this.x402BadgePercent }).toString(),
          type: 'success'
        });
      }
      return badges;
    },
    discountHints(): string[] {
      const hints: string[] = [];
      if (this.hasVipApplied && this.vipDiscountPercent) {
        hints.push(this.$t('order.message.discountHint', { percent: this.vipDiscountPercent }).toString());
      }
      if (this.hasX402Applied && this.x402AppliedPercent) {
        hints.push(this.$t('order.message.x402DiscountApplied', { percent: this.x402AppliedPercent }).toString());
      } else if (this.pendingX402Preview && this.x402BadgePercent) {
        hints.push(this.$t('order.message.x402DiscountHint', { percent: this.x402BadgePercent }).toString());
      }
      return hints;
    },
    x402DiscountRate(): number {
      const candidate = this.config?.features?.DISCOUNT_FOR_X402;
      if (typeof candidate === 'number' && Number.isFinite(candidate) && candidate > 0) {
        return candidate;
      }
      return 0;
    },
    vipDiscountPercent(): string {
      const percent = (this.pricingInfo.discountRateVip ?? 0) * 100;
      if (!Number.isFinite(percent) || percent <= 0) {
        return '';
      }
      return Number.isInteger(percent) ? percent.toFixed(0) : percent.toFixed(1);
    },
    x402AppliedPercent(): string {
      const rate = this.pricingInfo.discountRateX402 ?? 0;
      const percent = rate * 100;
      if (!Number.isFinite(percent) || percent <= 0) {
        return '';
      }
      return Number.isInteger(percent) ? percent.toFixed(0) : percent.toFixed(1);
    },
    x402BadgePercent(): string {
      const rate = this.hasX402Applied
        ? (this.pricingInfo.discountRateX402 ?? this.x402DiscountRate)
        : this.x402DiscountRate;
      const percent = rate * 100;
      if (!Number.isFinite(percent) || percent <= 0) {
        return '';
      }
      return Number.isInteger(percent) ? percent.toFixed(0) : percent.toFixed(1);
    },
    shouldDisplayX402Badge(): boolean {
      return this.hasX402Applied || this.pendingX402Preview;
    },
    shouldShowPriceBlock(): boolean {
      return (
        this.finalOriginalPrice > 0 || this.finalDiscountedPrice > 0 || this.hasAnyDiscount || this.pendingX402Preview
      );
    },
    orderPaymentError(): X402ErrorPresentation | undefined {
      if (!this.order || this.order.state !== OrderState.FAILED || this.order.pay_way !== PayWay.X402) return undefined;
      return resolveX402PaymentError({ metadata: this.order.metadata || {} }, this.$t.bind(this), 'order');
    }
  },
  watch: {
    id: 'onFetchData',
    accountToken: 'onFetchData',
    order: {
      handler(val, oldVal) {
        if (val?.state === OrderState.PAID || val?.state === OrderState.FINISHED) {
          // Fire once on the PENDING→PAID transition (the polling watcher
          // re-runs on every refresh tick).
          if (oldVal?.state !== OrderState.PAID && oldVal?.state !== OrderState.FINISHED) {
            track('payment_success', {
              order_id: val?.id,
              pay_way: val?.pay_way,
              service: val?.application?.service?.alias,
              amount: val?.price
            });
          }
          this.x402Session = undefined;
          if (val.state === OrderState.FINISHED && this.redirect && oldVal?.state !== OrderState.FINISHED) {
            const version = this.orderVersion;
            setTimeout(() => {
              if (version === this.orderVersion && this.order?.state === OrderState.FINISHED && this.redirect) {
                window.location.replace(this.redirect.toString());
              }
            }, 2000);
          }
          return;
        }
        if (val?.state && val.state !== OrderState.PENDING && val.state !== OrderState.FAILED) {
          this.x402Session = undefined;
        }
      },
      deep: true
    },
    payWay(val) {
      if (val !== PayWay.X402) {
        this.x402Session = undefined;
      }
    }
  },
  mounted() {
    document.addEventListener('visibilitychange', this.visibilityChanged);
    void this.onFetchData();
  },
  beforeUnmount() {
    this.orderVersion++;
    this.stopOrderPolling();
    document.removeEventListener('visibilitychange', this.visibilityChanged);
  },
  methods: {
    getPriceString,
    formatCredits(value: number): string {
      if (!Number.isFinite(value)) return '0';
      return Number.isInteger(value) ? String(value) : value.toFixed(2);
    },
    payWayLabel(payWay: string): string {
      switch (payWay) {
        case PayWay.WechatPay:
          return this.$t('order.title.wechatPay') as string;
        case PayWay.Stripe:
          return this.$t('order.title.stripe') as string;
        case PayWay.Card:
        case PayWay.Airwallex:
          return this.$t('order.title.card') as string;
        case PayWay.AliPay:
          return this.$t('order.title.aliPay') as string;
        case PayWay.X402:
          return this.$t('order.title.x402') as string;
        case PayWay.PayPal:
          return this.$t('order.title.paypal') as string;
        default:
          return payWay;
      }
    },
    payWayTagType(_payWay: string): 'success' | 'info' {
      return 'info';
    },
    confirmOrder(id: string): Promise<IOrderDetailResponse> {
      // Manual confirmation, a native completion and the timer can coincide.
      if (this.confirmation) return this.confirmation;
      const request = orderOperator
        .refresh(id, this.paypalPayerId)
        .then(({ data }) => data)
        .finally(() => {
          if (this.confirmation === request) this.confirmation = undefined;
        });
      this.confirmation = request;
      return request;
    },
    async onConfirm() {
      const version = this.orderVersion;
      try {
        const data = await this.confirmOrder(this.id);
        if (version !== this.orderVersion) return;
        this.order = data;
        this.confirmationRequired = false;
        if (!awaitingPayment(data.state)) this.stopOrderPolling();
      } catch {
        if (version === this.orderVersion) ElMessage.error(this.$t('order.message.updateFailed'));
      }
    },
    startOrderPolling(delay = POLL_INITIAL_DELAY_MS) {
      this.pollVersion++;
      clearTimeout(this.pollTimer);
      this.polling = true;
      this.pollAttempts = 0;
      if (!document.hidden) this.pollTimer = window.setTimeout(this.pollPayment, delay);
    },
    async pollPayment() {
      if (!this.polling || document.hidden) return;
      clearTimeout(this.pollTimer);
      // A newer tick waiting for the same request takes over scheduling.
      const version = ++this.pollVersion;
      if (!this.confirmation) this.pollAttempts++;
      try {
        const data = await this.confirmOrder(this.id);
        if (version !== this.pollVersion) return;
        this.order = data;
        this.confirmationRequired = false;
        if (!awaitingPayment(data.state)) {
          this.stopOrderPolling();
          return;
        }
      } catch (error) {
        if (version !== this.pollVersion) return;
        if (isAxiosError(error) && [401, 403, 404].includes(error.response?.status || 0)) {
          this.stopOrderPolling();
          return;
        }
      }
      if (this.pollAttempts >= MAX_ORDER_POLL_ATTEMPTS) {
        this.stopOrderPolling();
        return;
      }
      const delay = POLL_INTERVAL_MS * (this.pollAttempts < 4 ? 1 : this.pollAttempts < 8 ? 2 : 4);
      this.pollTimer = window.setTimeout(this.pollPayment, delay);
    },
    stopOrderPolling() {
      this.pollVersion++;
      this.polling = false;
      this.paying = false;
      clearTimeout(this.pollTimer);
    },
    visibilityChanged() {
      if (!this.polling) return;
      this.pollVersion++;
      clearTimeout(this.pollTimer);
      if (!document.hidden) void this.pollPayment();
    },
    async onFetchData() {
      const version = ++this.orderVersion;
      this.stopOrderPolling();
      this.order = undefined;
      this.confirmation = undefined;
      this.confirmationRequired = false;
      this.x402Session = undefined;
      this.payWay = isIOS() ? PayWay.Apple : PayWay.WechatPay;
      this.prepaying = false;
      this.loading = true;
      const id = this.id;
      try {
        if (!id || !this.accountToken) return;
        const { data } = await orderOperator.get(id);
        if (version !== this.orderVersion || !('user_id' in data)) return;
        this.order = data;
        if (data.pay_way) this.payWay = data.pay_way as PayWay;
        const paypalReturn = !!this.paypalPayerId;
        const airwallexReturn = data.pay_way === PayWay.Airwallex && this.$route.query.airwallex_return === 'success';
        const pending = data.state === OrderState.PENDING;
        if (
          (pending && this.pastDeadline) ||
          (awaitingPayment(data.state) && (paypalReturn || airwallexReturn)) ||
          (airwallexReturn && data.state === OrderState.FINISHED)
        ) {
          this.confirmationRequired = true;
          await this.onConfirm();
          if (version === this.orderVersion && airwallexReturn && !this.confirmationRequired) {
            const query = { ...this.$route.query };
            delete query.airwallex_return;
            void this.$router.replace({ query, hash: this.$route.hash });
          }
          if (version !== this.orderVersion || this.confirmationRequired) return;
          if ((paypalReturn || airwallexReturn) && awaitingPayment(this.order?.state)) this.startOrderPolling();
          return;
        }
        if (isIOS() && pending && (!data.pay_way || data.pay_way === PayWay.Apple)) {
          const quote = await orderOperator.pay(id, { pay_way: PayWay.Apple });
          if (version === this.orderVersion) this.order = quote.data;
        }
      } catch {
        if (version === this.orderVersion) this.order = undefined;
      } finally {
        if (version === this.orderVersion) this.loading = false;
      }
    },
    onRepay() {
      if (this.confirmation || this.confirmationRequired || this.prepaying) return;
      if (this.payWay === PayWay.Apple || this.order?.pay_way === PayWay.Airwallex) {
        this.onPay();
        return;
      }
      if (this.payWay === PayWay.X402) {
        this.x402Session = undefined;
      }
      this.paying = true;
      if (this.payWay !== PayWay.X402) this.startOrderPolling(0);
    },
    selectedPayWay(): PayWay {
      if (this.order?.pay_way === PayWay.Airwallex) return PayWay.Airwallex;
      return this.payWay === PayWay.Card ? PayWay.Airwallex : this.payWay || PayWay.WechatPay;
    },
    onPay() {
      if (this.prepaying || this.confirmation || this.confirmationRequired || this.pastDeadline) return;
      const version = this.orderVersion;
      this.prepaying = true;
      if (this.payWay === PayWay.X402) {
        this.x402Session = undefined;
      }
      // PayBackend always issues a Native QR for WeChat Pay (our merchant
      // has no JSAPI/H5 enabled), so the surface field is omitted there.
      // AliPay's backend serves Page (PC) vs Wap (mobile) based on `surface`,
      // so the field is required to keep mobile users out of the desktop form.
      // Android Stripe uses the native PaymentSheet, which needs a
      // PaymentIntent (not a PaymentLink). The backend routes on this hint.
      const selectedPayWay = this.selectedPayWay();
      const payload: Record<string, unknown> = { pay_way: selectedPayWay };
      if (selectedPayWay === PayWay.Airwallex && supportsAirwallexPaymentIntent()) {
        payload.payment_contract = 'airwallex_payment_intent';
      }
      if (selectedPayWay === PayWay.AliPay) {
        payload.surface = getPaymentSurface();
      } else if (selectedPayWay === PayWay.Stripe && isAndroid()) {
        payload.surface = 'android';
      }
      orderOperator
        .pay(this.id, payload as unknown as IOrderPayRequest)
        .then(async ({ data }: { data: IOrderPayResponse }) => {
          if (version !== this.orderVersion) return;
          this.prepaying = false;
          const { payment, ...orderData } = data;
          if (orderData?.id) {
            this.order = orderData;
            this.payWay = (orderData.pay_way || this.payWay) as PayWay;
          }
          if (selectedPayWay === PayWay.Airwallex && payment) {
            this.startOrderPolling();
            await redirectToAirwallexCheckout(payment);
            return;
          }
          if (this.payWay === PayWay.X402 && data) {
            const sessionCandidate = data as unknown as Record<string, any>;
            if (Array.isArray(sessionCandidate.accepts) && sessionCandidate.accepts.length > 0) {
              this.x402Session = sessionCandidate;
            }
          }
          if ((this.order && this.order.price && this.order.price > 0) || this.payWay === PayWay.X402) {
            this.paying = true;
            if (this.payWay !== PayWay.Apple && this.payWay !== PayWay.X402) this.startOrderPolling();
          } else {
            // Free orders are fulfilled by pay(); its response can still contain the pre-payment row.
            this.confirmationRequired = true;
            await this.onConfirm();
          }
        })
        .catch((error: any) => {
          if (version !== this.orderVersion) return;
          this.prepaying = false;
          this.stopOrderPolling();
          const session = error?.response?.data;
          if (this.payWay === PayWay.X402 && isX402Challenge(error)) {
            this.x402Session = session;
            this.paying = true;
            return;
          }
        });
    }
  }
});
</script>

<style lang="scss" scoped>
.el-card {
  min-height: 500px;
}
.order {
  padding-top: 50px;
  .price-block {
    display: inline-flex;
    flex-direction: column;
    gap: 4px;
  }
  .price-line {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 12px;
  }
  .price {
    font-size: 20px;
    font-weight: bold;
    &.original {
      font-size: 16px;
      font-weight: 500;
      color: var(--el-text-color-secondary);
      text-decoration: line-through;
    }
    &.current {
      font-size: 24px;
    }
    &.unfree {
      color: #ff5441;
    }
    &.free {
      color: #29c287;
    }
  }

  .discount-hint {
    margin: 0;
    font-size: 13px;
    color: var(--el-text-color-secondary);
  }
}
.payways {
  display: flex;
  flex-wrap: wrap;
  @media only screen and (max-width: 1300px) {
    gap: 8px;
  }
  .payway {
    cursor: pointer;
    min-width: 150px;
    font-size: 13px;
    padding: 0 18px;
    height: 40px;
    border: 2px solid var(--el-border-color);
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    line-height: 1;
    @media only screen and (max-width: 1300px) {
      border-radius: 10px;

      &.active {
        border: 2px solid var(--el-color-primary);
        border-radius: 10px;
      }
    }
    @media only screen and (min-width: 1301px) {
      &:first-child {
        border-top-left-radius: 10px;
        border-bottom-left-radius: 10px;
      }
      &:last-child {
        border-top-right-radius: 10px;
        border-bottom-right-radius: 10px;
      }
      &:not(:last-child) {
        border-right: none;
      }
      &.active {
        border-top: 2px solid var(--el-color-primary);
        border-right: 2px solid var(--el-color-primary);
        border-bottom: 2px solid var(--el-color-primary);
        border-left: 2px solid var(--el-color-primary);
        & + .payway {
          border-left: none;
        }
      }
    }
  }
  .payname {
    display: inline-block;
    font-size: 13px;
    font-weight: 500;
  }

  .payicon {
    width: 20px;
    height: 20px;
    display: inline-block;
    background-position: center;
    background-repeat: no-repeat;
    &.wechatpay {
      width: 22px;
      height: 22px;
      background-image: url(//midas.gtimg.cn/enterprise/images/ep_new_sprites@2x.png);
      background-size: 60px 250px;
      background-position: 0 -50px;
    }
    &.stripe {
      width: 22px;
      height: 22px;
      background-image: url(//cdn.acedata.cloud/2023-08-27-164440.png);
      background-size: contain;
    }
    &.alipay {
      width: 22px;
      height: 22px;
      background-image: url(//cdn.acedata.cloud/alipay.webp);
      background-size: contain;
    }
    &.card {
      width: 22px;
      height: 22px;
      background-image: url(//cdn.acedata.cloud/jensvf.png);
      background-size: contain;
    }
    &.x402 {
      width: 22px;
      height: 22px;
      background-image: url(https://cdn.acedata.cloud/mf6rzl.jpg);
      background-size: contain;
      border-radius: 4px;
    }
    &.paypal {
      width: 22px;
      height: 22px;
      background-image: url(https://cdn.acedata.cloud/u3ffao.png);
      background-size: contain;
    }
  }
}

.btn-pay {
  width: 150px;
}
</style>
