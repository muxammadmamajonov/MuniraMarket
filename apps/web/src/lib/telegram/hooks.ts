'use client';

import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import { useTelegram } from './provider';
import type { TelegramImpactStyle, TelegramNotificationType, TelegramWebApp } from './types';

function useWebApp(): TelegramWebApp | null {
  const telegram = useTelegram();
  return telegram.kind === 'telegram' ? telegram.webApp : null;
}

/** Keeps the latest callback in a ref so effects register one stable listener. */
function useLatest<T>(value: T): { readonly current: T } {
  const ref = useRef(value);
  useEffect(() => {
    ref.current = value;
  });
  return ref;
}

export interface BackButtonConfig {
  visible: boolean;
  onClick: () => void;
}

/**
 * Who wants the BackButton, the newest last. Telegram calls every registered listener on a press,
 * so only the newest is ever registered: with the map open over a page, one press closes the map
 * and nothing else.
 */
const backHandlers: (() => void)[] = [];

/**
 * Shows Telegram's native BackButton while `visible` and calls `onClick` when it is pressed. A
 * dialog that uses it takes it over from the page under it and gives it back on cleanup; the
 * button is hidden when nobody is left. No-op in a browser.
 */
export function useBackButton({ visible, onClick }: BackButtonConfig): void {
  const webApp = useWebApp();
  const handlerRef = useLatest(onClick);

  useEffect(() => {
    if (webApp === null || !visible) return undefined;
    const button = webApp.BackButton;
    const handler = () => handlerRef.current();
    const covered = backHandlers.at(-1);
    if (covered !== undefined) button.offClick(covered);
    backHandlers.push(handler);
    button.onClick(handler);
    button.show();
    return () => {
      const wasNewest = backHandlers.at(-1) === handler;
      backHandlers.splice(backHandlers.indexOf(handler), 1);
      if (!wasNewest) return;
      button.offClick(handler);
      const next = backHandlers.at(-1);
      if (next === undefined) button.hide();
      else button.onClick(next);
    };
  }, [webApp, visible, handlerRef]);
}

export interface MainButtonConfig {
  text: string;
  onClick: () => void;
  disabled?: boolean;
  /** Shows Telegram's progress spinner on the button. */
  loading?: boolean;
}

/**
 * How many full-screen flows (the map picker) currently hide the MainButton. While it is above
 * zero every `useMainButton` behaves as if passed `null`, so a "Go to cart" button cannot sit
 * under a flow that has its own confirm control; when it drops back the owner shows it again.
 */
let suppressors = 0;
const suppressionListeners = new Set<() => void>();

function subscribeSuppression(listener: () => void): () => void {
  suppressionListeners.add(listener);
  return () => suppressionListeners.delete(listener);
}

function isSuppressed(): boolean {
  return suppressors > 0;
}

/** Hides Telegram's MainButton (whoever owns it) while `active`. No-op in a browser. */
export function useSuppressMainButton(active: boolean): void {
  useEffect(() => {
    if (!active) return undefined;
    suppressors += 1;
    for (const listener of suppressionListeners) listener();
    return () => {
      suppressors -= 1;
      for (const listener of suppressionListeners) listener();
    };
  }, [active]);
}

/**
 * Shows Telegram's native MainButton with `config` while the caller is mounted (pass `null` to
 * keep it hidden). The click listener is removed and the button hidden on cleanup, so every page
 * that does not use the button leaves it hidden. No-op in a browser.
 */
export function useMainButton(config: MainButtonConfig | null): void {
  const webApp = useWebApp();
  const suppressed = useSyncExternalStore(subscribeSuppression, isSuppressed, () => false);
  const active = config !== null && !suppressed;
  const handlerRef = useLatest(config?.onClick ?? noop);
  const text = config?.text;
  const disabled = config?.disabled ?? false;
  const loading = config?.loading ?? false;

  useEffect(() => {
    if (webApp === null || !active) return undefined;
    const button = webApp.MainButton;
    const handler = () => handlerRef.current();
    button.onClick(handler);
    button.show();
    return () => {
      button.offClick(handler);
      button.hideProgress();
      button.hide();
    };
  }, [webApp, active, handlerRef]);

  useEffect(() => {
    if (webApp === null || !active || text === undefined) return;
    const button = webApp.MainButton;
    button.setText(text);
    if (disabled) button.disable();
    else button.enable();
    if (loading) button.showProgress(false);
    else button.hideProgress();
  }, [webApp, active, text, disabled, loading]);
}

function noop(): void {
  // Placeholder while the MainButton is not in use.
}

export interface Haptics {
  impact: (style?: TelegramImpactStyle) => void;
  notify: (type: TelegramNotificationType) => void;
}

/** Haptic feedback when the Telegram client supports it; silent no-ops otherwise. */
export function useHaptics(): Haptics {
  const webApp = useWebApp();
  const impact = useCallback(
    (style: TelegramImpactStyle = 'light') => {
      try {
        webApp?.HapticFeedback?.impactOccurred(style);
      } catch {
        // Haptics are a nicety; never let them break a flow.
      }
    },
    [webApp],
  );
  const notify = useCallback(
    (type: TelegramNotificationType) => {
      try {
        webApp?.HapticFeedback?.notificationOccurred(type);
      } catch {
        // See above.
      }
    },
    [webApp],
  );
  return { impact, notify };
}
