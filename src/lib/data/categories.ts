import { and, asc, desc, eq, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { budgets, categories, recurringRules, transactions } from '@/db/schema';
import { toInt } from '@/lib/money';

export type CategoryType = 'income' | 'expense';

export interface CategoryItem {
  id: string;
  userId: string;
  name: string;
  type: CategoryType;
  icon: string;
  color: string;
  archived: boolean;
  usageCount: number;
  createdAt: string;
}

export class CategoryDuplicateError extends Error {
  constructor() {
    super('Nama kategori sudah digunakan untuk tipe ini.');
    this.name = 'CategoryDuplicateError';
  }
}

export async function listCategories(
  userId: string,
  options?: { includeArchived?: boolean; type?: CategoryType }
): Promise<CategoryItem[]> {
  const db = getDb();
  const includeArchived = options?.includeArchived ?? true;

  const conditions = [eq(categories.userId, userId)];
  if (!includeArchived) {
    conditions.push(eq(categories.archived, false));
  }
  if (options?.type) {
    conditions.push(eq(categories.type, options.type));
  }

  const catRows = await db
    .select()
    .from(categories)
    .where(and(...conditions))
    .orderBy(asc(categories.type), asc(categories.name));

  if (catRows.length === 0) return [];

  const txUsage = await db
    .select({
      categoryId: transactions.categoryId,
      count: sql<string>`count(*)`,
    })
    .from(transactions)
    .where(and(eq(transactions.userId, userId), sql`${transactions.categoryId} is not null`))
    .groupBy(transactions.categoryId);

  const budgetUsage = await db
    .select({
      categoryId: budgets.categoryId,
      count: sql<string>`count(*)`,
    })
    .from(budgets)
    .where(eq(budgets.userId, userId))
    .groupBy(budgets.categoryId);

  const recurringUsage = await db
    .select({
      categoryId: recurringRules.categoryId,
      count: sql<string>`count(*)`,
    })
    .from(recurringRules)
    .where(eq(recurringRules.userId, userId))
    .groupBy(recurringRules.categoryId);

  const txMap = new Map(
    txUsage
      .filter((r) => r.categoryId !== null)
      .map((r) => [r.categoryId as string, toInt(r.count)])
  );
  const budgetMap = new Map(budgetUsage.map((r) => [r.categoryId, toInt(r.count)]));
  const recurringMap = new Map(recurringUsage.map((r) => [r.categoryId, toInt(r.count)]));

  const items = catRows.map((cat) => {
    const usageCount =
      (txMap.get(cat.id) ?? 0) +
      (budgetMap.get(cat.id) ?? 0) +
      (recurringMap.get(cat.id) ?? 0);

    return {
      id: cat.id,
      userId: cat.userId,
      name: cat.name,
      type: cat.type,
      icon: cat.icon,
      color: cat.color,
      archived: cat.archived,
      usageCount,
      createdAt: cat.createdAt.toISOString(),
    };
  });

  // Sort most-used categories first when usage differs, then alphabetically
  return items.sort((a, b) => {
    if (b.usageCount !== a.usageCount) return b.usageCount - a.usageCount;
    return a.name.localeCompare(b.name, 'id');
  });
}

export async function getCategoryById(userId: string, categoryId: string) {
  const db = getDb();
  const [row] = await db
    .select()
    .from(categories)
    .where(and(eq(categories.id, categoryId), eq(categories.userId, userId)))
    .limit(1);
  return row ?? null;
}

export async function createCategory(
  userId: string,
  input: { id?: string; name: string; type: CategoryType; icon: string; color: string }
): Promise<CategoryItem> {
  const db = getDb();
  const trimmedName = input.name.trim();

  if (input.id) {
    const [existingById] = await db
      .select()
      .from(categories)
      .where(eq(categories.id, input.id))
      .limit(1);
    if (existingById) {
      if (existingById.userId !== userId) {
        throw new Error('ID kategori tidak tersedia.');
      }
      const all = await listCategories(userId, { includeArchived: true });
      const found = all.find((c) => c.id === existingById.id);
      if (found) return found;
    }
  }

  const [duplicate] = await db
    .select({ id: categories.id })
    .from(categories)
    .where(
      and(
        eq(categories.userId, userId),
        eq(categories.type, input.type),
        sql`lower(${categories.name}) = ${trimmedName.toLowerCase()}`
      )
    )
    .limit(1);

  if (duplicate) {
    throw new CategoryDuplicateError();
  }

  try {
    const [created] = await db
      .insert(categories)
      .values({
        ...(input.id ? { id: input.id } : {}),
        userId,
        name: trimmedName,
        type: input.type,
        icon: input.icon,
        color: input.color,
      })
      .returning();

    return {
      id: created.id,
      userId: created.userId,
      name: created.name,
      type: created.type,
      icon: created.icon,
      color: created.color,
      archived: created.archived,
      usageCount: 0,
      createdAt: created.createdAt.toISOString(),
    };
  } catch (err: unknown) {
    if ((err as { code?: string })?.code === '23505') {
      throw new CategoryDuplicateError();
    }
    throw err;
  }
}

export async function updateCategory(
  userId: string,
  categoryId: string,
  patch: {
    name?: string;
    icon?: string;
    color?: string;
    archived?: boolean;
  }
) {
  const db = getDb();
  const existing = await getCategoryById(userId, categoryId);
  if (!existing) return null;

  if (patch.name !== undefined) {
    const trimmed = patch.name.trim();
    const [duplicate] = await db
      .select({ id: categories.id })
      .from(categories)
      .where(
        and(
          eq(categories.userId, userId),
          eq(categories.type, existing.type),
          sql`lower(${categories.name}) = ${trimmed.toLowerCase()}`,
          sql`${categories.id} <> ${categoryId}`
        )
      )
      .limit(1);

    if (duplicate) {
      throw new CategoryDuplicateError();
    }
  }

  const updateValues: Partial<typeof categories.$inferInsert> = {};
  if (patch.name !== undefined) updateValues.name = patch.name.trim();
  if (patch.icon !== undefined) updateValues.icon = patch.icon;
  if (patch.color !== undefined) updateValues.color = patch.color;
  if (patch.archived !== undefined) updateValues.archived = patch.archived;

  try {
    const [updated] = await db
      .update(categories)
      .set(updateValues)
      .where(and(eq(categories.id, categoryId), eq(categories.userId, userId)))
      .returning();

    return updated ?? null;
  } catch (err: unknown) {
    if ((err as { code?: string })?.code === '23505') {
      throw new CategoryDuplicateError();
    }
    throw err;
  }
}

export async function deleteCategoryIfUnused(
  userId: string,
  categoryId: string
): Promise<{ status: 'not_found' | 'in_use' | 'deleted' }> {
  const db = getDb();
  const existing = await getCategoryById(userId, categoryId);
  if (!existing) return { status: 'not_found' };

  const [txUsage] = await db
    .select({ count: sql<string>`count(*)` })
    .from(transactions)
    .where(and(eq(transactions.userId, userId), eq(transactions.categoryId, categoryId)));

  const [budgetUsage] = await db
    .select({ count: sql<string>`count(*)` })
    .from(budgets)
    .where(and(eq(budgets.userId, userId), eq(budgets.categoryId, categoryId)));

  const [recurringUsage] = await db
    .select({ count: sql<string>`count(*)` })
    .from(recurringRules)
    .where(
      and(eq(recurringRules.userId, userId), eq(recurringRules.categoryId, categoryId))
    );

  if (
    toInt(txUsage?.count) > 0 ||
    toInt(budgetUsage?.count) > 0 ||
    toInt(recurringUsage?.count) > 0
  ) {
    return { status: 'in_use' };
  }

  await db
    .delete(categories)
    .where(and(eq(categories.id, categoryId), eq(categories.userId, userId)));

  return { status: 'deleted' };
}

export async function getLastUsedAccountId(userId: string): Promise<string | null> {
  const db = getDb();
  const [row] = await db
    .select({ accountId: transactions.accountId })
    .from(transactions)
    .where(eq(transactions.userId, userId))
    .orderBy(desc(transactions.createdAt))
    .limit(1);
  return row?.accountId ?? null;
}
