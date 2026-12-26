import * as Linking from 'expo-linking';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { useFormat } from '@/hooks/use-format';
import { usePalette } from '@/hooks/use-palette';
import { LOCALE_NAMES } from '@/i18n';
import { API_ORIGIN, APP_VERSION } from '@/lib/config';
import { APP_LOCALES, websiteLocale } from '@/lib/locale';
import { useLocale } from '@/state/locale';
import { RADIUS, SPACE, TAP } from '@/theme';

export function ProfileScreen() {
  const palette = usePalette();
  const { t, message } = useFormat();
  const { locale, setLocale } = useLocale();
  const site = `${API_ORIGIN}/${websiteLocale(locale)}`;

  const open = async (url: string) => {
    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert(t.errors.openFailed, url);
    }
  };

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: palette.background }}
      contentContainerStyle={styles.content}
    >
      <View style={[styles.card, styles.signIn, { backgroundColor: palette.brandSoft }]}>
        <Icon name="person" size={40} color={palette.brandText} />
        <View style={styles.signInText}>
          <Text style={[styles.signInTitle, { color: palette.text }]}>{t.profile.signInTitle}</Text>
          <Text style={[styles.muted, { color: palette.textMuted }]}>{t.profile.signInText}</Text>
        </View>
      </View>

      <Section title={t.profile.language}>
        <View accessibilityRole="radiogroup">
          {APP_LOCALES.map((option, index) => {
            const selected = option === locale;
            return (
              <Row
                key={option}
                first={index === 0}
                onPress={() => setLocale(option)}
                role="radio"
                selected={selected}
                label={LOCALE_NAMES[option]}
                trailing={
                  selected ? <Icon name="check" size={20} color={palette.brandText} /> : null
                }
              />
            );
          })}
        </View>
      </Section>

      <Section title={t.profile.links}>
        <Row
          first
          icon="globe"
          role="link"
          label={t.profile.website}
          onPress={() => void open(site)}
          trailing={<Icon name="external" size={18} color={palette.textMuted} />}
        />
        <Row
          icon="receipt"
          role="link"
          label={t.profile.orders}
          onPress={() => void open(`${site}/orders`)}
          trailing={<Icon name="external" size={18} color={palette.textMuted} />}
        />
      </Section>

      <Text style={[styles.version, { color: palette.textMuted }]}>
        {message(t.profile.version, { version: APP_VERSION })}
      </Text>
    </ScrollView>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const palette = usePalette();
  return (
    <View style={styles.section}>
      <Text style={[styles.sectionTitle, { color: palette.textMuted }]} accessibilityRole="header">
        {title}
      </Text>
      <View style={[styles.card, { backgroundColor: palette.surface }]}>{children}</View>
    </View>
  );
}

function Row({
  label,
  icon,
  trailing,
  onPress,
  first = false,
  role = 'button',
  selected,
}: {
  label: string;
  icon?: IconName;
  trailing?: React.ReactNode;
  onPress: () => void;
  first?: boolean;
  role?: 'button' | 'radio' | 'link';
  selected?: boolean;
}) {
  const palette = usePalette();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={role}
      accessibilityState={role === 'radio' ? { checked: selected === true } : undefined}
      style={({ pressed }) => [
        styles.row,
        !first && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.border },
        { opacity: pressed ? 0.7 : 1 },
      ]}
    >
      {icon !== undefined && <Icon name={icon} size={22} color={palette.brandText} />}
      <Text style={[styles.rowLabel, { color: palette.text }]}>{label}</Text>
      {trailing}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: SPACE.lg,
    gap: SPACE.xl,
  },
  card: {
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  signIn: {
    flexDirection: 'row',
    gap: SPACE.md,
    padding: SPACE.lg,
    alignItems: 'flex-start',
  },
  signInText: {
    flex: 1,
    gap: SPACE.xs,
  },
  signInTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  muted: {
    fontSize: 14,
    lineHeight: 20,
  },
  section: {
    gap: SPACE.sm,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginLeft: SPACE.xs,
  },
  row: {
    minHeight: TAP + 4,
    paddingHorizontal: SPACE.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.md,
  },
  rowLabel: {
    flex: 1,
    fontSize: 16,
  },
  version: {
    textAlign: 'center',
    fontSize: 13,
  },
});
