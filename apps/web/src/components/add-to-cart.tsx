'use client';

import {
  MAX_LINE_QUANTITY,
  MAX_LINE_WEIGHT_G,
  formatQuantity,
  formatWeight,
  isWeighed,
  maxSaleQuantity,
  quickWeights,
  salePrice,
  saleStep,
  type ProductSummary,
} from '@muniramarket/contracts';
import { Button, QuantityStepper, formatUZS } from '@muniramarket/ui';
import Link from 'next/link';
import { useCallback, useState } from 'react';
import { useI18n } from '@/i18n/context';
import { formatMessage } from '@/i18n/format';
import { addCartItem } from '@/lib/api/cart';
import { ApiRequestError } from '@/lib/api/errors';
import { useCartSync, useOptionalCart } from '@/lib/cart';
import { addToCartErrorMessage } from '@/lib/cart/messages';
import { retryAfterSeconds } from '@/lib/checkout/failures';
import { useSession } from '@/lib/session';
import { useHaptics, useMainButton } from '@/lib/telegram';
import { useCooldown } from '@/lib/use-cooldown';
import { CheckIcon } from './icons';
import { useAskToSignIn } from './sign-in-sheet';
import { FOCUS_RING, PRESS } from './ui-classes';

type Phase =
  | { kind: 'idle' }
  | { kind: 'pending' }
  | { kind: 'added' }
  /** The API asked us to wait (429); shown, and the button disabled, until the wait is over. */
  | { kind: 'rate_limited' }
  | { kind: 'error'; message: string };

export interface AddToCartProps {
  product: Pick<
    ProductSummary,
    'id' | 'price_uzs' | 'in_stock' | 'stock_quantity' | 'weight_step_g'
  >;
}

/**
 * Quantity stepper and "Add to cart" button. Inside Telegram the same action is also offered on
 * the native MainButton ("Add to cart — <price>"), which adds the current stepper quantity.
 * Goods sold by weight also get one-tap weights, and the button says what the chosen weight costs
 * (rounded like the server does; the cart still shows the server's own figure).
 */
export function AddToCart({ product }: AddToCartProps) {
  const { dict, locale } = useI18n();
  const session = useSession();
  const haptics = useHaptics();
  const step = saleStep(product);
  const max = maxSaleQuantity(product);
  const weighed = isWeighed(product);
  const weights = quickWeights(product);
  const [requested, setRequested] = useState(step);
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  const { seconds: waitSeconds, start: startCooldown } = useCooldown();
  const syncCart = useCartSync();
  const inCart = useOptionalCart()?.quantityOf(product.id) ?? 0;

  const quantity = Math.min(requested, max);
  const authenticated = session.status === 'authenticated';
  const signedOut = session.status === 'anonymous' || session.status === 'error';
  const askToSignIn = useAskToSignIn();
  const pending = phase.kind === 'pending';
  const waiting = waitSeconds > 0;
  const canAdd = product.in_stock && authenticated && !pending && !waiting;
  const { apiFetch, retry } = session;

  const add = useCallback(async () => {
    setPhase({ kind: 'pending' });
    try {
      syncCart(await addCartItem(apiFetch, { product_id: product.id, quantity }));
      setPhase({ kind: 'added' });
      haptics.notify('success');
    } catch (error) {
      haptics.notify('error');
      if (error instanceof ApiRequestError && error.code === 'rate_limited') {
        startCooldown(retryAfterSeconds(error.retryAfter));
        setPhase({ kind: 'rate_limited' });
        return;
      }
      setPhase({
        kind: 'error',
        message: addToCartErrorMessage(error, dict, { weighed, locale }, retry),
      });
    }
  }, [
    apiFetch,
    retry,
    product.id,
    quantity,
    weighed,
    locale,
    haptics,
    dict,
    startCooldown,
    syncCart,
  ]);

  const priceText = formatUZS(
    weighed ? salePrice(product.price_uzs, quantity, true) : product.price_uzs,
    locale,
  );
  const choose = (next: number) => {
    setRequested(next);
    if (phase.kind !== 'pending') setPhase({ kind: 'idle' });
  };
  useMainButton(
    product.in_stock && authenticated
      ? {
          text: `${dict.product.addToCart} — ${priceText}`,
          onClick: () => {
            if (canAdd) void add();
          },
          loading: pending,
          disabled: pending || waiting,
        }
      : null,
  );

  if (!product.in_stock) return null;

  return (
    <div className="flex flex-col gap-3">
      {weights.length > 1 ? (
        <div role="group" aria-label={dict.product.chooseWeight} className="flex max-w-md gap-1.5">
          {weights.map((weight) => (
            <button
              key={weight}
              type="button"
              aria-pressed={weight === quantity}
              data-testid="quick-weight"
              onClick={() => choose(weight)}
              className={`inline-flex min-h-11 min-w-0 flex-1 items-center justify-center rounded-full bg-surface px-1 text-[15px] whitespace-nowrap font-semibold tabular-nums hover:bg-surface-muted aria-pressed:bg-foreground aria-pressed:text-background ${PRESS} ${FOCUS_RING}`}
            >
              {formatWeight(weight, locale)}
            </button>
          ))}
        </div>
      ) : null}

      <div className="flex items-center gap-2.5">
        <QuantityStepper
          value={quantity}
          min={step}
          max={max}
          step={step}
          formatValue={(value) => formatQuantity(value, weighed, locale)}
          onChange={choose}
          label={dict.product.quantity}
          decreaseLabel={dict.product.decrease}
          increaseLabel={dict.product.increase}
          className="h-13 shrink-0 rounded-full! border-0 bg-surface px-1 [&_button]:rounded-full"
        />
        <Button
          size="lg"
          disabled={!canAdd && !signedOut}
          onClick={signedOut ? askToSignIn : () => void add()}
          className={`min-h-13 min-w-0 flex-1 rounded-2xl text-[17px] ${weighed ? 'px-3' : ''}`}
        >
          {weighed && !pending ? (
            <span className="flex min-w-0 flex-col items-center leading-5">
              <span className="max-w-full truncate text-base">{dict.product.addToCart}</span>
              <span data-money data-testid="weight-price" className="text-sm font-medium">
                {priceText}
              </span>
            </span>
          ) : (
            <span className="truncate">
              {pending ? dict.product.adding : dict.product.addToCart}
            </span>
          )}
        </Button>
      </div>

      {max < (weighed ? MAX_LINE_WEIGHT_G : MAX_LINE_QUANTITY) &&
      product.stock_quantity !== null ? (
        <p className="text-sm text-muted-foreground">
          {weighed
            ? formatMessage(dict.product.maxPerOrderWeight, { weight: formatWeight(max, locale) })
            : formatMessage(dict.product.maxPerOrder, { count: max })}
        </p>
      ) : null}

      <div aria-live="polite" className="min-h-6">
        {phase.kind === 'added' || inCart > 0 ? (
          <p
            className="mm-enter flex flex-wrap items-center gap-x-2 gap-y-1 font-medium"
            {...(phase.kind === 'added' ? { 'data-testid': 'added-message' } : {})}
          >
            <CheckIcon aria-hidden="true" width={18} height={18} className="text-primary" />
            <span>
              {phase.kind === 'added' ? `${dict.product.added}. ` : ''}
              {inCart > 0
                ? formatMessage(dict.product.inCart, {
                    count: formatQuantity(inCart, weighed, locale),
                  })
                : null}
            </span>
            <Link
              href={`/${locale}/cart`}
              className={`rounded-md font-semibold text-brand-ink underline-offset-2 hover:underline ${FOCUS_RING}`}
            >
              {dict.product.viewCart}
            </Link>
          </p>
        ) : null}
        {phase.kind === 'rate_limited' && waiting ? (
          <p role="alert" data-testid="rate-limited" className="text-sm font-medium text-danger">
            {dict.product.errors.rateLimited}
          </p>
        ) : null}
        {phase.kind === 'error' ? (
          <p role="alert" className="text-sm font-medium text-danger">
            {phase.message}
          </p>
        ) : null}
      </div>
    </div>
  );
}
