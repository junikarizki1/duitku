import { describe, expect, it } from 'vitest';
import {
  formatRupiah,
  formatRupiahShort,
  formatRupiahSigned,
  formatThousandDots,
  parseRupiahInput,
  toInt,
} from '@/lib/money';
import { calculateAccountBalance } from '@/lib/data/accounts';

describe('money utilities', () => {
  it('formats Rupiah without decimals', () => {
    expect(formatRupiah(1500000)).toBe('Rp 1.500.000');
    expect(formatRupiah(0)).toBe('Rp 0');
    expect(formatRupiah(-25000)).toBe('-Rp 25.000');
  });

  it('formats signed Rupiah by transaction type', () => {
    expect(formatRupiahSigned(50000, 'income')).toBe('+Rp 50.000');
    expect(formatRupiahSigned(50000, 'expense')).toBe('-Rp 50.000');
    expect(formatRupiahSigned(50000, 'transfer')).toBe('Rp 50.000');
  });

  it('formats short Rupiah labels', () => {
    expect(formatRupiahShort(8500000)).toBe('Rp 8,5 jt');
    expect(formatRupiahShort(450000)).toBe('Rp 450 rb');
    expect(formatRupiahShort(50000)).toBe('Rp 50.000');
  });

  it('formats and parses thousand-separated Rupiah input', () => {
    expect(formatThousandDots('1500000')).toBe('1.500.000');
    expect(parseRupiahInput('1.500.000')).toBe(1500000);
    expect(parseRupiahInput('Rp 1.500.000')).toBe(1500000);
    expect(parseRupiahInput('250000')).toBe(250000);
    expect(parseRupiahInput('-1000')).toBeNull();
    expect(parseRupiahInput('1.500,50')).toBeNull();
    expect(parseRupiahInput('12.34')).toBeNull();
    expect(parseRupiahInput('')).toBeNull();
  });

  it('converts bigint/string sums safely to integer', () => {
    expect(toInt('8000000')).toBe(8000000);
    expect(toInt(BigInt(500000))).toBe(500000);
    expect(toInt(null)).toBe(0);
    expect(toInt(undefined, -1)).toBe(-1);
  });

  it('calculates account balance accurately using DATA SKENARIO', () => {
    const bcaBalance = calculateAccountBalance({
      initialBalance: 1_000_000,
      incomeTotal: 8_000_000,
      expenseTotal: 400_000 + 600_000,
      transferInTotal: 0,
      transferOutTotal: 500_000,
    });
    const dompetBalance = calculateAccountBalance({
      initialBalance: 200_000,
      incomeTotal: 0,
      expenseTotal: 45_000 + 20_000,
      transferInTotal: 500_000,
      transferOutTotal: 0,
    });
    expect(bcaBalance).toBe(7_500_000);
    expect(dompetBalance).toBe(635_000);
    expect(bcaBalance + dompetBalance).toBe(8_135_000);
  });
});
