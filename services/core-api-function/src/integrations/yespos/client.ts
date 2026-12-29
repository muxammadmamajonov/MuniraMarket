import { z } from 'zod';
import type { FetchFn } from '../../http/context.ts';
import type { YesposConfig } from './config.ts';

/**
 * Client for the YesPOS marketplace API (https://github.com/yestask91-byte/marketplace). Every
 * call is `POST` with a JSON body and the `API-Key` header.
 *
 * Documented limits (per API key): products 15/min, products/info 10/min, branch/list 15/min,
 * order 1/s. A limit answer is `{"error": "... Qolgan vaqt: 19s"}`; it becomes a
 * `YesposError('rate_limited')` with `retryAfterSeconds`. Callers back off; this client never
 * retries on its own (an order must not be sent twice).
 *
 * Nothing thrown here contains the API key, a request body or the upstream error text: YesPOS
 * messages can echo request data, so only a stable `kind` and the HTTP status are kept.
 */

export const YESPOS_TIMEOUT_MS = 15_000;
/** `/marketplace/products/info` page size ceiling. */
export const YESPOS_MAX_PAGE_SIZE = 500;

export type YesposErrorKind =
  | 'unauthorized' // missing or wrong API key
  | 'rate_limited'
  | 'branch_required'
  | 'branch_ambiguous' // no YESPOS_BRANCH_ID and the account has 0 or 2+ branches
  | 'rejected' // any other 4xx / error body (validation, business rule)
  | 'unavailable' // 5xx
  | 'timeout'
  | 'network'
  | 'invalid_response';

export class YesposError extends Error {
  readonly kind: YesposErrorKind;
  readonly status: number | null;
  readonly retryAfterSeconds: number | null;

  constructor(
    kind: YesposErrorKind,
    {
      status = null,
      retryAfterSeconds = null,
    }: { status?: number | null; retryAfterSeconds?: number | null } = {},
  ) {
    super(`YesPOS request failed: ${kind}${status === null ? '' : ` (HTTP ${String(status)})`}`);
    this.name = 'YesposError';
    this.kind = kind;
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

// --- response schemas (unknown fields are ignored, so additions upstream never break us) ---

const ok = <T extends z.ZodType>(data: T) => z.object({ code: z.literal(0), data });

// Only the fields something here uses: one nobody reads must not be able to stop the sync.

const ProductSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  sku: z.string().nullish(),
  classcode: z.string().nullish(),
});

const CategorySchema = z.object({ products: z.array(z.unknown()).nullish() });

const ProductInfoSchema = z.object({
  product_id: z.number().int(),
  price: z.number(),
  stock: z.number(),
});

const PaginationSchema = z.object({
  page: z.number().int(),
  limit: z.number().int(),
  total_items: z.number().int(),
  total_pages: z.number().int(),
});

const BranchSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  comment: z.string().nullish(),
  address: z.string().nullish(),
  phone: z.string().nullish(),
});

const ProductsResponse = ok(z.array(z.unknown()));
const ProductsInfoResponse = ok(z.array(z.unknown())).extend({
  pagination: PaginationSchema.optional(),
});
const BranchesResponse = ok(z.array(BranchSchema));
const OrderResponse = ok(z.unknown());
const ErrorBody = z.object({ error: z.string() });

export type YesposProduct = z.infer<typeof ProductSchema>;
export type YesposProductInfo = z.infer<typeof ProductInfoSchema>;
export type YesposPagination = z.infer<typeof PaginationSchema>;
export type YesposBranch = z.infer<typeof BranchSchema>;

/** Records left out because they did not have the documented shape. */
export interface UnreadableRecords {
  count: number;
  /** Product ids of those that at least carried one. */
  ids: number[];
}

export interface YesposCatalog {
  /** How many categories the products came in. */
  categories: number;
  products: YesposProduct[];
  unreadable: UnreadableRecords;
}

/** Reads the records one by one, so that a single bad one does not lose the others. */
function readEach<T>(
  records: readonly unknown[],
  schema: z.ZodType<T>,
  idField: 'id' | 'product_id',
): { items: T[]; unreadable: UnreadableRecords } {
  const items: T[] = [];
  const unreadable: UnreadableRecords = { count: 0, ids: [] };
  for (const record of records) {
    const parsed = schema.safeParse(record);
    if (parsed.success) {
      items.push(parsed.data);
      continue;
    }
    unreadable.count += 1;
    const id = (record as Record<string, unknown> | null)?.[idField];
    if (Number.isInteger(id)) unreadable.ids.push(id as number);
  }
  return { items, unreadable };
}

// --- order input ---

export interface YesposOrderItem {
  /** YesPOS product id. */
  item: number;
  qty: number;
  /** Unit price in so'm. */
  price: number;
}

export interface YesposPayment {
  /** YesPOS payment type id (cash, card, ...; ask YesPOS for the list). */
  payment_id: number;
  value: number;
}

export interface YesposOrder {
  /** `1` order, `2` refund. */
  type: 1 | 2;
  note?: string | undefined;
  delivery_info?:
    | {
        scheduled_time?: string | undefined;
        /** Metres. */
        distance?: number | undefined;
        delivery_fee?: number | undefined;
      }
    | null
    | undefined;
  items: readonly YesposOrderItem[];
  payments: readonly YesposPayment[];
}

/** Whole tiyin, so 0.1 + 0.2 style float noise never fails the sum check. */
const cents = (value: number) => Math.round(value * 100);

/**
 * The documented business rules, checked before anything is sent: non-empty lines, positive ids,
 * quantities and amounts, and "sum of items == sum of payments".
 */
export function validateYesposOrder(order: YesposOrder): void {
  const positiveInt = (value: number) => Number.isSafeInteger(value) && value > 0;
  const nonNegative = (value: number) => Number.isFinite(value) && value >= 0;
  if (order.type !== 1 && order.type !== 2) throw new TypeError('type must be 1 or 2');
  if (order.items.length === 0) throw new TypeError('items must not be empty');
  if (order.payments.length === 0) throw new TypeError('payments must not be empty');
  for (const line of order.items) {
    if (!positiveInt(line.item)) throw new TypeError('items[].item must be a positive integer');
    if (!(Number.isFinite(line.qty) && line.qty > 0))
      throw new TypeError('items[].qty must be > 0');
    if (!nonNegative(line.price)) throw new TypeError('items[].price must be >= 0');
  }
  for (const payment of order.payments) {
    if (!positiveInt(payment.payment_id)) {
      throw new TypeError('payments[].payment_id must be a positive integer');
    }
    if (!nonNegative(payment.value)) throw new TypeError('payments[].value must be >= 0');
  }
  const itemsTotal = order.items.reduce((sum, line) => sum + cents(line.qty * line.price), 0);
  const paid = order.payments.reduce((sum, payment) => sum + cents(payment.value), 0);
  if (itemsTotal !== paid) throw new TypeError('sum of items must equal sum of payments');
}

/** `"... Qolgan vaqt: 19s"` -> 19. */
export function retryAfterFrom(message: string): number | null {
  const match = /Qolgan vaqt:\s*(\d{1,5})\s*s/i.exec(message);
  return match ? Number(match[1]) : null;
}

function errorFor(status: number, message: string | null): YesposError {
  const text = message ?? '';
  const retryAfterSeconds = retryAfterFrom(text);
  if (status === 429 || retryAfterSeconds !== null || /so.?rov yuborish mumkin/i.test(text)) {
    return new YesposError('rate_limited', { status, retryAfterSeconds });
  }
  if (status === 401 || status === 403 || /API-Key/i.test(text)) {
    return new YesposError('unauthorized', { status });
  }
  if (/Branch header/i.test(text)) return new YesposError('branch_required', { status });
  if (status >= 500) return new YesposError('unavailable', { status });
  return new YesposError('rejected', { status });
}

const isTimeout = (error: unknown) =>
  error instanceof DOMException && error.name === 'TimeoutError';

export interface YesposClientDeps {
  config: YesposConfig;
  fetch: FetchFn;
  timeoutMs?: number;
}

export interface ProductsInfoQuery {
  productIds?: readonly number[] | undefined;
  /** 1-based. Sent together with `limit`; omit both for every product in one answer. */
  page?: number | undefined;
  limit?: number | undefined;
}

export function createYesposClient({
  config,
  fetch,
  timeoutMs = YESPOS_TIMEOUT_MS,
}: YesposClientDeps) {
  async function call<T>(
    path: string,
    body: unknown,
    schema: z.ZodType<T>,
    extraHeaders: Record<string, string> = {},
  ): Promise<T> {
    let response: Response;
    try {
      response = await fetch(`${config.baseUrl}${path}`, {
        method: 'POST',
        headers: {
          'API-Key': config.apiKey,
          'content-type': 'application/json',
          accept: 'application/json',
          ...extraHeaders,
        },
        body: JSON.stringify(body),
        redirect: 'error',
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      throw new YesposError(isTimeout(error) ? 'timeout' : 'network');
    }

    let json: unknown = null;
    try {
      json = await response.json();
    } catch (error) {
      // The time limit covers the body too.
      if (isTimeout(error)) throw new YesposError('timeout');
      // Not JSON (an HTML error page from a proxy, an empty body).
    }
    // An `{"error": ...}` body is a failure even if it came with HTTP 200.
    const error = ErrorBody.safeParse(json);
    if (!response.ok || error.success) {
      throw errorFor(response.status, error.success ? error.data.error : null);
    }
    const parsed = schema.safeParse(json);
    if (!parsed.success) throw new YesposError('invalid_response', { status: response.status });
    return parsed.data;
  }

  let resolvedBranch: number | null = config.branchId;

  /** `YESPOS_BRANCH_ID`, or the account's only branch (looked up once per isolate). */
  async function branchId(): Promise<number> {
    if (resolvedBranch !== null) return resolvedBranch;
    const branches = await client.listBranches();
    const only = branches.length === 1 ? branches[0] : undefined;
    if (only === undefined) throw new YesposError('branch_ambiguous');
    resolvedBranch = only.id;
    return only.id;
  }

  const client = {
    /** `POST /branch/list`. */
    async listBranches(): Promise<YesposBranch[]> {
      return (await call('/branch/list', {}, BranchesResponse)).data;
    },

    /** `POST /marketplace/products`: the catalogue (no prices or stock). */
    async listCatalog(productIds?: readonly number[]): Promise<YesposCatalog> {
      const body = productIds && productIds.length > 0 ? { product_ids: productIds } : {};
      const { data } = await call('/marketplace/products', body, ProductsResponse);
      const groups = readEach(data, CategorySchema, 'id');
      const { items, unreadable } = readEach(
        groups.items.flatMap((group) => group.products ?? []),
        ProductSchema,
        'id',
      );
      return {
        categories: data.length,
        products: items,
        // The id of an unreadable category is not a product id.
        unreadable: { count: unreadable.count + groups.unreadable.count, ids: unreadable.ids },
      };
    },

    /** `POST /marketplace/products/info`: price and stock for the branch. */
    async productsInfo(query: ProductsInfoQuery = {}): Promise<{
      items: YesposProductInfo[];
      unreadable: UnreadableRecords;
      pagination: YesposPagination | null;
    }> {
      const params = new URLSearchParams();
      if (query.page !== undefined || query.limit !== undefined) {
        const page = query.page ?? 1;
        const limit = query.limit ?? 100;
        if (!Number.isSafeInteger(page) || page < 1) throw new TypeError('page must be >= 1');
        if (!Number.isSafeInteger(limit) || limit < 1 || limit > YESPOS_MAX_PAGE_SIZE) {
          throw new TypeError(`limit must be 1-${String(YESPOS_MAX_PAGE_SIZE)}`);
        }
        params.set('page', String(page));
        params.set('limit', String(limit));
      }
      const ids = query.productIds;
      const body = ids && ids.length > 0 ? { product_ids: ids } : {};
      const search = params.size > 0 ? `?${params.toString()}` : '';
      const response = await call(
        `/marketplace/products/info${search}`,
        body,
        ProductsInfoResponse,
        {
          Branch: String(await branchId()),
        },
      );
      return {
        ...readEach(response.data, ProductInfoSchema, 'product_id'),
        pagination: response.pagination ?? null,
      };
    },

    /**
     * `POST /marketplace/order` (type 1) or a refund (type 2). Never retried here: on `timeout`
     * or `network` the order may or may not exist in YesPOS, so the caller must reconcile
     * before sending it again.
     */
    async createOrder(order: YesposOrder): Promise<void> {
      validateYesposOrder(order);
      await call(
        '/marketplace/order',
        {
          type: order.type,
          ...(order.note !== undefined ? { note: order.note } : {}),
          delivery_info: order.delivery_info ?? null,
          items: order.items,
          payments: order.payments,
        },
        OrderResponse,
        { AppName: config.appName },
      );
    },
  };
  return client;
}

export type YesposClient = ReturnType<typeof createYesposClient>;
