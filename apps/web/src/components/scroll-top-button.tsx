'use client';

import { useEffect, useState } from 'react';
import { useI18n } from '@/i18n/context';
import { ArrowUpIcon } from './icons';
import { FOCUS_RING, PRESS } from './ui-classes';

/** Shown once the customer is this many screens down the page. */
const SHOW_AFTER_SCREENS = 1.5;

/**
 * Round "back to top" button for long pages of shelves. Hidden near the top; once the page has
 * been scrolled well down it appears at the bottom right, above the cart bar's spot, so the two
 * never cover each other. Scrolls smoothly unless the visitor asked for reduced motion.
 */
export function ScrollTopButton() {
  const { dict } = useI18n();
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const update = () => setShown(window.scrollY > window.innerHeight * SHOW_AFTER_SCREENS);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);

  if (!shown) return null;

  const toTop = () => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
  };

  return (
    <button
      type="button"
      data-testid="scroll-top"
      onClick={toTop}
      aria-label={dict.home.scrollTop}
      title={dict.home.scrollTop}
      className={`fixed right-[calc(1rem+var(--mm-inset-right))] bottom-[calc(var(--mm-nav-h)+var(--mm-inset-bottom)+5.25rem)] z-20 flex size-12 items-center justify-center rounded-full bg-surface text-foreground shadow-lg ring-1 ring-border hover:bg-surface-muted ${PRESS} ${FOCUS_RING}`}
    >
      <ArrowUpIcon />
    </button>
  );
}
