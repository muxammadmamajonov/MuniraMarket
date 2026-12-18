-- Fails (non-zero exit with ON_ERROR_STOP) unless the runtime role has exactly the intended
-- privileges. Run after 10-runtime-grants.sql, in CI and after every production migration.
--
--   psql "$MIGRATOR_URL" -v ON_ERROR_STOP=1 -f infra/neon/sql/20-verify-runtime-role.sql

\set ON_ERROR_STOP on

DO $$
DECLARE
  problems text[] := '{}';
  t record;
BEGIN
  -- audit_log: SELECT and INSERT only.
  IF NOT has_table_privilege('mm_app', 'public.audit_log', 'INSERT') THEN
    problems := problems || 'mm_app cannot INSERT into audit_log';
  END IF;
  IF NOT has_table_privilege('mm_app', 'public.audit_log', 'SELECT') THEN
    problems := problems || 'mm_app cannot SELECT from audit_log';
  END IF;
  IF has_table_privilege('mm_app', 'public.audit_log', 'UPDATE')
     OR has_table_privilege('mm_app', 'public.audit_log', 'DELETE')
     OR has_table_privilege('mm_app', 'public.audit_log', 'TRUNCATE') THEN
    problems := problems || 'mm_app may UPDATE, DELETE or TRUNCATE audit_log';
  END IF;

  -- No table is owned by, or truncatable by, the runtime role.
  FOR t IN
    SELECT c.oid::regclass AS rel, pg_get_userbyid(c.relowner) AS owner
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')
  LOOP
    IF t.owner = 'mm_app' THEN
      problems := problems || format('%s is owned by mm_app', t.rel);
    END IF;
    IF has_table_privilege('mm_app', t.rel, 'TRUNCATE')
       OR has_table_privilege('mm_app', t.rel, 'TRIGGER')
       OR has_table_privilege('mm_app', t.rel, 'REFERENCES') THEN
      problems := problems || format('mm_app may TRUNCATE, add triggers to or reference %s', t.rel);
    END IF;
  END LOOP;

  -- No column-level grant re-opens UPDATE on the audit log.
  IF EXISTS (
    SELECT FROM information_schema.column_privileges
    WHERE grantee = 'mm_app' AND table_name = 'audit_log' AND privilege_type IN ('UPDATE')
  ) THEN
    problems := problems || 'mm_app has a column-level UPDATE grant on audit_log';
  END IF;

  -- Order history: never deleted; the history tables are append-only (10-runtime-grants.sql).
  IF has_table_privilege('mm_app', 'public.orders', 'DELETE')
     OR has_table_privilege('mm_app', 'public.order_items', 'DELETE')
     OR has_table_privilege('mm_app', 'public.order_status_history', 'DELETE')
     OR has_table_privilege('mm_app', 'public.order_item_adjustments', 'DELETE') THEN
    problems := problems || 'mm_app may DELETE order history';
  END IF;
  IF has_table_privilege('mm_app', 'public.order_status_history', 'UPDATE')
     OR has_table_privilege('mm_app', 'public.order_item_adjustments', 'UPDATE') THEN
    problems := problems || 'mm_app may UPDATE an append-only history table';
  END IF;

  -- The Neon Data API roles hold nothing on application tables (04-cleanup-authenticated-grants).
  IF EXISTS (
    SELECT FROM information_schema.role_table_grants
    WHERE table_schema = 'public' AND grantee IN ('anonymous', 'authenticated')
  ) THEN
    problems := problems || 'anonymous/authenticated hold grants on public tables';
  END IF;

  -- Default privileges for future tables stay at SELECT, INSERT.
  IF EXISTS (
    SELECT FROM pg_default_acl d
    CROSS JOIN LATERAL aclexplode(d.defaclacl) a
    WHERE d.defaclobjtype = 'r'
      AND a.grantee = 'mm_app'::regrole
      AND a.privilege_type NOT IN ('SELECT', 'INSERT')
  ) THEN
    problems := problems || 'default privileges give mm_app more than SELECT, INSERT on new tables';
  END IF;

  -- No DDL: the runtime role cannot create objects in the schema.
  IF has_schema_privilege('mm_app', 'public', 'CREATE') THEN
    problems := problems || 'mm_app may CREATE in schema public';
  END IF;

  -- Role attributes.
  IF EXISTS (
    SELECT FROM pg_roles
    WHERE rolname = 'mm_app'
      AND (rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls)
  ) THEN
    problems := problems || 'mm_app has elevated role attributes';
  END IF;
  IF pg_has_role('mm_app', 'mm_migrator', 'MEMBER') THEN
    problems := problems || 'mm_app is a member of mm_migrator';
  END IF;

  IF array_length(problems, 1) > 0 THEN
    RAISE EXCEPTION 'runtime role check failed: %', array_to_string(problems, '; ');
  END IF;
  RAISE NOTICE 'runtime role check passed';
END
$$;
