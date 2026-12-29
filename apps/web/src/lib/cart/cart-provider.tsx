'use client';

import {
  isWeighed,
  maxSaleQuantity,
  type Cart,
  type ProductSummary,
} from '@muniramarket/contracts';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useI18n } from '@/i18n/context';
import { addCartItem, getCart, removeCartItem, updateCartItem } from '@/lib/api/cart';
import { ApiRequestError } from '@/lib/api/errors';
import { retryAfterSeconds } from '@/lib/checkout/failures';
import { useSession } from '@/lib/session';
import { useHaptics } from '@/lib/telegram';
import { useCooldown } from '@/lib/use-cooldown';
import { addToCartErrorMessage } from './messages';
import { takeWanted } from './wanted';

/** What the cart needs to know about a product to change its quantity. */
export type CartProduct = Pick<ProductSummary, 'id' | 'stock_quantity' | 'weight_step_g'>;

export interface CartContextValue {
  /** The server's cart for the signed-in user; `null` until loaded (or when signed out). */
  cart: Cart | null;
  /**
   * Items in the cart, as counted by the server: pieces, a line sold by weight being one item
   * (lines with an issue are excluded).
   */
  itemCount: number;
  totalUzs: number;
  /** Quantity (pieces, or grams for goods sold by weight) to show for a product: the one being applied right now, else the server's. */
  quantityOf: (productId: string) => number;
  /**
   * Sets a product's quantity (0 removes it). The new value shows at once; requests are
   * sent one at a time and coalesced per product, so rapid taps cost one round trip, not many.
   */
  setQuantity: (product: CartProduct, quantity: number) => void;
  /** Why the last change to this product failed, in the page language; `null` when it did not. */
  errorFor: (productId: string) => string | null;
  /** A 429 asked us to wait: every quantity control is locked until it is over. */
  waiting: boolean;
  /** Adopts a cart returned by another part of the app (cart page, product page). */
  replaceCart: (cart: Cart) => void;
  /** Resolves once no quantity change is queued or in flight (at once when idle). */
  settled: () => Promise<void>;
  /**
   * Runs one cart request after all earlier ones and adopts the cart it returns. Every answer is
   * the whole cart, so two requests in flight could be answered out of order and leave the older
   * cart on screen.
   */
  write: (request: () => Promise<Cart>) => Promise<Cart>;
}

const CartContext = createContext<CartContextValue | null>(null);

function without<T>(record: Readonly<Record<string, T>>, key: string): Record<string, T> {
  return Object.fromEntries(Object.entries(record).filter(([name]) => name !== key));
}

interface Owned {
  userId: string;
  cart: Cart;
}

interface Wanted {
  product: CartProduct;
  quantity: number;
  /** Chosen before the cart was known: `quantity` goes on top of what the cart turns out to hold. */
  onTop: boolean;
}

/** A promise that something else settles. */
function signal(): { promise: Promise<void>; resolve: () => void } {
  let resolve: () => void = () => undefined;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

/**
 * One shared copy of the signed-in user's cart, so the header badge, the product cards and the
 * "go to cart" bar agree. It is loaded with the existing `GET /cart` once the session is
 * established and replaced by the whole `Cart` every cart call returns; nothing is ever summed
 * or multiplied on the client.
 */
export function CartProvider({ children }: { children: ReactNode }) {
  const { dict, locale } = useI18n();
  const session = useSession();
  const haptics = useHaptics();
  const { seconds: waitSeconds, start: startCooldown } = useCooldown();
  const { apiFetch, retry } = session;
  const userId = session.status === 'authenticated' ? (session.user?.id ?? 'session') : null;

  const [owned, setOwned] = useState<Owned | null>(null);
  const [pending, setPending] = useState<Readonly<Record<string, number>>>({});
  const [errors, setErrors] = useState<Readonly<Record<string, string>>>({});

  // The cart as the latest request answered it, readable from the request loop.
  const cartRef = useRef<Cart | null>(null);
  const currentUser = useRef<string | null>(null);
  // Bumped whenever a cart is adopted, so a slow initial load cannot overwrite a newer cart.
  const generation = useRef(0);
  // Settled when the initial load has ended, well or badly, or a cart came from elsewhere.
  const firstLoad = useRef(signal());
  const desired = useRef(new Map<string, Wanted>());
  // The running request loop, and the end of the queue of requests.
  const draining = useRef<Promise<void> | null>(null);
  const lastWrite = useRef<Promise<unknown>>(Promise.resolve());

  // A cart that belongs to another (or no) user is never shown.
  const cart = owned !== null && owned.userId === userId ? owned.cart : null;

  const adopt = useCallback(
    (next: Cart) => {
      if (userId === null || currentUser.current !== userId) return;
      generation.current += 1;
      cartRef.current = next;
      setOwned({ userId, cart: next });
      firstLoad.current.resolve();
    },
    [userId],
  );

  const write = useCallback(
    (request: () => Promise<Cart>): Promise<Cart> => {
      const run = lastWrite.current.then(async () => {
        const next = await request();
        adopt(next);
        return next;
      });
      lastWrite.current = run.catch(() => undefined);
      return run;
    },
    [adopt],
  );

  const settled = useCallback(async () => {
    while (draining.current !== null) await draining.current;
    await lastWrite.current;
  }, []);

  useEffect(() => {
    if (currentUser.current !== userId) {
      currentUser.current = userId;
      cartRef.current = null;
      desired.current.clear();
    }
    if (userId === null) return undefined;
    let cancelled = false;
    const startedAt = generation.current;
    const load = signal();
    firstLoad.current = load;
    getCart(apiFetch)
      .then((loaded) => {
        if (!cancelled && generation.current === startedAt) adopt(loaded);
      })
      .catch(() => {
        // The badge simply stays hidden; the cart page reports load failures itself, and the next
        // successful cart call brings this copy up to date.
      })
      .finally(load.resolve);
    return () => {
      cancelled = true;
      load.resolve();
    };
  }, [userId, apiFetch, adopt]);

  /** Sends the newest wanted quantity of one product, if it still differs from the cart. */
  const send = useCallback(
    async (productId: string): Promise<void> => {
      const held = () =>
        cartRef.current?.items.find((line) => line.product.id === productId)?.quantity ?? 0;

      if (cartRef.current === null) await firstLoad.current.promise;
      if (cartRef.current === null) await write(() => getCart(apiFetch));
      for (const [id, wanted] of desired.current) {
        if (!wanted.onTop) continue;
        const inCart = cartRef.current?.items.find((line) => line.product.id === id)?.quantity ?? 0;
        const quantity = Math.min(maxSaleQuantity(wanted.product), inCart + wanted.quantity);
        desired.current.set(id, { ...wanted, quantity, onTop: false });
        setPending((all) => ({ ...all, [id]: quantity }));
      }

      const target = desired.current.get(productId)?.quantity;
      desired.current.delete(productId);
      if (target === undefined || target === held()) return;
      const request = () =>
        target === 0
          ? removeCartItem(apiFetch, productId)
          : held() === 0
            ? addCartItem(apiFetch, { product_id: productId, quantity: target })
            : updateCartItem(apiFetch, productId, { quantity: target });
      try {
        await write(request);
      } catch (error) {
        if (!(error instanceof ApiRequestError) || error.code !== 'cart_item_not_found')
          throw error;
        // The line is gone on the server (ordered or removed in another tab): start from its cart.
        await write(() => getCart(apiFetch));
        await write(request);
      }
    },
    [apiFetch, write],
  );

  const fail = useCallback(
    (product: CartProduct, error: unknown) => {
      haptics.notify('error');
      if (error instanceof ApiRequestError && error.code === 'rate_limited') {
        startCooldown(retryAfterSeconds(error.retryAfter));
        // Whatever still waits would be refused too.
        const refused = [product.id, ...desired.current.keys()];
        desired.current.clear();
        setPending({});
        setErrors((all) => ({
          ...all,
          ...Object.fromEntries(refused.map((id) => [id, dict.product.errors.rateLimited])),
        }));
        return;
      }
      desired.current.delete(product.id);
      const sale = { weighed: isWeighed(product), locale };
      const message = addToCartErrorMessage(error, dict, sale, retry);
      setErrors((all) => ({ ...all, [product.id]: message }));
    },
    [dict, haptics, locale, retry, startCooldown],
  );

  const drain = useCallback(() => {
    if (draining.current !== null) return;
    const run = async () => {
      for (;;) {
        const product = desired.current.values().next().value?.product;
        if (product === undefined) break;
        try {
          await send(product.id);
        } catch (error) {
          fail(product, error);
        }
        if (!desired.current.has(product.id)) setPending((all) => without(all, product.id));
      }
      draining.current = null;
    };
    draining.current = run();
  }, [send, fail]);

  const setQuantity = useCallback(
    (product: CartProduct, quantity: number) => {
      const next = Math.max(0, Math.min(maxSaleQuantity(product), Math.trunc(quantity)));
      setErrors((all) => (product.id in all ? without(all, product.id) : all));
      setPending((all) => ({ ...all, [product.id]: next }));
      desired.current.set(product.id, {
        product,
        quantity: next,
        onTop: cartRef.current === null,
      });
      drain();
    },
    [drain],
  );

  // Signed in after tapping "add" without an account: that product goes into the cart now, on top
  // of whatever the account's cart already holds.
  useEffect(() => {
    if (userId === null) return;
    const wanted = takeWanted();
    if (wanted !== null) queueMicrotask(() => setQuantity(wanted.product, wanted.quantity));
  }, [userId, setQuantity]);

  const value = useMemo<CartContextValue>(
    () => ({
      cart,
      itemCount: cart?.item_count ?? 0,
      totalUzs: cart?.total_uzs ?? 0,
      quantityOf: (productId) =>
        pending[productId] ??
        cart?.items.find((line) => line.product.id === productId)?.quantity ??
        0,
      setQuantity,
      errorFor: (productId) => errors[productId] ?? null,
      waiting: waitSeconds > 0,
      replaceCart: adopt,
      settled,
      write,
    }),
    [cart, pending, errors, setQuantity, waitSeconds, adopt, settled, write],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const value = useContext(CartContext);
  if (value === null) throw new Error('useCart must be used inside <CartProvider>.');
  return value;
}

/** The cart, or `null` where no provider is mounted (isolated component tests). */
export function useOptionalCart(): CartContextValue | null {
  return useContext(CartContext);
}

function ignoreCart(): void {
  // Nothing to keep in sync.
}

/** Callback that hands a cart a call returned to the shared copy; a no-op without a provider. */
export function useCartSync(): (cart: Cart) => void {
  return useContext(CartContext)?.replaceCart ?? ignoreCart;
}

function alreadySettled(): Promise<void> {
  return Promise.resolve();
}

/**
 * Waits for quantity changes made elsewhere (the product cards) to reach the server, so a page
 * that loads its own copy of the cart does not read it halfway through them.
 */
export function useCartSettled(): () => Promise<void> {
  return useContext(CartContext)?.settled ?? alreadySettled;
}

function runNow(request: () => Promise<Cart>): Promise<Cart> {
  return request();
}

/** {@link CartContextValue.write} for requests made elsewhere; runs them at once without a provider. */
export function useCartWrite(): CartContextValue['write'] {
  return useContext(CartContext)?.write ?? runNow;
}
