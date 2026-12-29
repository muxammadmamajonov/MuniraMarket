import { describe, expect, it } from 'vitest';
import { displayPhone, maskUzPhoneInput, toE164 } from './phone';

describe('phone', () => {
  it('groups digits as they are typed and accepts a pasted full number', () => {
    expect(maskUzPhoneInput('9012')).toBe('90 12');
    expect(maskUzPhoneInput('+998 90 123-45-67')).toBe('90 123 45 67');
    expect(maskUzPhoneInput('901234567890')).toBe('90 123 45 67');
  });

  it('gives the API form only for a complete number', () => {
    expect(toE164('90 123 45 67')).toBe('+998901234567');
    expect(toE164('90 123 45')).toBeNull();
  });

  it('shows stored numbers grouped and foreign ones untouched', () => {
    expect(displayPhone('+998901234567')).toBe('+998 90 123 45 67');
    expect(displayPhone('+77011234567')).toBe('+77011234567');
  });
});
