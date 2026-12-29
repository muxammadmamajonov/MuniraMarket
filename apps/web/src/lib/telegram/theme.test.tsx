import { act, renderHook } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TelegramProvider } from './provider';
import { installWebApp, makeWebApp, uninstallWebApp } from './test-helpers';
import { useTelegramTheme } from './theme';

const theme = () => document.documentElement.getAttribute('data-theme');

afterEach(() => {
  uninstallWebApp();
  document.documentElement.removeAttribute('data-theme');
});

describe('useTelegramTheme', () => {
  it("follows the chat's light or dark mode, its changes included, and undoes it", () => {
    const webApp = makeWebApp({ colorScheme: 'dark' });
    installWebApp(webApp);
    const { unmount } = renderHook(() => useTelegramTheme(), { wrapper: TelegramProvider });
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

  it('leaves a plain browser to the system setting', () => {
    renderHook(() => useTelegramTheme(), { wrapper: TelegramProvider });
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
