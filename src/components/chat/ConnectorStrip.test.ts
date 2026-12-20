// @vitest-environment jsdom
import { flushPromises, shallowMount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AxiosResponse } from 'axios';
import { httpClient } from '@/operators/common';
import { connectionOperator, type IConnectorCatalogListResponse } from '@/operators/connection';
import ConnectorStrip from './ConnectorStrip.vue';
import { clearComposerConnectorsCache } from './connectorCatalogCache';

function connector(identifier: string, installed = false) {
  return {
    id: 'catalog-' + identifier,
    identifier,
    name: identifier,
    icon_url: `https://example.com/${identifier}.png`,
    installed,
    is_featured: true,
    installable: true
  };
}

function catalogResponse(items: ReturnType<typeof connector>[]) {
  return { data: { items, total: items.length } } as AxiosResponse<IConnectorCatalogListResponse>;
}

const gmail = connector('google/gmail');
const outlook = connector('microsoft/outlook');
const push = vi.fn();
let strip: VueWrapper;

async function mountStrip() {
  strip = shallowMount(ConnectorStrip, {
    global: {
      renderStubDefaultSlot: true,
      mocks: {
        $t: (key: string, params?: { name: string }) => (params ? `${key} ${params.name}` : key),
        $router: { push },
        $store: { getters: { user: { id: 'user-1' } } }
      }
    }
  });
  await flushPromises();
}

beforeEach(() => {
  vi.stubEnv('VITE_SURFACE', 'desktop');
  push.mockReset();
  vi.spyOn(httpClient, 'get').mockResolvedValue({ data: [] });
  clearComposerConnectorsCache();
});

afterEach(() => {
  strip.unmount();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe('composer connector suggestions', () => {
  it('shows clickable mail shortcuts and fills spare slots with eligible popular suggestions for a new account', async () => {
    const suggestions = ['first', 'second', 'third', 'fourth'].map((id) => connector(id));
    vi.spyOn(connectionOperator, 'listCatalog').mockResolvedValue(
      catalogResponse([
        { ...connector('not-featured'), is_featured: false },
        { ...connector('unavailable'), installable: false },
        { ...connector('missing-logo'), icon_url: '' },
        ...suggestions,
        outlook,
        gmail
      ])
    );
    await mountStrip();

    expect(httpClient.get).toHaveBeenCalledWith('/connections/', expect.anything());
    const buttons = strip.findAll('button.connector-suggested');
    expect(buttons.map((button) => button.get('img').attributes('src'))).toEqual([
      outlook.icon_url,
      gmail.icon_url,
      ...suggestions.slice(0, 3).map((row) => row.icon_url)
    ]);
    expect(strip.find('.connector-more').exists()).toBe(false);
    for (const [index, row] of [outlook, gmail].entries()) {
      expect(buttons[index].attributes('disabled')).toBeUndefined();
      expect(buttons[index].attributes('aria-label')).toContain(row.name);
      await buttons[index].trigger('click');
      expect(push).toHaveBeenLastCalledWith({ path: '/console/connectors', query: { connect: row.identifier } });
    }
  });

  it.each([1, 5, 6])('shows only installed connectors in directory order for %i active connectors', async (count) => {
    const active = ['first', 'second', 'third', 'fourth', 'google/gmail', 'sixth'].slice(0, count).map((id) => ({
      ...connector(id, true),
      is_featured: false,
      installable: false
    }));
    vi.spyOn(connectionOperator, 'listCatalog').mockResolvedValue(
      catalogResponse([outlook, ...active, connector('other')])
    );
    await mountStrip();

    expect(strip.find('button.connector-suggested').exists()).toBe(false);
    const images = strip.findAll('button.connector-chip img').map((img) => img.attributes('src'));
    expect(images).toEqual(active.slice(0, count === 6 ? 4 : count).map((row) => row.icon_url));
    expect(httpClient.get).not.toHaveBeenCalled();
    const overflow = strip.find('button.connector-more');
    expect(overflow.exists()).toBe(count === 6);
    if (count === 6) {
      expect(overflow.text()).toMatch(/^\+2(?:\s|$)/);
      await overflow.trigger('click');
      expect(push).toHaveBeenLastCalledWith({ path: '/console/connectors', query: undefined });
    }
  });

  it.each([
    { kind: 'custom', identifier: '', catalog: [] },
    { kind: 'outside the catalog page', identifier: 'other/unlisted', catalog: [] },
    {
      kind: 'without a logo',
      identifier: 'other/no-logo',
      catalog: [{ ...connector('other/no-logo', true), icon_url: '' }]
    }
  ])('hides the suggestions when the only active connection is $kind', async ({ identifier, catalog }) => {
    vi.spyOn(connectionOperator, 'listCatalog').mockResolvedValue(catalogResponse([gmail, outlook, ...catalog]));
    vi.mocked(httpClient.get).mockResolvedValue({
      data: [{ id: 'my-account', connector_identifier: identifier, status: 'ACTIVE' }]
    });
    await mountStrip();
    expect(strip.find('.connector-strip').exists()).toBe(false);
  });

  it('shows the newly connected service in color when returning to chat in the same tab', async () => {
    const list = vi
      .spyOn(connectionOperator, 'listCatalog')
      .mockResolvedValueOnce(catalogResponse([outlook, gmail]))
      .mockResolvedValueOnce(catalogResponse([outlook, { ...gmail, installed: true }]));
    await mountStrip();
    await strip.get(`img[src="${gmail.icon_url}"]`).trigger('click');
    strip.unmount();

    await mountStrip();
    expect(list).toHaveBeenCalledTimes(2);
    expect(strip.get('button img').attributes('src')).toBe(gmail.icon_url);
    expect(strip.find('button.connector-suggested').exists()).toBe(false);
  });
});
