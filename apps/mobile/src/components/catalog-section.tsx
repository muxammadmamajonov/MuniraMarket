import type { CategoryNode } from '@muniramarket/contracts';
import { memo } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';

import { useFormat } from '@/hooks/use-format';
import { usePalette } from '@/hooks/use-palette';
import { categoryTint } from '@/lib/category-tint';
import { mosaicSpans, spanWidth, type TileSpan } from '@/lib/mosaic';
import { RADIUS, SPACE } from '@/theme';
import { CategoryTile } from './category-tile';
import { SectionHeader } from './section-header';

const PADDING = SPACE.lg;
const GAP = SPACE.sm;

/** Tiles grow with the text; from large text on, every tile is half a row, then a whole one. */
function useMosaic(names: readonly string[]) {
  const { width, fontScale } = useWindowDimensions();
  const spans: TileSpan[] =
    fontScale > 1.9
      ? names.map(() => 6)
      : fontScale > 1.3
        ? names.map((_, index) => (index === names.length - 1 && names.length % 2 === 1 ? 6 : 3))
        : mosaicSpans(names);
  return {
    spans,
    height: Math.round((width >= 600 ? 176 : 136) * Math.min(Math.max(fontScale, 1), 1.5)),
    tileWidth: (span: TileSpan) => spanWidth(span, width - PADDING * 2, GAP),
  };
}

/** One aisle of the catalog: its name and its shelves as a mosaic in the aisle's colour. */
export const CatalogSection = memo(function CatalogSection({ aisle }: { aisle: CategoryNode }) {
  const { name } = useFormat();
  const shelves = aisle.children.length > 0 ? aisle.children : [aisle];
  const { spans, height, tileWidth } = useMosaic(shelves.map(name));
  return (
    <View style={styles.section}>
      {/* An aisle of one tile: the tile already says its name. */}
      {aisle.children.length > 0 ? (
        <SectionHeader
          title={name(aisle)}
          href={{ pathname: '/category/[slug]', params: { slug: aisle.slug } }}
        />
      ) : null}
      <View style={styles.mosaic}>
        {shelves.map((shelf, index) => {
          const span = spans[index] ?? 3;
          return (
            <CategoryTile
              key={shelf.id}
              category={shelf}
              tint={categoryTint(aisle.slug)}
              width={tileWidth(span)}
              height={height}
              wide={span >= 4}
            />
          );
        })}
      </View>
    </View>
  );
});

/** Two sections' boxes before the categories arrive. */
export function CatalogSkeletonSections() {
  const palette = usePalette();
  const { spans, height, tileWidth } = useMosaic(['aa', 'a', 'a', 'a', 'a']);
  return (
    <>
      {[0, 1].map((section) => (
        <View key={section} style={styles.section}>
          <View style={[styles.title, { backgroundColor: palette.tile }]} />
          <View style={styles.mosaic}>
            {spans.map((span, index) => (
              <View
                key={index}
                style={[
                  styles.box,
                  { width: tileWidth(span), height, backgroundColor: palette.tile },
                ]}
              />
            ))}
          </View>
        </View>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: SPACE.sm + 2,
    paddingBottom: SPACE.xl + 2,
  },
  mosaic: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: GAP,
    paddingHorizontal: PADDING,
  },
  title: {
    marginHorizontal: PADDING,
    marginVertical: 5,
    width: 180,
    height: 22,
    borderRadius: 11,
  },
  box: {
    borderRadius: RADIUS.lg + 2,
    borderCurve: 'continuous',
  },
});
