/**
 * Birthday entry, as on the website: typed as `DD.MM.YYYY` (the dots are inserted for the customer)
 * and stored by the Core API as an ISO `YYYY-MM-DD`; not before 1900-01-01, not after today.
 */

export const MIN_BIRTH_DATE = '1900-01-01';

/** Today's calendar date in Tashkent (UTC+5 all year) as `YYYY-MM-DD`: the shop's day, not the phone's. */
export function tashkentToday(now: Date = new Date()): string {
  return new Date(now.getTime() + 5 * 3_600_000).toISOString().slice(0, 10);
}

/**
 * Re-formats the field after any edit: digits only, a dot inserted before the 3rd and 5th digit.
 * A dot is never added after the last digit, so deleting backwards never gets stuck on one.
 */
export function maskBirthDateInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 8);
  const parts = [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4, 8)].filter(
    (part) => part !== '',
  );
  return parts.join('.');
}

/** `2001-03-09` -> `09.03.2001`; anything else -> empty. */
export function isoToDisplay(iso: string | null | undefined): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? '');
  return match === null ? '' : `${match[3]}.${match[2]}.${match[1]}`;
}

export type BirthDateError = 'incomplete' | 'invalid' | 'future' | 'tooOld';

export type BirthDateParse =
  { ok: true; iso: string | null } | { ok: false; error: BirthDateError };

/**
 * Reads the typed `DD.MM.YYYY`. Empty means "no birthday" (`iso: null`). A real calendar date is
 * required (no 31.02), within {@link MIN_BIRTH_DATE} .. today.
 */
export function parseBirthDate(display: string, today: string = tashkentToday()): BirthDateParse {
  const trimmed = display.trim();
  if (trimmed === '') return { ok: true, iso: null };
  const match = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(trimmed);
  if (match === null) return { ok: false, error: 'incomplete' };
  const [, dd, mm, yyyy] = match as unknown as [string, string, string, string];
  const day = Number(dd);
  const month = Number(mm);
  const year = Number(yyyy);
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    return { ok: false, error: 'invalid' };
  }
  const iso = `${yyyy}-${mm}-${dd}`;
  // ISO dates compare correctly as strings.
  if (iso < MIN_BIRTH_DATE) return { ok: false, error: 'tooOld' };
  if (iso > today) return { ok: false, error: 'future' };
  return { ok: true, iso };
}
