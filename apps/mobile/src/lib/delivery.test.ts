import { describe, expect, it } from 'vitest';
import { GUEST, parseDelivery, replaceChosen } from './delivery';

const address = {
  lat: 41.311081,
  lon: 69.240562,
  street: 'Amir Temur',
  house: '15',
  apartment: '',
  entrance: '',
  floor: '',
  landmark: '',
};
const stored = (owner: string) =>
  JSON.stringify({ owner, address, recipientName: 'Ali', recipientPhone: '901234567' });

describe('parseDelivery', () => {
  it('returns the last delivery to its owner only', () => {
    expect(parseDelivery(stored('u1'), 'u1')).toMatchObject({ owner: 'u1', address });
    expect(parseDelivery(stored('u1'), 'u2')).toBeNull();
    expect(parseDelivery(stored('u1'), GUEST)).toBeNull();
  });

  it('hands an address chosen before signing in to the account', () => {
    expect(parseDelivery(stored(GUEST), 'u1')).toMatchObject({ owner: 'u1', address });
  });

  it('survives broken data', () => {
    expect(parseDelivery(null, 'u1')).toBeNull();
    expect(parseDelivery('{', 'u1')).toBeNull();
    expect(parseDelivery('null', 'u1')).toBeNull();
  });
});

describe('replaceChosen', () => {
  const delivery = { owner: 'u1', address, recipientName: 'Ali', recipientPhone: '901234567' };
  const other = { ...address, house: '16' };

  it('follows a changed saved address and forgets a deleted one', () => {
    expect(replaceChosen(delivery, address, other)).toEqual({ ...delivery, address: other });
    expect(replaceChosen(delivery, address, null)).toEqual({ ...delivery, address: null });
  });

  it('leaves another choice alone', () => {
    expect(replaceChosen(delivery, other, null)).toBe(delivery);
    expect(replaceChosen(null, address, null)).toBeNull();
  });
});
