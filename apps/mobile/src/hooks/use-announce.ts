import { useIsFocused } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AccessibilityInfo } from 'react-native';

/**
 * Reads `message` out with VoiceOver / TalkBack when it appears or changes, for updates that
 * happen away from the reader's focus (results loaded, request failed). `null` stays silent, and
 * so do screens that are covered by another one; coming back does not repeat the message.
 */
export function useAnnounce(message: string | null) {
  const focused = useIsFocused();
  const last = useRef<string | null>(null);
  useEffect(() => {
    if (!focused || message === last.current) return;
    last.current = message;
    if (message !== null) AccessibilityInfo.announceForAccessibility(message);
  }, [focused, message]);
}
