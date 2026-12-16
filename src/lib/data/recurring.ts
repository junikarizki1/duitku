import { and, desc, eq, inArray, lte, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { accounts, categories, recurringRules, transactions } from '@/db/schema';
import {
  computeInitialNextRunOn,
  getJakartaToday,
  getWeekdayOfDate,
} from '@/lib/date';
import { toInt } from '@/lib/money';
import { planRecurringOccurrences } from '@/lib/recurring';

export interface RecurringRuleItem {
  id: string;
  userId: string;
  accountId: string;
  accountName: string;
  categoryId: string;
  categoryName: string;
  categoryIcon: string;
  categoryColor: string;
  type: 'income' | 'expense';
  amount: number;
  note: string | null;
  frequency: 'weekly' | 'monthly';
  dayOfMonth: number | null;
  weekday: number | null;
  startOn: string;
  nextRunOn: string;
  active: boolean;
  createdAt: string;
}

export class InvalidRecurringRelationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidRecurringRelationError';
  }
}

async function hydrateRules(
  userId: string,
  rows: Array<typeof recurringRules.$inferSelect>
): Promise<RecurringRuleItem[]> {
  if (rows.length === 0) return [];
  const db = getDb();

  const accIds = Array.from(new Set(rows.map((r) => r.accountId)));
  const catIds = Array.from(new Set(rows.map((r) => r.categoryId)));

  const [accRows, catRows] = await Promise.all([
    db
      .select({ id: accounts.id, name: accounts.name })
      .from(accounts)
      .where(and(eq(accounts.userId, userId), inArray(accounts.id, accIds))),
    db
      .select({
        id: categories.id,
        name: categories.name,
        icon: categories.icon,
        color: categories.color,
      })
      .from(categories)
      .where(and(eq(categories.userId, userId), inArray(categories.id, catIds))),
  ]);

  const accMap = new Map(accRows.map((a) => [a.id, a.name]));
  const catMap = new Map(catRows.map((c) => [c.id, c]));

  return rows.map((r) => {
    const cat = catMap.get(r.categoryId);
    return {
      id: r.id,
      userId: r.userId,
      accountId: r.accountId,
      accountName: accMap.get(r.accountId) ?? 'Dompet',
      categoryId: r.categoryId,
      categoryName: cat?.name ?? 'Kategori',
      categoryIcon: cat?.icon ?? 'Tag',
      categoryColor: cat?.color ?? '#64748B',
      type: r.type,
      amount: toInt(r.amount),
      note: r.note,
      frequency: r.frequency,
      dayOfMonth: r.dayOfMonth,
      weekday: r.weekday,
      startOn: r.startOn,
      nextRunOn: r.nextRunOn,
      active: r.active,
      createdAt: r.createdAt.toISOString(),
    };
  });
}

export async function listRecurringRules(
  userId: string
): Promise<RecurringRuleItem[]> {
  const db = getDb();
  const rows = await db
    .select()
    .from(recurringRules)
    .where(eq(recurringRules.userId, userId))
    .orderBy(desc(recurringRules.active), desc(recurringRules.createdAt));

  return hydrateRules(userId, rows);
}

async function assertRecurringReferences(
  userId: string,
  accountId: string,
  categoryId: string,
  type: 'income' | 'expense'
) {
  const db = getDb();

  const [acc] = await db
    .select({ id: accounts.id })
    .from(accounts)
    .where(and(eq(accounts.id, accountId), eq(accounts.userId, userId)))
    .limit(1);

  if (!acc) {
    throw new InvalidRecurringRelationError('Dompet tidak ditemukan.');
  }

  const [cat] = await db
    .select({ id: categories.id, type: categories.type })
    .from(categories)
    .where(and(eq(categories.id, categoryId), eq(categories.userId, userId)))
    .limit(1);

  if (!cat) {
    throw new InvalidRecurringRelationError('Kategori tidak ditemukan.');
  }
  if (cat.type !== type) {
    throw new InvalidRecurringRelationError(
      'Tipe kategori tidak cocok dengan tipe aturan berulang.'
    );
  }
}

export async function createRecurringRule(
  userId: string,
  input: {
    id?: string;
    accountId: string;
    categoryId: string;
    type: 'income' | 'expense';
    amount: number;
    note?: string | null;
    frequency: 'weekly' | 'monthly';
    dayOfMonth?: number | null;
    weekday?: number | null;
    startOn: string;
    active?: boolean;
  }
): Promise<RecurringRuleItem> {
  const db = getDb();

  if (input.id) {
    const [existing] = await db
      .select()
      .from(recurringRules)
      .where(eq(recurringRules.id, input.id))
      .limit(1);
    if (existing) {
      if (existing.userId !== userId) {
        throw new InvalidRecurringRelationError('ID jadwal berulang tidak tersedia.');
      }
      const [hydrated] = await hydrateRules(userId, [existing]);
      return hydrated;
    }
  }

  await assertRecurringReferences(
    userId,
    input.accountId,
    input.categoryId,
    input.type
  );

  const dayOfMonth =
    input.frequency === 'monthly'
      ? input.dayOfMonth ?? Number(input.startOn.slice(8, 10))
      : null;
  const weekday =
    input.frequency === 'weekly'
      ? input.weekday ?? getWeekdayOfDate(input.startOn)
      : null;

  const nextRunOn = computeInitialNextRunOn({
    startOn: input.startOn,
    frequency: input.frequency,
    dayOfMonth,
    weekday,
  });

  const [created] = await db
    .insert(recurringRules)
    .values({
      ...(input.id ? { id: input.id } : {}),
      userId,
      accountId: input.accountId,
      categoryId: input.categoryId,
      type: input.type,
      amount: Math.trunc(input.amount),
      note: input.note ?? null,
      frequency: input.frequency,
      dayOfMonth,
      weekday,
      startOn: input.startOn,
      nextRunOn,
      active: input.active ?? true,
    })
    .returning();

  if (created.active) {
    await processDueRecurringRules(userId);
  }

  const [refreshed] = await db
    .select()
    .from(recurringRules)
    .where(and(eq(recurringRules.id, created.id), eq(recurringRules.userId, userId)))
    .limit(1);

  const [hydrated] = await hydrateRules(userId, [refreshed ?? created]);
  return hydrated;
}

export async function updateRecurringRule(
  userId: string,
  ruleId: string,
  input: {
    accountId: string;
    categoryId: string;
    type: 'income' | 'expense';
    amount: number;
    note?: string | null;
    frequency: 'weekly' | 'monthly';
    dayOfMonth?: number | null;
    weekday?: number | null;
    startOn: string;
    active: boolean;
  }
): Promise<RecurringRuleItem | null> {
  const db = getDb();

  const [existing] = await db
    .select()
    .from(recurringRules)
    .where(and(eq(recurringRules.id, ruleId), eq(recurringRules.userId, userId)))
    .limit(1);

  if (!existing) return null;

  await assertRecurringReferences(
    userId,
    input.accountId,
    input.categoryId,
    input.type
  );

  const dayOfMonth =
    input.frequency === 'monthly'
      ? input.dayOfMonth ?? Number(input.startOn.slice(8, 10))
      : null;
  const weekday =
    input.frequency === 'weekly'
      ? input.weekday ?? getWeekdayOfDate(input.startOn)
      : null;

  const scheduleChanged =
    existing.frequency !== input.frequency ||
    existing.dayOfMonth !== dayOfMonth ||
    existing.weekday !== weekday ||
    existing.startOn !== input.startOn;

  const nextRunOn = scheduleChanged
    ? computeInitialNextRunOn({
        startOn: input.startOn,
        frequency: input.frequency,
        dayOfMonth,
        weekday,
      })
    : existing.nextRunOn;

  const [updated] = await db
    .update(recurringRules)
    .set({
      accountId: input.accountId,
      categoryId: input.categoryId,
      type: input.type,
      amount: Math.trunc(input.amount),
      note: input.note ?? null,
      frequency: input.frequency,
      dayOfMonth,
      weekday,
      startOn: input.startOn,
      nextRunOn,
      active: input.active,
    })
    .where(and(eq(recurringRules.id, ruleId), eq(recurringRules.userId, userId)))
    .returning();

  if (!updated) return null;

  if (updated.active) {
    await processDueRecurringRules(userId);
  }

  const [refreshed] = await db
    .select()
    .from(recurringRules)
    .where(and(eq(recurringRules.id, updated.id), eq(recurringRules.userId, userId)))
    .limit(1);

  const [hydrated] = await hydrateRules(userId, [refreshed ?? updated]);
  return hydrated;
}

export async function toggleRecurringRuleActive(
  userId: string,
  ruleId: string,
  active: boolean
): Promise<RecurringRuleItem | null> {
  const db = getDb();
  const [updated] = await db
    .update(recurringRules)
    .set({ active })
    .where(and(eq(recurringRules.id, ruleId), eq(recurringRules.userId, userId)))
    .returning();

  if (!updated) return null;

  if (updated.active) {
    await processDueRecurringRules(userId);
  }

  const [refreshed] = await db
    .select()
    .from(recurringRules)
    .where(and(eq(recurringRules.id, updated.id), eq(recurringRules.userId, userId)))
    .limit(1);

  const [hydrated] = await hydrateRules(userId, [refreshed ?? updated]);
  return hydrated;
}

export async function deleteRecurringRule(
  userId: string,
  ruleId: string
): Promise<boolean> {
  const db = getDb();
  const deleted = await db
    .delete(recurringRules)
    .where(and(eq(recurringRules.id, ruleId), eq(recurringRules.userId, userId)))
    .returning({ id: recurringRules.id });
  return deleted.length > 0;
}

/**
 * Idempotent catch-up generator for due recurring rules up to todayStr (Asia/Jakarta).
 * Uses the partial unique index on (recurring_rule_id, occurred_on) to guarantee no duplicates.
 */
export async function processDueRecurringRules(
  userId: string,
  todayStr: string = getJakartaToday()
): Promise<number> {
  const db = getDb();

  const dueRules = await db
    .select()
    .from(recurringRules)
    .where(
      and(
        eq(recurringRules.userId, userId),
        eq(recurringRules.active, true),
        lte(recurringRules.nextRunOn, todayStr)
      )
    );

  if (dueRules.length === 0) return 0;

  let createdCount = 0;

  for (const rule of dueRules) {
    const plan = planRecurringOccurrences(
      {
        frequency: rule.frequency,
        dayOfMonth: rule.dayOfMonth,
        weekday: rule.weekday,
        nextRunOn: rule.nextRunOn,
      },
      todayStr
    );

    if (plan.dueDates.length === 0) continue;

    const inserted = await db
      .insert(transactions)
      .values(
        plan.dueDates.map((occurredOn) => ({
          userId: rule.userId,
          accountId: rule.accountId,
          type: rule.type,
          amount: toInt(rule.amount),
          categoryId: rule.categoryId,
          transferAccountId: null,
          note: rule.note,
          occurredOn,
          recurringRuleId: rule.id,
        }))
      )
      .onConflictDoNothing({
        target: [transactions.recurringRuleId, transactions.occurredOn],
        where: sql`${transactions.recurringRuleId} is not null`,
      })
      .returning({ id: transactions.id });

    createdCount += inserted.length;

    await db
      .update(recurringRules)
      .set({ nextRunOn: plan.nextRunOn })
      .where(
        and(
          eq(recurringRules.id, rule.id),
          eq(recurringRules.userId, userId),
          eq(recurringRules.nextRunOn, rule.nextRunOn)
        )
      );
  }

  return createdCount;
}
