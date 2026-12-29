import {
  API_V1_PREFIX,
  type ApiErrorBody,
  type ApiErrorEnvelope,
  type CategoryList,
  type CategoryNode,
  type ProductDetail,
  type ProductPage,
} from '@muniramarket/contracts';
import { reportConnection } from './connection';
import { productQueryString, type ProductQuery } from './catalog';

/**
 * Client for the storefront API (`<origin>/api/v1`). The catalog is read without cookies; what
 * belongs to a customer (session, cart, orders) goes through `account-api.ts`.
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
    /** The whole `error` object: some codes carry more (a new total, the stock left, …). */
    readonly body: Partial<ApiErrorBody> | null = null,
    /** Seconds from `Retry-After`, when the server sent them. */
    readonly retryAfter: number | null = null,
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

export interface RequestOptions {
  method?: string;
  headers?: Record<string, string>;
  /** Sent as JSON. */
  body?: unknown;
  timeoutMs?: number;
  signal?: AbortSignal | undefined;
  /** `include` only for the customer's own endpoints. */
  credentials?: 'omit' | 'include';
}

export interface Answer<T> {
  data: T;
  headers: Headers;
}

/** One API request: JSON in, JSON out ({@link ApiError} for everything else). */
export async function request<T>(
  origin: string,
  path: string,
  options: RequestOptions = {},
): Promise<Answer<T>> {
  const { method = 'GET', headers, body, signal, credentials = 'omit' } = options;
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, options.timeoutMs ?? REQUEST_TIMEOUT_MS);
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort);

  try {
    const response = await fetch(`${origin}${API_V1_PREFIX}${path}`, {
      method,
      credentials,
      headers: {
        accept: 'application/json',
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        ...headers,
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: controller.signal,
    });
    reportConnection(true);
    if (!response.ok) throw await responseError(response);
    const data = (response.status === 204 ? undefined : await response.json()) as T;
    return { data, headers: response.headers };
  } catch (cause) {
    if (cause instanceof ApiError) throw cause;
    // Neither a cancelled request nor a slow answer means that there is no connection.
    if (!controller.signal.aborted) reportConnection(false);
    const message = cause instanceof Error ? cause.message : 'Network error';
    throw new ApiError(message, 0, timedOut ? TIMEOUT_CODE : null);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

async function getJson<T>(origin: string, path: string, signal?: AbortSignal): Promise<T> {
  return (await request<T>(origin, path, { signal })).data;
}

async function responseError(response: Response): Promise<ApiError> {
  let body: Partial<ApiErrorBody> | null = null;
  try {
    body = ((await response.json()) as Partial<ApiErrorEnvelope>).error ?? null;
  } catch {
    // Not JSON (e.g. an edge error page): keep the status-based message.
  }
  const seconds = Number(response.headers?.get('retry-after') ?? '');
  return new ApiError(
    body?.message ?? `HTTP ${response.status}`,
    response.status,
    body?.code ?? null,
    body,
    Number.isFinite(seconds) && seconds > 0 ? seconds : null,
  );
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
