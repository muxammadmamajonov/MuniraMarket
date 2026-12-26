import { ApiError, notFound } from '../errors.ts';
import { deps } from '../http/context.ts';
import {
  createYesposClient,
  YesposError,
  type YesposErrorKind,
} from '../integrations/yespos/client.ts';
import {
  applyYesposCatalog,
  isPartialList,
  joinUpstream,
  unreadableProducts,
} from '../repositories/yesposSync.ts';
import { drainOutbox } from '../scheduler/drain.ts';
import { requireServiceWithoutActor } from '../security/serviceAuth.ts';
import { errorFields } from '../logging.ts';
import type { Router } from './index.ts';

/**
 * Scheduler work moved off the Cloudflare free-plan Cron Trigger (10 ms CPU), which now only
 * signs (ADR 0003, empty actor) and forwards through the gateway's `scheduler` entrance.
 *
 * `POST /internal/scheduler/notifications/drain` drains the order-notification outbox with the
 * bot's own drain and Bot API transport (src/scheduler/drain.ts): 20 messages per claim, at most
 * 5 claims. Retry-safe: overlapping or duplicated calls never claim the same row twice
 * (`FOR UPDATE SKIP LOCKED` + 60 s lease), a stale worker cannot overwrite an outcome (`attempt`
 * fencing), and undelivered messages become claimable again once the lease expires. The answer
 * carries counts only: never ids, chat ids or order data.
 *
 * `POST /internal/scheduler/yespos/sync` copies prices and stock from the shop's YesPOS account
 * and adds its new products (src/repositories/yesposSync.ts). Answers `{"status": "disabled"}`
 * without a YesPOS key. A YesPOS failure (a slow or broken answer: after a second try) is a 503 and
 * changes nothing; the next tick tries again.
 * So does an answer that covers only a part of the catalogue (`incomplete_upstream`).
 */

/**
 * YesPOS usually answers in 1-4 s, but for hours at a time it took 5-40 s and more. Two tries of
 * this length fit in what the gateway waits for the whole request (`YESPOS_SYNC_TIMEOUT_MS`,
 * services/api-gateway/src/forward.ts).
 */
const YESPOS_READ_TIMEOUT_MS = 60_000;

const PASSING_FAILURES: ReadonlySet<YesposErrorKind> = new Set([
  'timeout',
  'network',
  'unavailable',
]);

/** One more try after a failure that tends to pass. For reads only: an order could be sent twice. */
async function readTwice<T>(read: () => Promise<T>): Promise<T> {
  try {
    return await read();
  } catch (error) {
    if (!(error instanceof YesposError) || !PASSING_FAILURES.has(error.kind)) throw error;
    return read();
  }
}

export function register(router: Router): void {
  router.post('/internal/scheduler/notifications/drain', async (c) => {
    // Only the gateway's scheduler entrance reaches this route; anywhere else it does not exist.
    if (c.get('entrance') !== 'scheduler') throw notFound();
    await requireServiceWithoutActor(c);
    const { settings, db, clock, logger } = deps(c);
    const token = settings.telegramBotToken;
    if (token === null || token.trim() === '') {
      logger.error('Outbox drain skipped: TELEGRAM_BOT_TOKEN is not configured');
      throw new ApiError(503, 'service_unavailable', 'Service temporarily unavailable');
    }
    let counts;
    try {
      counts = await drainOutbox({
        db,
        clock: () => clock(),
        fetch: deps(c).fetch,
        botToken: token,
        adminOrigin: settings.adminPublicOrigin,
      });
    } catch (error) {
      logger.error('Outbox drain failed', errorFields(error));
      throw error;
    }
    if (counts.claimed > 0) logger.info('Outbox drained', { event: 'outbox_drain', ...counts });
    return c.json(counts);
  });

  router.post('/internal/scheduler/yespos/sync', async (c) => {
    if (c.get('entrance') !== 'scheduler') throw notFound();
    await requireServiceWithoutActor(c);
    const { db, fetch, logger, yespos } = deps(c);
    if (yespos === null) return c.json({ status: 'disabled' });
    const client = createYesposClient({
      config: yespos,
      fetch,
      timeoutMs: YESPOS_READ_TIMEOUT_MS,
    });
    let items;
    let untouched: number[];
    const started = performance.now();
    const elapsed = () => Math.round(performance.now() - started);
    let yesposMs: number;
    try {
      // Before the transaction, so no lock or connection is held while YesPOS is answering.
      const [catalog, info] = await Promise.all([
        readTwice(() => client.listCatalog()),
        readTwice(() => client.productsInfo()),
      ]);
      yesposMs = elapsed();
      items = joinUpstream(catalog.products, info.items);
      untouched = unreadableProducts(catalog, info);
      const unreadable = catalog.unreadable.count + info.unreadable.count;
      if (unreadable > 0) {
        logger.error('YesPOS sent records that cannot be read', {
          count: unreadable,
          yespos_ids: untouched.slice(0, 20).join(','),
        });
      }
      if (isPartialList(info)) {
        const outcome = { status: 'incomplete_upstream', upstream: items.length };
        logger.error('YesPOS sync skipped: the answer is only a part of the price list', outcome);
        return c.json(outcome);
      }
    } catch (error) {
      if (!(error instanceof YesposError)) throw error;
      logger.error('YesPOS sync failed', {
        kind: error.kind,
        status: error.status,
        yespos_ms: elapsed(),
      });
      throw new ApiError(503, 'service_unavailable', 'Service temporarily unavailable');
    }
    const outcome = await applyYesposCatalog(db, items, untouched);
    if (outcome.status === 'incomplete_upstream') {
      logger.error('YesPOS sync skipped: the answer has too few products', outcome);
    } else if (outcome.status === 'ok' && outcome.created + outcome.updated > 0) {
      logger.info('YesPOS sync applied', {
        event: 'yespos_sync',
        ...outcome,
        yespos_ms: yesposMs,
      });
    }
    if (outcome.status === 'ok' && outcome.skipped > 0) {
      logger.error('YesPOS products could not be added: SKU or slug taken', {
        skipped: outcome.skipped,
      });
    }
    return c.json(outcome);
  });
}
