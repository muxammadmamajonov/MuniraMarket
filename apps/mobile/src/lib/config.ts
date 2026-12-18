import Constants from 'expo-constants';
import { normalizeOrigin } from './origin';

/**
 * Storefront origin from the app config (`extra.apiOrigin`, set from `EXPO_PUBLIC_API_ORIGIN` in
 * app.config.ts), normalized; production when unset or invalid.
 */
export const API_ORIGIN: string = normalizeOrigin(Constants.expoConfig?.extra?.apiOrigin);

export const APP_VERSION: string = Constants.expoConfig?.version ?? '0.0.0';
