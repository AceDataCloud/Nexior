// @vitest-environment jsdom
// @vitest-environment-options {"url":"https://studio.tenant.example/"}
import { shallowMount } from '@vue/test-utils';
import { createRouter, createWebHistory } from 'vue-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getCookie, removeCookie } from 'typescript-cookie';
import { readThemePreference } from '@acedatacloud/core/theme';
import { ElDropdown } from 'element-plus';
import { initializeCookies } from '@/utils/initializer';
import Theme from './Theme.vue';

vi.mock('@/store', () => ({ default: { state: {} } }));

afterEach(() => {
  for (const domain of [undefined, '.tenant.example']) {
    for (const name of ['THEME', 'THEME_PREFERENCE', 'PLATFORM_THEME', 'LOCALE'])
      removeCookie(name, { path: '/', domain });
  }
  localStorage.clear();
  history.replaceState(null, '', '/');
  document.documentElement.classList.remove('dark');
  document.documentElement.style.removeProperty('color-scheme');
  vi.unstubAllGlobals();
});

describe('Studio theme persistence', () => {
  it.each([true, false])('uses the OS appearance on first visit (dark = %s) without saving it', async (dark) => {
    vi.stubGlobal('matchMedia', () => ({ matches: dark, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    await initializeCookies();
    expect(document.documentElement.style.colorScheme).toBe(dark ? 'dark' : 'light');
    expect(readThemePreference()).toBe('system');
    expect(getCookie('THEME_PREFERENCE')).toBeUndefined();
    expect(getCookie('THEME')).toBeUndefined();
  });

  it('uses the OS without a valid THEME cookie and leaves other keys untouched', async () => {
    localStorage.setItem('vueuse-color-scheme', 'light');
    document.cookie = 'THEME_PREFERENCE=light; Path=/';
    document.cookie = 'PLATFORM_THEME=light; Path=/';
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    const before = document.cookie;
    await initializeCookies();
    expect(document.documentElement.style.colorScheme).toBe('dark');
    expect(readThemePreference()).toBe('system');
    expect(document.cookie).toBe(before);
  });

  it('honors an existing shared THEME on first visit', async () => {
    document.cookie = 'THEME=light; Path=/; Domain=.tenant.example';
    document.cookie = 'THEME_PREFERENCE=dark; Path=/';
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    await initializeCookies();
    expect(readThemePreference()).toBe('light');
    expect(document.documentElement.style.colorScheme).toBe('light');
    expect(getCookie('THEME_PREFERENCE')).toBe('dark');
  });

  it.each([
    ['/?theme=dark&lang=en#details', 'light'],
    ['/?theme=light&lang=en#details', 'dark'],
    ['/?theme=dark&lang=en#details', 'system'],
    ['/?lang=en#details', 'light']
  ])('restores a manual %s → %s selection on the next boot', async (entry, selection) => {
    localStorage.setItem('vueuse-color-scheme', 'dark');
    document.cookie = 'THEME=dark; Path=/';
    document.cookie = 'THEME_PREFERENCE=dark; Path=/';
    document.cookie = 'PLATFORM_THEME=light; Path=/; Domain=.tenant.example';
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    const router = createRouter({
      history: createWebHistory(),
      routes: [{ path: '/', component: Theme }]
    });
    await router.replace(entry);
    await initializeCookies();
    const wrapper = shallowMount(Theme, { global: { plugins: [router], mocks: { $t: (key: string) => key } } });
    wrapper.findComponent(ElDropdown).vm.$emit('command', selection);
    const expectedUrl = entry.replace(/theme=\w+/, 'theme=' + selection);
    await vi.waitFor(() => expect(router.currentRoute.value.fullPath).toBe(expectedUrl));
    expect(location.search + location.hash).toBe(expectedUrl.slice(1));
    expect(getCookie('THEME')).toBe(selection);
    expect(getCookie('THEME_PREFERENCE')).toBe('dark');
    expect(getCookie('PLATFORM_THEME')).toBe('light');
    expect(localStorage.getItem('vueuse-color-scheme')).toBe('dark');
    wrapper.unmount();
    await initializeCookies();
    expect(readThemePreference()).toBe(selection);
    expect(document.documentElement.style.colorScheme).toBe(selection === 'dark' ? 'dark' : 'light');
  });
});
