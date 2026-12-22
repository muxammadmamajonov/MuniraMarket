# Architecture notes

Short, public decision records. Product plans, business data and operational details are kept
outside this repository.

| #                                                  | Decision                                          | Status             |
| -------------------------------------------------- | ------------------------------------------------- | ------------------ |
| [0001](0001-monorepo-and-stack.md)                 | Monorepo layout and stack                         | accepted           |
| [0002](0002-telegram-serverless-boundary.md)       | Telegram Serverless vs. Core API boundary         | accepted           |
| [0003](0003-service-auth-contract.md)              | Service-to-service request signing                | accepted           |
| [0004](0004-telegram-identity-verification.md)     | Telegram identity verification in Core API        | accepted           |
| [0005](0005-order-notifications-delivery.md)       | Order status notification delivery                | superseded by 0008 |
| [0006](0006-money-locale-conventions.md)           | Money, locale and time conventions                | accepted           |
| [0007](0007-browser-sessions-csrf.md)              | Browser sessions, CSRF and rate limiting          | amended by 0013/14 |
| [0008](0008-order-notification-outbox.md)          | Order notifications via an outbox                 | trigger in 0015    |
| [0009](0009-checkout-orders.md)                    | Checkout, idempotent orders, stock                | amended by 0017    |
| [0010](0010-admin-content-ops.md)                  | Back-office roles, audit, CSV                     | amended by 0017    |
| [0011](0011-cloudflare-neon-deployment.md)         | Cloudflare Workers/Containers, Neon, R2           | amended by 0013    |
| [0012](0012-warehouse-integration-boundary.md)     | Warehouse integration boundary (no vendor yet)    | accepted           |
| [0013](0013-security-state-in-postgres.md)         | Sessions, rate limits, nonces in PostgreSQL       | accepted           |
| [0014](0014-telegram-oidc-browser-sign-in.md)      | One bot, Telegram OIDC browser sign-in            | accepted           |
| [0015](0015-staff-group-and-notification-drain.md) | Staff group alerts, cron drain trigger            | updated 0016/17/18 |
| [0016](0016-core-api-on-neon-functions.md)         | Core API on Neon Functions, no Containers         | accepted           |
| [0017](0017-yandex-go-courier-delivery.md)         | On-demand Yandex Go courier delivery              | accepted           |
| [0018](0018-stock-shortage-and-safety-stock.md)    | Stock shortages: safety stock, picking fixes      | accepted           |
| [0019](0019-expand-then-contract-migrations.md)    | Expand-then-contract migrations, readiness probes | accepted           |
| [0020](0020-goods-sold-by-weight.md)               | Goods sold by weight: grams, price per kg         | accepted           |
