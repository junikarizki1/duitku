import { describe, expect, it } from 'vitest';
import { calculateBudgetProgress } from '@/lib/data/budgets';
import { calcDeltaPercent } from '@/lib/data/reports';

describe('budget progress calculation', () => {
  it('marks normal when usage is below 80%', () => {
    const res = calculateBudgetProgress({ spentAmount: 150_000, limitAmount: 300_000 });
    expect(res.percent).toBe(50);
    expect(res.status).toBe('normal');
    expect(res.remainingAmount).toBe(150_000);
    expect(res.overageAmount).toBe(0);
  });

  it('marks warning between 80% and 100% inclusive', () => {
    const at80 = calculateBudgetProgress({ spentAmount: 240_000, limitAmount: 300_000 });
    expect(at80.percent).toBe(80);
    expect(at80.status).toBe('warning');

    const at100 = calculateBudgetProgress({ spentAmount: 300_000, limitAmount: 300_000 });
    expect(at100.percent).toBe(100);
    expect(at100.status).toBe('warning');
  });

  it('marks exceeded when spent exceeds limit and calculates overage', () => {
    const res = calculateBudgetProgress({ spentAmount: 450_000, limitAmount: 300_000 });
    expect(res.percent).toBe(150);
    expect(res.status).toBe('exceeded');
    expect(res.remainingAmount).toBe(0);
    expect(res.overageAmount).toBe(150_000);
  });
});

describe('calcDeltaPercent', () => {
  it('computes month-over-month percentage change safely', () => {
    expect(calcDeltaPercent(120, 100)).toBe(20);
    expect(calcDeltaPercent(75, 100)).toBe(-25);
    expect(calcDeltaPercent(500, 0)).toBeNull();
  });
});
