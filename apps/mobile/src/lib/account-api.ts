import type {
  Cart,
  CheckoutQuote,
  CreateOrderRequest,
  OrderDetail,
  OrderPage,
  OrderStatusGroup,
  SavedAddress,
  SavedAddressList,
  SavedAddressRequest,
  SessionResponse,
  TelegramOidcStartResponse,
  UpdateProfileRequest,
  UserPublic,
} from '@muniramarket/contracts';
import { ApiError, request, type Answer, type RequestOptions } from './api';

/** Answer of the profile endpoints. */
interface UserEnvelope {
  user: UserPublic;
}

/** Pricing the cart, and placing the order, may wait for a cold database. */
const QUOTE_TIMEOUT_MS = 20_000;
const ORDER_TIMEOUT_MS = 30_000;

/**
 * The customer's own endpoints. The session is the same HttpOnly cookie the website uses, kept by
 * the system's cookie store and never readable here; the CSRF token lives in memory only. The API
 * accepts changes from the storefront's origin, so the app names it.
 */
export class AccountClient {
  private csrfToken: string | null = null;

  constructor(
    private readonly origin: string,
    /** The session ended (signed out elsewhere, expired, blocked). */
    private readonly onSessionLost: () => void = () => {},
  ) {}

  /** The current session, or `null` when there is none. */
  async session(): Promise<UserPublic | null> {
    try {
      const { data } = await this.raw<SessionResponse>('/auth/session');
      return this.accept(data);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        this.csrfToken = null;
        return null;
      }
      throw error;
    }
  }

  async startSignIn(returnTo: string): Promise<string> {
    const { data } = await this.raw<TelegramOidcStartResponse>('/auth/telegram/oidc/start', {
      method: 'POST',
      body: { return_to: returnTo },
    });
    return data.authorization_url;
  }

  async completeSignIn(state: string, code: string): Promise<UserPublic> {
    const { data } = await this.raw<SessionResponse>('/auth/telegram/oidc/complete', {
      method: 'POST',
      body: { state, code },
      timeoutMs: QUOTE_TIMEOUT_MS,
    });
    return this.accept(data);
  }

  async signOut(): Promise<void> {
    try {
      await this.change('/auth/logout', { method: 'POST' });
    } catch (error) {
      // Already signed out is what was asked for.
      if (!(error instanceof ApiError && error.status === 401)) throw error;
    }
    this.csrfToken = null;
  }

  cart(): Promise<Cart> {
    return this.read('/cart');
  }

  addToCart(productId: string, quantity: number): Promise<Cart> {
    return this.change('/cart/items', {
      method: 'POST',
      body: { product_id: productId, quantity },
    });
  }

  setCartQuantity(productId: string, quantity: number): Promise<Cart> {
    return this.change(`/cart/items/${encodeURIComponent(productId)}`, {
      method: 'PUT',
      body: { quantity },
    });
  }

  removeFromCart(productId: string): Promise<Cart> {
    return this.change(`/cart/items/${encodeURIComponent(productId)}`, { method: 'DELETE' });
  }

  quote(): Promise<CheckoutQuote> {
    return this.change('/checkout/quote', { method: 'POST', timeoutMs: QUOTE_TIMEOUT_MS });
  }

  /** `replayed`: this key had already created the order; no second one was made. */
  async placeOrder(
    body: CreateOrderRequest,
    key: string,
  ): Promise<{ order: OrderDetail; replayed: boolean }> {
    const { data, headers } = await this.send<OrderDetail>('/orders', {
      method: 'POST',
      body,
      headers: { 'Idempotency-Key': key },
      timeoutMs: ORDER_TIMEOUT_MS,
    });
    return { order: data, replayed: headers.get('idempotent-replayed') === 'true' };
  }

  orders(page: number, pageSize: number, status: OrderStatusGroup = 'all'): Promise<OrderPage> {
    const group = status === 'all' ? '' : `&status=${status}`;
    return this.read(`/orders?page=${page}&page_size=${pageSize}${group}`);
  }

  order(id: string): Promise<OrderDetail> {
    return this.read(`/orders/${encodeURIComponent(id)}`);
  }

  cancelOrder(id: string, reason: string): Promise<OrderDetail> {
    return this.change(`/orders/${encodeURIComponent(id)}/cancel`, {
      method: 'POST',
      body: { reason },
    });
  }

  async addresses(): Promise<SavedAddress[]> {
    return (await this.read<SavedAddressList>('/me/addresses')).items;
  }

  createAddress(address: SavedAddressRequest): Promise<SavedAddress> {
    return this.change('/me/addresses', { method: 'POST', body: address });
  }

  updateAddress(id: string, address: SavedAddressRequest): Promise<SavedAddress> {
    return this.change(`/me/addresses/${encodeURIComponent(id)}`, { method: 'PUT', body: address });
  }

  deleteAddress(id: string): Promise<void> {
    return this.change(`/me/addresses/${encodeURIComponent(id)}`, { method: 'DELETE' });
  }

  /** Name, birthday or a phone number typed by hand (which then counts as not verified). */
  async updateProfile(changes: UpdateProfileRequest): Promise<UserPublic> {
    return (await this.change<UserEnvelope>('/me', { method: 'PATCH', body: changes })).user;
  }

  /** The bot and order messages use this language too. */
  async setLanguage(language: string): Promise<void> {
    await this.change('/me/language', { method: 'PUT', body: { language } });
  }

  private accept(session: SessionResponse): UserPublic {
    this.csrfToken = session.csrf_token;
    return session.user;
  }

  private raw<T>(path: string, options: RequestOptions = {}): Promise<Answer<T>> {
    return request<T>(this.origin, path, {
      ...options,
      credentials: 'include',
      headers: { Origin: this.origin, ...options.headers },
    });
  }

  private async read<T>(path: string): Promise<T> {
    return (await this.send<T>(path)).data;
  }

  private async change<T>(path: string, options: RequestOptions): Promise<T> {
    return (await this.send<T>(path, options)).data;
  }

  /** Sends with the CSRF token; a stale one is refreshed once and the request repeated once. */
  private async send<T>(path: string, options: RequestOptions = {}): Promise<Answer<T>> {
    const unsafe = (options.method ?? 'GET') !== 'GET';
    const attempt = () =>
      this.raw<T>(path, {
        ...options,
        headers: {
          ...options.headers,
          ...(unsafe && this.csrfToken !== null ? { 'X-CSRF-Token': this.csrfToken } : {}),
        },
      });
    try {
      if (unsafe && this.csrfToken === null && (await this.session()) === null) {
        throw new ApiError('No session', 401, 'session_required');
      }
      return await attempt();
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      if (unsafe && error.status === 403 && error.code === 'csrf_failed') {
        if ((await this.session()) !== null) return attempt();
      }
      if (
        error.status === 401 ||
        error.code === 'csrf_failed' ||
        error.code === 'account_blocked'
      ) {
        this.csrfToken = null;
        this.onSessionLost();
      }
      throw error;
    }
  }
}
