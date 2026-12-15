export const MAX_AMOUNT = 1_000_000_000_000; // Rp 1 triliun

const rupiahFormatter = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
});

const numberFormatter = new Intl.NumberFormat('id-ID', {
  maximumFractionDigits: 0,
});

export function toInt(value: unknown, fallback = 0): number {
  if (value === null || value === undefined || value === '') {
    return fallback;
  }
  if (typeof value === 'bigint') {
    const num = Number(value);
    return Number.isSafeInteger(num) ? num : fallback;
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return fallback;
    return Math.trunc(value);
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!/^-?\d+$/.test(trimmed)) return fallback;
    const num = Number(trimmed);
    return Number.isSafeInteger(num) ? num : fallback;
  }
  return fallback;
}

export function formatRupiah(amount: number): string {
  const intAmount = Number.isFinite(amount) ? Math.trunc(amount) : 0;
  return rupiahFormatter.format(intAmount).replace(/\u00a0/g, ' ');
}

export function formatRupiahSigned(
  amount: number,
  type: 'income' | 'expense' | 'transfer'
): string {
  const formatted = formatRupiah(Math.abs(Math.trunc(amount)));
  if (type === 'income') return `+${formatted}`;
  if (type === 'expense') return `-${formatted}`;
  return formatted;
}

export function formatRupiahShort(amount: number): string {
  const intAmount = Math.trunc(amount);
  const abs = Math.abs(intAmount);
  const sign = intAmount < 0 ? '-' : '';

  if (abs >= 1_000_000_000) {
    const val = (abs / 1_000_000_000).toFixed(1).replace('.', ',').replace(/,0$/, '');
    return `${sign}Rp ${val} M`;
  }
  if (abs >= 1_000_000) {
    const val = (abs / 1_000_000).toFixed(1).replace('.', ',').replace(/,0$/, '');
    return `${sign}Rp ${val} jt`;
  }
  if (abs >= 100_000) {
    const val = Math.round(abs / 1_000);
    return `${sign}Rp ${val} rb`;
  }
  return formatRupiah(intAmount);
}

export function formatThousandDots(value: number | string): string {
  const digits = String(value).replace(/\D/g, '');
  if (!digits) return '';
  const num = Number(digits);
  if (!Number.isSafeInteger(num)) return '';
  return numberFormatter.format(num);
}

export function parseRupiahInput(input: string | number): number | null {
  if (typeof input === 'number') {
    if (!Number.isInteger(input) || input < 0 || input > MAX_AMOUNT) {
      return null;
    }
    return input;
  }

  const trimmed = input.trim();
  if (!trimmed) return null;

  // Reject explicit negative or decimal comma/fractional markers
  if (trimmed.includes('-') || trimmed.includes(',')) {
    return null;
  }

  // Allow optional "Rp" prefix, spaces, and dot thousand separators: e.g. "Rp 1.500.000" or "1500000"
  const withoutPrefix = trimmed.replace(/^rp\.?\s*/i, '').replace(/\s+/g, '');

  // If dots are present, ensure they either aren't used as decimals or are valid thousand groups / digits
  if (withoutPrefix.includes('.')) {
    const validGrouped = /^\d{1,3}(\.\d{3})+$/.test(withoutPrefix);
    if (!validGrouped) {
      return null;
    }
  }

  const digits = withoutPrefix.replace(/\./g, '');
  if (!/^\d+$/.test(digits)) {
    return null;
  }

  const parsed = Number(digits);
  if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > MAX_AMOUNT) {
    return null;
  }

  return parsed;
}
