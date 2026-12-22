import { describe, expect, it } from 'vitest';
import {
  API_ERROR_CODES,
  API_V1_PREFIX,
  ORDER_STATUS_GROUPS,
  ORDER_STATUS_GROUP_STATUSES,
  PRODUCT_SORTS,
  type OrderStatusGroup,
  type OrderThumbnail,
  type SavedAddress,
  type SavedAddressList,
  type SavedAddressRequest,
  type UpdateProfileRequest,
  type Cart,
  type SessionResponse,
  type HealthResponse,
  type TelegramInitDataAuthRequest,
  type TelegramInitDataAuthResponse,
  type UserPublic,
  isApiErrorEnvelope,
  parseTelegramOidcFailureStatus,
  TELEGRAM_OIDC_FAILURE_STATUSES,
  type AuthConfig,
  type TelegramOidcStartRequest,
  type TelegramOidcStartResponse,
} from './index';

describe('api contract', () => {
  it('exposes the v1 prefix', () => {
    expect(API_V1_PREFIX).toBe('/api/v1');
  });

  it('isApiErrorEnvelope recognises the error envelope', () => {
    expect(isApiErrorEnvelope({ error: { code: 'unauthorized', message: 'Unauthorized' } })).toBe(
      true,
    );
  });

  it('isApiErrorEnvelope rejects malformed values', () => {
    expect(isApiErrorEnvelope(null)).toBe(false);
    expect(isApiErrorEnvelope('error')).toBe(false);
    expect(isApiErrorEnvelope([])).toBe(false);
    expect(isApiErrorEnvelope({})).toBe(false);
    expect(isApiErrorEnvelope({ error: 'boom' })).toBe(false);
    expect(isApiErrorEnvelope({ error: { code: 1, message: 'x' } })).toBe(false);
    expect(isApiErrorEnvelope({ error: { code: 'x' } })).toBe(false);
  });

  it('request/response shapes compile as documented', () => {
    const user: UserPublic = {
      id: '0b9d2c5e-0000-4000-8000-000000000000',
      telegram_user_id: 1,
      first_name: 'Test',
      last_name: null,
      username: null,
      language: 'uz',
      role: 'customer',
      language_confirmed: false,
      phone_verified: false,
      phone_hint: null,
      birth_date: null,
    };
    const request: TelegramInitDataAuthRequest = { init_data: 'query_id=x' };
    const response: TelegramInitDataAuthResponse = { user, csrf_token: 'csrf' };
    const health: HealthResponse = { status: 'ok', service: 'core-api', version: '0.1.0' };

    expect(request.init_data).toBe('query_id=x');
    expect(response.user.role).toBe('customer');
    expect(health.status).toBe('ok');
  });

  it('lists the error codes the API can return', () => {
    expect(API_ERROR_CODES).toContain('csrf_failed');
    expect(API_ERROR_CODES).toContain('insufficient_stock');
    expect(new Set(API_ERROR_CODES).size).toBe(API_ERROR_CODES.length);
  });

  it('profile, address and order list shapes compile as documented', () => {
    const patch: UpdateProfileRequest = { first_name: 'Aziza', birth_date: null, phone: null };
    const body: SavedAddressRequest = {
      lat: 41.311081,
      lon: 69.240562,
      street: 'Amir Temur',
      house: '1',
      label: 'Uy',
      is_default: true,
    };
    const saved: SavedAddress = {
      id: '0b9d2c5e-0000-4000-8000-000000000001',
      label: 'Uy',
      lat: 41.311081,
      lon: 69.240562,
      street: 'Amir Temur',
      house: '1',
      apartment: null,
      entrance: null,
      floor: null,
      landmark: null,
      is_default: true,
      created_at: '2026-11-13T00:00:00Z',
      updated_at: '2026-11-13T00:00:00Z',
    };
    const list: SavedAddressList = { items: [saved] };
    const thumbnail: OrderThumbnail = {
      product_id: null,
      name_uz: 'Non',
      name_ru: 'Хлеб',
      name_en: null,
      image_url: null,
    };
    const group: OrderStatusGroup = 'delivering';
    expect(patch.first_name).toBe('Aziza');
    expect(body.is_default).toBe(true);
    expect(list.items[0]?.is_default).toBe(true);
    expect(thumbnail.image_url).toBeNull();
    expect(ORDER_STATUS_GROUP_STATUSES[group]).toEqual(['OUT_FOR_DELIVERY']);
    expect(ORDER_STATUS_GROUPS).toEqual(['all', 'active', 'delivering', 'done', 'cancelled']);
    expect(API_ERROR_CODES).toContain('address_not_found');
    expect(API_ERROR_CODES).toContain('address_limit_reached');
  });

  it('lists the product sort keys', () => {
    expect(PRODUCT_SORTS).toEqual(['newest', 'price_asc', 'price_desc', 'name', 'relevance']);
  });

  it('session and cart shapes compile as documented', () => {
    const session: SessionResponse = {
      user: {
        id: 'u',
        telegram_user_id: 1,
        first_name: 'T',
        last_name: null,
        username: null,
        language: 'ru',
        role: 'customer',
        language_confirmed: false,
        phone_verified: false,
        phone_hint: null,
        birth_date: null,
      },
      csrf_token: 'x',
    };
    const cart: Cart = {
      items: [],
      item_count: 0,
      subtotal_uzs: 0,
      total_uzs: 0,
      has_issues: false,
    };
    expect(session.csrf_token).toBe('x');
    expect(cart.items).toHaveLength(0);
  });

  it('describes the Telegram OIDC sign-in shapes', () => {
    const config: AuthConfig = { telegram_oidc: { enabled: true } };
    const start: TelegramOidcStartRequest = { return_to: '/uz/orders' };
    const started: TelegramOidcStartResponse = {
      authorization_url: 'https://oauth.telegram.org/auth',
    };
    expect(config.telegram_oidc.enabled).toBe(true);
    expect(start.return_to).toBe('/uz/orders');
    expect(started.authorization_url).toMatch(/^https:/);
  });

  it('parses the sign-in failure status of the callback redirect', () => {
    expect([...TELEGRAM_OIDC_FAILURE_STATUSES]).toEqual([
      'failed',
      'cancelled',
      'blocked',
      'unavailable',
    ]);
    for (const status of TELEGRAM_OIDC_FAILURE_STATUSES) {
      expect(parseTelegramOidcFailureStatus(status)).toBe(status);
    }
    for (const value of [null, undefined, '', 'FAILED', 'ok', 'toString', '__proto__']) {
      expect(parseTelegramOidcFailureStatus(value)).toBeNull();
    }
  });
});
