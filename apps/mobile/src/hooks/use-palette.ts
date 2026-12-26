import { useColorScheme } from 'react-native';

import { PALETTES, type Palette } from '@/theme';

export function usePalette(): Palette {
  return PALETTES[useColorScheme() === 'dark' ? 'dark' : 'light'];
}
