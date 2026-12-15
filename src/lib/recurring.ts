import { computeNextRunAfterOccurrence } from '@/lib/date';

export interface RecurringScheduleRule {
  frequency: 'weekly' | 'monthly';
  dayOfMonth: number | null;
  weekday: number | null;
  nextRunOn: string;
}

export function planRecurringOccurrences(
  rule: RecurringScheduleRule,
  todayStr: string,
  maxOccurrences = 240
): { dueDates: string[]; nextRunOn: string } {
  const dueDates: string[] = [];
  let cursor = rule.nextRunOn;
  let count = 0;

  while (cursor <= todayStr && count < maxOccurrences) {
    dueDates.push(cursor);
    cursor = computeNextRunAfterOccurrence({
      occurredOn: cursor,
      frequency: rule.frequency,
      dayOfMonth: rule.dayOfMonth,
    });
    count += 1;
  }

  return {
    dueDates,
    nextRunOn: cursor,
  };
}
