import { describe, expect, it } from 'vitest';
import { buildCsv } from '@/lib/csv';
import { transactionSchema } from '@/lib/validators';

const ACC_1 = '11111111-1111-4111-8111-111111111111';
const ACC_2 = '22222222-2222-4222-8222-222222222222';
const CAT_1 = '33333333-3333-4333-8333-333333333333';

describe('transactionSchema validation', () => {
  it('accepts valid expense transaction', () => {
    const res = transactionSchema.safeParse({
      accountId: ACC_1,
      type: 'expense',
      amount: 45000,
      categoryId: CAT_1,
      note: 'Makan siang',
      occurredOn: '2026-12-02',
    });
    expect(res.success).toBe(true);
  });

  it('rejects transfer to same account or with categoryId', () => {
    const sameAcc = transactionSchema.safeParse({
      accountId: ACC_1,
      type: 'transfer',
      amount: 500000,
      transferAccountId: ACC_1,
      occurredOn: '2026-12-10',
    });
    expect(sameAcc.success).toBe(false);

    const withCategory = transactionSchema.safeParse({
      accountId: ACC_1,
      type: 'transfer',
      amount: 500000,
      transferAccountId: ACC_2,
      categoryId: CAT_1,
      occurredOn: '2026-12-10',
    });
    expect(withCategory.success).toBe(false);
  });

  it('rejects non-integer or zero amounts', () => {
    const decimal = transactionSchema.safeParse({
      accountId: ACC_1,
      type: 'expense',
      amount: 100.5,
      categoryId: CAT_1,
      occurredOn: '2026-12-02',
    });
    expect(decimal.success).toBe(false);

    const zero = transactionSchema.safeParse({
      accountId: ACC_1,
      type: 'expense',
      amount: 0,
      categoryId: CAT_1,
      occurredOn: '2026-12-02',
    });
    expect(zero.success).toBe(false);
  });
});

describe('buildCsv', () => {
  it('escapes quotes, commas, and formula prefixes safely', () => {
    const csv = buildCsv(
      ['Tanggal', 'Catatan', 'Jumlah'],
      [['2026-12-01', '=SUM(A1), "kopi"', 25000]]
    );
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain(`"'=SUM(A1), ""kopi"""`);
  });
});
