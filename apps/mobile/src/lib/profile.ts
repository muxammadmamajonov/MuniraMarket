import type { UpdateProfileRequest, UserPublic } from '@muniramarket/contracts';
import { isoToDisplay, parseBirthDate, type BirthDateError } from './birth-date';

/** Characters in a first or last name, mirroring the Core API. */
export const NAME_MAX = 64;

export interface ProfileDraft {
  firstName: string;
  lastName: string;
  /** As typed: `DD.MM.YYYY`. */
  birth: string;
}

export interface ProfileErrors {
  firstName?: 'required' | 'tooLong';
  lastName?: 'tooLong';
  birth?: BirthDateError;
}

export function profileDraft(user: UserPublic): ProfileDraft {
  return {
    firstName: user.first_name,
    lastName: user.last_name ?? '',
    birth: isoToDisplay(user.birth_date),
  };
}

/** What differs from the account, and what is wrong with it: the website's rules. */
export function profileChanges(
  user: UserPublic,
  draft: ProfileDraft,
): { changes: UpdateProfileRequest; errors: ProfileErrors } {
  const errors: ProfileErrors = {};
  const changes: UpdateProfileRequest = {};
  const first = draft.firstName.trim();
  const last = draft.lastName.trim() === '' ? null : draft.lastName.trim();
  if (first === '') errors.firstName = 'required';
  else if (Array.from(first).length > NAME_MAX) errors.firstName = 'tooLong';
  if (last !== null && Array.from(last).length > NAME_MAX) errors.lastName = 'tooLong';
  const birth = parseBirthDate(draft.birth);
  if (!birth.ok) errors.birth = birth.error;

  if (first !== user.first_name) changes.first_name = first;
  if (last !== (user.last_name ?? null)) changes.last_name = last;
  if (birth.ok && birth.iso !== (user.birth_date ?? null)) changes.birth_date = birth.iso;
  return { changes, errors };
}

export function fullName(user: Pick<UserPublic, 'first_name' | 'last_name'>): string {
  return `${user.first_name} ${user.last_name ?? ''}`.trim();
}
