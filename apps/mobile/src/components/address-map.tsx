import * as Linking from 'expo-linking';
import { useState } from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

import { usePalette } from '@/hooks/use-palette';
import { isCompleteAddress, parseAddress, type Address } from '@/lib/address';
import { API_ORIGIN } from '@/lib/config';
import { websiteLocale } from '@/lib/locale';
import { isSameOrigin } from '@/lib/origin';
import { useLocale } from '@/state/locale';
import { Button } from './button';
import { ErrorState, LoadingState } from './screen-state';

/**
 * The website's address picker, full screen: one map, one set of delivery rules for every version
 * of the shop. The page gets the current address when it loads and answers with messages; the
 * address never travels in a URL.
 */
export function AddressMap({
  visible,
  address,
  onClose,
  onPick,
}: {
  visible: boolean;
  address: Address | null;
  onClose: () => void;
  onPick: (address: Address) => void;
}) {
  const palette = usePalette();
  const { t, locale } = useLocale();
  const [attempt, setAttempt] = useState(0);
  const [refused, setRefused] = useState(false);
  const retry = () => {
    setRefused(false);
    setAttempt(attempt + 1);
  };
  const failed = (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: palette.background }]}>
      <ErrorState onRetry={retry} />
      <View style={styles.close}>
        <Button title={t.cart.cancel} variant="secondary" onPress={onClose} />
      </View>
    </View>
  );
  const uri = `${API_ORIGIN}/${websiteLocale(locale)}/app/address`;

  const onMessage = ({ nativeEvent }: WebViewMessageEvent) => {
    if (!isSameOrigin(nativeEvent.url, API_ORIGIN)) return;
    try {
      const message = JSON.parse(nativeEvent.data) as { type?: unknown; address?: unknown };
      if (message.type === 'close') onClose();
      if (message.type !== 'address') return;
      const picked = parseAddress(message.address);
      if (isCompleteAddress(picked)) onPick(picked);
    } catch {
      // Not a message of ours.
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onClose}
    >
      <SafeAreaView style={[styles.screen, { backgroundColor: palette.background }]}>
        <WebView
          key={attempt}
          source={{ uri }}
          style={{ backgroundColor: palette.background }}
          injectedJavaScriptBeforeContentLoaded={`window.__MM_ADDRESS__ = ${JSON.stringify(address)}; true;`}
          onMessage={onMessage}
          geolocationEnabled
          setSupportMultipleWindows={false}
          // The page stays in the shop; the map's own links (terms, "open in Yandex") leave it.
          onShouldStartLoadWithRequest={(request) => {
            if (request.isTopFrame === false || isSameOrigin(request.url, API_ORIGIN)) return true;
            if (request.url.startsWith('https://')) Linking.openURL(request.url).catch(() => {});
            return request.url === 'about:blank';
          }}
          startInLoadingState
          renderLoading={() => (
            <View style={[StyleSheet.absoluteFill, { backgroundColor: palette.background }]}>
              <LoadingState />
              <View style={styles.close}>
                <Button title={t.cart.cancel} variant="secondary" onPress={onClose} />
              </View>
            </View>
          )}
          renderError={() => failed}
          // An error page of the site has no way back to the app.
          onHttpError={() => setRefused(true)}
        />
        {refused && failed}
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  close: { padding: 16 },
});
