import Constants from 'expo-constants';
import { normalizeOrigin } from './origin';

/**
 * Storefront origin from the app config (`extra.apiOrigin`, set from `EXPO_PUBLIC_API_ORIGIN` in
 * app.config.ts), normalized; production when unset or invalid.
 */
export const API_ORIGIN: string = normalizeOrigin(Constants.expoConfig?.extra?.apiOrigin);

export const APP_VERSION: string = Constants.expoConfig?.version ?? '0.0.0';

const bot: unknown = Constants.expoConfig?.extra?.botUsername;

/** Asks for the customer's own number in the bot, where Telegram vouches for it. */
export const VERIFY_PHONE_URL = `https://t.me/${
  typeof bot === 'string' && /^\w{5,32}$/.test(bot) ? bot : 'MuniraMarketBot'
}?start=phone`;
