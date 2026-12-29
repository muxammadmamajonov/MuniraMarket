/** MuniraMarket brand red (same as the website). */
export const BRAND = '#a8121b';

export interface Palette {
  /** Screen background. */
  background: string;
  /** Cards, grouped rows, search field. */
  surface: string;
  /** Soft tile behind product and category photos, the same for every aisle. */
  tile: string;
  /** Basket glyph on `tile` when there is no photo. */
  tileGlyph: string;
  text: string;
  textMuted: string;
  border: string;
  /** Filled buttons and the "+" button. */
  brand: string;
  /** Text on `brand`. */
  onBrand: string;
  /** Brand-coloured text and icons on `background` (lighter in dark mode for contrast). */
  brandText: string;
  /** Soft brand background for chips and the stepper. */
  brandSoft: string;
  success: string;
  warning: string;
  danger: string;
}

export const PALETTES: Record<'light' | 'dark', Palette> = {
  light: {
    background: '#ffffff',
    surface: '#f4f4f6',
    tile: '#f4f4f6',
    tileGlyph: '#a6a6b0',
    text: '#16161a',
    textMuted: '#6b6b76',
    border: '#e4e4e9',
    brand: BRAND,
    onBrand: '#ffffff',
    brandText: BRAND,
    brandSoft: '#fbe9ea',
    success: '#1d7a3e',
    warning: '#a35c00',
    danger: '#b3261e',
  },
  dark: {
    background: '#0f0f11',
    surface: '#1c1c20',
    tile: '#1c1c20',
    tileGlyph: '#6a6a74',
    text: '#f4f4f6',
    textMuted: '#a3a3ad',
    border: '#2e2e34',
    brand: BRAND,
    onBrand: '#ffffff',
    brandText: '#ff7a80',
    brandSoft: '#3a1416',
    success: '#5fd38a',
    warning: '#f0b45a',
    danger: '#ff8a80',
  },
};

export const SPACE = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const RADIUS = { sm: 10, md: 14, lg: 20, pill: 999 } as const;

/** Minimum size of anything tappable (Apple HIG 44pt, Material 48dp). */
export const TAP = 48;
