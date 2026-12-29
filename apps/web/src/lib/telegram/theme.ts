'use client';

import { useEffect } from 'react';
import { useTelegram } from './provider';
import type { TelegramThemeParams } from './types';

/**
 * Telegram theme parameter -> design token it overrides (see packages/ui tokens.css). Only the
 * neutral surfaces and text follow the client theme, so the Mini App sits naturally in the chat;
 * the brand red (primary) is never replaced by the client's accent colour.
 */
const TOKEN_FOR_PARAM: ReadonlyArray<[keyof TelegramThemeParams, string]> = [
  ['bg_color', '--mm-color-background'],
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
 * Mirrors the Telegram theme (and its changes) onto the page inside the Mini App: light or dark as
 * `<html data-theme>`, so every token follows the chat even when the phone's own setting differs,
 * and the client's colours on top of that.
 */
export function useTelegramTheme(): void {
  const telegram = useTelegram();
  const webApp = telegram.kind === 'telegram' ? telegram.webApp : null;

  useEffect(() => {
    if (webApp === null) return undefined;
    const root = document.documentElement;
    const apply = () => {
      root.dataset.theme = webApp.colorScheme === 'dark' ? 'dark' : 'light';
      return applyTelegramTheme(webApp.themeParams, root);
    };
    let undo = apply();
    const onThemeChanged = () => {
      undo();
      undo = apply();
    };
    webApp.onEvent('themeChanged', onThemeChanged);
    return () => {
      webApp.offEvent('themeChanged', onThemeChanged);
      undo();
      delete root.dataset.theme;
    };
  }, [webApp]);
}
