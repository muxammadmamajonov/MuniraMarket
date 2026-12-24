import type { Locale } from '@muniramarket/contracts';
import type { Dictionary } from '@/i18n';
import { SearchField } from './search-field';
import { FOCUS_RING, FOCUS_RING_ON_BRAND, PRESS } from './ui-classes';

export interface SearchFormProps {
  locale: Locale;
  dict: Dictionary;
  /** Current query, to prefill on the search page. */
  defaultValue?: string;
  className?: string;
  /** In the header bar: the button is a quiet part of the field instead of a block of its own. */
  compact?: boolean;
}

/**
 * Plain GET form to `/<locale>/search?q=...`; works without JavaScript. The input is 16px (the
 * global rule that stops iOS Safari from zooming on focus), a plain text field (no browser cancel
 * "x"; see `SearchField` for the custom clear button) with a search key on the on-screen keyboard.
 */
export function SearchForm({
  locale,
  dict,
  defaultValue = '',
  className,
  compact = false,
}: SearchFormProps) {
  return (
    <form
      action={`/${locale}/search`}
      method="get"
      role="search"
      aria-label={dict.search.label}
      className={`flex gap-2 ${className ?? ''}`}
    >
      <SearchField
        defaultValue={defaultValue}
        placeholder={dict.search.placeholder}
        label={dict.search.label}
        clearLabel={dict.search.clear}
      />
      {/* Phones submit with the keyboard's Search key (`enterKeyHint`), like native apps; the
          button is for wider screens, where a mouse user expects one. In the header bar it waits for
          `xl`: on a tablet the field itself needs that room. */}
      <button
        type="submit"
        className={`hidden min-h-12 items-center justify-center rounded-2xl px-5 font-semibold ${compact ? `bg-(--mm-brand-charcoal) text-white hover:bg-(--mm-brand-near-black) xl:inline-flex ${FOCUS_RING_ON_BRAND}` : `bg-foreground text-background hover:opacity-90 sm:inline-flex ${FOCUS_RING}`} ${PRESS}`}
      >
        {dict.search.submit}
      </button>
    </form>
  );
}
