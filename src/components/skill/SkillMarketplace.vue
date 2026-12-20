<template>
  <section ref="marketRoot" class="marketplace" :class="{ compact }">
    <div class="market-sources" role="tablist" :aria-label="$t('skill.marketplace.sources')">
      <button
        v-for="source in sourceCards"
        :key="source.key"
        type="button"
        role="tab"
        class="source-tab"
        :class="[source.key, { active: selectedSource === source.key }]"
        :aria-selected="selectedSource === source.key"
        @click="selectSource(source.key)"
      >
        <span>{{ source.name }}</span>
        <span v-if="source.key === 'catalog' && catalogTotal" class="source-count">{{ catalogTotal }}</span>
        <meta-tag
          v-if="source.key === 'skills-sh' && unavailableSources.has(source.key)"
          density="compact"
          tone="neutral"
          >{{ $t('skill.marketplace.notConnectedShort') }}</meta-tag
        >
      </button>
    </div>

    <p class="market-intro">{{ $t(`skill.marketplace.source.${selectedSource}`) }}</p>

    <div v-if="loadError !== 'not_configured'" class="market-toolbar">
      <form class="market-search" @submit.prevent="search">
        <el-input
          v-model="query"
          clearable
          :placeholder="$t('skill.marketplace.search')"
          :aria-label="$t('skill.marketplace.search')"
          @clear="search"
        >
          <template #prefix><search-icon :size="16" aria-hidden="true" /></template>
        </el-input>
        <el-button native-type="submit">{{ $t('skill.marketplace.searchButton') }}</el-button>
      </form>
      <el-select
        v-if="selectedSource === 'catalog'"
        v-model="namespace"
        clearable
        class="market-sort"
        :placeholder="$t('skill.directory.allPublishers')"
        :aria-label="$t('skill.directory.allPublishers')"
        @change="onPublisherChange"
      >
        <el-option
          v-for="publisher in publishers"
          :key="publisher.namespace"
          :label="publisher.label"
          :value="publisher.namespace"
        />
      </el-select>
      <el-select
        v-if="selectedSource === 'catalog' && categories.length"
        v-model="category"
        clearable
        class="market-sort"
        :placeholder="$t('skill.marketplace.allCategories')"
        :aria-label="$t('skill.marketplace.allCategories')"
        @change="resetAndLoad"
      >
        <el-option v-for="item in categories" :key="item" :label="item" :value="item" />
      </el-select>
      <el-select
        v-if="sourceDefaults[selectedSource].popularLabel && !(selectedSource === 'clawhub' && appliedQuery)"
        v-model="sort"
        class="market-sort"
        :aria-label="$t('skill.marketplace.sort')"
        @change="resetAndLoad"
      >
        <el-option :label="$t(sourceDefaults[selectedSource].popularLabel)" value="popular" />
        <el-option
          :label="$t(selectedSource === 'catalog' ? 'skill.marketplace.discovered' : 'skill.marketplace.updated')"
          value="recent"
        />
      </el-select>
    </div>
    <div v-if="selectedSource === 'skills-sh' && loadError !== 'not_configured'" class="market-collections">
      <filter-chip
        v-for="value in ['all-time', 'trending', 'hot', 'official']"
        :key="value"
        :selected="collection === value"
        @click="selectCollection(value)"
        >{{ $t(`skill.marketplace.collection.${value === 'all-time' ? 'all' : value}`) }}</filter-chip
      >
    </div>
    <div class="market-summary" aria-live="polite">
      <span v-if="selectedSource === 'catalog' && !loadError && !loading">
        {{ $t('skill.marketplace.results', { count: total }) }}
        <span v-if="total"> · {{ $t('skill.marketplace.showing', { start: pageStart, end: pageEnd }) }}</span>
      </span>
      <span v-else-if="selectedSource !== 'catalog' && !loadError && !loading && items.length">{{
        $t('skill.marketplace.externalPage', { page })
      }}</span>
      <a
        v-if="selectedSource !== 'catalog' && loadError !== 'not_configured'"
        :href="sourceDefaults[selectedSource].url"
        target="_blank"
        rel="noopener noreferrer"
        >{{ $t('skill.marketplace.visit') }} ↗</a
      >
    </div>
    <div v-if="loadError === 'not_configured'" class="market-empty">
      <marketplace-icon :size="32" aria-hidden="true" />
      <h3>{{ $t('skill.marketplace.notConnected') }}</h3>
      <p>{{ $t('skill.marketplace.notConnectedHint') }}</p>
      <a :href="sourceDefaults[selectedSource].url" target="_blank" rel="noopener noreferrer"
        >{{ $t('skill.marketplace.visit') }} ↗</a
      >
    </div>
    <div v-else-if="loadError" class="market-empty" role="alert">
      <p>{{ $t('skill.directory.loadFailed') }}</p>
      <el-button @click="load">{{ $t('skill.marketplace.retry') }}</el-button>
    </div>
    <div v-else-if="loading" class="market-grid card-gap" aria-busy="true">
      <div v-for="n in 6" :key="n" class="skill-card skeleton"><span /><span /><span /></div>
    </div>
    <div v-else-if="!items.length" class="market-empty">
      <marketplace-icon :size="32" aria-hidden="true" />
      <h3>{{ $t('skill.directory.empty') }}</h3>
      <p>{{ $t('skill.marketplace.emptyHint') }}</p>
    </div>
    <div v-else class="market-grid card-gap">
      <article v-for="item in items" :key="item.id" class="skill-card">
        <div class="skill-card-header">
          <span class="publisher-monogram" aria-hidden="true">{{ item.publisher.slice(0, 1).toUpperCase() }}</span>
          <div class="skill-identity">
            <button type="button" class="skill-title" @click="selectedItem = item">{{ item.name || item.slug }}</button>
            <span class="publisher" :title="item.publisher">{{ item.publisher }}</span>
          </div>
          <meta-tag v-if="item.installed" density="compact" tone="success">{{
            $t('skill.directory.installed')
          }}</meta-tag>
        </div>
        <p v-if="item.description" class="skill-description">{{ item.description }}</p>
        <div class="skill-card-footer">
          <span class="skill-metric" :title="metricLabel(item)">
            <strong>{{ formatCount(metricCount(item)) }}</strong> {{ metricLabel(item) }}
          </span>
          <button
            type="button"
            class="skill-details"
            :aria-label="$t('skill.marketplace.detailsFor', { name: item.name })"
            @click="selectedItem = item"
          >
            {{ $t('skill.marketplace.details') }} <chevron-right :size="14" aria-hidden="true" />
          </button>
        </div>
      </article>
    </div>
    <div v-if="selectedSource === 'catalog' && total > pageSize" class="market-pagination">
      <span>{{ $t('skill.marketplace.pageOf', { page, pages: Math.ceil(total / pageSize) }) }}</span>
      <el-pagination
        class="adc-pagination"
        background
        :current-page="page"
        :page-size="pageSize"
        :total="total"
        :pager-count="5"
        layout="prev, pager, next"
        @current-change="changePage"
      />
    </div>

    <el-pagination
      v-if="selectedSource !== 'catalog' && !loadError && (page > 1 || hasMore)"
      class="market-pagination adc-pagination"
      background
      :current-page="page"
      :page-count="hasMore ? page + 1 : page"
      :disabled="loading"
      layout="prev, next"
      @current-change="changePage"
    />

    <el-dialog
      :model-value="!!selectedItem"
      append-to-body
      width="min(760px, 94vw)"
      :title="selectedItem?.name"
      :close-on-click-modal="!installing"
      :show-close="!installing"
      @update:model-value="closeDetail"
    >
      <template v-if="selectedItem">
        <div class="detail-meta">
          <meta-tag>{{ selectedItem.publisher }}</meta-tag
          ><meta-tag>{{
            isCatalog(selectedItem) ? 'AceDataCloud' : sourceDefaults[selectedItem.marketplace as SourceKey]?.name
          }}</meta-tag
          ><meta-tag v-if="isCatalog(selectedItem) && selectedItem.license">{{ selectedItem.license }}</meta-tag>
        </div>
        <p class="detail-description">{{ selectedItem.description }}</p>
        <dl class="detail-facts">
          <div v-if="isCatalog(selectedItem) || selectedItem.source_url !== selectedItem.marketplace_url">
            <dt>{{ $t('skill.marketplace.repository') }}</dt>
            <dd>
              <a :href="selectedItem.source_url" target="_blank" rel="noopener noreferrer"
                >{{ selectedItem.source_repo }} ↗</a
              >
            </dd>
          </div>
          <div v-if="isCatalog(selectedItem)">
            <dt>{{ $t('skill.marketplace.synced') }}</dt>
            <dd>{{ formatDate(selectedItem.last_synced_at) }}</dd>
          </div>
          <div v-if="!isCatalog(selectedItem) && selectedItem.upstream_updated_at">
            <dt>{{ $t('skill.marketplace.updated') }}</dt>
            <dd>{{ formatDate(selectedItem.upstream_updated_at) }}</dd>
          </div>
          <div v-if="isCatalog(selectedItem) && restrictedSurfaces(selectedItem).length">
            <dt>{{ $t('skill.directory.surfaceHint') }}</dt>
            <dd>{{ restrictedSurfaces(selectedItem).join(', ') }}</dd>
          </div>
        </dl>
        <vue-markdown
          v-if="isCatalog(selectedItem)"
          class="detail-content"
          :source="selectedItem.content.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '')"
          sanitize
        />
        <p v-else-if="selectedItem.installable !== false" class="external-note">
          {{ $t('skill.marketplace.importHint') }}
        </p>
        <p v-else-if="selectedItem.marketplace !== 'skills-sh'" class="external-note">
          {{ $t('skill.marketplace.licenseBlocked') }}
        </p>
        <p v-if="installError" class="install-error" role="alert">{{ installError }}</p>
      </template>
      <template #footer>
        <div v-if="selectedItem" class="detail-actions">
          <a
            v-if="!isCatalog(selectedItem)"
            :href="selectedItem.marketplace_url"
            target="_blank"
            rel="noopener noreferrer"
            >{{ $t('skill.marketplace.originalListing') }} ↗</a
          >
          <el-button v-if="selectedItem.installed" disabled>{{ $t('skill.directory.installed') }}</el-button>
          <el-button v-else-if="!canInstall(selectedItem)" disabled>{{
            $t('skill.directory.notInstallable')
          }}</el-button>
          <el-button
            v-else-if="isCatalog(selectedItem) && !isSurfaceSupported(restrictedSurfaces(selectedItem))"
            disabled
            >{{ $t('skill.directory.surfaceUnavailable') }}</el-button
          >
          <el-button v-else type="primary" :loading="installing" @click="install(selectedItem)">{{
            $t(isCatalog(selectedItem) ? 'skill.directory.install' : 'skill.marketplace.import')
          }}</el-button>
        </div>
      </template>
    </el-dialog>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import i18n from '@/i18n';
import { ElButton, ElDialog, ElInput, ElMessage, ElOption, ElPagination, ElSelect } from 'element-plus';
import { FilterChip, MetaTag } from '@acedatacloud/core/components';
import { ChevronRight } from '@lucide/vue';
import { MarketplaceIcon, SearchIcon } from '@acedatacloud/core/icons/components';
import VueMarkdown from '@/components/common/VueMarkdown.vue';
import {
  skillCatalogOperator,
  skillMarketplaceOperator,
  type ISkillCatalogItem,
  type ISkillMarketplaceEntry
} from '@/operators/skill';
import { isSurfaceSupported } from '@/utils/skills/surfaceGate';

const props = defineProps<{ siteId?: string; compact?: boolean }>();
const emit = defineEmits<{ installed: [id: string] }>();
const marketRoot = ref<HTMLElement | null>(null);
const t = (key: string, params?: Record<string, unknown>) => i18n.global.t(key, params || {});
const locale = computed(() => i18n.global.locale as string);
type Item = ISkillCatalogItem | ISkillMarketplaceEntry;
const sourceDefaults = {
  catalog: { name: 'AceDataCloud', url: '', popularLabel: 'skill.marketplace.popularLocal' },
  'skills-sh': { name: 'skills.sh', url: 'https://skills.sh', popularLabel: '' },
  skillsmp: { name: 'SkillsMP', url: 'https://skillsmp.com', popularLabel: 'skill.marketplace.popularExternal' },
  clawhub: { name: 'ClawHub', url: 'https://clawhub.ai', popularLabel: 'skill.marketplace.mostDownloaded' }
};
type SourceKey = keyof typeof sourceDefaults;
const selectedSource = ref<SourceKey>('catalog');
const sourceCards = (Object.keys(sourceDefaults) as SourceKey[]).map((key) => ({ key, ...sourceDefaults[key] }));
const items = ref<Item[]>([]);
const selectedItem = ref<Item | null>(null);
const query = ref('');
const appliedQuery = ref('');
const sort = ref<'popular' | 'recent'>('popular');
const namespace = ref('');
const category = ref('');
const facets = ref<{ namespace: string; category: string; count: number }[]>([]);
const publishers = ref<{ namespace: string; label: string }[]>([]);
const categories = computed(() =>
  [
    ...new Set(
      facets.value.filter((item) => !namespace.value || item.namespace === namespace.value).map((item) => item.category)
    )
  ]
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b))
);
const collection = ref('all-time');
const pageSize = 24;
const page = ref(1);
const total = ref(0);
const catalogTotal = ref(0);
const pageStart = computed(() => (total.value ? (page.value - 1) * pageSize + 1 : 0));
const pageEnd = computed(() => Math.min(page.value * pageSize, total.value));
const hasMore = ref(false);
const loading = ref(false);
const installing = ref(false);
const loadError = ref('');
const installError = ref('');
const unavailableSources = ref(new Set<SourceKey>());
let requestId = 0;
const isCatalog = (item: Item): item is ISkillCatalogItem => 'identifier' in item;
const canInstall = (item: Item): item is ISkillCatalogItem | (ISkillMarketplaceEntry & { reference: string }) =>
  isCatalog(item) ? item.installable : item.installable !== false && !!item.reference;
const restrictedSurfaces = (item: ISkillCatalogItem) =>
  Array.isArray(item.frontmatter?.surfaces)
    ? item.frontmatter.surfaces.filter((s): s is string => typeof s === 'string')
    : [];
const metricCount = (item: Item) => (isCatalog(item) ? item.install_count : item.metric_count);
const externalMetricLabels: Record<ISkillMarketplaceEntry['metric'], string> = {
  stars: 'skill.marketplace.repoStars',
  installs: 'skill.marketplace.marketInstalls',
  downloads: 'skill.marketplace.marketDownloads'
};
const metricLabel = (item: Item) =>
  t(isCatalog(item) ? 'skill.marketplace.localInstalls' : externalMetricLabels[item.metric]);
const formatCount = (count: number) =>
  new Intl.NumberFormat(locale.value, { notation: 'compact', maximumFractionDigits: 1 }).format(count);
const formatDate = (date: string) =>
  new Intl.DateTimeFormat(locale.value, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(new Date(date));
async function loadPublishers() {
  try {
    const { data } = await skillCatalogOperator.categories();
    facets.value = data.namespaces;
    publishers.value = [
      ...new Map(
        data.namespaces.map((item) => [
          item.namespace,
          { namespace: item.namespace, label: item.publisher || item.namespace }
        ])
      ).values()
    ].sort((a, b) => a.label.localeCompare(b.label));
  } catch {
    /* Search remains available if publisher facets cannot load. */
  }
}
async function load() {
  const id = ++requestId;
  loading.value = true;
  loadError.value = '';
  try {
    const params = {
      namespace: namespace.value || undefined,
      category: category.value || undefined,
      q: appliedQuery.value || undefined,
      sort: sort.value,
      limit: pageSize,
      offset: (page.value - 1) * pageSize,
      site_id: props.siteId || undefined
    };
    if (selectedSource.value === 'catalog') {
      const { data } = await skillCatalogOperator.list(params);
      if (id !== requestId) return;
      items.value = data.items;
      total.value = data.total;
      if (!namespace.value && !category.value && !params.q) catalogTotal.value = data.total;
      hasMore.value = false;
    } else {
      const { data } = await skillMarketplaceOperator.list({
        q: params.q,
        sort: params.sort,
        site_id: params.site_id,
        page: page.value,
        marketplace: selectedSource.value,
        collection: selectedSource.value === 'skills-sh' ? collection.value : undefined
      });
      if (id !== requestId) return;
      items.value = data.items;
      total.value = 0;
      hasMore.value = data.has_more;
    }
    unavailableSources.value = new Set(
      [...unavailableSources.value].filter((source) => source !== selectedSource.value)
    );
  } catch (error) {
    if (id === requestId) {
      items.value = [];
      total.value = 0;
      hasMore.value = false;
      loadError.value = (error as { response?: { data?: { code?: string } } }).response?.data?.code || 'unavailable';
      if (loadError.value === 'not_configured') {
        unavailableSources.value = new Set([...unavailableSources.value, selectedSource.value]);
      }
    }
  } finally {
    if (id === requestId) loading.value = false;
  }
}
function resetAndLoad() {
  page.value = 1;
  void load();
}
function search() {
  appliedQuery.value = query.value.trim();
  resetAndLoad();
}
function onPublisherChange() {
  category.value = '';
  resetAndLoad();
}
function selectSource(key: SourceKey) {
  if (selectedSource.value === key) return;
  selectedSource.value = key;
  namespace.value = '';
  category.value = '';
  query.value = '';
  sort.value = 'popular';
  search();
}
function selectCollection(value: string) {
  collection.value = value;
  resetAndLoad();
}
function changePage(value: number) {
  page.value = value;
  void load();
  marketRoot.value?.closest('.marketplace-page-content, .market-dialog-content')?.scrollTo({ top: 0 });
}
function closeDetail(value: boolean) {
  if (!value && !installing.value) selectedItem.value = null;
}
watch(selectedItem, () => {
  installError.value = '';
});
watch(() => props.siteId, resetAndLoad);
async function install(item: Item) {
  if (installing.value || item.installed || !canInstall(item)) return;
  if (isCatalog(item) && !isSurfaceSupported(restrictedSurfaces(item))) return;
  installing.value = true;
  installError.value = '';
  try {
    const { data } = isCatalog(item)
      ? await skillCatalogOperator.install(item.id, props.siteId ? { site_id: props.siteId } : {})
      : await skillMarketplaceOperator.install(item.reference, props.siteId);
    item.installed = true;
    ElMessage.success(t('skill.directory.installSuccess', { name: item.name }));
    emit('installed', data.id);
  } catch (error) {
    const code = (error as { response?: { data?: { code?: string } } }).response?.data?.code;
    installError.value = t(
      code?.startsWith('license') ? 'skill.marketplace.licenseBlocked' : 'skill.marketplace.importFailed'
    );
  } finally {
    installing.value = false;
  }
}
onMounted(() => {
  void loadPublishers();
  void load();
});
</script>

<style scoped>
.marketplace {
  min-width: 0;
  color: var(--el-text-color-primary);
  padding-bottom: 24px;
}
.market-sources {
  display: flex;
  gap: 6px;
  overflow-x: auto;
  border-bottom: 1px solid var(--app-border-subtle);
}
.source-tab {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex: 0 0 auto;
  padding: 11px 14px;
  border: 0;
  border-bottom: 2px solid transparent;
  background: none;
  color: var(--el-text-color-secondary);
  font-size: 13px;
  cursor: pointer;
  white-space: nowrap;
}
.source-tab:hover {
  color: var(--el-text-color-primary);
}
.source-tab.active {
  color: var(--el-text-color-primary);
  border-bottom-color: var(--el-color-primary);
  font-weight: 600;
}
.source-count {
  padding: 1px 7px;
  border-radius: var(--adc-radius-full);
  background: var(--el-fill-color);
  color: var(--el-text-color-regular);
  font-size: 11px;
  font-weight: 500;
}
.market-intro {
  margin: 12px 0 18px;
  color: var(--el-text-color-secondary);
  font-size: 13px;
}
.market-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}
.market-search {
  display: flex;
  flex: 1 1 310px;
  gap: 8px;
  min-width: 0;
}
.market-sort {
  width: 150px;
}
.market-collections {
  display: flex;
  gap: 8px;
  margin-top: 16px;
  flex-wrap: wrap;
}
.market-summary {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 18px 0 12px;
  color: var(--el-text-color-secondary);
  font-size: 13px;
  flex-wrap: wrap;
}
.market-summary a {
  margin-left: auto;
}
a {
  color: var(--el-text-color-regular);
  text-decoration: none;
}
a:hover {
  color: var(--el-color-primary);
}
.market-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
}
.skill-card {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
  padding: 18px 20px 14px;
  background: var(--app-bg-surface);
  border: 1px solid var(--app-border-subtle);
  border-radius: var(--adc-radius-card);
  box-shadow: var(--app-shadow-xs);
  transition:
    border-color 0.15s,
    box-shadow 0.15s;
}
.skill-card:hover,
.skill-card:focus-within {
  border-color: var(--el-border-color);
  box-shadow: var(--app-shadow-sm);
}
.skill-card-header {
  display: flex;
  align-items: flex-start;
  gap: 12px;
}
.publisher-monogram {
  flex: none;
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  border-radius: var(--adc-radius-small);
  background: var(--el-fill-color-light);
  color: var(--el-text-color-regular);
  font-size: 15px;
  font-weight: 650;
}
.skill-identity {
  display: grid;
  flex: 1;
  gap: 3px;
  min-width: 0;
}
.publisher {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--el-text-color-regular);
  font-size: 12px;
  line-height: 1.4;
}
.skill-title {
  justify-self: start;
  max-width: 100%;
  color: var(--el-text-color-primary);
  border: 0;
  background: none;
  padding: 0;
  text-align: start;
  font-size: 16px;
  font-weight: 650;
  line-height: 1.35;
  letter-spacing: -0.02em;
  cursor: pointer;
  overflow-wrap: anywhere;
}
.skill-title:hover {
  color: var(--el-color-primary);
}
.skill-description {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  overflow-wrap: anywhere;
  margin: 0;
  color: var(--el-text-color-regular);
  font-size: 13px;
  line-height: 1.55;
}
.skill-card-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  margin-top: auto;
  padding-top: 10px;
  border-top: 1px solid var(--app-border-subtle);
}
.skill-metric {
  font-size: 12px;
  color: var(--el-text-color-regular);
}
.skill-metric strong {
  color: var(--el-text-color-primary);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.skill-details {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  flex: none;
  min-height: 28px;
  border: none;
  border-radius: var(--adc-radius-small);
  background: none;
  padding-inline: 5px;
  font-size: 12px;
  font-weight: 600;
  color: var(--el-text-color-regular);
  cursor: pointer;
}
.skill-details:hover,
.skill-details:focus-visible {
  background: var(--el-color-primary-light-9);
  color: var(--el-text-color-primary);
}
.skill-details:dir(rtl) svg {
  transform: scaleX(-1);
}
.market-empty {
  min-height: 240px;
  padding: 42px 24px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  text-align: center;
  color: var(--el-text-color-secondary);
}
.market-empty h3 {
  color: var(--el-text-color-primary);
  font-size: 18px;
  margin: 0;
}
.market-empty p {
  margin: 0;
  max-width: 450px;
  font-size: 13px;
  line-height: 1.7;
}
.market-pagination {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-top: 22px;
  padding-top: 12px;
  border-top: 1px solid var(--app-border-subtle);
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
.market-pagination :deep(.adc-pagination) {
  margin-left: auto;
}
.market-pagination.adc-pagination {
  justify-content: flex-end;
}
.skeleton {
  min-height: 128px;
  justify-content: space-between;
  gap: 10px;
}
.skeleton span {
  height: 16px;
  background: var(--el-fill-color);
  border-radius: 4px;
}
.skeleton span:first-child {
  width: 40%;
}
.skeleton span:last-child {
  width: 70%;
  height: 12px;
}
.detail-meta,
.detail-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}
.detail-actions {
  justify-content: flex-end;
}
.detail-actions a {
  margin-right: auto;
  font-size: 13px;
}
.detail-description {
  font-size: 14px;
  line-height: 1.7;
  margin: 18px 0;
}
.detail-facts {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
  margin: 20px 0;
  padding: 18px;
  background: var(--el-fill-color-lighter);
  border-radius: 10px;
  font-size: 12px;
}
.detail-facts dt {
  color: var(--el-text-color-secondary);
  margin-bottom: 5px;
}
.detail-facts dd {
  margin: 0;
  overflow-wrap: anywhere;
}
.detail-content {
  max-height: 45vh;
  overflow: auto;
  font-size: 14px;
  line-height: 1.7;
}
.detail-content :deep(pre) {
  overflow-x: auto;
  background: var(--el-fill-color);
  padding: 12px;
  border-radius: 6px;
}
.detail-content :deep(h1),
.detail-content :deep(h2),
.detail-content :deep(h3) {
  margin: 16px 0 8px;
}
.external-note {
  padding: 16px;
  background: var(--el-fill-color-lighter);
  border-radius: 10px;
  color: var(--el-text-color-secondary);
  line-height: 1.7;
}
.install-error {
  color: var(--el-color-danger);
}
.compact .market-grid {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
button:focus-visible,
a:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: 4px;
}
@media (max-width: 1100px) {
  .market-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 680px) {
  .market-sources {
    margin-right: -2px;
  }
  .source-tab {
    padding: 11px 10px;
  }
  .market-toolbar {
    flex-wrap: wrap;
  }
  .market-search {
    flex-basis: 100%;
  }
  .market-sort {
    flex: 1 1 calc(50% - 6px);
    min-width: 130px;
  }
  .market-grid,
  .compact .market-grid {
    grid-template-columns: 1fr;
  }
  .market-summary {
    gap: 8px;
  }
  .market-summary a {
    margin-left: 0;
  }
  .detail-facts {
    grid-template-columns: 1fr;
  }
  .market-pagination {
    flex-wrap: wrap;
  }
  .market-pagination :deep(.adc-pagination) {
    margin: 0 auto;
  }
}
</style>
