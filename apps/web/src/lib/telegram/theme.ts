'use client';

import { useEffect } from 'react';
import { useThemeChoice } from '../theme-choice';
import { useTelegram } from './provider';
import type { TelegramThemeParams } from './types';

/**
 * Telegram theme parameter -> design token it overrides (see packages/ui tokens.css). Only the
 * neutral surfaces and text follow the client theme, so the Mini App sits naturally in the chat;
 * the brand red (primary) is never replaced by the client's accent colour. The page is the client's
 * "grouped list" ground and the cards its sections, as in Telegram's own settings: with `bg_color`
 * behind them the white cards vanished on a light chat's white.
 */
const TOKEN_FOR_PARAM: ReadonlyArray<[keyof TelegramThemeParams, string]> = [
  ['secondary_bg_color', '--mm-color-background'],
  ['section_bg_color', '--mm-color-surface'],
  ['secondary_bg_color', '--mm-color-surface-muted'],
  ['text_color', '--mm-color-foreground'],
  // MARKET in the wordmark follows the client's text colour, so it stays readable when the
  // Telegram theme and the OS colour scheme disagree (dark chat on a light phone).
  ['text_color', '--mm-color-wordmark-secondary'],
  ['hint_color', '--mm-color-muted-foreground'],
];

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

/** Applies Telegram's theme colours to the design tokens. Returns a function that undoes it. */
export function applyTelegramTheme(params: TelegramThemeParams, root: HTMLElement): () => void {
  const applied: string[] = [];
  for (const [param, token] of TOKEN_FOR_PARAM) {
    const value = params[param];
    // Only well-formed colours: the values come from the client environment.
    if (typeof value === 'string' && HEX_COLOR.test(value)) {
      root.style.setProperty(token, value);
      applied.push(token);
    }
  }
  return () => {
    for (const token of applied) root.style.removeProperty(token);
  };
}

/**
 * Light or dark mode of the page, as `<html data-theme>`, so every token follows it.
 *
 * - The customer's own choice (Profile › Appearance) always wins.
 * - Otherwise, inside the Mini App, the chat's mode, even when the phone's own differs, and its
 *   changes while the page is open.
 * - Otherwise no attribute: the system setting.
 *
 * The client's colours go on top only while its mode is the one shown.
 */
export function useAppliedTheme(): void {
  const telegram = useTelegram();
  const webApp = telegram.kind === 'telegram' ? telegram.webApp : null;
  const choice = useThemeChoice();

  useEffect(() => {
    const root = document.documentElement;
    const apply = () => {
      const chat = webApp === null ? undefined : webApp.colorScheme === 'dark' ? 'dark' : 'light';
      const theme = choice === 'system' ? chat : choice;
      if (theme === undefined) delete root.dataset.theme;
      else root.dataset.theme = theme;
      return webApp !== null && theme === chat
        ? applyTelegramTheme(webApp.themeParams, root)
        : () => undefined;
    };
    let undo = apply();
    const onThemeChanged = () => {
      undo();
      undo = apply();
    };
    webApp?.onEvent('themeChanged', onThemeChanged);
    return () => {
      webApp?.offEvent('themeChanged', onThemeChanged);
      undo();
      delete root.dataset.theme;
    };
  }, [webApp, choice]);
}
