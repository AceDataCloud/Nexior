<template>
  <div class="space-y-4">
    <div class="field">
      <span class="label">{{ $t('wan.name.ratio') }}</span
      ><el-select v-model="ratio" :disabled="fixedRatio"
        ><el-option v-for="x in ratios" :key="x" :label="x" :value="x"
      /></el-select>
    </div>
    <div class="field">
      <span class="label">{{ $t('wan.name.duration') }}</span
      ><el-input-number
        v-model="duration"
        :min="-1"
        :max="happyWan ? 45 : 30"
        :disabled="mode === 'edit' && happyWan"
      />
    </div>
    <template v-if="happyWan">
      <div class="field">
        <span class="label">{{ $t('seedance.name.taskType') }}</span>
        <el-select v-model="mode"
          ><el-option v-for="x in modes" :key="x" :label="$t('seedance.taskType.' + x)" :value="x"
        /></el-select>
      </div>
      <div class="field">
        <span class="label">{{ $t('seedance.name.outputFormat') }}</span>
        <el-select v-model="format"
          ><el-option v-for="x in ['mp4', 'mov']" :key="x" :label="x.toUpperCase()" :value="x"
        /></el-select>
      </div>
      <el-checkbox v-model="lastFrame">{{ $t('seedance.name.returnLastFrame') }}</el-checkbox>
    </template>
    <el-checkbox v-model="audio">{{ $t('wan.name.audio') }}</el-checkbox>
  </div>
</template>
<script lang="ts">
import { defineComponent } from 'vue';
import { isHappyWan } from '@/constants/wan';
import { ElSelect, ElOption, ElInputNumber, ElCheckbox } from 'element-plus';
export default defineComponent({
  name: 'Wan3Options',
  components: { ElSelect, ElOption, ElInputNumber, ElCheckbox },
  data: () => ({ modes: ['auto', 'reference', 'edit', 'extend'] }),
  computed: {
    happyWan(): boolean {
      return isHappyWan(this.$store.state.wan?.config?.model);
    },
    ratios(): string[] {
      const ratios = ['adaptive', '16:9', '4:3', '1:1', '3:4', '9:16'];
      return this.happyWan ? [...ratios, '21:9'] : ratios;
    },
    mode: {
      get(): string {
        return this.$store.state.wan?.config?.reference_task_type || 'auto';
      },
      set(reference_task_type: string) {
        this.set({ reference_task_type });
      }
    },
    fixedRatio(): boolean {
      return this.happyWan && ['edit', 'extend'].includes(this.mode);
    },
    format: {
      get(): string {
        return this.$store.state.wan?.config?.output_format || 'mp4';
      },
      set(output_format: string) {
        this.set({ output_format });
      }
    },
    lastFrame: {
      get(): boolean {
        return this.$store.state.wan?.config?.return_last_frame === true;
      },
      set(return_last_frame: boolean) {
        this.set({ return_last_frame });
      }
    },
    ratio: {
      get(): string {
        return this.fixedRatio ? 'adaptive' : this.$store.state.wan?.config?.ratio || 'adaptive';
      },
      set(ratio: string) {
        this.set({ ratio });
      }
    },
    duration: {
      get(): number {
        return this.happyWan && this.mode === 'edit'
          ? -1
          : (this.$store.state.wan?.config?.duration ?? (this.happyWan ? -1 : 5));
      },
      set(duration: number) {
        this.set({ duration: duration < 2 ? -1 : duration });
      }
    },
    audio: {
      get(): boolean {
        return this.$store.state.wan?.config?.audio !== false;
      },
      set(audio: boolean) {
        this.set({ audio });
      }
    }
  },
  methods: {
    set(value: object) {
      this.$store.commit('wan/setConfig', { ...this.$store.state.wan?.config, ...value });
    }
  }
});
</script>
<style scoped>
.field {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.label {
  font-size: 14px;
  font-weight: 700;
}
</style>
