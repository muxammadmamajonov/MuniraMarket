/**
 * YesPOS marketplace API settings (https://github.com/yestask91-byte/marketplace).
 *
 * Read separately from `loadSettings()` on purpose: the integration is optional, so a missing or
 * half-configured YesPOS block must never stop the Core API from starting. `null` means the
 * integration is off. Validation messages never echo a value (the API key is a secret).
 *
 * | Variable              | Required | Meaning                                                   |
 * | --------------------- | -------- | --------------------------------------------------------- |
 * | `YESPOS_API_KEY`      | yes      | `API-Key` header; turns the integration on                |
 * | `YESPOS_API_BASE_URL` | no       | default `https://marketplace.yestask.uz/api/v1`           |
 * | `YESPOS_BRANCH_ID`    | no       | `Branch` header; omitted -> the only branch is used       |
 * | `YESPOS_APP_NAME`     | no       | `AppName` header on orders; default `MuniraMarket`        |
 */

export const DEFAULT_YESPOS_BASE_URL = 'https://marketplace.yestask.uz/api/v1';
export const DEFAULT_YESPOS_APP_NAME = 'MuniraMarket';
const APP_NAME_RE = /^[A-Za-z0-9 ._-]{1,64}$/;

export interface YesposConfig {
  /** Secret: never log, echo or put it in an error. */
  apiKey: string;
  /** No trailing slash, e.g. `https://marketplace.yestask.uz/api/v1`. */
  baseUrl: string;
  /** `null`: resolve it from `/branch/list` (works only while the account has one branch). */
  branchId: number | null;
  appName: string;
}

export class YesposConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'YesposConfigError';
  }
}

function trimmed(env: Record<string, string | undefined>, name: string): string | null {
  const value = env[name]?.trim();
  return value === undefined || value === '' ? null : value;
}

export function readYesposConfig(env: Record<string, string | undefined>): YesposConfig | null {
  const apiKey = trimmed(env, 'YESPOS_API_KEY');
  if (apiKey === null) return null;
  if (/\s/.test(apiKey)) throw new YesposConfigError('YESPOS_API_KEY must not contain spaces');

  const rawBase = trimmed(env, 'YESPOS_API_BASE_URL') ?? DEFAULT_YESPOS_BASE_URL;
  let base: URL;
  try {
    base = new URL(rawBase);
  } catch {
    throw new YesposConfigError('YESPOS_API_BASE_URL is not a valid URL');
  }
  if (base.protocol !== 'https:') {
    throw new YesposConfigError('YESPOS_API_BASE_URL must use https');
  }
  if (base.search !== '' || base.hash !== '' || base.username !== '' || base.password !== '') {
    throw new YesposConfigError('YESPOS_API_BASE_URL must be a plain origin and path');
  }

  const rawBranch = trimmed(env, 'YESPOS_BRANCH_ID');
  let branchId: number | null = null;
  if (rawBranch !== null) {
    branchId = /^\d{1,9}$/.test(rawBranch) ? Number(rawBranch) : 0;
    if (branchId <= 0) throw new YesposConfigError('YESPOS_BRANCH_ID must be a positive integer');
  }

  const appName = trimmed(env, 'YESPOS_APP_NAME') ?? DEFAULT_YESPOS_APP_NAME;
  if (!APP_NAME_RE.test(appName)) {
    throw new YesposConfigError('YESPOS_APP_NAME must be 1-64 letters, digits, spaces, . _ -');
  }

  return {
    apiKey,
    baseUrl: `${base.origin}${base.pathname.replace(/\/+$/, '')}`,
    branchId,
    appName,
  };
}
