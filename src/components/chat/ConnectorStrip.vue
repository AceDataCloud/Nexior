<template>
  <div v-if="showOfficialTools && strip.visible.length" class="connector-strip">
    <el-tooltip
      v-for="connector in strip.visible"
      :key="connector.id"
      :content="chipLabel(connector)"
      :trigger="['hover', 'focus']"
      :trigger-keys="[]"
      placement="top"
    >
      <button
        type="button"
        class="connector-chip"
        :class="{ 'connector-suggested': !connector.installed }"
        :aria-label="chipLabel(connector)"
        @click="onOpen(connector.installed ? undefined : connector.identifier)"
      >
        <img class="connector-icon" :src="connector.icon_url" alt="" loading="lazy" />
      </button>
    </el-tooltip>
    <el-tooltip
      v-if="strip.overflow"
      :content="$t('chat.composer.connections')"
      :trigger="['hover', 'focus']"
      :trigger-keys="[]"
      placement="top"
    >
      <button
        type="button"
        class="connector-chip connector-more"
        :aria-label="`${$t('chat.composer.connections')} +${strip.overflow}`"
        @click="onOpen()"
      >
        +{{ strip.overflow }}
      </button>
    </el-tooltip>
  </div>
</template>

<script lang="ts">
import { defineComponent } from 'vue';
import { ElTooltip } from 'element-plus';
import { clearComposerConnectorsCache, listComposerConnectors, type IComposerConnector } from './connectorCatalogCache';
import { isMainOfficial, isWeb, openConnectionsManager } from '@/utils';

const MAX_CONNECTORS = 5;
const PRIORITY_CONNECTORS = new Set(['google/gmail', 'microsoft/outlook']);

export default defineComponent({
  name: 'ConnectorStrip',
  components: {
    ElTooltip
  },
  data() {
    return {
      connectors: [] as IComposerConnector[],
      loadSeq: 0
    };
  },
  computed: {
    showOfficialTools(): boolean {
      return isMainOfficial() || !isWeb();
    },
    strip(): { visible: IComposerConnector[]; overflow: number } {
      const priority = this.connectors.filter((c) => PRIORITY_CONNECTORS.has(c.identifier));
      const others = this.connectors.filter((c) => !PRIORITY_CONNECTORS.has(c.identifier));
      const primary = [...priority, ...others.filter((c) => c.installed)];
      // Reserve a slot for +N only when an active connector would be hidden.
      const overflow = primary.length > MAX_CONNECTORS ? primary.length - (MAX_CONNECTORS - 1) : 0;
      const visible = [...primary, ...others.filter((c) => !c.installed)].slice(0, MAX_CONNECTORS - (overflow ? 1 : 0));
      // Keep the colored, connected icons together before the muted suggestions.
      visible.sort((a, b) => Number(b.installed) - Number(a.installed));
      return { visible, overflow };
    },
    userId(): string | null {
      return this.$store.getters.user?.id ?? null;
    }
  },
  watch: {
    userId() {
      this.connectors = [];
      void this.loadConnectors(true);
    }
  },
  mounted() {
    if (!this.showOfficialTools) return;
    void this.loadConnectors();
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  },
  beforeUnmount() {
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
  },
  methods: {
    chipLabel(connector: IComposerConnector): string {
      return connector.installed ? connector.name : this.$t('connection.method.dialogTitle', { name: connector.name });
    },
    async loadConnectors(force = false) {
      if (!this.showOfficialTools) return;
      const requestedUserId = this.userId;
      const seq = ++this.loadSeq;
      const list = await listComposerConnectors(requestedUserId, force);
      if (seq === this.loadSeq && this.userId === requestedUserId) {
        this.connectors = list;
      }
    },
    onVisibilityChange() {
      if (document.visibilityState === 'visible') {
        void this.loadConnectors(true);
      }
    },
    onOpen(identifier?: string) {
      // The manager is a same-tab route. Fetch fresh statuses when chat remounts.
      clearComposerConnectorsCache();
      openConnectionsManager(identifier, this.$router);
    }
  }
});
</script>

<style lang="scss" scoped>
.connector-strip {
  display: inline-flex;
  flex-direction: row;
  align-items: center;
  gap: 5px;
  .connector-chip {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    padding: 0;
    width: 20px;
    height: 20px;
    border-radius: 50%;
    overflow: hidden;
    cursor: pointer;
    background-color: var(--el-fill-color-light);
    border: 1px solid var(--el-border-color-lighter);
    transition:
      transform 0.12s ease,
      box-shadow 0.12s ease;
    &:hover {
      transform: translateY(-1px);
      box-shadow: 0 2px 6px rgba(0, 0, 0, 0.14);
    }
    &:focus-visible {
      outline: 2px solid var(--el-color-primary);
      outline-offset: 2px;
    }
    .connector-icon {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }
    &.connector-suggested .connector-icon {
      filter: grayscale(1);
      opacity: 0.65;
    }
    &.connector-more {
      font-size: 9px;
      font-weight: 600;
      letter-spacing: -0.3px;
      color: var(--el-text-color-secondary);
      background-color: var(--el-fill-color);
    }
  }
}
</style>
