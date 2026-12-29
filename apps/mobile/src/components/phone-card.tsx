import * as Linking from 'expo-linking';
import { useEffect, useEffectEvent, useState } from 'react';
import { ActivityIndicator, Alert, AppState, StyleSheet, Text, View } from 'react-native';

import { usePalette } from '@/hooks/use-palette';
import { VERIFY_PHONE_URL } from '@/lib/config';
import { useLocale } from '@/state/locale';
import { useSession } from '@/state/session';
import { SPACE } from '@/theme';
import { Button } from './button';
import { Icon } from './icon';
import { Panel } from './panel';

const CHECK_EVERY_MS = 1_500;
const CHECKS = 10;

/**
 * The account's phone number. Telegram vouches for it: the customer shares their own contact with
 * the shop's bot and comes back; the app then asks the server whether it has arrived.
 */
export function PhoneCard({ checkout = false }: { checkout?: boolean }) {
  const palette = usePalette();
  const { t } = useLocale();
  const { user, refresh } = useSession();
  const [phase, setPhase] = useState<'idle' | 'opened' | 'checking' | 'timeout'>('idle');
  const verified = user?.phone_verified === true;

  useEffect(() => {
    if (phase !== 'checking') return;
    let stopped = false;
    void (async () => {
      for (let check = 0; check < CHECKS && !stopped; check += 1) {
        const fresh = await refresh();
        if (stopped || fresh?.phone_verified === true) return;
        await new Promise((resolve) => setTimeout(resolve, CHECK_EVERY_MS));
      }
      if (!stopped) setPhase('timeout');
    })();
    return () => {
      stopped = true;
    };
    // `refresh` is recreated on every render; the phase alone starts and stops the checks.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const onReturn = useEffectEvent(() => {
    if (phase === 'opened') setPhase('checking');
  });
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') onReturn();
    });
    return () => subscription.remove();
  }, []);

  const openBot = async () => {
    setPhase('opened');
    try {
      await Linking.openURL(VERIFY_PHONE_URL);
    } catch {
      setPhase('idle');
      Alert.alert(t.errors.openFailed, VERIFY_PHONE_URL);
    }
  };

  if (verified) {
    if (checkout) return null;
    return (
      <Panel title={t.phone.heading}>
        <View style={styles.row}>
          <Icon name="check" size={18} color={palette.success} />
          <Text style={[styles.text, { color: palette.text }]}>
            {[user?.phone_hint, t.phone.verified].filter(Boolean).join(' · ')}
          </Text>
        </View>
      </Panel>
    );
  }

  return (
    <Panel tone="brand" title={checkout ? t.phone.checkoutTitle : t.phone.heading}>
      <Text style={[styles.text, { color: palette.text }]}>
        {checkout ? t.phone.checkoutText : t.phone.why}
      </Text>
      <Text style={[styles.text, { color: palette.textMuted }]}>{t.phone.appHint}</Text>
      <Button title={t.phone.openBot} icon="telegram" onPress={() => void openBot()} />
      {phase === 'checking' && (
        <View style={styles.row} accessibilityLiveRegion="polite">
          <ActivityIndicator color={palette.brandText} />
          <Text style={[styles.text, { color: palette.textMuted }]}>{t.phone.waiting}</Text>
        </View>
      )}
      {phase === 'timeout' && (
        <>
          <Text style={[styles.text, { color: palette.warning }]} accessibilityLiveRegion="polite">
            {t.phone.timeout}
          </Text>
          <Button
            title={t.phone.checkAgain}
            variant="secondary"
            onPress={() => setPhase('checking')}
          />
        </>
      )}
    </Panel>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm },
  text: { fontSize: 15, lineHeight: 21, flexShrink: 1 },
});
