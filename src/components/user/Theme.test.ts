// @vitest-environment jsdom
// @vitest-environment-options {"url":"https://studio.tenant.example/"}
import { shallowMount } from '@vue/test-utils';
import { createRouter, createWebHistory } from 'vue-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getCookie, removeCookie } from 'typescript-cookie';
import { ElDropdown } from 'element-plus';
import { initializeCookies, initializeTheme } from '@/utils/initializer';
import { readThemePreference } from '@/utils/theme';
import Theme from './Theme.vue';

vi.mock('@/store', () => ({ default: { state: {} } }));

afterEach(() => {
  for (const domain of [undefined, '.tenant.example']) removeCookie('THEME', { path: '/', domain });
  localStorage.clear();
  history.replaceState(null, '', '/');
  document.documentElement.classList.remove('dark');
  document.documentElement.style.removeProperty('color-scheme');
  vi.unstubAllGlobals();
});

describe('Studio theme persistence', () => {
  it('displays the default without saving it as a visitor choice', async () => {
    await initializeCookies();
    await initializeTheme();
    expect(document.documentElement.style.colorScheme).toBe('dark');
    expect(getCookie('THEME')).toBeUndefined();
  });

  it('honors an existing local preference when no theme cookie is available', async () => {
    localStorage.setItem('vueuse-color-scheme', 'light');
    await initializeCookies();
    await initializeTheme();
    expect(document.documentElement.style.colorScheme).toBe('light');
    expect(getCookie('THEME')).toBeUndefined();
  });

  it.each([
    ['/?theme=dark&lang=en#details', 'light'],
    ['/?theme=light&lang=en#details', 'dark'],
    ['/?theme=dark&lang=en#details', 'system'],
    ['/?lang=en#details', 'light']
  ])('restores a manual %s → %s selection on the next boot', async (entry, selection) => {
    document.cookie = 'THEME=dark; Path=/';
    document.cookie = 'THEME=light; Path=/; Domain=.tenant.example';
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    const router = createRouter({
      history: createWebHistory(),
      routes: [{ path: '/', component: Theme }]
    });
    await router.replace(entry);
    await initializeCookies();
    await initializeTheme();
    const wrapper = shallowMount(Theme, { global: { plugins: [router], mocks: { $t: (key: string) => key } } });
    wrapper.findComponent(ElDropdown).vm.$emit('command', selection);
    const expectedUrl = entry.replace(/theme=\w+/, 'theme=' + selection);
    await vi.waitFor(() => expect(router.currentRoute.value.fullPath).toBe(expectedUrl));
    expect(location.search + location.hash).toBe(expectedUrl.slice(1));
    expect(document.cookie.split('; ').filter((cookie) => cookie.startsWith('THEME='))).toEqual(['THEME=' + selection]);
    wrapper.unmount();
    await initializeCookies();
    await initializeTheme();
    expect(readThemePreference()).toBe(selection);
    expect(document.documentElement.style.colorScheme).toBe(selection === 'dark' ? 'dark' : 'light');
  });
});
