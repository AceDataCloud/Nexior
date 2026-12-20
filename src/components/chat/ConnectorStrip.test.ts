// @vitest-environment jsdom
import { flushPromises, shallowMount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AxiosResponse } from 'axios';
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

  it('keeps installed icons in color and counts only hidden installed connectors in the overflow', async () => {
    const active = ['first', 'second', 'third', 'fourth', 'fifth'].map((id) => ({
      ...connector(id, true),
      is_featured: false,
      installable: false
    }));
    const connectedGmail = { ...gmail, installed: true };
    vi.spyOn(connectionOperator, 'listCatalog').mockResolvedValue(
      catalogResponse([...active, outlook, connectedGmail, connector('other')])
    );
    await mountStrip();

    const buttons = strip.findAll('button.connector-chip');
    expect(buttons).toHaveLength(5);
    expect(strip.findAll('button.connector-suggested img').map((img) => img.attributes('src'))).toEqual([
      outlook.icon_url
    ]);
    const visibleConnected = strip.findAll('button:not(.connector-suggested) img').map((img) => img.attributes('src'));
    expect(visibleConnected).toHaveLength(3);
    expect(visibleConnected).toContain(connectedGmail.icon_url);
    expect(buttons[3].classes()).toContain('connector-suggested');
    expect(buttons[4].text()).toMatch(/^\+3(?:\s|$)/);
    await buttons[4].trigger('click');
    expect(push).toHaveBeenLastCalledWith({ path: '/console/connectors', query: undefined });
  });

  it('shows the newly connected service in color when returning to chat in the same tab', async () => {
    const list = vi
      .spyOn(connectionOperator, 'listCatalog')
      .mockResolvedValueOnce(catalogResponse([gmail]))
      .mockResolvedValueOnce(catalogResponse([{ ...gmail, installed: true }]));
    await mountStrip();
    await strip.get('button.connector-suggested').trigger('click');
    strip.unmount();

    await mountStrip();
    expect(list).toHaveBeenCalledTimes(2);
    expect(strip.get('button img').attributes('src')).toBe(gmail.icon_url);
    expect(strip.find('button.connector-suggested').exists()).toBe(false);
  });
});
