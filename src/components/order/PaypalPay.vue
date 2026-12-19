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

export default defineComponent({
  name: 'PaypalPayOrderDialog',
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
  emits: ['hide'],
  watch: {
    visible: {
      handler(val) {
        if (val && this.modelValue.pay_url) {
          window.open(this.modelValue.pay_url, '_blank');
        }
      }
    }
  }
});
</script>
