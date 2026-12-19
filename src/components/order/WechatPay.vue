<template>
  <el-dialog :model-value="visible" :title="$t('application.title.buyService')" :width="dialogWidth" center>
    <!-- Mobile browser outside WeChat: render the Native QR plus a guide telling the -->
    <!-- user to save / screenshot it, then open WeChat -> Scan -> Album to pay. Still -->
    <!-- expose Copy Link as a fallback for users who prefer URL-based hand-off.       -->
    <div v-if="isMobileOutsideWechat" class="wechat-pay-mobile text-center py-[20px] px-[10px]">
      <p class="text-[14px] mb-3 leading-relaxed">
        {{ $t('order.message.wechatPayMobileScanTip') }}
      </p>
      <qr-code
        v-if="modelValue?.pay_url"
        :value="modelValue?.pay_url"
        :size="220"
        class="qrcode m-auto mb-3"
        type="image/png"
        :color="{ dark: '#000000', light: '#ffffff' }"
      />
      <p class="text-[12px] text-gray-500 mb-4 leading-relaxed">
        {{ $t('order.message.wechatPayMobileHint') }}
      </p>
      <el-button
        v-if="payPageUrl"
        size="default"
        round
        class="w-[220px]"
        :aria-label="copied ? $t('common.message.copied') : $t('order.button.copyPayLink')"
        @click="onCopyLink"
      >
        <success-icon v-if="copied" class="mr-1" size="1em" aria-hidden="true" focusable="false" />
        <copy-icon v-else class="mr-1" size="1em" aria-hidden="true" focusable="false" />
        {{ copied ? $t('common.message.copied') : $t('order.button.copyPayLink') }}
      </el-button>
    </div>

    <!-- Mobile inside WeChat — long-press the Native QR to recognise and pay. -->
    <!-- The same `weixin://wxpay/bizpayurl?pr=…` Native URL the desktop QR encodes also  -->
    <!-- works in mobile WeChat: long-press the image and the WeChat client opens the pay -->
    <!-- sheet directly. So we render the QR mobile-friendly (single column, no PC tutorial -->
    <!-- image) and tell the user to long-press. No JSAPI / openid required.               -->
    <div v-else-if="isMobileInsideWechat" class="wechat-pay-longpress text-center py-[20px] px-[10px]">
      <p class="text-[14px] mb-4 leading-relaxed">
        {{ $t('order.message.wechatPayLongPressTip') }}
      </p>
      <qr-code
        v-if="modelValue?.pay_url"
        :value="modelValue?.pay_url"
        :size="240"
        class="qrcode mx-auto"
        type="image/png"
        :color="{ dark: '#000000', light: '#ffffff' }"
      />
    </div>

    <!-- PC / desktop — original QR code layout -->
    <el-row v-else class="paycodes py-[30px] w-[500px] mx-auto">
      <el-col :span="12">
        <div class="paycode wechat">
          <qr-code
            v-if="modelValue?.pay_url"
            :value="modelValue?.pay_url"
            :size="200"
            class="qrcode m-auto w-[200px] h-[200px]"
            type="image/png"
            :color="{ dark: '#000000', light: '#ffffff' }"
          />
          <p
            class="help-text block bg-[#00c800] text-white text-[14px] h-[35px] w-[240px] text-center leading-[35px] mt-[10px] mx-auto"
          >
            {{ $t('order.message.wechatPayHelp') }}
          </p>
        </div>
      </el-col>
      <el-col :span="12">
        <div class="help-img">
          <img src="https://midas.gtimg.cn/enterprise/images/ep_sys_wx_tip.jpg" />
        </div>
      </el-col>
    </el-row>
  </el-dialog>
</template>

<script lang="ts">
import { orderOperator } from '@/operators';
import { defineComponent } from 'vue';
import { ElDialog, ElRow, ElCol, ElButton, ElMessage } from 'element-plus';
import QrCode from 'vue-qrcode';
import copy from 'copy-to-clipboard';
import { CopyIcon, SuccessIcon } from '@acedatacloud/core/icons/components';
import { IOrder, IOrderDetailResponse, OrderState } from '@/models';
import { isInWeChat, isMobileBrowser } from '@/utils/wechat';

interface IData {
  refreshTimer: number | undefined;
  copied: boolean;
  copiedTimer: number | undefined;
}

export default defineComponent({
  name: 'PayOrderDialog',
  components: {
    ElDialog,
    ElButton,
    CopyIcon,
    QrCode,
    ElRow,
    ElCol,
    SuccessIcon
  },
  props: {
    modelValue: {
      type: Object as () => IOrder,
      required: true
    },
    visible: {
      type: Boolean,
      required: false,
      default: false
    }
  },
  emits: ['hide', 'update:modelValue'],
  data(): IData {
    return {
      refreshTimer: undefined,
      copied: false,
      copiedTimer: undefined
    };
  },
  computed: {
    isMobileOutsideWechat(): boolean {
      return isMobileBrowser() && !isInWeChat();
    },
    isMobileInsideWechat(): boolean {
      return isMobileBrowser() && isInWeChat();
    },
    payPageUrl(): string {
      // Always copy the public anonymous /orders/:id link (not the current console
      // URL) so the recipient can complete payment without logging in.
      const id = this.modelValue?.id;
      if (!id || typeof window === 'undefined') {
        return '';
      }
      return `${window.location.origin}/orders/${id}`;
    },
    dialogWidth(): string {
      // Tighter dialog for any of the phone-sized views; keep 500px only for PC QR.
      if (this.isMobileOutsideWechat || this.isMobileInsideWechat) {
        return '90%';
      }
      return '500px';
    }
  },
  mounted() {
    this.onRefresh();
  },
  unmounted() {
    if (this.refreshTimer) {
      clearTimeout(this.refreshTimer);
    }
    if (this.copiedTimer) {
      clearTimeout(this.copiedTimer);
    }
  },
  methods: {
    onRefresh() {
      if (this.modelValue.state === OrderState.FINISHED) return;
      if (!this.modelValue.id) {
        console.error('id does not exist');
        return;
      }
      orderOperator
        .refresh(this.modelValue.id)
        .then(({ data: data }: { data: IOrderDetailResponse }) => {
          // if not paid, check for next loop
          if (data.state !== OrderState.PAID && data.state !== OrderState.FINISHED) {
            this.refreshTimer = window.setTimeout(() => {
              this.onRefresh();
            }, 2000);
          } else {
            // paid, just notify parent, and hide the dialog
            this.$emit('hide');
          }
          this.$emit('update:modelValue', data);
        })
        .catch(() => {
          this.refreshTimer = window.setTimeout(() => {
            this.onRefresh();
          }, 2000);
        });
    },
    async onCopyLink() {
      const url = this.payPageUrl;
      if (!url) {
        return;
      }
      let ok = false;
      try {
        // copy-to-clipboard v4 returns Promise<boolean>; v3 returned boolean.
        // `await` works for both so this stays robust across versions.
        ok = await copy(url, { debug: false });
      } catch {
        ok = false;
      }
      if (ok) {
        this.copied = true;
        if (this.copiedTimer) {
          clearTimeout(this.copiedTimer);
        }
        this.copiedTimer = window.setTimeout(() => {
          this.copied = false;
        }, 3000);
      } else {
        ElMessage.error(String(this.$t('common.message.copyFailed') || 'Copy failed'));
      }
    }
  }
});
</script>
