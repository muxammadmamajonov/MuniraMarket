export {
  useBackButton,
  useHaptics,
  useMainButton,
  useSuppressMainButton,
  type BackButtonConfig,
  type Haptics,
  type MainButtonConfig,
} from './hooks';
export { TelegramProvider, useTelegram, type TelegramContextValue } from './provider';
export {
  ServerlessCallError,
  callServerless,
  type CallServerlessOptions,
  type ServerlessErrorType,
} from './serverless';
export {
  armFullscreenOnFirstGesture,
  canRequestFullscreen,
  disableVerticalSwipes,
  exitFullscreenIfOn,
  isMobileTelegram,
  requestFullscreenOnce,
} from './fullscreen';
export { canRequestContact, requestContact, type ContactRequestOutcome } from './contact';
export { applySafeAreaInsets, clearSafeAreaInsets, useTelegramSafeArea } from './safe-area';
export { applyTelegramTheme, useTelegramTheme } from './theme';
export type * from './types';
export { TELEGRAM_LOADER } from './loader';
export { TELEGRAM_WEB_APP_SCRIPT_URL, getTelegramWebApp, isTelegramMiniApp } from './webapp';
