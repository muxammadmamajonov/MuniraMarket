import {
  API_V1_PREFIX,
  type ApiErrorEnvelope,
  type CategoryList,
  type CategoryNode,
  type ProductDetail,
  type ProductPage,
} from '@muniramarket/contracts';
import { productQueryString, type ProductQuery } from './catalog';

/**
 * Read-only client for the public storefront API (`<origin>/api/v1`). Phase 1 only uses the
 * cookie-less catalog endpoints; it never calls cart, checkout or auth endpoints.
 */

const REQUEST_TIMEOUT_MS = 15_000;

export class ApiError extends Error {
  constructor(
    message: string,
    /** HTTP status, or 0 for network failures and timeouts. */
    readonly status: number,
    /** Machine-readable `error.code` from the API, when there is one. */
    readonly code: string | null,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function getJson<T>(origin: string, path: string, signal?: AbortSignal): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort);

  let response: Response;
  try {
    response = await fetch(`${origin}${API_V1_PREFIX}${path}`, {
      headers: { accept: 'application/json' },
      signal: controller.signal,
    });
  } catch (cause) {
    throw new ApiError(cause instanceof Error ? cause.message : 'Network error', 0, null);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }

  if (!response.ok) {
    let code: string | null = null;
    let message = `HTTP ${response.status}`;
    try {
      const body = (await response.json()) as Partial<ApiErrorEnvelope>;
      code = body.error?.code ?? null;
      message = body.error?.message ?? message;
    } catch {
      // Not JSON (e.g. an edge error page): keep the status-based message.
    }
    throw new ApiError(message, response.status, code);
  }
  return (await response.json()) as T;
}

/** Active category tree (top-level categories with their children). */
export async function fetchCategories(
  origin: string,
  signal?: AbortSignal,
): Promise<CategoryNode[]> {
  const list = await getJson<CategoryList>(origin, '/categories', signal);
  return list.items;
}

export function fetchProducts(
  origin: string,
  query: ProductQuery,
  signal?: AbortSignal,
): Promise<ProductPage> {
  return getJson<ProductPage>(origin, `/products${productQueryString(query)}`, signal);
}

/** Product by slug, or `null` when the API answers 404 (unknown or no longer sold). */
export async function fetchProduct(
  origin: string,
  slug: string,
  signal?: AbortSignal,
): Promise<ProductDetail | null> {
  try {
    return await getJson<ProductDetail>(origin, `/products/${encodeURIComponent(slug)}`, signal);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}
