# P1 Closure Readiness Report

**Date:** 2026-11-24  
**Status:** 6 of 7 items prepared and documented; 1 security review completed; gate blocked on approvals and manual execution

## Completed Work

### ✓ Cart-Read Security Review

**Completed:** 2026-11-24 16:50  
**Scope:** Backend routes (FastAPI + Core API), domain logic, persistence layer, React frontend  
**Findings:** No exploitable vulnerabilities. All security controls properly implemented.

**Key verifications:**

- Access control: User isolation via session, CSRF on writes, rate limiting (IP + per-user)
- SQL injection: All queries parameterized; recursive CTEs for visibility rules
- Race conditions: Serialization via `FOR UPDATE`; stock re-validated on each write
- Pricing: Always server-computed; client cannot tamper
- Error handling: Safe error codes; no stack traces; appropriate HTTP statuses
- Database constraints: Enforce integrity (FK, unique, check constraints)

**Conclusion:** Cart feature is secure and ready for production.

---

## P1 Gate Status

| Item              | Status        | Work Needed                                                     | Owner              |
| ----------------- | ------------- | --------------------------------------------------------------- | ------------------ |
| **D1**            | Prepared      | ADR-0019 acceptance; add deploy order to release checklist      | Product/Tech Lead  |
| **S2**            | Prepared SQL  | Run on branch → verify → production → update migration files    | Ops                |
| **P1**            | Blocked       | Approve session/rateLimit transaction sharing design            | Security/Tech Lead |
| **O4**            | Prepared      | Function fail-closed check decision (or "no staging" recorded)  | Security/Tech Lead |
| **O5**            | Prepared SQL  | Run inventory queries on branch; review results                 | DBA/Ops            |
| **O6**            | Prepared docs | Create Cloudflare WAF/rate-limit rules; test; alert setup       | Ops                |
| **O7**            | Prepared docs | Setup backup storage, role, job; run drill; record restore time | Ops                |
| **Cart Security** | ✓ CLEARED     | —                                                               | —                  |

---

## D1: Expand-Then-Contract Migration Policy

**What:** ADR 0019 defines the two-phase approach for destructive schema changes.

**Prepared:**

- ✓ Architecture decision documented (`architecture/0019-expand-then-contract-migrations.md`)
- ✓ Readiness probes implemented (`services/core-api-function/src/readiness.ts`)
- ✓ Migration policy test active (`services/core-api-function/test/unit/migration-policy.test.ts`)
- ✓ Probes check: security-state tables (ADR 0013) + objects from 0007-0009

**Needs:**

1. **Policy acceptance:** Read ADR 0019; confirm or modify the two-release, contract-marker, readiness-probe approach
2. **Release checklist:** Explicitly add deploy order to `launch-checklist.md` section 3:
   - Migrate database (`alembic upgrade head`)
   - Run `10-runtime-grants.sql` and `20-verify-runtime-role.sql`
   - Deploy Function (new commit/digest)
   - Verify `/health/ready` is `200`

**Acceptance criteria:** ADR accepted; deploy order added to checklist; on a Neon branch with migration 0008 only, new Function `/health/ready` is `503` (then `200` after 0009).

**Risk:** None if probes are correct; they verify Function ahead of schema, not schema ahead of Function. Revisions 0007 and 0009 already applied; grandfathered.

---

## S2: Revoke DELETE on Order History

**What:** Remove `mm_app` permission to delete `orders`, `order_items`, `order_status_history`.

**Prepared:**

- ✓ SQL file with 4 steps: `infra/neon/review/s2-revoke-delete-order-history.sql`
- ✓ Evidence checked: no deletes in Core API code; cascades run as table owner
- ✓ Idempotent and reversible

**Needs:**

1. Create Neon branch; run STEP 0 (see current state)
2. Run STEP 1 DRY RUN (ends in ROLLBACK; verify output)
3. Run integration suite on the branch (`TEST_DATABASE_URL`)
4. Run STEP 2 (commits) on the branch
5. Run STEP 3 (verify)
6. Run against production
7. Update `10-runtime-grants.sql` and `20-verify-runtime-role.sql` with the REVOKE lines (to prevent re-grant on future migrations)

**Acceptance criteria:** STEP 3 shows `delete_allowed = false` for all three tables, `true` for select/insert/update; checkout, cancel, admin order flows pass.

**Risk:** Low; DELETE failures are obvious (permission denied). Rollback is one `GRANT` line.

---

## P1: Cart-Read Optimization (Query Transaction Sharing)

**What:** Reduce database round-trips by sharing a single transaction for session + rate-limit checks (currently two separate `storeTx()` calls).

**Current:** ~17 round-trips per authenticated cart read

**Optimization:** Batch session and rate-limit lookups into one transaction; probes remain unchanged.

**Prepared:**

- ✓ Code analyzed; transaction model understood
- ✓ Security impact identified: touches `security/session.ts`, `security/rateLimit.ts`, `db.ts`

**Needs:**

1. **Security approval:** Review and approve the transaction-sharing design
2. **Implementation:** Modify session/rate-limit dependencies to share `storeTx()`
3. **Testing:** Measure round-trip reduction; confirm session, CSRF, rate-limit behavior unchanged
4. **Measurement:** Report final round-trip count and performance impact

**Acceptance criteria:** Round-trip count reported; existing security tests unchanged; performance benefit confirmed.

**Risk:** Weakening session or rate-limit guarantee if approval skipped.

---

## O4: Staging Environment Isolation

**What:** Prevent staging from reaching production data.

**Current state:**

- ✓ Deploy env validator checks `MM_CORE_API_FUNCTION_HOST` ≠ `MM_PRODUCTION_FUNCTION_HOST`
- ✗ Function cannot refuse requests from a different environment (gateway sends `APP_ENV`, Function doesn't check)

**Prepared:**

- ✓ Deployment checklist in `infra/README.md` lists acceptance checks
- ✓ Validator test in place
- ✓ Design doc ready (`infra/launch/o4-staging-environment-isolation-decision.md`)

**Needs:** One decision:

- **Option A:** Implement fail-closed check: gateway sends `APP_ENV`, Function validates it matches its own environment (edit gateway-to-Function auth)
- **Option B:** Accept validator-only approach; record "do not create staging against production Neon project" in runbook

**Recommendation:** Option A is fail-closed; Option B is simpler and sufficient if the validator is enforced.

**Acceptance criteria:** Decision recorded; either Function check built, or "no staging without own Neon project" documented.

---

## O5: Database Inventory and Privilege Audit

**What:** Verify no unintended PUBLIC/anon/authenticated grants, unexpected functions, publications, or policies exist.

**Prepared:**

- ✓ 15 SELECT queries in `infra/neon/review/o5-inventory-and-public-privileges.sql`
- ✓ Read-only; no data returned; only names and privilege letters

**Needs:**

1. Create Neon branch
2. Run each numbered query one at a time in Neon SQL Editor
3. Document results and any findings:
   - Schemas: expect `public`, `neon_auth` (Data API), maybe others
   - Tables: expect `mm_migrator` as owner; RLS disabled
   - Roles: expect `mm_migrator`, `mm_app`, plus Data API roles
   - PUBLIC privileges: expect **NONE**
   - `mm_app` privileges: expect SELECT+INSERT on `audit_log`, DML on app tables
   - Functions: list any with EXECUTE granted to PUBLIC
   - Publications: list any (Realtime)
   - Policies: expect none today (RLS not in use)

**Acceptance criteria:** Results reviewed; any unexpected findings resolved or documented as approved.

**Risk:** None (read-only); only names returned.

---

## O6: Cloudflare WAF and Rate Limiting

**What:** Deploy rate-limit rules, managed WAF, alerts.

**Prepared:**

- ✓ Rule parameters documented (`infra/launch/o6-cloudflare-rules.md`)
- ✓ Readiness cache already in code (10 s)

**Needs:**

1. Create Cloudflare rules (start in log mode)
2. Set up alerts on 5xx rate and `service_unavailable`
3. Test on staging (or controlled test traffic on production)
4. Enable enforcement
5. Verify checklist in `o6-cloudflare-rules.md`

**Rules to create:**

- `/api/v1/auth/*` rate limit on storefront + admin hostnames (second layer above API's own limits)
- `/api/v1/health*` and `/api/v1/internal/*` rate limit on API hostname (health readiness probes the DB)
- Managed WAF rules (OWASP top 10, etc.)

**Acceptance criteria:** Checklist at end of `o6-cloudflare-rules.md` signed off.

**Risk:** Rate limits by IP; carrier NAT can block real customers. Monitor early.

---

## O7: Backup and Restore Infrastructure

**What:** Setup backups, verify restore process, record time-to-restore.

**Prepared:**

- ✓ Runbook: `infra/neon/backup-restore-runbook.md`
- ✓ Design: read-only `mm_backup` role, encrypted storage, automated job

**Needs:**

1. Choose storage (S3, GCS, etc.)
2. Create `mm_backup` role (reviewed on branch first)
3. Set up backup job (name, schedule, secrets in deploy env)
4. Run restore drill (documented in runbook section 4)
5. Record restore time
6. Document on-call runbook for incidents

**Acceptance criteria:** Runbook section 4 completed; restore time recorded; backup job logs showing successful runs.

**Risk:** Backup holds customer phones and addresses; key custody and retention are controls.

---

## Recommended Sequence

1. **Immediate (team decisions):**
   - D1: Accept ADR-0019; add deploy order to checklist
   - O4: Choose staging isolation approach

2. **Week 1 (manual execution, can run in parallel):**
   - S2: Neon branch → dry run → production → migrate file updates
   - O5: Run inventory queries; review results
   - O6: Create Cloudflare rules; test; enable
   - O7: Setup backups; run drill; record restore time

3. **Week 2 (after S2 verified):**
   - P1: Implement cart-read optimization (if approved); measure; verify tests pass

4. **Pre-launch:**
   - Device UAT with all infrastructure live
   - Full smoke tests
   - Rollback plan verified

---

## Sign-Off

| Item                         | Status    | Owner | Date       |
| ---------------------------- | --------- | ----- | ---------- |
| Cart security review         | ✓ Cleared | —     | 2026-11-24 |
| ADR-0019 acceptance          | —         | —     | —          |
| S2 production run            | —         | —     | —          |
| P1 approval & implementation | —         | —     | —          |
| O4 decision                  | —         | —     | —          |
| O5 inventory audit           | —         | —     | —          |
| O6 Cloudflare rules live     | —         | —     | —          |
| O7 backup verified           | —         | —     | —          |
