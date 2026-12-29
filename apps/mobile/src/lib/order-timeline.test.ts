import { describe, expect, it } from 'vitest';
import { formatDateTime, timelineSteps } from './order-timeline';

const at = '2026-12-29T10:00:00Z';

describe('timelineSteps', () => {
  it('shows the whole way of a live order', () => {
    const steps = timelineSteps({
      status: 'CONFIRMED',
      created_at: at,
      history: [
        { status: 'NEW', at },
        { status: 'CONFIRMED', at },
      ],
    });
    expect(steps.map((step) => step.state)).toEqual([
      'done',
      'current',
      'upcoming',
      'upcoming',
      'upcoming',
      'upcoming',
    ]);
    expect(steps[2]?.at).toBeNull();
  });

  it('shows only what happened to a cancelled one', () => {
    const steps = timelineSteps({
      status: 'CANCELLED',
      created_at: at,
      history: [
        { status: 'NEW', at },
        { status: 'CANCELLED', at },
      ],
    });
    expect(steps.map(({ status, state }) => [status, state])).toEqual([
      ['NEW', 'done'],
      ['CANCELLED', 'cancelled'],
    ]);
  });
});

describe('formatDateTime', () => {
  it('is Tashkent time, whatever the phone is set to', () => {
    expect(formatDateTime('2026-10-31T21:30:00Z')).toBe('01.11.2026 02:30');
    expect(formatDateTime('nonsense')).toBe('');
  });
});
