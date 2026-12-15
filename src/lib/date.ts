export const JAKARTA_TIMEZONE = 'Asia/Jakarta';

const DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_REGEX = /^(\d{4})-(0[1-9]|1[0-2])$/;

const fullDateFormatter = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

const dayMonthFormatter = new Intl.DateTimeFormat('id-ID', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

const monthFormatter = new Intl.DateTimeFormat('id-ID', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

export function isValidDateString(value: string): boolean {
  const match = DATE_REGEX.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

export function isValidMonthString(value: string): boolean {
  return MONTH_REGEX.test(value);
}

export function getJakartaToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: JAKARTA_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function getJakartaCurrentMonth(now: Date = new Date()): string {
  return getJakartaToday(now).slice(0, 7);
}

export function getDaysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function getJakartaMonthBounds(monthStr: string): {
  startDate: string;
  endDateExclusive: string;
  endDateInclusive: string;
} | null {
  const match = MONTH_REGEX.exec(monthStr);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const padMonth = String(month).padStart(2, '0');
  const startDate = `${year}-${padMonth}-01`;

  const daysInMonth = getDaysInMonth(year, month);
  const endDateInclusive = `${year}-${padMonth}-${String(daysInMonth).padStart(2, '0')}`;

  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  const endDateExclusive = `${nextYear}-${String(nextMonth).padStart(2, '0')}-01`;

  return { startDate, endDateExclusive, endDateInclusive };
}

export function shiftMonth(monthStr: string, delta: number): string {
  const match = MONTH_REGEX.exec(monthStr);
  if (!match) return monthStr;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const d = new Date(Date.UTC(year, month - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function addDays(dateStr: string, days: number): string {
  const [year, month, day] = dateStr.split('-').map(Number);
  const d = new Date(Date.UTC(year, month - 1, day + days));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

export function getYesterdayJakarta(now: Date = new Date()): string {
  return addDays(getJakartaToday(now), -1);
}

export function getWeekdayOfDate(dateStr: string): number {
  const [year, month, day] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

export function computeInitialNextRunOn(params: {
  startOn: string;
  frequency: 'weekly' | 'monthly';
  dayOfMonth?: number | null;
  weekday?: number | null;
}): string {
  const { startOn, frequency, dayOfMonth, weekday } = params;
  if (frequency === 'weekly') {
    const targetWeekday = weekday ?? getWeekdayOfDate(startOn);
    const startWeekday = getWeekdayOfDate(startOn);
    const diff = (targetWeekday - startWeekday + 7) % 7;
    return addDays(startOn, diff);
  }

  const targetDay = dayOfMonth ?? Number(startOn.slice(8, 10));
  const [year, month, startDay] = startOn.split('-').map(Number);
  const currentMonthMax = getDaysInMonth(year, month);
  const clampedCurrent = Math.min(targetDay, currentMonthMax);

  if (clampedCurrent >= startDay) {
    return `${year}-${String(month).padStart(2, '0')}-${String(clampedCurrent).padStart(2, '0')}`;
  }

  const nextMonth = month === 12 ? 1 : month + 1;
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonthMax = getDaysInMonth(nextYear, nextMonth);
  const clampedNext = Math.min(targetDay, nextMonthMax);
  return `${nextYear}-${String(nextMonth).padStart(2, '0')}-${String(clampedNext).padStart(2, '0')}`;
}

export function computeNextRunAfterOccurrence(params: {
  occurredOn: string;
  frequency: 'weekly' | 'monthly';
  dayOfMonth?: number | null;
}): string {
  const { occurredOn, frequency, dayOfMonth } = params;
  if (frequency === 'weekly') {
    return addDays(occurredOn, 7);
  }

  const [year, month, day] = occurredOn.split('-').map(Number);
  const targetDay = dayOfMonth ?? day;
  const nextMonth = month === 12 ? 1 : month + 1;
  const nextYear = month === 12 ? year + 1 : year;
  const maxDay = getDaysInMonth(nextYear, nextMonth);
  const clampedDay = Math.min(targetDay, maxDay);
  return `${nextYear}-${String(nextMonth).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

export function formatTanggalIndonesia(dateStr: string): string {
  if (!isValidDateString(dateStr)) return dateStr;
  const [year, month, day] = dateStr.split('-').map(Number);
  return fullDateFormatter.format(new Date(Date.UTC(year, month - 1, day)));
}

export function formatTanggalGrup(dateStr: string, todayStr = getJakartaToday()): string {
  if (dateStr === todayStr) return 'Hari ini';
  if (dateStr === addDays(todayStr, -1)) return 'Kemarin';
  if (!isValidDateString(dateStr)) return dateStr;
  const [year, month, day] = dateStr.split('-').map(Number);
  return dayMonthFormatter.format(new Date(Date.UTC(year, month - 1, day)));
}

export function formatMonthLabel(monthStr: string): string {
  if (!isValidMonthString(monthStr)) return monthStr;
  const [year, month] = monthStr.split('-').map(Number);
  return monthFormatter.format(new Date(Date.UTC(year, month - 1, 1)));
}

export function listMonthsInRange(startMonth: string, endMonth: string): string[] {
  const months: string[] = [];
  let cursor = startMonth;
  let guard = 0;
  while (cursor <= endMonth && guard < 120) {
    months.push(cursor);
    cursor = shiftMonth(cursor, 1);
    guard += 1;
  }
  return months;
}
