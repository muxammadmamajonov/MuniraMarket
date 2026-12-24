'use client';

import { useI18n } from '@/i18n/context';

/**
 * "Buyurtma № 261224-DFB5DY". The sign and the number are one inline block, so a narrow line
 * breaks before "№" and never at the hyphen inside the number.
 */
export function OrderNumber({ number }: { number: string }) {
  const { dict } = useI18n();
  const [before = '', after = ''] = dict.orders.orderNumber.split('{number}');
  const sign = /\S+\s*$/.exec(before)?.[0] ?? '';
  return (
    <>
      {before.slice(0, before.length - sign.length)}
      <span className="inline-block max-w-full">{`${sign}${number}${after}`}</span>
    </>
  );
}
