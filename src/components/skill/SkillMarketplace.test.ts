// @vitest-environment jsdom
import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
const api = vi.hoisted(() => ({
  list: vi.fn(),
  categories: vi.fn(),
  externalList: vi.fn(),
  install: vi.fn(),
  externalInstall: vi.fn()
}));
vi.mock('@/operators/skill', () => ({
  skillCatalogOperator: { list: api.list, install: api.install, categories: api.categories },
  skillMarketplaceOperator: { list: api.externalList, install: api.externalInstall }
}));
vi.mock('@/i18n', () => ({ default: { global: { t: (key: string) => key, locale: 'en' } } }));
vi.mock('@/utils/skills/surfaceGate', () => ({ isSurfaceSupported: () => true }));
vi.mock('@/components/common/VueMarkdown.vue', () => ({ default: { template: '<div />' } }));
vi.mock('@acedatacloud/core/components', () => ({
  MetaTag: { template: '<span><slot /></span>' },
  FilterChip: { template: '<button><slot /></button>' }
}));
vi.mock('@acedatacloud/core/icons/components', () => ({
  MarketplaceIcon: { template: '<svg />' },
  SearchIcon: { template: '<svg />' }
}));
vi.mock('element-plus', () => {
  return {
    ElButton: { template: '<button><slot /></button>' },
    ElDialog: { props: ['modelValue'], template: '<div v-if="modelValue"><slot /><slot name="footer" /></div>' },
    ElInput: {
      props: ['modelValue'],
      template: `<input :value="modelValue" @input="$emit('update:modelValue', $event.target.value)" />`
    },
    ElOption: { props: ['value', 'label'], template: '<option :value="value">{{ label }}</option>' },
    ElPagination: { name: 'ElPagination', template: '<div />' },
    ElSelect: {
      props: ['modelValue'],
      template: `<select :value="modelValue" @change="$emit('update:modelValue', $event.target.value); $emit('change')"><slot /></select>`
    },
    ElMessage: { success: vi.fn() }
  };
});
import SkillMarketplace from './SkillMarketplace.vue';
const catalog = {
  id: 'catalog1',
  identifier: 'a/tool',
  publisher: 'Example',
  name: 'Tool',
  slug: 'tool',
  description: 'Task workflow',
  installed: false,
  installable: true,
  install_count: 5,
  frontmatter: {},
  content: 'Instructions',
  source_url: 'https://github.com/example/skills',
  source_repo: 'example/skills',
  last_synced_at: '2026-10-04T10:00:00Z'
};
const external = {
  id: 'external1',
  marketplace: 'skillsmp',
  publisher: 'Community',
  name: 'External',
  slug: 'external',
  description: 'Community workflow',
  installed: false,
  metric: 'stars',
  metric_count: 90,
  source_url: 'https://github.com/example/skills',
  source_repo: 'example/skills',
  marketplace_url: 'https://skillsmp.com/skills/external',
  reference: 'signed-listing',
  upstream_updated_at: '2026-10-04T10:00:00Z'
};
const clawhub = {
  ...external,
  marketplace: 'clawhub',
  source_repo: 'clawhub:example',
  source_url: 'https://clawhub.ai/example/skills/external',
  marketplace_url: 'https://clawhub.ai/example/skills/external',
  metric: 'downloads'
};
const mountMarket = () => mount(SkillMarketplace, { global: { mocks: { $t: (key: string) => key } } });
beforeEach(() => {
  vi.clearAllMocks();
  api.categories.mockResolvedValue({ data: { namespaces: [] } });
  api.list.mockResolvedValue({ data: { items: [structuredClone(catalog)], total: 1 } });
  api.externalList.mockResolvedValue({ data: { items: [structuredClone(external)], page: 1, has_more: false } });
});
describe('SkillMarketplace', () => {
  it('keeps a slow catalog response from replacing the selected external source', async () => {
    let resolveCatalog!: (value: unknown) => void;
    api.list.mockReturnValue(
      new Promise((resolve) => {
        resolveCatalog = resolve;
      })
    );
    const wrapper = mountMarket();
    await wrapper.get('.source-tab.skillsmp').trigger('click');
    await flushPromises();
    resolveCatalog({ data: { items: [catalog], total: 1 } });
    await flushPromises();
    expect(wrapper.get('.skill-title').text()).toBe('External');
    expect(wrapper.text()).toContain('skill.marketplace.repoStars');
    wrapper.unmount();
  });
  it('browses and searches ClawHub and installs its signed listing in the selected site', async () => {
    api.externalList.mockResolvedValue({ data: { items: [{ ...clawhub }], has_more: true } });
    api.externalInstall.mockResolvedValue({ data: { id: 'installed-clawhub' } });
    const wrapper = mount(SkillMarketplace, {
      props: { siteId: 'site-a' },
      global: { mocks: { $t: (key: string) => key } }
    });
    await flushPromises();
    await wrapper.get('.source-tab.clawhub').trigger('click');
    await flushPromises();
    expect(api.externalList.mock.lastCall?.[0]).toMatchObject({ marketplace: 'clawhub', sort: 'popular', page: 1 });
    expect(wrapper.get('.skill-metric').text()).toContain('skill.marketplace.marketDownloads');
    await wrapper.get('select.market-sort').setValue('recent');
    await flushPromises();
    expect(api.externalList.mock.lastCall?.[0].sort).toBe('recent');
    wrapper.getComponent({ name: 'ElPagination' }).vm.$emit('current-change', 2);
    await flushPromises();
    expect(api.externalList.mock.lastCall?.[0].page).toBe(2);

    await wrapper.get('.market-search input').setValue(' weather ');
    await wrapper.get('.market-search').trigger('submit');
    await flushPromises();
    expect(api.externalList.mock.lastCall?.[0]).toMatchObject({
      marketplace: 'clawhub',
      q: 'weather',
      page: 1,
      site_id: 'site-a'
    });
    expect(wrapper.find('select.market-sort').exists()).toBe(false);
    await wrapper.get('.skill-title').trigger('click');
    expect(wrapper.get('.detail-actions a').attributes('href')).toBe(clawhub.marketplace_url);
    expect(wrapper.find('.detail-facts a').exists()).toBe(false);
    await wrapper.get('.detail-actions button').trigger('click');
    await flushPromises();
    expect(api.externalInstall).toHaveBeenCalledWith('signed-listing', 'site-a');
    expect(wrapper.emitted('installed')).toEqual([['installed-clawhub']]);
    wrapper.unmount();
  });
  it('links to ClawHub when a listed skill cannot be imported', async () => {
    api.externalList.mockResolvedValue({
      data: { items: [{ ...clawhub, installable: false }] }
    });
    const wrapper = mountMarket();
    await flushPromises();
    await wrapper.get('.source-tab.clawhub').trigger('click');
    await flushPromises();
    await wrapper.get('.skill-title').trigger('click');
    expect(wrapper.get('.detail-actions button').attributes('disabled')).toBeDefined();
    expect(wrapper.get('.external-note').text()).toBe('skill.marketplace.licenseBlocked');
    expect(wrapper.get('.detail-actions a').attributes('href')).toBe(clawhub.marketplace_url);
    expect(api.externalInstall).not.toHaveBeenCalled();
    wrapper.unmount();
  });
  it('links to website-only skills.sh listings without a license warning or import action', async () => {
    const listing = 'https://skills.sh/site/example.com/external';
    api.externalList.mockResolvedValue({
      data: {
        items: [
          { ...external, marketplace: 'skills-sh', marketplace_url: listing, installable: false, reference: null }
        ]
      }
    });
    const wrapper = mountMarket();
    await flushPromises();
    await wrapper.get('.source-tab.skills-sh').trigger('click');
    await flushPromises();
    await wrapper.get('.skill-title').trigger('click');
    expect(wrapper.text()).not.toContain('skill.marketplace.licenseBlocked');
    expect(wrapper.get('.detail-actions button').attributes('disabled')).toBeDefined();
    expect(wrapper.get('.detail-actions a').attributes('href')).toBe(listing);
    wrapper.unmount();
  });
  it('shows an unconfigured source without fake skills', async () => {
    api.externalList.mockRejectedValue({ response: { data: { code: 'not_configured' } } });
    const wrapper = mountMarket();
    await flushPromises();
    await wrapper.get('.source-tab.skills-sh').trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('skill.marketplace.notConnected');
    expect(wrapper.get('.source-tab.skills-sh').text()).toContain('skill.marketplace.notConnectedShort');
    expect(wrapper.find('.market-toolbar').exists()).toBe(false);
    expect(wrapper.findAll('.skill-card')).toHaveLength(0);
    wrapper.unmount();
  });
  it('exposes the full catalog count and uses the Studio pagination style', async () => {
    api.list.mockResolvedValue({ data: { items: [structuredClone(catalog)], total: 429 } });
    const wrapper = mountMarket();
    await flushPromises();
    expect(api.list.mock.calls[0][0]).toMatchObject({ limit: 24, offset: 0 });
    expect(wrapper.get('.source-count').text()).toBe('429');
    expect(wrapper.find('.market-pagination .adc-pagination').exists()).toBe(true);
    wrapper.unmount();
  });
  it('passes site ownership to catalog browsing and install', async () => {
    api.install.mockResolvedValue({ data: { id: 'installed1' } });
    const wrapper = mount(SkillMarketplace, {
      props: { siteId: 'site-a' },
      global: { mocks: { $t: (key: string) => key } }
    });
    await flushPromises();
    expect(api.list.mock.calls[0][0].site_id).toBe('site-a');
    await wrapper.get('.skill-title').trigger('click');
    await wrapper.get('.detail-actions button').trigger('click');
    await flushPromises();
    expect(api.install).toHaveBeenCalledWith('catalog1', { site_id: 'site-a' });
    expect(wrapper.emitted('installed')).toEqual([['installed1']]);
    wrapper.unmount();
  });
  it('opens skills.sh at the all-time leaderboard and switches collections', async () => {
    const wrapper = mountMarket();
    await flushPromises();
    await wrapper.get('.source-tab.skills-sh').trigger('click');
    await flushPromises();
    expect(api.externalList.mock.lastCall?.[0].collection).toBe('all-time');
    for (const collection of ['trending', 'hot', 'official', 'all']) {
      const chip = wrapper.findAll('.market-collections button').find((btn) => btn.text().endsWith(`.${collection}`));
      await chip!.trigger('click');
      await flushPromises();
      expect(api.externalList.mock.lastCall?.[0].collection).toBe(collection === 'all' ? 'all-time' : collection);
    }
    wrapper.unmount();
  });
  it('clears old rows and shows a retry on request failure', async () => {
    const wrapper = mountMarket();
    await flushPromises();
    api.externalList.mockRejectedValue(new Error('unavailable'));
    await wrapper.get('.source-tab.skillsmp').trigger('click');
    await flushPromises();
    expect(wrapper.findAll('.skill-card')).toHaveLength(0);
    expect(wrapper.get('[role="alert"]').text()).toContain('skill.marketplace.retry');
    wrapper.unmount();
  });
});
