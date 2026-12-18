import type { Dictionary } from '@/i18n';
import { PinIcon, WalletIcon } from './icons';

/**
 * A calm note about how ordering works, using only what the app does: a Yandex Go courier brings
 * the order, the customer pays for the goods on delivery and pays the courier for the delivery.
 * No offers, discounts or promises.
 */
export function DeliveryInfo({ dict }: { dict: Dictionary }) {
  const { info } = dict.home;
  const items = [
    { key: 'courier', icon: <PinIcon />, title: info.courierTitle, text: info.courierText },
    { key: 'payment', icon: <WalletIcon />, title: info.paymentTitle, text: info.paymentText },
  ];
  return (
    <section
      aria-label={info.paymentTitle}
      data-testid="delivery-info"
      className="grid gap-4 rounded-3xl bg-surface px-4 py-3.5 max-md:order-last md:contents"
    >
      {items.map((item) => (
        <div
          key={item.key}
          className="flex items-start gap-3 md:items-center md:rounded-3xl md:bg-surface md:p-4"
        >
          <span
            aria-hidden="true"
            className="flex size-11 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand-ink"
          >
            {item.icon}
          </span>
          <div className="flex min-w-0 flex-col gap-0.5">
            <h2 className="text-sm leading-5 font-semibold">{item.title}</h2>
            <p className="text-sm leading-5 text-muted-foreground">{item.text}</p>
          </div>
        </div>
      ))}
    </section>
  );
}
