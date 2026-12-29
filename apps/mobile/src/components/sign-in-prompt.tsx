import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useAnnounce } from '@/hooks/use-announce';
import { usePalette } from '@/hooks/use-palette';
import { useLocale } from '@/state/locale';
import { useSession, type SignInFailure } from '@/state/session';
import { SPACE } from '@/theme';
import { Button } from './button';
import { Panel } from './panel';

/** Why an account is needed and the one button that gets one. */
export function SignInPrompt() {
  const palette = usePalette();
  const { t } = useLocale();
  const { signIn } = useSession();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<SignInFailure | null>(null);
  const message = failure === null ? null : t.auth[failure];
  useAnnounce(message);

  const start = async () => {
    setBusy(true);
    setFailure(null);
    setFailure(await signIn());
    setBusy(false);
  };

  return (
    <Panel tone="brand" title={t.auth.title}>
      <View style={styles.lines}>
        <Text style={[styles.text, { color: palette.text }]}>{t.auth.why}</Text>
        <Text style={[styles.text, { color: palette.textMuted }]}>{t.auth.shared}</Text>
      </View>
      <Button title={t.auth.button} icon="telegram" onPress={() => void start()} loading={busy} />
      {message !== null && <Text style={[styles.text, { color: palette.danger }]}>{message}</Text>}
      <Text style={[styles.small, { color: palette.textMuted }]}>{t.auth.trust}</Text>
    </Panel>
  );
}

const styles = StyleSheet.create({
  lines: { gap: SPACE.xs },
  text: { fontSize: 15, lineHeight: 21 },
  small: { fontSize: 13, lineHeight: 18 },
});
