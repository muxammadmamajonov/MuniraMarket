import type { UserPublic } from '@muniramarket/contracts';
import { useQueryClient } from '@tanstack/react-query';
import * as Linking from 'expo-linking';
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { Icon, type IconName } from '@/components/icon';
import { Panel } from '@/components/panel';
import { Segmented } from '@/components/segmented';
import { SignInPrompt } from '@/components/sign-in-prompt';
import { useFormat } from '@/hooks/use-format';
import { usePalette } from '@/hooks/use-palette';
import { LOCALE_NAMES } from '@/i18n';
import { API_ORIGIN, APP_VERSION } from '@/lib/config';
import { APP_LOCALES, websiteLocale, type AppLocale } from '@/lib/locale';
import { fullName } from '@/lib/profile';
import { THEME_CHOICES } from '@/lib/theme-choice';
import { useAppearance } from '@/state/appearance';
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
  const { choice, setChoice } = useAppearance();
  const queries = useQueryClient();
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
            .then(() => {
              for (const key of ['delivery', 'addresses', 'orders', 'order']) {
                queries.removeQueries({ queryKey: [key] });
              }
            })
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
          <AccountCard user={user} />
          <Section title={t.profile.accountSection}>
            <LinkRow first icon="person" label={t.profile.personalLink} href="/personal" />
            <LinkRow icon="receipt" label={t.profile.ordersLink} href="/orders" />
            <LinkRow icon="pin" label={t.profile.addressesLink} href="/addresses" />
          </Section>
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

      <Section title={t.profile.theme} plain>
        <Segmented
          label={t.profile.theme}
          value={choice}
          onChange={setChoice}
          options={THEME_CHOICES.map((value) => ({ value, label: t.profile.themes[value] }))}
        />
      </Section>

      <Section title={t.profile.supportSection}>
        <LinkRow first icon="help" label={t.profile.helpLink} href="/help" />
        <Row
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

/** Who is signed in; opens the personal details. */
function AccountCard({ user }: { user: UserPublic }) {
  const palette = usePalette();
  const { t } = useFormat();
  const name = fullName(user);
  const below = user.phone_hint ?? (user.username ? `@${user.username}` : t.profile.phoneMissing);
  return (
    <Pressable
      onPress={() => router.push('/personal')}
      accessibilityRole="link"
      accessibilityLabel={`${name}, ${below}`}
      accessibilityHint={t.profile.personalLink}
      style={({ pressed }) => [
        styles.account,
        { backgroundColor: palette.surface, opacity: pressed ? 0.7 : 1 },
      ]}
    >
      <View style={[styles.avatar, { backgroundColor: palette.brand }]}>
        <Text style={[styles.initial, { color: palette.onBrand }]} allowFontScaling={false}>
          {(Array.from(name)[0] ?? '').toLocaleUpperCase()}
        </Text>
      </View>
      <View style={styles.accountText}>
        <Text style={[styles.userName, { color: palette.text }]} numberOfLines={2}>
          {name}
        </Text>
        <Text style={[styles.muted, { color: palette.textMuted }]}>{below}</Text>
      </View>
      <Icon name="chevronRight" size={16} color={palette.textMuted} />
    </Pressable>
  );
}

function LinkRow({ href, ...row }: { href: Href; icon: IconName; label: string; first?: boolean }) {
  const palette = usePalette();
  return (
    <Row
      {...row}
      role="link"
      onPress={() => router.push(href)}
      trailing={<Icon name="chevronRight" size={16} color={palette.textMuted} />}
    />
  );
}

function Section({
  title,
  plain = false,
  children,
}: {
  title: string;
  /** The content brings its own ground. */
  plain?: boolean;
  children: React.ReactNode;
}) {
  const palette = usePalette();
  return (
    <View style={styles.section}>
      <Text style={[styles.sectionTitle, { color: palette.textMuted }]} accessibilityRole="header">
        {title}
      </Text>
      {plain ? (
        children
      ) : (
        <View style={[styles.card, { backgroundColor: palette.surface }]}>{children}</View>
      )}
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
  account: {
    borderRadius: RADIUS.lg,
    borderCurve: 'continuous',
    padding: SPACE.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.md,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initial: {
    fontSize: 24,
    fontWeight: '700',
  },
  accountText: {
    flex: 1,
    gap: 2,
  },
  userName: {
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
