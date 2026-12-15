import { afterEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('Grok Video availability', () => {
  it.each([
    ['web', false, true],
    ['android', true, false],
    ['android', false, false],
    ['ios', false, false],
    ['mobile', false, false],
    ['desktop', false, false]
  ] as const)('surface %s, Play %s', async (surface, play, available) => {
    vi.stubEnv('VITE_SURFACE', surface);
    vi.stubEnv('VITE_PLAY_BUILD', String(play));
    const { routes, getDefaultRoute, ROUTE_GROKVIDEO_INDEX, ROUTE_NOT_FOUND } = await import('./index');
    const { LAZY_MODULE_NAMES } = await import('@/store/lazy');
    const { isCapabilityAvailableOnBuild } = await import('@/utils/surface');
    const { isStudioSkillAvailable } = await import('@/utils/skills/surfaceGate');
    const { resolveShowcase } = await import('@/utils/showcase');
    const store = (await import('@/store')).default;
    const site = { features: { grokvideo: { enabled: true } } };
    store.state.site = site as typeof store.state.site;
    const router = createRouter({ history: createMemoryHistory(), routes: routes as any });
    expect(router.resolve('/grok-video?showcase=old').name).toBe(available ? ROUTE_GROKVIDEO_INDEX : ROUTE_NOT_FOUND);
    expect(getDefaultRoute().name === ROUTE_GROKVIDEO_INDEX).toBe(available);
    expect(LAZY_MODULE_NAMES.includes('grokvideo')).toBe(available);
    expect(isCapabilityAvailableOnBuild('grok')).toBe(true);
    expect(isStudioSkillAvailable('acedatacloud/grok-video')).toBe(available);
    expect(isStudioSkillAvailable('other-skill')).toBe(true);
    const example = {
      service: 'grok',
      data: {
        type: 'videos',
        request: {},
        response: {
          data: [{ video_url: 'https://example.com/v.mp4', cover_url: 'https://example.com/v.jpg' }]
        }
      }
    };
    expect(Boolean(resolveShowcase(example as any, site as any))).toBe(available);
  });
});
