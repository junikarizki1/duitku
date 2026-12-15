import { describe, expect, it } from 'vitest';
import {
  getJakartaCurrentMonth,
  getJakartaMonthBounds,
  getJakartaToday,
  shiftMonth,
} from '@/lib/date';

describe('date utilities (Asia/Jakarta)', () => {
  it('computes Jakarta today across UTC midnight boundary', () => {
    // 2026-12-31T18:00:00Z is 2027-01-01 01:00 WIB (Asia/Jakarta)
    const utcEvening = new Date('2026-12-31T18:00:00Z');
    expect(getJakartaToday(utcEvening)).toBe('2027-01-01');
    expect(getJakartaCurrentMonth(utcEvening)).toBe('2027-01');
  });

  it('computes month bounds accurately including leap years', () => {
    expect(getJakartaMonthBounds('2026-12')).toEqual({
      startDate: '2026-12-01',
      endDateExclusive: '2027-01-01',
      endDateInclusive: '2026-12-31',
    });
    expect(getJakartaMonthBounds('2024-02')).toEqual({
      startDate: '2024-02-01',
      endDateExclusive: '2024-03-01',
      endDateInclusive: '2024-02-29',
    });
    expect(getJakartaMonthBounds('2026-02')).toEqual({
      startDate: '2026-02-01',
      endDateExclusive: '2026-03-01',
      endDateInclusive: '2026-02-28',
    });
  });

  it('shifts months across year boundaries', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
  });
});
