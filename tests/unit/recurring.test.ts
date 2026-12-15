import { describe, expect, it } from 'vitest';
import { computeInitialNextRunOn } from '@/lib/date';
import { planRecurringOccurrences } from '@/lib/recurring';

describe('recurring transactions planner', () => {
  it('clamps day 31 to end of shorter months and restores 31 on 31-day months', () => {
    const start = computeInitialNextRunOn({
      startOn: '2026-01-31',
      frequency: 'monthly',
      dayOfMonth: 31,
      weekday: null,
    });
    expect(start).toBe('2026-01-31');

    // Missed periods from Jan 31 through Apr 15 in non-leap year 2026
    const plan = planRecurringOccurrences(
      {
        frequency: 'monthly',
        dayOfMonth: 31,
        weekday: null,
        nextRunOn: start,
      },
      '2026-04-15'
    );

    expect(plan.dueDates).toEqual([
      '2026-01-31',
      '2026-02-28',
      '2026-03-31',
    ]);
    expect(plan.nextRunOn).toBe('2026-04-30');
  });

  it('handles leap year February 29 correctly for day 30/31', () => {
    const plan = planRecurringOccurrences(
      {
        frequency: 'monthly',
        dayOfMonth: 30,
        weekday: null,
        nextRunOn: '2024-01-30',
      },
      '2024-03-01'
    );

    expect(plan.dueDates).toEqual(['2024-01-30', '2024-02-29']);
    expect(plan.nextRunOn).toBe('2024-03-30');
  });

  it('is idempotent when re-run on the same day after advancing nextRunOn', () => {
    const first = planRecurringOccurrences(
      {
        frequency: 'weekly',
        dayOfMonth: null,
        weekday: 1, // Monday
        nextRunOn: '2026-12-07',
      },
      '2026-12-15'
    );

    expect(first.dueDates).toEqual(['2026-12-07', '2026-12-14']);
    expect(first.nextRunOn).toBe('2026-12-21');

    // Second run with advanced nextRunOn produces no new due dates
    const second = planRecurringOccurrences(
      {
        frequency: 'weekly',
        dayOfMonth: null,
        weekday: 1,
        nextRunOn: first.nextRunOn,
      },
      '2026-12-15'
    );
    expect(second.dueDates).toEqual([]);
    expect(second.nextRunOn).toBe('2026-12-21');
  });
});
