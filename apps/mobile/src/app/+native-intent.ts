import { isSignInLink } from '@/lib/sign-in';

/**
 * The link that ends a Telegram sign-in is not a screen: the session provider reads it. A running
 * app stays where it is; a cold start opens the profile, where signing in began.
 */
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  try {
    if (isSignInLink(path) || /^\/*auth\/telegram(\?|$)/.test(path)) {
      return initial ? '/profile' : null;
    }
  } catch {
    // Fall through: an unreadable link is the router's to handle.
  }
  return path;
}
