import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, use, useEffect, useReducer, useRef, type ReactNode } from 'react';

import type { Cart } from '@muniramarket/contracts';
import {
  EMPTY_CART,
  cartReducer,
  parseCart,
  serializeCart,
  type CartAction,
  type CartState,
} from '@/lib/cart';
import { applyServerCart, type Quantities } from '@/lib/cart-sync';

const STORAGE_KEY = 'mm.cart';

/** The account's cart after a sync that started from `before`. */
export interface ServerCartAction {
  type: 'server';
  before: CartState;
  cart: Cart;
  refused: Quantities;
}

type StoreAction = CartAction | ServerCartAction;

interface CartContextValue {
  cart: CartState;
  /** False until the saved cart has been read, so screens can avoid flashing "empty". */
  ready: boolean;
  dispatch: (action: StoreAction) => void;
}

const CartContext = createContext<CartContextValue | null>(null);

interface Store {
  cart: CartState;
  ready: boolean;
}

function storeReducer(store: Store, action: StoreAction): Store {
  if (action.type === 'hydrate') {
    // Lines added before the saved cart finished loading are kept on top of it.
    let merged = action.state;
    for (const line of store.cart.lines) {
      merged = cartReducer(merged, { type: 'add', product: line.product });
      merged = cartReducer(merged, {
        type: 'setQuantity',
        productId: line.product.id,
        quantity: line.quantity,
      });
    }
    return { cart: merged, ready: true };
  }
  if (action.type === 'server') {
    return {
      ...store,
      cart: applyServerCart(store.cart, action.before, action.cart, action.refused),
    };
  }
  const cart = cartReducer(store.cart, action);
  return cart === store.cart ? store : { ...store, cart };
}

/** The cart on this phone, persisted to AsyncStorage on every change. */
export function CartProvider({ children }: { children: ReactNode }) {
  const [store, dispatch] = useReducer(storeReducer, { cart: EMPTY_CART, ready: false });
  const lastSaved = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(STORAGE_KEY)
      .catch(() => null)
      .then((raw) => {
        if (cancelled) return;
        lastSaved.current = raw;
        dispatch({ type: 'hydrate', state: parseCart(raw) });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!store.ready) return;
    const raw = serializeCart(store.cart);
    if (raw === lastSaved.current) return;
    lastSaved.current = raw;
    AsyncStorage.setItem(STORAGE_KEY, raw).catch(() => {});
  }, [store]);

  return (
    <CartContext value={{ cart: store.cart, ready: store.ready, dispatch }}>{children}</CartContext>
  );
}

export function useCart(): CartContextValue {
  const value = use(CartContext);
  if (value === null) throw new Error('useCart must be used inside <CartProvider>');
  return value;
}
