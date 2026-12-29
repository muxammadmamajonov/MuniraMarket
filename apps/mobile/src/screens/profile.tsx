import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { Icon, type IconName } from '@/components/icon';
import { Panel } from '@/components/panel';
import { PhoneCard } from '@/components/phone-card';
import { SignInPrompt } from '@/components/sign-in-prompt';
import { useFormat } from '@/hooks/use-format';
import { usePalette } from '@/hooks/use-palette';
import { LOCALE_NAMES } from '@/i18n';
import { API_ORIGIN, APP_VERSION } from '@/lib/config';
import { APP_LOCALES, websiteLocale, type AppLocale } from '@/lib/locale';
import { useCartSync } from '@/state/cart-sync';
import { forgetCustomer } from '@/state/device-store';
import { useLocale } from '@/state/locale';
import { useSession } from '@/state/session';
import { RADIUS, SPACE, TAP } from '@/theme';

export function ProfileScreen() {
  const palette = usePalette();
  const { t, message } = useFormat();
  const { locale, setLocale } = useLocale();
  const { user, status, client, refresh } = useSession();
  const { leave } = useCartSync();
  const [leaving, setLeaving] = useState(false);
  const site = `${API_ORIGIN}/${websiteLocale(locale)}`;

  const open = async (url: string) => {
    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert(t.errors.openFailed, url);
    }
  };

  const chooseLanguage = (next: AppLocale) => {
    setLocale(next);
    // The bot writes in this language too; the app does not wait for it.
    if (user !== null) client.setLanguage(websiteLocale(next)).catch(() => {});
  };

  const confirmLogout = () =>
    Alert.alert(t.auth.logoutTitle, t.auth.logoutText, [
      { text: t.cart.cancel, style: 'cancel' },
      {
        text: t.auth.logout,
        style: 'destructive',
        onPress: () => {
          setLeaving(true);
          leave()
            .then(forgetCustomer)
            .catch(() => Alert.alert(t.errors.title, t.errors.message))
            .finally(() => setLeaving(false));
        },
      },
    ]);

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: palette.background }}
      contentContainerStyle={styles.content}
    >
      {status === 'anonymous' && <SignInPrompt />}
      {status === 'error' && (
        <Panel>
          <Text style={[styles.muted, { color: palette.textMuted }]}>{t.errors.message}</Text>
          <Button title={t.errors.retry} variant="secondary" onPress={() => void refresh()} />
        </Panel>
      )}
      {user !== null && (
        <>
          <View style={styles.user}>
            <Icon name="person" size={44} color={palette.brandText} />
            <Text style={[styles.userName, { color: palette.text }]} numberOfLines={2}>
              {`${user.first_name} ${user.last_name ?? ''}`.trim()}
            </Text>
          </View>
          <PhoneCard />
          <View style={[styles.card, { backgroundColor: palette.surface }]}>
            <Row
              first
              icon="receipt"
              role="link"
              label={t.orders.title}
              onPress={() => router.push('/orders')}
              trailing={<Icon name="chevronRight" size={18} color={palette.textMuted} />}
            />
          </View>
        </>
      )}

      <Section title={t.profile.language}>
        <View accessibilityRole="radiogroup">
          {APP_LOCALES.map((option, index) => {
            const selected = option === locale;
            return (
              <Row
                key={option}
                first={index === 0}
                onPress={() => chooseLanguage(option)}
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
      </Section>

      {user !== null && (
        <Button
          title={t.auth.logout}
          icon="logout"
          variant="secondary"
          onPress={confirmLogout}
          loading={leaving}
        />
      )}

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
  user: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.md,
  },
  userName: {
    flex: 1,
    fontSize: 20,
    fontWeight: '800',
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
