import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Cart } from '@muniramarket/contracts';
import { createContext, use, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import type { AccountClient } from '@/lib/account-api';
import { ApiError } from '@/lib/api';
import type { CartState } from '@/lib/cart';
import {
  hasLocalChanges,
  planCartSync,
  quantitiesOf,
  reducedQuantity,
  type CartOp,
  type Quantities,
} from '@/lib/cart-sync';
import { useCart, type ServerCartAction } from './cart';
import { useSession } from './session';

const BASE_KEY = 'mm.cartBase';
/** Taps on "+" are sent together. */
const DEBOUNCE_MS = 800;

/** What both carts held after the last sync, and whose account it was. */
interface Base {
  owner: string;
  quantities: Quantities;
}

function parseBase(raw: string | null): Base | null {
  if (raw === null) return null;
  try {
    const value = JSON.parse(raw) as Partial<Base> | null;
    return typeof value?.owner === 'string' && typeof value.quantities === 'object'
      ? { owner: value.owner, quantities: value.quantities ?? {} }
      : null;
  } catch {
    return null;
  }
}

/** Refusals that concern one product: the rest of the cart is still synced. */
const LINE_REFUSALS = new Set(['insufficient_stock', 'product_inactive', 'product_not_found']);

class CartSyncer {
  base: Base | null = null;
  refused: Record<string, number> = {};
  private queue: Promise<unknown> = Promise.resolve();

  async load(): Promise<void> {
    this.base = parseBase(await AsyncStorage.getItem(BASE_KEY).catch(() => null));
  }

  async forget(): Promise<void> {
    this.base = null;
    this.refused = {};
    await AsyncStorage.removeItem(BASE_KEY).catch(() => {});
  }

  /** One at a time, in order: a sync started while another runs sees its result. */
  run(
    client: AccountClient,
    owner: string,
    read: () => CartState,
    apply: (action: ServerCartAction) => void,
  ): Promise<Cart> {
    const next = this.queue.then(() => this.sync(client, owner, read(), apply));
    this.queue = next.catch(() => {});
    return next;
  }

  private async sync(
    client: AccountClient,
    owner: string,
    before: CartState,
    apply: (action: ServerCartAction) => void,
  ): Promise<Cart> {
    let cart = await client.cart();
    const base = this.base?.owner === owner ? this.base.quantities : null;
    for (const op of planCartSync(base, before, quantitiesOf(cart), this.refused)) {
      cart = await this.send(client, op, before, cart);
    }
    this.base = { owner, quantities: quantitiesOf(cart) };
    apply({ type: 'server', before, cart, refused: { ...this.refused } });
    await AsyncStorage.setItem(BASE_KEY, JSON.stringify(this.base)).catch(() => {});
    return cart;
  }

  private async send(
    client: AccountClient,
    op: CartOp,
    before: CartState,
    cart: Cart,
  ): Promise<Cart> {
    const put = (quantity: number) =>
      op.kind === 'set'
        ? client.setCartQuantity(op.productId, quantity)
        : client.addToCart(op.productId, quantity);
    try {
      if (op.kind === 'remove') return await client.removeFromCart(op.productId);
      return await put(op.quantity);
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      // Already gone on the other side.
      if (error.status === 404 && op.kind === 'remove') return cart;
      if (op.kind === 'remove' || !LINE_REFUSALS.has(error.code ?? '')) throw error;
      this.refused[op.productId] = op.quantity;
      const line = before.lines.find((entry) => entry.product.id === op.productId);
      const less = line === undefined ? 0 : reducedQuantity(line, error.body?.available_quantity);
      if (less === 0) return cart;
      try {
        return await put(less);
      } catch (again) {
        if (again instanceof ApiError && LINE_REFUSALS.has(again.code ?? '')) return cart;
        throw again;
      }
    }
  }
}

const syncer = new CartSyncer();

interface CartSyncContextValue {
  /**
   * Makes the phone's cart and the account's cart equal and returns the account's. Rejects without
   * a session or a connection.
   */
  syncNow: () => Promise<Cart>;
  /** Signs out and empties the phone's cart; the account keeps its own. */
  leave: () => Promise<void>;
}

const CartSyncContext = createContext<CartSyncContextValue | null>(null);

export function CartSyncProvider({ children }: { children: ReactNode }) {
  const { cart, ready, dispatch } = useCart();
  const { user, client, signOut } = useSession();
  const [loaded, setLoaded] = useState(false);
  const latest = useRef(cart);
  const owner = user?.id ?? null;

  useEffect(() => {
    latest.current = cart;
  }, [cart]);

  useEffect(() => {
    void syncer.load().then(() => setLoaded(true));
  }, []);

  const active = ready && loaded && owner !== null;

  // After signing in, and whenever the app comes back: the cart may have changed elsewhere.
  useEffect(() => {
    if (!active || owner === null) return;
    const pull = () => {
      // Another person's cart must not flow into this account.
      if (syncer.base !== null && syncer.base.owner !== owner) {
        dispatch({ type: 'clear' });
        latest.current = { lines: [] };
        syncer.base = null;
      }
      syncer.refused = {};
      syncer.run(client, owner, () => latest.current, dispatch).catch(() => {});
    };
    pull();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') pull();
    });
    return () => subscription.remove();
  }, [active, owner, client, dispatch]);

  // Changes made here go out shortly after the last tap.
  useEffect(() => {
    if (!active || owner === null) return;
    const base = syncer.base?.owner === owner ? syncer.base.quantities : null;
    if (base === null || !hasLocalChanges(base, cart, syncer.refused)) return;
    const timer = setTimeout(() => {
      syncer.run(client, owner, () => latest.current, dispatch).catch(() => {});
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [active, owner, client, cart, dispatch]);

  const syncNow = async () => {
    if (owner === null || !ready || !loaded) throw new Error('No session');
    syncer.refused = {};
    return syncer.run(client, owner, () => latest.current, dispatch);
  };

  const leave = async () => {
    // Last changes are kept in the account; without a connection signing out matters more.
    if (owner !== null) await syncNow().catch(() => {});
    await signOut();
    await syncer.forget();
    dispatch({ type: 'clear' });
  };

  return <CartSyncContext value={{ syncNow, leave }}>{children}</CartSyncContext>;
}

export function useCartSync(): CartSyncContextValue {
  const value = use(CartSyncContext);
  if (value === null) throw new Error('useCartSync must be used inside <CartSyncProvider>');
  return value;
}
