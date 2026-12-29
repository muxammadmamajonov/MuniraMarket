import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useEffectEvent, useSyncExternalStore } from 'react';
import { StyleSheet, Text } from 'react-native';
import Animated, { FadeInDown, FadeOutDown, ReduceMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAnnounce } from '@/hooks/use-announce';
import { usePalette } from '@/hooks/use-palette';
import { API_ORIGIN } from '@/lib/config';
import { isOnline, reportConnection, subscribeConnection } from '@/lib/connection';
import { useLocale } from '@/state/locale';
import { RADIUS, SPACE } from '@/theme';

const CHECK_EVERY_MS = 5_000;
/** Clear of the tab bar, the cart bar and the product screen's two buttons. */
const ABOVE_BARS = 140;

/** Says that there is no connection, and reads everything on screen again once there is. */
export function OfflineBanner() {
  const palette = usePalette();
  const { t } = useLocale();
  const { bottom } = useSafeAreaInsets();
  const queries = useQueryClient();
  const online = useSyncExternalStore(subscribeConnection, isOnline);
  useAnnounce(online ? null : t.offline);

  const recovered = useEffectEvent(() => {
    void queries.invalidateQueries();
  });
  useEffect(() => {
    if (online) return;
    const timer = setInterval(() => {
      fetch(`${API_ORIGIN}/robots.txt`, { method: 'HEAD', cache: 'no-store', credentials: 'omit' })
        .then(() => {
          reportConnection(true);
          recovered();
        })
        .catch(() => {});
    }, CHECK_EVERY_MS);
    return () => clearInterval(timer);
  }, [online]);

  if (online) return null;
  return (
    <Animated.View
      entering={FadeInDown.duration(200).reduceMotion(ReduceMotion.System)}
      exiting={FadeOutDown.duration(150).reduceMotion(ReduceMotion.System)}
      // What it covers keeps working.
      pointerEvents="none"
      style={[styles.banner, { bottom: bottom + ABOVE_BARS, backgroundColor: palette.text }]}
    >
      <Text style={[styles.text, { color: palette.background }]} maxFontSizeMultiplier={1.4}>
        {t.offline}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  banner: {
    position: 'absolute',
    left: SPACE.lg,
    right: SPACE.lg,
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    paddingHorizontal: SPACE.lg,
    paddingVertical: SPACE.md,
  },
  text: { fontSize: 14, lineHeight: 19, textAlign: 'center', fontWeight: '500' },
});
