import pg from 'pg';
import { StoreUnavailableError } from './errors.ts';

/**
 * PostgreSQL access. One module-scope `pg.Pool` per isolate (src/index.ts, `max: 5`), reused by
 * every request that isolate serves; `attachDatabasePool` keeps an idle disconnect from killing
 * the isolate. The pool connects ONLY with `MM_APP_DATABASE_URL` (pooled endpoint, role `mm_app`):
 * the connection itself has `mm_app`'s grants and nothing more, so no statement can switch back
 * to an owner role. Neon's injected `DATABASE_URL`/`DATABASE_URL_UNPOOLED` are never used.
 *
 * Every unit of work that writes runs in ONE transaction (`tx`): checkout, stock decrement,
 * idempotency record and order status changes commit or roll back together. Transaction-local
 * guards (`SET LOCAL statement_timeout`, `idle_in_transaction_session_timeout`, `lock_timeout`)
 * bound a runaway query and work through the transaction-mode pooler, unlike startup options.
 */

export type Queryable = Pick<pg.PoolClient, 'query'>;

export const POOL_MAX = 5;

// int8 (bigint) as a JS number: Telegram ids (< 2^52), counts and so'm amounts are all safe
// integers. Anything larger is a bug, so refuse it loudly instead of losing precision.
pg.types.setTypeParser(20, (value: string) => {
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) throw new RangeError('bigint value exceeds safe integer');
  return parsed;
});

export function createPool(connectionString: string): pg.Pool {
  return new pg.Pool({
    connectionString,
    max: POOL_MAX,
    connectionTimeoutMillis: 10_000,
    idleTimeoutMillis: 30_000,
  });
}

// Lock timeout, statement timeout, deadlock, shutdown or restart, too many connections.
const PASSING_SQLSTATES = new Set(['55P03', '57014', '40P01', '57P01', '57P02', '57P03', '53300']);
const NETWORK_CODES = new Set(['ECONNREFUSED', 'ECONNRESET', 'EPIPE', 'ETIMEDOUT', 'ENOTFOUND']);
// What `pg` throws without a code.
const POOL_MESSAGE = /^(timeout exceeded when trying to connect|Connection terminated)/;

/** Whether the database was busy or away, so that the same request may work a little later. */
export function isDatabaseUnavailable(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const { code } = error as { code?: unknown };
  if (typeof code !== 'string') return POOL_MESSAGE.test(error.message);
  return PASSING_SQLSTATES.has(code) || code.startsWith('08') || NETWORK_CODES.has(code);
}

export interface TxOptions {
  statementTimeoutMs?: number;
  idleInTransactionTimeoutMs?: number;
  lockTimeoutMs?: number;
}

export class Database {
  readonly pool: pg.Pool;
  private readonly prelude: string;

  constructor(pool: pg.Pool, options: TxOptions = {}) {
    this.pool = pool;
    const statements = [
      `SET LOCAL statement_timeout = ${Math.trunc(options.statementTimeoutMs ?? 15_000)}`,
      `SET LOCAL idle_in_transaction_session_timeout = ${Math.trunc(options.idleInTransactionTimeoutMs ?? 30_000)}`,
      `SET LOCAL lock_timeout = ${Math.trunc(options.lockTimeoutMs ?? 5_000)}`,
    ];
    this.prelude = statements.join('; ');
  }

  /** A single read statement outside an explicit transaction. */
  query<R extends pg.QueryResultRow = pg.QueryResultRow>(
    sql: string,
    params: readonly unknown[] = [],
  ): Promise<pg.QueryResult<R>> {
    return this.pool.query<R>(sql, params as unknown[]);
  }

  /**
   * Run `work` in one committed READ COMMITTED transaction; any throw rolls back. Row locks
   * (`SELECT ... FOR UPDATE`) and atomic `UPDATE ... RETURNING` give the same concurrency
   * guarantees as the SQLAlchemy reference.
   */
  async tx<T>(work: (client: pg.PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    let released = false;
    try {
      await client.query('BEGIN');
      await client.query(this.prelude);
      const result = await work(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackError) {
        // The connection is unusable; drop it from the pool instead of returning it.
        client.release(rollbackError as Error);
        released = true;
      }
      throw error;
    } finally {
      if (!released) client.release();
    }
  }

  /**
   * Security-store unit of work: its own short transaction, separate from the request's, so a
   * route that later rolls back never undoes a rate-limit hit, nonce or session rotation. Any
   * database failure becomes `StoreUnavailableError` (callers fail closed with 503).
   */
  async storeTx<T>(work: (client: pg.PoolClient) => Promise<T>): Promise<T> {
    try {
      return await this.tx(work);
    } catch (error) {
      if (error instanceof StoreUnavailableError) throw error;
      throw new StoreUnavailableError();
    }
  }
}

/** `timestamptz` value for an injectable-clock epoch (seconds). */
export function asDate(epochSeconds: number): Date {
  return new Date(epochSeconds * 1000);
}
