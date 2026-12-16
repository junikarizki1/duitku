import { and, asc, eq, gte, lte, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { budgets, categories, transactions } from '@/db/schema';
import { getJakartaCurrentMonth, getJakartaMonthBounds } from '@/lib/date';
import { toInt } from '@/lib/money';

export type BudgetStatus = 'normal' | 'warning' | 'exceeded';

export interface BudgetProgressItem {
  id: string;
  categoryId: string;
  categoryName: string;
  categoryIcon: string;
  categoryColor: string;
  limitAmount: number;
  spentAmount: number;
  remainingAmount: number;
  overageAmount: number;
  percent: number;
  status: BudgetStatus;
}

export function calculateBudgetProgress(params: {
  spentAmount: number;
  limitAmount: number;
}): {
  spentAmount: number;
  limitAmount: number;
  remainingAmount: number;
  overageAmount: number;
  percent: number;
  status: BudgetStatus;
} {
  const spent = Math.max(0, Math.trunc(params.spentAmount));
  const limit = Math.max(1, Math.trunc(params.limitAmount));
  const percent = Math.round((spent * 100) / limit);

  let status: BudgetStatus = 'normal';
  if (spent > limit) {
    status = 'exceeded';
  } else if (spent * 100 >= limit * 80) {
    status = 'warning';
  }

  return {
    spentAmount: spent,
    limitAmount: limit,
    remainingAmount: Math.max(0, limit - spent),
    overageAmount: Math.max(0, spent - limit),
    percent,
    status,
  };
}

export async function listBudgetsWithProgress(
  userId: string,
  monthStr: string = getJakartaCurrentMonth()
): Promise<BudgetProgressItem[]> {
  const db = getDb();
  const bounds = getJakartaMonthBounds(monthStr);
  if (!bounds) return [];

  const budgetRows = await db
    .select({
      id: budgets.id,
      categoryId: budgets.categoryId,
      amount: budgets.amount,
      categoryName: categories.name,
      categoryIcon: categories.icon,
      categoryColor: categories.color,
    })
    .from(budgets)
    .innerJoin(categories, eq(budgets.categoryId, categories.id))
    .where(and(eq(budgets.userId, userId), eq(categories.userId, userId)))
    .orderBy(asc(categories.name));

  if (budgetRows.length === 0) return [];

  const spentRows = await db
    .select({
      categoryId: transactions.categoryId,
      totalSpent: sql<string>`coalesce(sum(${transactions.amount}), 0)`,
    })
    .from(transactions)
    .where(
      and(
        eq(transactions.userId, userId),
        eq(transactions.type, 'expense'),
        gte(transactions.occurredOn, bounds.startDate),
        lte(transactions.occurredOn, bounds.endDateInclusive),
        sql`${transactions.categoryId} is not null`
      )
    )
    .groupBy(transactions.categoryId);

  const spentMap = new Map(
    spentRows
      .filter((r) => r.categoryId !== null)
      .map((r) => [r.categoryId as string, toInt(r.totalSpent)])
  );

  return budgetRows
    .map((b) => {
      const limitAmount = toInt(b.amount);
      const spentAmount = spentMap.get(b.categoryId) ?? 0;
      const calc = calculateBudgetProgress({ spentAmount, limitAmount });

      return {
        id: b.id,
        categoryId: b.categoryId,
        categoryName: b.categoryName,
        categoryIcon: b.categoryIcon,
        categoryColor: b.categoryColor,
        ...calc,
      };
    })
    .sort((a, b) => b.percent - a.percent);
}

export class InvalidBudgetCategoryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidBudgetCategoryError';
  }
}

export interface RawBudgetItem {
  id: string;
  categoryId: string;
  amount: number;
  createdAt: string;
}

export async function listRawBudgetsForSync(
  userId: string
): Promise<RawBudgetItem[]> {
  const db = getDb();
  const rows = await db
    .select()
    .from(budgets)
    .where(eq(budgets.userId, userId));
  return rows.map((r) => ({
    id: r.id,
    categoryId: r.categoryId,
    amount: toInt(r.amount),
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function upsertBudget(
  userId: string,
  input: { id?: string; categoryId: string; amount: number }
) {
  const db = getDb();

  const [cat] = await db
    .select({ id: categories.id, type: categories.type })
    .from(categories)
    .where(and(eq(categories.id, input.categoryId), eq(categories.userId, userId)))
    .limit(1);

  if (!cat) {
    throw new InvalidBudgetCategoryError('Kategori tidak ditemukan.');
  }
  if (cat.type !== 'expense') {
    throw new InvalidBudgetCategoryError(
      'Anggaran hanya dapat dibuat untuk kategori pengeluaran.'
    );
  }

  const [existing] = await db
    .select({ id: budgets.id })
    .from(budgets)
    .where(
      and(eq(budgets.userId, userId), eq(budgets.categoryId, input.categoryId))
    )
    .limit(1);

  if (existing) {
    const [updated] = await db
      .update(budgets)
      .set({ amount: Math.trunc(input.amount) })
      .where(and(eq(budgets.id, existing.id), eq(budgets.userId, userId)))
      .returning();
    return updated;
  }

  if (input.id) {
    const [existingById] = await db
      .select({ id: budgets.id, userId: budgets.userId })
      .from(budgets)
      .where(eq(budgets.id, input.id))
      .limit(1);
    if (existingById && existingById.userId !== userId) {
      throw new InvalidBudgetCategoryError('ID anggaran tidak tersedia.');
    }
  }

  const [created] = await db
    .insert(budgets)
    .values({
      ...(input.id ? { id: input.id } : {}),
      userId,
      categoryId: input.categoryId,
      amount: Math.trunc(input.amount),
    })
    .returning();
  return created;
}

export async function deleteBudget(userId: string, budgetId: string): Promise<boolean> {
  const db = getDb();
  const deleted = await db
    .delete(budgets)
    .where(and(eq(budgets.id, budgetId), eq(budgets.userId, userId)))
    .returning({ id: budgets.id });
  return deleted.length > 0;
}
