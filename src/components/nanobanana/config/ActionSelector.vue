<template>
  <div class="scenario-option-row">
    <div class="flex items-center">
      <h2 class="scenario-field-label">{{ $t('nanobanana.name.task') }}</h2>
      <info-icon :content="actionDescription" />
    </div>
    <el-select
      v-model="value"
      :aria-label="$t('nanobanana.name.task')"
      :placeholder="$t('nanobanana.placeholder.select')"
    >
      <el-option v-for="item in options" :key="item.value" :label="item.label" :value="item.value" />
    </el-select>
  </div>
</template>

<script lang="ts">
import { defineComponent } from 'vue';
import { ElSelect, ElOption } from 'element-plus';
import { NANOBANANA_DEFAULT_ACTION } from '@/constants';
import InfoIcon from '@/components/common/InfoIcon.vue';

export default defineComponent({
  name: 'ActionSelector',
  components: {
    ElSelect,
    ElOption,
    InfoIcon
  },
  props: {
    modelValue: {
      type: String,
      default: undefined
    }
  },
  emits: ['update:modelValue'],
  data() {
    return {
      options: [
        {
          value: 'generate',
          label: this.$t('nanobanana.name.generate')
        },
        {
          value: 'edit',
          label: this.$t('nanobanana.name.edits')
        }
      ]
    };
  },
  computed: {
    value: {
      get() {
        return this.$store.state.nanobanana?.config?.action;
      },
      set(val: string) {
        this.$store.commit('nanobanana/setConfig', {
          ...this.$store.state.nanobanana.config,
          action: val
        });
      }
    },
    actionDescription(): string {
      const fallback =
        'The action to generate the images. If generate, images are generated from the prompt; if edit, they are edited based on the prompt and uploaded images.';
      return (this as any).$te('nanobanana.description.action')
        ? (this.$t('nanobanana.description.action') as string)
        : fallback;
    }
  },
  mounted() {
    if (!this.value) {
      this.value = NANOBANANA_DEFAULT_ACTION;
    }
  }
});
</script>
