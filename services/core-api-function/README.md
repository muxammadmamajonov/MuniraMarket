# Core API — Neon Function `coreapi`

The production Core API: catalog, cart, checkout, orders, profile/auth (Telegram Mini
App `initData` and OIDC), admin back office, internal Telegram/order-group routes, audit and
maintenance. Hono + `pg` on Node.js 24, deployed as the Neon Function with the permanent slug
`coreapi` ([`/neon.ts`](../../neon.ts)). Design: [ADR 0016](../../architecture/0016-core-api-on-neon-functions.md).

The FastAPI app in [`services/api`](../api) is the behavioural reference and owns the OpenAPI
document and the Alembic migrations; it is not deployed.

```
web / admin Worker ─(service binding)─▶ api-gateway Worker ─(X-MM-Gateway-Secret)─▶ coreapi ─▶ Postgres
```

Browsers never call this Function. Every request without the gateway secret is `401`, before any
body is read or the database is touched.

## Layout

| Path                                                 | What                                                                 |
| ---------------------------------------------------- | -------------------------------------------------------------------- |
| `src/index.ts`                                       | Function entry: settings, module-scope pool (`max: 5`), app          |
| `src/app.ts`                                         | middleware: request id/access log, gateway secret, cookies, no-store |
| `src/config.ts`                                      | validated settings (fail fast, values never echoed)                  |
| `src/db.ts`                                          | pool (`mm_app` only), `tx()` (one transaction per unit of work)      |
| `src/http/*`                                         | context, body limits/validation, auth dependencies, serialization    |
| `src/security/*`, `src/telegram/*`                   | sessions, CSRF, rate limits, service signatures, initData, OIDC      |
| `src/routes/*`, `src/repositories/*`, `src/domain/*` | endpoints, SQL, business rules (one file per FastAPI module)         |
| `scripts/dev-server.ts`                              | local gateway stand-in on `:8000` (development/test only)            |

## Environment

The runtime connection is **`MM_APP_DATABASE_URL`** only: Neon's pooled endpoint, user `mm_app`,
`mm_app`'s own password, `sslmode=require`. Outside development the Function refuses to start if
it is missing, not TLS, not `mm_app`, without a password or not the `-pooler` host; the error never
contains any part of the URL. Neon may inject `DATABASE_URL`/`DATABASE_URL_UNPOOLED` (owner role):
the code never reads them, and nobody sets `DATABASE_URL` by hand. Migrations stay on Alembic with
the direct `mm_migrator` URL.

Secrets (declared by name in `neon.ts`, values only in the git-ignored `--env` file):

| Name                          | Notes                                                                   |
| ----------------------------- | ----------------------------------------------------------------------- |
| `MM_APP_DATABASE_URL`         | pooled endpoint, `mm_app` + its own password, `sslmode=require`         |
| `CORE_API_FUNCTION_SECRET`    | ≥ 32 bytes; same value as the gateway Worker secret                     |
| `SERVICE_AUTH_KEYS`           | `key_id:secret[,…]`, each ≥ 32 bytes; must contain `scheduler:<secret>` |
| `TELEGRAM_BOT_TOKEN`          | Mini App `initData` HMAC and the outbox drain (Bot API)                 |
| `TELEGRAM_OIDC_CLIENT_SECRET` | server-side OIDC code exchange (BotFather → Login Widget)               |

Plain variables: `APP_ENV`, `TELEGRAM_BOT_ID`, `TELEGRAM_ENVIRONMENT`, `TELEGRAM_OIDC_ENABLED`,
`TELEGRAM_OIDC_CLIENT_ID`, `WEB_PUBLIC_ORIGIN`, `ADMIN_PUBLIC_ORIGIN`, `CSRF_TRUSTED_ORIGINS`,
optional `LOG_LEVEL`, `APP_RELEASE`. Defaults for session TTLs, timeouts and limits match the
reference (`src/config.ts`).

## Commands

```bash
pnpm --filter @muniramarket/core-api-function test        # unit; integration needs TEST_DATABASE_URL
pnpm --filter @muniramarket/core-api-function typecheck
pnpm --filter @muniramarket/core-api-function build       # esbuild bundle check (dist/, git-ignored)
APP_ENV=development MM_APP_DATABASE_URL=postgresql://…local… SERVICE_AUTH_KEYS=… TELEGRAM_BOT_ID=0 \
  SESSION_COOKIE_SECURE=false CSRF_TRUSTED_ORIGINS=http://localhost:3000,http://localhost:3001 \
  pnpm --filter @muniramarket/core-api-function dev        # http://127.0.0.1:8000
```

Integration tests: create a throw-away local database, migrate it with Alembic
(`make -C services/api migrate` with that database as `DATABASE_URL`), then
`TEST_DATABASE_URL=postgresql://…/that_db pnpm --filter @muniramarket/core-api-function test`.

Deploy: [infra/neon/README.md](../../infra/neon/README.md) (`neon config plan` first; it must show
only `coreapi`).

## YesPOS marketplace API (optional)

Client: `src/integrations/yespos/` (docs: https://github.com/yestask91-byte/marketplace). Off until
`YESPOS_API_KEY` is set; a missing or invalid YesPOS block never stops the Function from starting.

**Product sync** (`src/repositories/yesposSync.ts`, every 30 minutes through the gateway's cron,
`POST internal/scheduler/yespos/sync`):

- YesPOS owns the **price and stock** of every product with a `yespos_id` and overwrites them on
  each run. Correct a wrong count or price in the POS: the admin panel refuses to change them
  (`409 managed_by_pos`), and a CSV import ignores them (`managed_by_pos_ignored` counts the rows).
- "Out of stock" on an order line holds: the product stays at 0 (`products.out_of_stock_hold`)
  until YesPOS reports more than it did then, which means a delivery, or until an admin lifts the
  hold on the product page. Units rung up meanwhile lower the held figure, they never release it.
- The admin panel owns everything else: names, category, photo, unit, visibility, safety stock. The
  sync fills them in once, when it creates the product. To hide a product, deactivate or archive it.
  The slugs of the categories the sync files products under cannot be changed
  (`409 category_slug_locked`); their names can.
- A new product appears once it has a price, at least one whole unit in stock and a readable name.
  Alcohol and tobacco by tax code are never created. A name that reads like either is created
  hidden, for an admin to look at and switch on (`looksRestricted` in
  `src/domain/yesposCatalog.ts`). The first category is a guess from the tax code and the name
  (`src/domain/yesposCategories.ts`).
- Stock shown = POS stock rounded down, minus the units of open orders. Staff must ring an order
  up in the POS by the time it is marked delivered, or its units go back on sale.
- Dropped from YesPOS, or left without a price: stock 0, last price kept. An answer with fewer
  than 80% of the linked products, or one whose pagination says there is more, changes nothing and
  is logged as an error. A read that times out (60 s) or meets a network or server error is tried
  once more; if that fails too, nothing changes until the next run. A single record that cannot be read is skipped and its product left alone.
- New products and changed prices are in the audit log with the source `yespos`. Price and stock
  updates do not move `products.updated_at`, so they never make an admin's open form or an
  exported file out of date.

Orders are not sent to YesPOS yet; see the open questions below.

| Variable              | Secret | Default                                 | Notes                                 |
| --------------------- | ------ | --------------------------------------- | ------------------------------------- |
| `YESPOS_API_KEY`      | yes    | —                                       | `API-Key` header                      |
| `YESPOS_API_BASE_URL` | no     | `https://marketplace.yestask.uz/api/v1` | https only                            |
| `YESPOS_BRANCH_ID`    | no     | the account's only branch               | `Branch` header; set it: saves a call |
| `YESPOS_APP_NAME`     | no     | `MuniraMarket`                          | `AppName` header (orders); ask YesPOS |

Put them in `secrets/production-launch.env` (git-ignored); `neon.ts` passes them to the Function
when set. Read-only check (3 requests, prints counts and branch names only):

```bash
set -a; . ../../secrets/production-launch.env; set +a
node scripts/yespos-check.ts
```

Limits per key: products 15/min, products/info 10/min, branch/list 15/min, orders 1/s. The client
never retries; an order that ended in `timeout`/`network` may exist in YesPOS and must be
reconciled before it is sent again. Open with YesPOS: `AppName` value, `payment_id` list, an id
in the order response, idempotency, refunds, whether `delivery_fee` counts in the payment sum.
