import type {
  Cart,
  CheckoutQuote,
  OrderDetail,
  OrderSummary,
  SavedAddress,
} from '@muniramarket/contracts';
import { randomUUID } from 'expo-crypto';
import { useEffect, useEffectEvent, useRef, useState } from 'react';

import { savedToAddress } from '@/lib/address';
import { classifyCheckoutError, type CheckoutFailure } from '@/lib/checkout-failure';
import {
  LIMITS,
  buildOrderRequest,
  clampChars,
  emptyFormValues,
  requestFingerprint,
  validateForm,
  type CheckoutFormValues,
  type FieldName,
  type FormErrors,
} from '@/lib/checkout-form';
import { nationalDigits } from '@/lib/phone';
import { attemptKey, findOrderForAttempt, parseAttempt } from '@/lib/order-attempt';
import { useCartSync } from '@/state/cart-sync';
import { attemptStore, readDelivery, saveDelivery } from '@/state/device-store';
import { useSession } from '@/state/session';

/** An older quote is asked for again before ordering: prices and stock move. */
const QUOTE_MAX_AGE_MS = 60_000;

export type CheckoutLoad =
  | { kind: 'loading' }
  | { kind: 'failed' }
  /** `recovered`: the order an earlier, unconfirmed attempt turns out to have created. */
  | { kind: 'empty'; recovered: OrderSummary | null }
  | { kind: 'ready'; cart: Cart };

export type QuoteState =
  | { kind: 'loading' }
  | { kind: 'ready'; quote: CheckoutQuote; at: number }
  | { kind: 'failed'; failure: CheckoutFailure };

export interface PriceChange {
  from: number;
  to: number;
}

/**
 * The checkout: prices the account's cart, holds the form and places the order exactly once.
 * The rules are the website's (`apps/web/src/lib/checkout`): the customer confirms the total they
 * see, a changed total must be confirmed again, and an identical request reuses its key.
 */
export function useCheckout(onPlaced: (order: OrderDetail, replayed: boolean) => void) {
  const { user, client } = useSession();
  const { syncNow } = useCartSync();
  const owner = user?.id ?? null;

  const [load, setLoad] = useState<CheckoutLoad>({ kind: 'loading' });
  const [quote, setQuote] = useState<QuoteState>({ kind: 'loading' });
  const [values, setValues] = useState<CheckoutFormValues>(emptyFormValues);
  /** `null` while not known, also after a failed request. */
  const [saved, setSaved] = useState<SavedAddress[] | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const [serverErrors, setServerErrors] = useState<FormErrors>({});
  const [failure, setFailure] = useState<CheckoutFailure | null>(null);
  const [priceChange, setPriceChange] = useState<PriceChange | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  // A plain object: a second tap in the same moment is refused before React renders again.
  const lock = useRef(false);
  const quoteSequence = useRef(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown(cooldown - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const refreshQuote = async (): Promise<CheckoutQuote | null> => {
    quoteSequence.current += 1;
    const sequence = quoteSequence.current;
    setQuote({ kind: 'loading' });
    try {
      const result = await client.quote();
      if (sequence === quoteSequence.current) {
        setQuote({ kind: 'ready', quote: result, at: Date.now() });
      }
      return result;
    } catch (error) {
      const why = classifyCheckoutError(error);
      if (why.kind === 'rate_limited') setCooldown(why.seconds);
      if (sequence === quoteSequence.current) setQuote({ kind: 'failed', failure: why });
      return null;
    }
  };

  /** An empty cart after an unconfirmed attempt: most likely the order did go through. */
  const recover = async (): Promise<OrderSummary | null> => {
    const attempt = parseAttempt(await attemptStore.read().catch(() => null), Date.now());
    if (attempt === null || attempt.owner !== owner) return null;
    try {
      const page = await client.orders(1, 5);
      await attemptStore.remove().catch(() => {});
      return findOrderForAttempt(attempt, page.items);
    } catch {
      return null;
    }
  };

  const loadCart = async () => {
    try {
      const cart = await syncNow();
      if (cart.items.length === 0) {
        setLoad({ kind: 'empty', recovered: await recover() });
        return;
      }
      setLoad({ kind: 'ready', cart });
      await refreshQuote();
    } catch {
      setLoad({ kind: 'failed' });
    }
  };

  const reload = () => {
    setLoad({ kind: 'loading' });
    void loadCart();
  };

  const prefill = async () => {
    if (user === null) return;
    const [last, addresses] = await Promise.all([
      readDelivery(user.id),
      client.addresses().catch(() => null),
    ]);
    setSaved(addresses);
    const main = addresses?.find((entry) => entry.is_default) ?? addresses?.[0];
    const name = `${user.first_name} ${user.last_name ?? ''}`.trim();
    setValues((current) => ({
      ...current,
      address: current.address ?? last?.address ?? (main ? savedToAddress(main) : null),
      recipientName:
        current.recipientName || last?.recipientName || clampChars(name, LIMITS.recipientName.max),
      recipientPhone: current.recipientPhone || (last?.recipientPhone ?? ''),
    }));
  };

  const start = useEffectEvent(() => {
    void loadCart();
    void prefill();
  });
  useEffect(() => {
    if (owner === null) return;
    const timer = setTimeout(start, 0);
    return () => clearTimeout(timer);
  }, [owner]);

  const setField = <K extends FieldName>(field: K, value: CheckoutFormValues[K]) => {
    setValues((current) => ({ ...current, [field]: value }));
    setServerErrors(({ [field]: _fixed, ...rest }) => rest);
  };

  const clientErrors = validateForm(values);
  const errors: FormErrors = showErrors ? { ...serverErrors, ...clientErrors } : serverErrors;

  const handleFailure = (error: unknown, total: number) => {
    const why = classifyCheckoutError(error);
    setFailure(why);
    switch (why.kind) {
      case 'price_changed':
        setPriceChange({ from: total, to: why.newTotal });
        void refreshQuote();
        break;
      case 'validation':
        setServerErrors(why.fields);
        break;
      case 'key_conflict':
        void attemptStore.remove().catch(() => {});
        break;
      case 'rate_limited':
        setCooldown(why.seconds);
        break;
      case 'insufficient_stock':
      case 'product_inactive':
      case 'cart_empty':
        void refreshQuote();
        break;
      default:
        break;
    }
  };

  const place = async (): Promise<boolean> => {
    // The total on screen is what the customer agrees to, or the one they just confirmed.
    const shown = quote.kind === 'ready' ? quote : null;
    const seen = priceChange?.to ?? shown?.quote.total_uzs ?? null;
    const current =
      shown !== null && Date.now() - shown.at < QUOTE_MAX_AGE_MS
        ? shown.quote
        : await refreshQuote();
    if (current === null) return false;
    if (!current.can_place_order) {
      setPriceChange(null);
      return false;
    }
    if (seen !== null && current.total_uzs !== seen) {
      setPriceChange({ from: seen, to: current.total_uzs });
      return false;
    }
    const request = buildOrderRequest(values, current.total_uzs);
    if (request === null || owner === null) return false;
    setPriceChange(null);
    try {
      const key = await attemptKey(
        attemptStore,
        { body: requestFingerprint(request), owner, totalUzs: current.total_uzs },
        randomUUID,
      );
      const { order, replayed } = await client.placeOrder(request, key);
      await attemptStore.remove().catch(() => {});
      saveDelivery({
        owner,
        address: values.address,
        recipientName: request.recipient_name,
        recipientPhone: nationalDigits(values.recipientPhone),
      });
      // The order took the cart's items; if this fails the next sync does it.
      syncNow().catch(() => {});
      onPlaced(order, replayed);
      return true;
    } catch (error) {
      handleFailure(error, current.total_uzs);
      return false;
    }
  };

  /** Resolves with the form's errors when it cannot be sent yet. */
  const submit = async (): Promise<FormErrors | null> => {
    if (cooldown > 0) return null;
    setFailure(null);
    setShowErrors(true);
    if (Object.keys(clientErrors).length > 0) return clientErrors;
    if (lock.current) return null;
    lock.current = true;
    setSubmitting(true);
    let placed = false;
    try {
      placed = await place();
    } finally {
      // After an order the lock stays: the screen is leaving, a late tap must do nothing.
      if (!placed) {
        lock.current = false;
        setSubmitting(false);
      }
    }
    return null;
  };

  const readyQuote = quote.kind === 'ready' ? quote.quote : null;
  return {
    load,
    reload,
    quote,
    readyQuote,
    refreshQuote,
    values,
    setField,
    errors,
    saved,
    addSaved: (address: SavedAddress) => setSaved([...(saved ?? []), address]),
    failure,
    priceChange: readyQuote?.can_place_order === false ? null : priceChange,
    submitting,
    cooldown,
    submit,
  };
}
