'use client';

import { useI18n } from '@/i18n/context';
import { formatDateTime } from '@/i18n/date';
import { formatPlural } from '@/i18n/format';

/** "24.12.2026 06:54 · 2 ta mahsulot": a narrow line breaks between the two parts only. */
export function OrderMeta({ createdAt, itemCount }: { createdAt: string; itemCount: number }) {
  const { dict, locale } = useI18n();
  return (
    <span className="min-w-0 text-sm text-muted-foreground">
      <span className="whitespace-nowrap">
        <time dateTime={createdAt}>{formatDateTime(createdAt)}</time>
        {' ·'}
      </span>{' '}
      <span className="whitespace-nowrap">
        {formatPlural(dict.orders.items, itemCount, locale)}
      </span>
    </span>
  );
}
