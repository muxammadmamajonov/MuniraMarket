import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { API_PREFIX, isAllowed, type Entrance } from '../src/routing';

/**
 * The gateway keeps its own list of paths. A route added to the Core API Function but not here
 * works locally and in the Function's tests, and answers 404 only once deployed. So every route the
 * Function declares is read from its source and must have the entrances listed below.
 */

const ROUTES_DIR = join(fileURLToPath(import.meta.url), '../../../core-api-function/src/routes');
const ENTRANCES: readonly Entrance[] = ['public', 'storefront', 'admin', 'scheduler'];

/** Routes that no entrance may reach: kept in the API, never called through the gateway. */
const UNREACHABLE = [
  // The Function drains the outbox itself (`internal/scheduler/notifications/drain`).
  'POST /internal/telegram/notifications/claim',
  'POST /internal/telegram/notifications/{message_id}/result',
  'GET /internal/telegram/me',
];

const TELEGRAM = [
  'POST /internal/telegram/session',
  'PUT /internal/telegram/language',
  'POST /internal/telegram/phone',
  'POST /internal/telegram/staff-chat/connect',
];

const SCHEDULER = [
  'POST /internal/scheduler/notifications/drain',
  'POST /internal/scheduler/yespos/sync',
  'POST /internal/maintenance/cleanup',
];

const ADMIN_SIGN_IN = [
  'GET /auth/config',
  'GET /auth/session',
  'POST /auth/logout',
  'POST /auth/telegram/oidc/start',
  'GET /auth/telegram/oidc/callback',
];

function declaredRoutes(): string[] {
  const routes: string[] = [];
  for (const file of readdirSync(ROUTES_DIR).filter((name) => name.endsWith('.ts'))) {
    // Doc comments mention `router.get(...)` too; only calls with a literal path count.
    const source = readFileSync(join(ROUTES_DIR, file), 'utf8');
    const declared = [...source.matchAll(/^\s*router\.(\w+)\(\s*(['"`])(\/[^'"`]*)\2/gm)];
    const calls = [...source.matchAll(/^\s*router\.\w+\(/gm)];
    // A route written some other way would be missed silently.
    expect(declared.length, `${file}: a route path is not a plain string`).toBe(calls.length);
    routes.push(...declared.map((match) => `${match[1]?.toUpperCase() ?? ''} ${match[3] ?? ''}`));
  }
  return routes;
}

function expectedEntrances(route: string): Entrance[] {
  const path = route.slice(route.indexOf(' ') + 1);
  if (UNREACHABLE.includes(route)) return [];
  if (TELEGRAM.includes(route)) return ['public'];
  if (SCHEDULER.includes(route)) return ['scheduler'];
  if (path === '/health' || path === '/health/ready') return ['public', 'storefront', 'admin'];
  if (path.startsWith('/admin/')) return ['admin'];
  if (ADMIN_SIGN_IN.includes(route)) return ['storefront', 'admin'];
  if (path.startsWith('/internal/')) {
    throw new Error(`${route}: new internal route; decide which entrance it needs`);
  }
  return ['storefront'];
}

const routes = declaredRoutes();

describe('every Core API route has the entrances it needs, and no other', () => {
  it('finds the routes', () => {
    expect(routes.length).toBeGreaterThan(40);
    for (const listed of [...UNREACHABLE, ...TELEGRAM, ...SCHEDULER, ...ADMIN_SIGN_IN]) {
      expect(routes, `${listed} is listed here but no longer exists`).toContain(listed);
    }
  });

  it.each(routes)('%s', (route) => {
    const [method = '', path = ''] = route.split(' ');
    const url = `${API_PREFIX}${path.replace(/\{\w+\}/g, '3b2e6d4f-0000-4000-8000-000000000001')}`;
    const open = ENTRANCES.filter((entrance) => isAllowed(entrance, method, url));
    expect(open).toEqual(expectedEntrances(route));
  });
});
