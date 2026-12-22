'use client';

import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { useI18n } from '@/i18n/context';
import { useSession } from '@/lib/session';
import { BottomSheet } from './bottom-sheet';
import { SignInPrompt } from './sign-in-prompt';

const SignInSheetContext = createContext<() => void>(() => undefined);

/**
 * One sign-in sheet for the whole page. The cart needs an account, so tapping "+" without one
 * opens it: a button that does nothing explains nothing.
 */
export function SignInSheetProvider({ children }: { children: ReactNode }) {
  const { dict } = useI18n();
  const { status } = useSession();
  const [requested, setRequested] = useState(false);
  // Signing in inside Telegram happens in place; the sheet has done its job then.
  const open = requested && (status === 'anonymous' || status === 'error');
  const ask = useMemo(() => () => setRequested(true), []);
  return (
    <SignInSheetContext value={ask}>
      {children}
      <BottomSheet
        open={open}
        onClose={() => setRequested(false)}
        title={dict.auth.screenTitle}
        closeLabel={dict.catalog.closeFilters}
      >
        <SignInPrompt />
      </BottomSheet>
    </SignInSheetContext>
  );
}

/** Opens the sign-in sheet. */
export function useAskToSignIn(): () => void {
  return useContext(SignInSheetContext);
}
