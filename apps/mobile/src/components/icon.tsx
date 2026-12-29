import { SymbolView } from 'expo-symbols';
import type { ColorValue, StyleProp, ViewStyle } from 'react-native';

/** SF Symbol on iOS, Material Symbol on Android: one name per concept used in the app. */
const ICONS = {
  search: { ios: 'magnifyingglass', android: 'search' },
  plus: { ios: 'plus', android: 'add' },
  minus: { ios: 'minus', android: 'remove' },
  chevronRight: { ios: 'chevron.right', android: 'chevron_right' },
  arrowUp: { ios: 'arrow.up', android: 'arrow_upward' },
  basket: { ios: 'basket', android: 'shopping_basket' },
  cart: { ios: 'cart', android: 'shopping_cart' },
  trash: { ios: 'trash', android: 'delete' },
  globe: { ios: 'globe', android: 'language' },
  receipt: { ios: 'list.bullet.rectangle', android: 'receipt_long' },
  clear: { ios: 'xmark.circle.fill', android: 'cancel' },
  person: { ios: 'person.crop.circle', android: 'account_circle' },
  external: { ios: 'arrow.up.right.square', android: 'open_in_new' },
  truck: { ios: 'truck.box', android: 'local_shipping' },
  check: { ios: 'checkmark', android: 'check' },
  error: { ios: 'exclamationmark.triangle', android: 'error' },
  telegram: { ios: 'paperplane.fill', android: 'send' },
  pin: { ios: 'mappin.and.ellipse', android: 'location_on' },
  logout: { ios: 'rectangle.portrait.and.arrow.right', android: 'logout' },
  storefront: { ios: 'storefront', android: 'storefront' },
} as const;

export type IconName = keyof typeof ICONS;

export function Icon({
  name,
  size = 22,
  color,
  style,
}: {
  name: IconName;
  size?: number;
  color: ColorValue;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <SymbolView
      name={ICONS[name]}
      size={size}
      tintColor={color}
      style={[{ width: size, height: size }, style]}
      accessibilityElementsHidden
      importantForAccessibility="no"
    />
  );
}
