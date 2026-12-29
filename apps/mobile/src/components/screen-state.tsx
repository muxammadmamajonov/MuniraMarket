import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { useAnnounce } from '@/hooks/use-announce';
import { usePalette } from '@/hooks/use-palette';
import { useLocale } from '@/state/locale';
import { SPACE } from '@/theme';
import { Button } from './button';
import { Icon, type IconName } from './icon';

export function LoadingState() {
  const palette = usePalette();
  const { t } = useLocale();
  return (
    <View
      style={styles.center}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={t.common.loading}
    >
      <ActivityIndicator color={palette.brandText} size="large" />
    </View>
  );
}

export function ErrorState({ onRetry }: { onRetry: () => void }) {
  const { t } = useLocale();
  return (
    <MessageState
      icon="error"
      title={t.errors.title}
      text={t.errors.message}
      action={{ title: t.errors.retry, onPress: onRetry }}
      announce
    />
  );
}

export function MessageState({
  icon,
  title,
  text,
  action,
  announce = false,
}: {
  icon: IconName;
  title: string;
  text?: string;
  action?: { title: string; onPress: () => void };
  /** Read it out when it appears, for a state that replaces what the shopper asked for. */
  announce?: boolean;
}) {
  const palette = usePalette();
  useAnnounce(announce ? (text === undefined ? title : `${title}. ${text}`) : null);
  return (
    <View style={styles.center}>
      <View style={[styles.badge, { backgroundColor: palette.surface }]}>
        <Icon name={icon} size={36} color={palette.textMuted} />
      </View>
      <Text style={[styles.title, { color: palette.text }]} accessibilityRole="header">
        {title}
      </Text>
      {text !== undefined && (
        <Text style={[styles.text, { color: palette.textMuted }]}>{text}</Text>
      )}
      {action !== undefined && (
        <View style={styles.action}>
          <Button title={action.title} onPress={action.onPress} variant="secondary" />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACE.xl,
    gap: SPACE.sm,
    minHeight: 280,
  },
  badge: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACE.sm,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
  },
  text: {
    fontSize: 15,
    textAlign: 'center',
    maxWidth: 320,
  },
  action: {
    marginTop: SPACE.md,
    maxWidth: 320,
    width: '100%',
  },
});
