import { and, desc, eq, gte, inArray, lte, or, sql, type SQL } from 'drizzle-orm';
import { getDb } from '@/db';
import { accounts, categories, transactions } from '@/db/schema';
import { getJakartaMonthBounds, isValidDateString, isValidMonthString } from '@/lib/date';
import { toInt } from '@/lib/money';

export type TransactionType = 'income' | 'expense' | 'transfer';

export interface TransactionListItem {
  id: string;
  userId: string;
  accountId: string;
  accountName: string;
  type: TransactionType;
  amount: number;
  categoryId: string | null;
  categoryName: string | null;
  categoryIcon: string | null;
  categoryColor: string | null;
  transferAccountId: string | null;
  transferAccountName: string | null;
  note: string | null;
  occurredOn: string;
  recurringRuleId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TransactionFilters {
  search?: string;
  month?: string;
  startDate?: string;
  endDate?: string;
  accountId?: string;
  categoryId?: string;
  type?: TransactionType;
  page?: number;
  limit?: number;
}

export class InvalidRelationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidRelationError';
  }
}

function buildFilterConditions(userId: string, filters: TransactionFilters): SQL[] {
  const conditions: SQL[] = [eq(transactions.userId, userId)];

  if (filters.month && isValidMonthString(filters.month)) {
    const bounds = getJakartaMonthBounds(filters.month);
    if (bounds) {
      conditions.push(gte(transactions.occurredOn, bounds.startDate));
      conditions.push(lte(transactions.occurredOn, bounds.endDateInclusive));
    }
  }

  if (filters.startDate && isValidDateString(filters.startDate)) {
    conditions.push(gte(transactions.occurredOn, filters.startDate));
  }

  if (filters.endDate && isValidDateString(filters.endDate)) {
    conditions.push(lte(transactions.occurredOn, filters.endDate));
  }

  if (filters.accountId) {
    const accountCondition = or(
      eq(transactions.accountId, filters.accountId),
      eq(transactions.transferAccountId, filters.accountId)
    );
    if (accountCondition) conditions.push(accountCondition);
  }

  if (filters.categoryId) {
    conditions.push(eq(transactions.categoryId, filters.categoryId));
  }

  if (filters.type) {
    conditions.push(eq(transactions.type, filters.type));
  }

  if (filters.search && filters.search.trim().length > 0) {
    const q = `%${filters.search.trim().toLowerCase()}%`;
    conditions.push(
      sql`(lower(coalesce(${transactions.note}, '')) like ${q} or exists (select 1 from ${categories} c where c.id = ${transactions.categoryId} and lower(c.name) like ${q}))`
    );
  }

  return conditions;
}

export async function hydrateTransactionRows(
  userId: string,
  rows: Array<typeof transactions.$inferSelect>
): Promise<TransactionListItem[]> {
  if (rows.length === 0) return [];
  const db = getDb();

  const accountIds = Array.from(
    new Set(
      rows
        .flatMap((r) => [r.accountId, r.transferAccountId])
        .filter((id): id is string => Boolean(id))
    )
  );
  const categoryIds = Array.from(
    new Set(rows.map((r) => r.categoryId).filter((id): id is string => Boolean(id)))
  );

  const accountRows =
    accountIds.length > 0
      ? await db
          .select({ id: accounts.id, name: accounts.name })
          .from(accounts)
          .where(and(eq(accounts.userId, userId), inArray(accounts.id, accountIds)))
      : [];

  const categoryRows =
    categoryIds.length > 0
      ? await db
          .select({
            id: categories.id,
            name: categories.name,
            icon: categories.icon,
            color: categories.color,
          })
          .from(categories)
          .where(and(eq(categories.userId, userId), inArray(categories.id, categoryIds)))
      : [];

  const accountMap = new Map(accountRows.map((a) => [a.id, a.name]));
  const categoryMap = new Map(categoryRows.map((c) => [c.id, c]));

  return rows.map((r) => {
    const cat = r.categoryId ? categoryMap.get(r.categoryId) : undefined;
    return {
      id: r.id,
      userId: r.userId,
      accountId: r.accountId,
      accountName: accountMap.get(r.accountId) ?? 'Dompet',
      type: r.type,
      amount: toInt(r.amount),
      categoryId: r.categoryId,
      categoryName: cat?.name ?? null,
      categoryIcon: cat?.icon ?? null,
      categoryColor: cat?.color ?? null,
      transferAccountId: r.transferAccountId,
      transferAccountName: r.transferAccountId
        ? accountMap.get(r.transferAccountId) ?? 'Dompet'
        : null,
      note: r.note,
      occurredOn: r.occurredOn,
      recurringRuleId: r.recurringRuleId,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    };
  });
}

export async function listTransactions(
  userId: string,
  filters: TransactionFilters = {}
): Promise<{
  items: TransactionListItem[];
  totalCount: number;
  page: number;
  limit: number;
  hasMore: boolean;
  totals: { income: number; expense: number; net: number };
}> {
  const db = getDb();
  const page = Math.max(1, filters.page ?? 1);
  const limit = Math.min(200, Math.max(1, filters.limit ?? 30));
  const offset = (page - 1) * limit;

  const conditions = buildFilterConditions(userId, filters);
  const whereClause = and(...conditions);

  const [agg] = await db
    .select({
      totalCount: sql<string>`count(*)`,
      incomeTotal: sql<string>`coalesce(sum(case when ${transactions.type} = 'income' then ${transactions.amount} else 0 end), 0)`,
      expenseTotal: sql<string>`coalesce(sum(case when ${transactions.type} = 'expense' then ${transactions.amount} else 0 end), 0)`,
    })
    .from(transactions)
    .where(whereClause);

  const rows = await db
    .select()
    .from(transactions)
    .where(whereClause)
    .orderBy(desc(transactions.occurredOn), desc(transactions.createdAt))
    .limit(limit)
    .offset(offset);

  const items = await hydrateTransactionRows(userId, rows);
  const totalCount = toInt(agg?.totalCount);
  const income = toInt(agg?.incomeTotal);
  const expense = toInt(agg?.expenseTotal);

  return {
    items,
    totalCount,
    page,
    limit,
    hasMore: offset + items.length < totalCount,
    totals: {
      income,
      expense,
      net: income - expense,
    },
  };
}

export async function exportFilteredTransactions(
  userId: string,
  filters: TransactionFilters = {}
): Promise<TransactionListItem[]> {
  const db = getDb();
  const conditions = buildFilterConditions(userId, filters);

  const rows = await db
    .select()
    .from(transactions)
    .where(and(...conditions))
    .orderBy(desc(transactions.occurredOn), desc(transactions.createdAt));

  return hydrateTransactionRows(userId, rows);
}

async function assertUserReferences(
  userId: string,
  input: {
    accountId: string;
    type: TransactionType;
    categoryId?: string | null;
    transferAccountId?: string | null;
  }
) {
  const db = getDb();

  const [acc] = await db
    .select({ id: accounts.id })
    .from(accounts)
    .where(and(eq(accounts.id, input.accountId), eq(accounts.userId, userId)))
    .limit(1);

  if (!acc) {
    throw new InvalidRelationError('Dompet yang dipilih tidak ditemukan.');
  }

  if (input.type === 'transfer') {
    if (!input.transferAccountId) {
      throw new InvalidRelationError('Dompet tujuan wajib dipilih.');
    }
    const [destAcc] = await db
      .select({ id: accounts.id })
      .from(accounts)
      .where(
        and(eq(accounts.id, input.transferAccountId), eq(accounts.userId, userId))
      )
      .limit(1);
    if (!destAcc) {
      throw new InvalidRelationError('Dompet tujuan tidak ditemukan.');
    }
  } else {
    if (!input.categoryId) {
      throw new InvalidRelationError('Kategori wajib dipilih.');
    }
    const [cat] = await db
      .select({ id: categories.id, type: categories.type })
      .from(categories)
      .where(and(eq(categories.id, input.categoryId), eq(categories.userId, userId)))
      .limit(1);

    if (!cat) {
      throw new InvalidRelationError('Kategori yang dipilih tidak ditemukan.');
    }
    if (cat.type !== input.type) {
      throw new InvalidRelationError(
        'Tipe kategori tidak sesuai dengan tipe transaksi.'
      );
    }
  }
}

export async function createTransaction(
  userId: string,
  input: {
    accountId: string;
    type: TransactionType;
    amount: number;
    categoryId?: string | null;
    transferAccountId?: string | null;
    note?: string | null;
    occurredOn: string;
    recurringRuleId?: string | null;
    id?: string;
  }
): Promise<TransactionListItem> {
  const db = getDb();

  if (input.id) {
    const [existing] = await db
      .select()
      .from(transactions)
      .where(eq(transactions.id, input.id))
      .limit(1);
    if (existing) {
      if (existing.userId !== userId) {
        throw new InvalidRelationError('ID transaksi tidak tersedia.');
      }
      const [hydrated] = await hydrateTransactionRows(userId, [existing]);
      return hydrated;
    }
  }

  await assertUserReferences(userId, input);

  const [created] = await db
    .insert(transactions)
    .values({
      ...(input.id ? { id: input.id } : {}),
      userId,
      accountId: input.accountId,
      type: input.type,
      amount: Math.trunc(input.amount),
      categoryId: input.type === 'transfer' ? null : input.categoryId ?? null,
      transferAccountId:
        input.type === 'transfer' ? input.transferAccountId ?? null : null,
      note: input.note ?? null,
      occurredOn: input.occurredOn,
      recurringRuleId: input.recurringRuleId ?? null,
    })
    .returning();

  const [hydrated] = await hydrateTransactionRows(userId, [created]);
  return hydrated;
}

export async function getTransactionById(userId: string, transactionId: string) {
  const db = getDb();
  const [row] = await db
    .select()
    .from(transactions)
    .where(and(eq(transactions.id, transactionId), eq(transactions.userId, userId)))
    .limit(1);

  if (!row) return null;
  const [hydrated] = await hydrateTransactionRows(userId, [row]);
  return hydrated ?? null;
}

export async function updateTransaction(
  userId: string,
  transactionId: string,
  input: {
    accountId: string;
    type: TransactionType;
    amount: number;
    categoryId?: string | null;
    transferAccountId?: string | null;
    note?: string | null;
    occurredOn: string;
  }
): Promise<TransactionListItem | null> {
  const db = getDb();

  const [existing] = await db
    .select()
    .from(transactions)
    .where(and(eq(transactions.id, transactionId), eq(transactions.userId, userId)))
    .limit(1);

  if (!existing) return null;

  await assertUserReferences(userId, input);

  const [updated] = await db
    .update(transactions)
    .set({
      accountId: input.accountId,
      type: input.type,
      amount: Math.trunc(input.amount),
      categoryId: input.type === 'transfer' ? null : input.categoryId ?? null,
      transferAccountId:
        input.type === 'transfer' ? input.transferAccountId ?? null : null,
      note: input.note ?? null,
      occurredOn: input.occurredOn,
      updatedAt: new Date(),
    })
    .where(and(eq(transactions.id, transactionId), eq(transactions.userId, userId)))
    .returning();

  if (!updated) return null;
  const [hydrated] = await hydrateTransactionRows(userId, [updated]);
  return hydrated;
}

export async function deleteTransaction(
  userId: string,
  transactionId: string
): Promise<TransactionListItem | null> {
  const db = getDb();

  const [deleted] = await db
    .delete(transactions)
    .where(and(eq(transactions.id, transactionId), eq(transactions.userId, userId)))
    .returning();

  if (!deleted) return null;
  const [hydrated] = await hydrateTransactionRows(userId, [deleted]);
  return hydrated;
}
