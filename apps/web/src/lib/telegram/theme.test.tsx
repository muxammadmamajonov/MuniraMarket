import { act, renderHook } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TelegramProvider } from './provider';
import { installWebApp, makeWebApp, uninstallWebApp } from './test-helpers';
import { THEME_BOOT } from '../theme-boot';
import { saveThemeChoice } from '../theme-choice';
import { useAppliedTheme } from './theme';

const theme = () => document.documentElement.getAttribute('data-theme');

afterEach(() => {
  uninstallWebApp();
  document.documentElement.removeAttribute('data-theme');
  localStorage.clear();
});

describe('useAppliedTheme', () => {
  it("follows the chat's light or dark mode, its changes included, and undoes it", () => {
    const webApp = makeWebApp({ colorScheme: 'dark' });
    installWebApp(webApp);
    const { unmount } = renderHook(() => useAppliedTheme(), { wrapper: TelegramProvider });
    expect(theme()).toBe('dark');

    const changed = vi.mocked(webApp.onEvent).mock.calls.find(([name]) => name === 'themeChanged');
    act(() => {
      (webApp as { colorScheme: string }).colorScheme = 'light';
      changed?.[1]();
    });
    expect(theme()).toBe('light');
    unmount();
    expect(theme()).toBeNull();
  });

  it("puts the customer's own choice above the chat's mode and colours", () => {
    const page = () => document.documentElement.style.getPropertyValue('--mm-color-background');
    installWebApp(
      makeWebApp({ colorScheme: 'dark', themeParams: { secondary_bg_color: '#000000' } }),
    );
    renderHook(() => useAppliedTheme(), { wrapper: TelegramProvider });
    expect(page()).toBe('#000000');
    act(() => saveThemeChoice('light'));
    expect(theme()).toBe('light');
    expect(page()).toBe('');
    act(() => saveThemeChoice('system'));
    expect(theme()).toBe('dark');
    expect(page()).toBe('#000000');
  });

  it('applies a stored choice in a plain browser, before the first paint too', () => {
    saveThemeChoice('dark');
    new Function(THEME_BOOT)();
    expect(theme()).toBe('dark');
    renderHook(() => useAppliedTheme(), { wrapper: TelegramProvider });
    expect(theme()).toBe('dark');
    act(() => saveThemeChoice('system'));
    expect(theme()).toBeNull();
  });

  it('leaves a plain browser to the system setting', () => {
    renderHook(() => useAppliedTheme(), { wrapper: TelegramProvider });
    expect(theme()).toBeNull();
  });
});

/**
 * Dark mode is declared twice: for the system setting and for `data-theme="dark"`. CSS cannot
 * share the block between a media query and a selector, so this keeps the copies equal.
 */
describe('the two declarations of dark mode', () => {
  const read = (path: string) =>
    readFileSync(resolve(process.cwd(), path), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const flat = (css: string) => css.replace(/\s+/g, ' ').trim();

  /** `selector -> declarations` of every rule in `css`. */
  const rules = (css: string) =>
    new Map(
      [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector = '', body = '']) => [
        flat(selector),
        flat(body),
      ]),
    );

  /** Contents of every `@media (prefers-color-scheme: dark)` block, and the CSS without them. */
  function split(css: string): { system: string; rest: string } {
    const start = '@media (prefers-color-scheme: dark) {';
    let system = '';
    let rest = css;
    for (let at = rest.indexOf(start); at !== -1; at = rest.indexOf(start)) {
      let depth = 1;
      let end = at + start.length;
      for (; depth > 0; end += 1) depth += rest[end] === '{' ? 1 : rest[end] === '}' ? -1 : 0;
      system += rest.slice(at + start.length, end - 1);
      rest = rest.slice(0, at) + rest.slice(end);
    }
    return { system, rest };
  }

  it.each([
    'src/app/globals.css',
    '../../packages/ui/src/styles/tokens.css',
    '../../packages/ui/src/styles/photo.css',
  ])('%s', (path) => {
    const { system, rest } = split(read(path));
    const bySystem = rules(system);
    const byAttribute = rules(rest);
    expect(bySystem.size).toBeGreaterThan(0);
    for (const [selector, body] of bySystem) {
      expect(selector).toContain(":root:not([data-theme='light'])");
      const twin = selector.replaceAll(
        ":root:not([data-theme='light'])",
        ":root[data-theme='dark']",
      );
      expect(byAttribute.get(twin), twin).toBe(body);
    }
    const twins = [...byAttribute.keys()].filter((key) => key.includes("[data-theme='dark']"));
    expect(twins).toHaveLength(bySystem.size);
  });
});
