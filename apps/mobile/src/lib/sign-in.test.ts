import { describe, expect, it } from 'vitest';
import {
  SIGN_IN_LINK,
  SIGN_IN_MAX_AGE_MS,
  isSignInLink,
  parsePendingSignIn,
  parseSignInReturn,
  stateOf,
} from './sign-in';

const STATE = 'a'.repeat(43);
const NOW = 1_800_000_000_000;
const pending = { state: STATE, createdAt: NOW - 1000 };
const link = (query: string) => `${SIGN_IN_LINK}?${query}`;

describe('stateOf', () => {
  it('reads the state of the authorization address', () => {
    expect(stateOf(`https://oauth.telegram.org/auth?client_id=1&state=${STATE}`)).toBe(STATE);
  });

  it('refuses another scheme and a malformed state', () => {
    expect(stateOf(`javascript:alert(1)?state=${STATE}`)).toBeNull();
    expect(stateOf('https://oauth.telegram.org/auth?state=short')).toBeNull();
  });
});

describe('parseSignInReturn', () => {
  it('returns the code for the login this app started', () => {
    expect(parseSignInReturn(link(`state=${STATE}&code=abc`), pending, NOW)).toEqual({
      state: STATE,
      code: 'abc',
    });
  });

  it('is cancelled when the login came back without a code', () => {
    expect(parseSignInReturn(link(`state=${STATE}&error=access_denied`), pending, NOW)).toBe(
      'cancelled',
    );
  });

  it.each([
    ['nobody is signing in', `state=${STATE}&code=abc`, null, NOW],
    ['the state is another login', `state=${'b'.repeat(43)}&code=abc`, pending, NOW],
    ['the login is too old', `state=${STATE}&code=abc`, pending, NOW + SIGN_IN_MAX_AGE_MS],
    ['the login is from the future', `state=${STATE}&code=abc`, pending, NOW - 5000],
  ])('ignores the link when %s', (_why, query, waiting, now) => {
    expect(parseSignInReturn(link(query), waiting, now)).toBeNull();
  });
});

describe('isSignInLink', () => {
  it('matches only the exact link', () => {
    expect(isSignInLink(link('state=x'))).toBe(true);
    expect(isSignInLink('muniramarket://auth/telegramx?state=x')).toBe(false);
    expect(isSignInLink('muniramarket://product/olma')).toBe(false);
  });
});

describe('parsePendingSignIn', () => {
  it('reads back what was stored and nothing else', () => {
    expect(parsePendingSignIn(JSON.stringify(pending))).toEqual(pending);
    for (const raw of [null, '{', 'null', '{"state":"x","createdAt":1}', `{"state":"${STATE}"}`]) {
      expect(parsePendingSignIn(raw)).toBeNull();
    }
  });
});
