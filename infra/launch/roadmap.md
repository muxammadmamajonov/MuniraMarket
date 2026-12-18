# Canonical roadmap (P0 / P1 / P2)

One list, replacing the scattered P0/P1 notes. Details of each P1 item stay in
`infra/launch/p1-handoff.md`; the compute rules in `infra/launch/low-compute-working-plan.md`.
Nothing here was deployed, and no SQL was run against any database.

## P0: closed

Committed in `cefd503`: native pinch-zoom (WCAG 1.4.4), admin background refresh and new-order
badge, confirmations before out-of-stock and DELIVERED, mandatory `expected_status` on order
status changes (API, Core API, contracts), `robots.txt`, page titles and `noindex` on private
pages, docs cleanup. Afterwards: admin `error.tsx` and `not-found.tsx` (an unreachable Core API or
an unknown URL no longer ends on a bare framework page).

## P1: open (gate in `p1-handoff.md` is not ticked)

| Item                                            | State                                                         | Blocked by                         |
| ----------------------------------------------- | ------------------------------------------------------------- | ---------------------------------- |
| T1, U2, U3, U4, U5                              | Closed                                                        | none                               |
| D1 expand-then-contract                         | Prepared in code and docs                                     | a person accepts ADR 0019          |
| S2 revoke DELETE on orders                      | SQL prepared, not run                                         | database: branch run, then prod    |
| P1 cart-read round-trips                        | Not done (security/session core)                              | approval, test database            |
| O4 staging isolation                            | Config + docs; fail-closed check not done                     | decision (gateway-to-Function)     |
| O5 inventory / PUBLIC grants                    | SQL prepared, not run                                         | database: someone runs and reports |
| O6 WAF, rate limits, alerts                     | Rules documented                                              | Cloudflare dashboard access        |
| O7 backups and restore drill                    | Runbook written                                               | storage, read-only role, job owner |
| Neon `anonymous`/`authenticated` grants cleanup | `infra/neon/sql/04-cleanup-authenticated-grants.sql`, not run | database (see below)               |

## User-only handoffs

Every open P1 row above needs a person (database, Cloudflare dashboard, a decision or an approval);
none can be finished from the repository. Steps and acceptance checks: `p1-handoff.md`.

## P2 backlog (proposed, not started)

The repository never contained a P2 list. This backlog was assembled on 2026-11-25 from items the
docs already mention; priorities are a proposal for the owner to confirm. Nothing below is
implemented except the two rows marked DONE. P2 was authorised before the P1 gate closed, so only the "safe now" rows may start,
and only if they touch none of: database, migrations, grants/RLS, secrets, Cloudflare/Neon
dashboards, deploys, checkout locking, security/session core.

| Candidate                                                          | Source                                           | Class                                                                                                    |
| ------------------------------------------------------------------ | ------------------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| Faster admin/web unit tests                                        | vitest hint in test output; low-compute plan     | DONE (uncommitted): `pool: 'threads'` in both vitest configs (`vmThreads` rejected: no `ReadableStream`) |
| Per-package check script                                           | `low-compute-working-plan.md`                    | DONE (uncommitted): `pnpm check:changed` (`scripts/check-changed.mjs`)                                   |
| Metrics review after launch (7 and 14 days) and backlog re-ranking | `docs/PROJECT_PLAN.md`                           | user-only (needs live data)                                                                              |
| Product photos moved to object storage (R2)                        | `README.md` ("object storage later"), `infra/r2` | blocked: Cloudflare + secrets                                                                            |
| Decide `munira-market.uz` redirect                                 | `launch-checklist.md`                            | user-only decision                                                                                       |
| Cloudflare Access in front of admin                                | `launch-checklist.md` (optional)                 | blocked: Cloudflare dashboard                                                                            |
| Row-level security design to enforcement                           | `infra/neon/rls-review.md`                       | blocked: database/RLS                                                                                    |
| Cart-read round-trip reduction                                     | P1 row above                                     | blocked: security/session core                                                                           |
| Staging environment (own Neon project and Function)                | O4                                               | blocked: decision + infra                                                                                |
| Real-device UAT run                                                | `device-uat-checklist.md`                        | user-only (needs devices)                                                                                |

## Database handoff (paused on purpose)

Database cleanup is stopped. Whoever resumes it, in this order, on a Neon **branch first**:

1. Run the O5 queries (read-only) and review the results.
2. Dry-run `infra/neon/review/s2-revoke-delete-order-history.sql` (STEP 1 ends in `ROLLBACK`).
3. Review `infra/neon/sql/04-cleanup-authenticated-grants.sql` (run as `mm_migrator`; verification block aborts and
   rolls back on leftovers). It does not touch managed Neon roles, membership or RLS.
4. Run the integration suite against the branch with `TEST_DATABASE_URL`, then production.

Despite its place in the numbered `infra/neon/sql/` series, `04-cleanup-authenticated-grants.sql` is
not part of the normal bootstrap (`infra/neon/README.md` never lists it): never run the directory
with a glob.

Out of scope until a person decides: RLS (`infra/neon/rls-review.md`), checkout locking, the
security/session core, any new migration.

## Next best step

A person ticks the P1 gate: accept ADR 0019 (D1), decide O4, then run the database items on a
branch. The two safe-now P2 rows are done; the rest of P2 is blocked or user-only.
