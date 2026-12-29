import type { UserPublic } from '@muniramarket/contracts';
import { describe, expect, it } from 'vitest';
import { NAME_MAX, fullName, profileChanges, profileDraft } from './profile';

const user = {
  id: 'u1',
  first_name: 'Ali',
  last_name: 'Valiyev',
  birth_date: '2001-03-09',
} as unknown as UserPublic;
const draft = profileDraft(user);

describe('profile form', () => {
  it('sends nothing for an untouched form', () => {
    expect(profileChanges(user, draft)).toEqual({ changes: {}, errors: {} });
  });

  it('sends only what changed, and null for what was cleared', () => {
    expect(profileChanges(user, { ...draft, lastName: ' ', birth: '' }).changes).toEqual({
      last_name: null,
      birth_date: null,
    });
    expect(profileChanges(user, { ...draft, firstName: ' Vali ' }).changes).toEqual({
      first_name: 'Vali',
    });
  });

  it('names what is wrong', () => {
    const long = 'a'.repeat(NAME_MAX + 1);
    expect(
      profileChanges(user, { firstName: ' ', lastName: long, birth: '31.02.2001' }).errors,
    ).toEqual({ firstName: 'required', lastName: 'tooLong', birth: 'invalid' });
  });

  it('joins the name', () => {
    expect(fullName({ first_name: 'Ali', last_name: null })).toBe('Ali');
  });
});
