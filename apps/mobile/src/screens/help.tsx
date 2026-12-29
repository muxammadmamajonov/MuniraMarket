import * as Linking from 'expo-linking';
import type { ReactNode } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { Panel } from '@/components/panel';
import { usePalette } from '@/hooks/use-palette';
import { API_ORIGIN } from '@/lib/config';
import { useLocale } from '@/state/locale';
import { SPACE } from '@/theme';

/** How ordering, paying and delivery work: the website's help page. */
export function HelpScreen() {
  const palette = usePalette();
  const { t } = useLocale();
  const h = t.help;
  const credits = `${API_ORIGIN}/photo-credits.txt`;
  const openCredits = async () => {
    try {
      await Linking.openURL(credits);
    } catch {
      Alert.alert(t.errors.openFailed, credits);
    }
  };
  const paragraph = (text: string) => (
    <Text style={[styles.text, { color: palette.text }]}>{text}</Text>
  );
  const blocks: [title: string, body: ReactNode][] = [
    [
      h.orderingTitle,
      <View key="steps" style={styles.steps}>
        {h.orderingSteps.map((step, index) => (
          <View key={step} style={styles.step} accessible>
            <Text style={[styles.text, styles.number, { color: palette.brandText }]}>
              {index + 1}.
            </Text>
            <Text style={[styles.text, styles.stepText, { color: palette.text }]}>{step}</Text>
          </View>
        ))}
      </View>,
    ],
    [h.deliveryTitle, paragraph(h.deliveryText)],
    [h.paymentTitle, paragraph(h.paymentText)],
    [h.statusTitle, paragraph(h.statusText)],
    [h.phoneTitle, paragraph(h.phoneText)],
    [h.languageTitle, paragraph(h.languageText)],
    [
      h.photosTitle,
      <View key="photos" style={styles.photos}>
        {paragraph(h.photosText)}
        <Button title={h.photosLink} variant="secondary" onPress={() => void openCredits()} />
      </View>,
    ],
  ];

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: palette.background }}
      contentContainerStyle={styles.content}
    >
      <Text style={[styles.intro, { color: palette.text }]}>{h.intro}</Text>
      {blocks.map(([title, body]) => (
        <Panel key={title} title={title}>
          {body}
        </Panel>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: SPACE.lg, gap: SPACE.md, paddingBottom: SPACE.xxl },
  intro: { fontSize: 17, lineHeight: 24, fontWeight: '600' },
  text: { fontSize: 15, lineHeight: 22 },
  steps: { gap: SPACE.sm },
  step: { flexDirection: 'row', gap: SPACE.sm },
  number: { fontWeight: '700' },
  stepText: { flex: 1 },
  photos: { gap: SPACE.md },
});
