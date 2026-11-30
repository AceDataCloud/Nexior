<template>
  <div>
    <!-- Model Selection -->
    <div class="scenario-option-row mb-3">
      <span class="text-sm font-bold">{{ $t('suno.name.model') }}</span>
      <el-select
        v-model="model"
        :disabled="$store.state.suno?.config?.action === 'inspo'"
        class="model-select"
        size="default"
        :aria-label="$t('suno.name.model')"
        :placeholder="$t('suno.placeholder.select')"
      >
        <el-option v-for="item in options" :key="item.value" :label="item.value" :value="item.value">
          <div class="model-option">
            <div class="model-option-left">
              <span class="model-option-name">{{ item.value }}</span>
            </div>
            <span class="model-option-desc">{{ item.desc }}</span>
          </div>
        </el-option>
      </el-select>
    </div>

    <!-- Instrumental Toggle (custom mode only) -->
    <div class="flex items-center justify-between mb-3">
      <span class="text-sm font-bold">{{ $t('suno.name.instrumental') }}</span>
      <el-switch v-model="instrumental" />
    </div>
  </div>
</template>

<script lang="ts">
import { defineComponent } from 'vue';
import { ElSelect, ElOption, ElSwitch } from 'element-plus';
import { resolveSunoModel, SUNO_MODELS } from '@/constants/suno';

export default defineComponent({
  name: 'TypeSelector',
  components: {
    ElSelect,
    ElOption,
    ElSwitch
  },
  data() {
    return {
      options: SUNO_MODELS.map((value, index) => ({
        value,
        desc: this.$t(['suno.model.v6desc', 'suno.model.v6wilddesc', 'suno.model.v6minidesc'][index])
      }))
    };
  },
  computed: {
    custom: {
      get() {
        return this.$store.state.suno?.config?.custom || false;
      },
      set(val: boolean) {
        this.$store.commit('suno/setConfig', {
          ...this.$store.state.suno?.config,
          custom: val
        });
      }
    },
    instrumental: {
      get() {
        return this.$store.state.suno?.config?.instrumental || false;
      },
      set(val: boolean) {
        this.$store.commit('suno/setConfig', {
          ...this.$store.state.suno?.config,
          instrumental: val
        });
      }
    },
    model: {
      get() {
        return this.$store.state.suno?.config?.model;
      },
      set(val: string) {
        this.$store.commit('suno/setConfig', {
          ...this.$store.state.suno?.config,
          model: val
        });
      }
    }
  },
  mounted() {
    const model = resolveSunoModel(this.model);
    if (this.model !== model) this.model = model;
  }
});
</script>

<style lang="scss" scoped>
.model-option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  padding: 2px 0;
}

.model-option-left {
  display: flex;
  align-items: center;
  gap: 6px;
}

.model-option-name {
  font-weight: 500;
}

.model-option-desc {
  font-size: 12px;
  color: var(--el-text-color-placeholder);
  margin-left: 8px;
  white-space: nowrap;
}
</style>
