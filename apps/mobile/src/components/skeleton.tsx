import { StyleSheet, View, useWindowDimensions, type DimensionValue } from 'react-native';

import { usePalette } from '@/hooks/use-palette';
import { useLocale } from '@/state/locale';
import { RADIUS, SPACE } from '@/theme';

/**
 * Placeholders with the shape of what is loading. They do not animate, so there is nothing to
 * switch off for reduced motion.
 */

/** Groups placeholders into one element that a screen reader announces as "loading". */
export function SkeletonGroup({ children }: { children: React.ReactNode }) {
  const { t } = useLocale();
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={t.common.loading}>
      {children}
    </View>
  );
}

function Line({
  width,
  height,
  lineHeight,
  align = 'flex-start',
}: {
  width: DimensionValue;
  /** Height of the bar itself. */
  height: number;
  /** Line box of the text it stands for, so the layout does not move when the text arrives. */
  lineHeight: number;
  align?: 'flex-start' | 'center';
}) {
  const palette = usePalette();
  const { fontScale } = useWindowDimensions();
  return (
    <View style={{ height: lineHeight * fontScale, justifyContent: 'center', alignItems: align }}>
      <View
        style={{
          width,
          height: height * fontScale,
          borderRadius: (height * fontScale) / 2,
          backgroundColor: palette.tile,
        }}
      />
    </View>
  );
}

function Photo({ radius = RADIUS.md }: { radius?: number }) {
  const palette = usePalette();
  return <View style={[styles.photo, { borderRadius: radius, backgroundColor: palette.tile }]} />;
}

/** Same boxes as `ProductCard`: photo, price, two name lines, unit line. */
export function ProductCardSkeleton({ width }: { width: number }) {
  return (
    <View style={{ width }}>
      <Photo />
      <View style={styles.cardBody}>
        <Line width="55%" height={14} lineHeight={22} />
        <View>
          <Line width="90%" height={10} lineHeight={18} />
          <Line width="65%" height={10} lineHeight={18} />
        </View>
        <Line width="30%" height={8} lineHeight={16} />
      </View>
    </View>
  );
}

/** Same boxes as `CategoryTile`. */
export function CategoryTileSkeleton({ width }: { width: number }) {
  return (
    <View style={[styles.tile, { width }]}>
      <Photo />
      <View>
        <Line width="80%" height={9} lineHeight={16} align="center" />
        <Line width="50%" height={9} lineHeight={16} align="center" />
      </View>
    </View>
  );
}

/** Product page before the product arrives. */
export function ProductPageSkeleton() {
  return (
    <SkeletonGroup>
      <View style={styles.page}>
        <Photo radius={RADIUS.lg} />
        <View>
          <Line width="45%" height={22} lineHeight={34} />
          <Line width="30%" height={10} lineHeight={20} />
          <View style={styles.pageTitle}>
            <Line width="92%" height={16} lineHeight={28} />
            <Line width="60%" height={16} lineHeight={28} />
          </View>
        </View>
      </View>
    </SkeletonGroup>
  );
}

const styles = StyleSheet.create({
  photo: {
    width: '100%',
    aspectRatio: 1,
    borderCurve: 'continuous',
  },
  cardBody: {
    paddingTop: SPACE.sm,
    gap: 2,
  },
  tile: {
    gap: SPACE.xs + 2,
  },
  page: {
    padding: SPACE.lg,
    gap: SPACE.lg,
  },
  pageTitle: {
    marginTop: SPACE.sm,
  },
});
