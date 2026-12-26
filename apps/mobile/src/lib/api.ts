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

/** Covers the whole request, body included: a stalled download must not spin forever. */
const REQUEST_TIMEOUT_MS = 10_000;

/** {@link ApiError.code} of a request that got no complete answer in time. */
const TIMEOUT_CODE = 'timeout';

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

/**
 * Retry policy for queries. A 4xx answer will not change, so it is shown at once; a timeout has
 * already cost the shopper {@link REQUEST_TIMEOUT_MS}, so it gets one more try rather than two.
 */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (error instanceof ApiError) {
    if (error.status >= 400 && error.status < 500) return false;
    if (error.code === TIMEOUT_CODE) return failureCount < 1;
  }
  return failureCount < 2;
}

async function getJson<T>(origin: string, path: string, signal?: AbortSignal): Promise<T> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, REQUEST_TIMEOUT_MS);
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort);

  try {
    const response = await fetch(`${origin}${API_V1_PREFIX}${path}`, {
      headers: { accept: 'application/json' },
      signal: controller.signal,
    });
    if (!response.ok) throw await responseError(response);
    return (await response.json()) as T;
  } catch (cause) {
    if (cause instanceof ApiError) throw cause;
    const message = cause instanceof Error ? cause.message : 'Network error';
    throw new ApiError(message, 0, timedOut ? TIMEOUT_CODE : null);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

async function responseError(response: Response): Promise<ApiError> {
  let code: string | null = null;
  let message = `HTTP ${response.status}`;
  try {
    const body = (await response.json()) as Partial<ApiErrorEnvelope>;
    code = body.error?.code ?? null;
    message = body.error?.message ?? message;
  } catch {
    // Not JSON (e.g. an edge error page): keep the status-based message.
  }
  return new ApiError(message, response.status, code);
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
