'use client';

import { useEffect, useRef, useState } from 'react';
import { INPUT_ON_PAGE } from './classes';

/**
 * Search field of a list. Typing updates the URL after a short pause, Enter immediately; a URL that
 * changed from outside (back button, "reset filters") replaces the text. `value` is the URL's `q`.
 */
export function SearchBox({
  value,
  onSearch,
  label,
  placeholder,
  testId,
  delayMs = 350,
}: {
  value: string;
  onSearch: (query: string) => void;
  label: string;
  placeholder?: string | undefined;
  testId?: string | undefined;
  delayMs?: number;
}) {
  const [text, setText] = useState(value);
  const [seen, setSeen] = useState(value);
  // The query this box last asked for. When the URL catches up with it, the text stays (more may
  // have been typed since); any other new `value` came from outside and replaces the text.
  const [asked, setAsked] = useState(value);
  if (value !== seen) {
    setSeen(value);
    if (value !== asked) {
      setAsked(value);
      setText(value);
    }
  }

  // The pause may outlast a render: call the `onSearch` of the latest one.
  const latest = useRef(onSearch);
  useEffect(() => {
    latest.current = onSearch;
  }, [onSearch]);

  // Text that came from outside equals `asked`, so nothing is left waiting to undo it.
  const query = text.trim();
  useEffect(() => {
    if (query === asked) return undefined;
    const timer = setTimeout(() => {
      setAsked(query);
      latest.current(query);
    }, delayMs);
    return () => clearTimeout(timer);
  }, [query, asked, delayMs]);

  return (
    <form
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        if (query === asked) return;
        setAsked(query);
        onSearch(query);
      }}
      className="w-full min-w-0"
    >
      <input
        type="search"
        value={text}
        aria-label={label}
        placeholder={placeholder}
        data-testid={testId}
        maxLength={100}
        enterKeyHint="search"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        autoComplete="off"
        onChange={(event) => setText(event.target.value)}
        className={INPUT_ON_PAGE}
      />
    </form>
  );
}
