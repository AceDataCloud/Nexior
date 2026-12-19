<template>
  <el-dialog
    :model-value="visible"
    :title="$t('application.title.buyService')"
    width="500px"
    center
    @close="$emit('hide')"
  >
    <p class="text-center">
      {{ $t('order.message.buyInExternalUrl') }}
    </p>
  </el-dialog>
</template>

<script lang="ts">
import { defineComponent } from 'vue';
import { ElDialog } from 'element-plus';
import { IOrder } from '@/models';
import { isAndroid } from '@/utils';

interface IData {
  androidSheetLaunched: boolean;
}

export default defineComponent({
  name: 'PayOrderDialog',
  components: {
    ElDialog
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
  emits: ['hide', 'confirm'],
  data(): IData {
    return {
      androidSheetLaunched: false
    };
  },
  watch: {
    visible: {
      handler(val) {
        if (!val) {
          this.androidSheetLaunched = false;
          return;
        }
        const clientSecret = this.modelValue?.metadata?.stripe_client_secret as string | undefined;
        // Android native flow: pay_url is empty; payment is collected via
        // the in-app Stripe PaymentSheet using the PaymentIntent client_secret
        // returned by PayBackend.
        if (isAndroid() && clientSecret) {
          this.launchNativePaymentSheet(clientSecret).catch((err) => {
            console.error('Stripe PaymentSheet failed', err);
            this.$emit('hide');
          });
          return;
        }
        if (this.modelValue.pay_url) {
          window.open(this.modelValue.pay_url, '_blank');
        }
      }
    }
  },
  methods: {
    async launchNativePaymentSheet(clientSecret: string) {
      if (this.androidSheetLaunched) return;
      this.androidSheetLaunched = true;
      const publishableKey = import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY as string | undefined;
      if (!publishableKey) {
        console.error('VITE_STRIPE_PUBLISHABLE_KEY is not configured');
        return;
      }
      // Dynamic import keeps the plugin out of the web bundle for
      // browsers / iOS, where it would never be invoked.
      const { Stripe, PaymentSheetEventsEnum } = await import('@capacitor-community/stripe');
      await Stripe.initialize({ publishableKey });
      await Stripe.createPaymentSheet({
        paymentIntentClientSecret: clientSecret,
        merchantDisplayName: 'AceData'
      });
      const { paymentResult } = await Stripe.presentPaymentSheet();
      if (!this.visible) return;
      this.$emit(paymentResult === PaymentSheetEventsEnum.Completed ? 'confirm' : 'hide');
    }
  }
});
</script>

<style lang="scss" scoped>
.paycodes {
  padding: 30px 0;
  width: 500px;
  margin: auto;
}
</style>
