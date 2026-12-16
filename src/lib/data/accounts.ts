import { and, asc, eq, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { accounts, recurringRules, transactions } from '@/db/schema';
import { toInt } from '@/lib/money';

export type AccountType = 'cash' | 'bank' | 'ewallet' | 'other';

export interface AccountWithBalance {
  id: string;
  userId: string;
  name: string;
  type: AccountType;
  initialBalance: number;
  balance: number;
  archived: boolean;
  sortOrder: number;
  transactionCount: number;
  createdAt: string;
}

export function calculateAccountBalance(params: {
  initialBalance: number;
  incomeTotal: number;
  expenseTotal: number;
  transferInTotal: number;
  transferOutTotal: number;
}): number {
  return (
    Math.trunc(params.initialBalance) +
    Math.trunc(params.incomeTotal) -
    Math.trunc(params.expenseTotal) +
    Math.trunc(params.transferInTotal) -
    Math.trunc(params.transferOutTotal)
  );
}

export async function listAccountsWithBalance(
  userId: string,
  options?: { includeArchived?: boolean }
): Promise<AccountWithBalance[]> {
  const db = getDb();
  const includeArchived = options?.includeArchived ?? true;

  const accountRows = await db
    .select()
    .from(accounts)
    .where(
      includeArchived
        ? eq(accounts.userId, userId)
        : and(eq(accounts.userId, userId), eq(accounts.archived, false))
    )
    .orderBy(asc(accounts.sortOrder), asc(accounts.createdAt));

  if (accountRows.length === 0) {
    return [];
  }

  const primaryStats = await db
    .select({
      accountId: transactions.accountId,
      incomeTotal: sql<string>`coalesce(sum(case when ${transactions.type} = 'income' then ${transactions.amount} else 0 end), 0)`,
      expenseTotal: sql<string>`coalesce(sum(case when ${transactions.type} = 'expense' then ${transactions.amount} else 0 end), 0)`,
      transferOutTotal: sql<string>`coalesce(sum(case when ${transactions.type} = 'transfer' then ${transactions.amount} else 0 end), 0)`,
      txCount: sql<string>`count(*)`,
    })
    .from(transactions)
    .where(eq(transactions.userId, userId))
    .groupBy(transactions.accountId);

  const transferInStats = await db
    .select({
      accountId: transactions.transferAccountId,
      transferInTotal: sql<string>`coalesce(sum(${transactions.amount}), 0)`,
      txCount: sql<string>`count(*)`,
    })
    .from(transactions)
    .where(and(eq(transactions.userId, userId), eq(transactions.type, 'transfer')))
    .groupBy(transactions.transferAccountId);

  const primaryMap = new Map(
    primaryStats.map((row) => [
      row.accountId,
      {
        incomeTotal: toInt(row.incomeTotal),
        expenseTotal: toInt(row.expenseTotal),
        transferOutTotal: toInt(row.transferOutTotal),
        txCount: toInt(row.txCount),
      },
    ])
  );

  const transferInMap = new Map(
    transferInStats
      .filter((row) => row.accountId !== null)
      .map((row) => [
        row.accountId as string,
        {
          transferInTotal: toInt(row.transferInTotal),
          txCount: toInt(row.txCount),
        },
      ])
  );

  return accountRows.map((acc) => {
    const p = primaryMap.get(acc.id);
    const tIn = transferInMap.get(acc.id);
    const initialBalance = toInt(acc.initialBalance);
    const balance = calculateAccountBalance({
      initialBalance,
      incomeTotal: p?.incomeTotal ?? 0,
      expenseTotal: p?.expenseTotal ?? 0,
      transferInTotal: tIn?.transferInTotal ?? 0,
      transferOutTotal: p?.transferOutTotal ?? 0,
    });

    return {
      id: acc.id,
      userId: acc.userId,
      name: acc.name,
      type: acc.type,
      initialBalance,
      balance,
      archived: acc.archived,
      sortOrder: acc.sortOrder,
      transactionCount: (p?.txCount ?? 0) + (tIn?.txCount ?? 0),
      createdAt: acc.createdAt.toISOString(),
    };
  });
}

export async function getAccountById(userId: string, accountId: string) {
  const db = getDb();
  const [row] = await db
    .select()
    .from(accounts)
    .where(and(eq(accounts.id, accountId), eq(accounts.userId, userId)))
    .limit(1);
  return row ?? null;
}

export async function createAccount(
  userId: string,
  input: { id?: string; name: string; type: AccountType; initialBalance: number }
): Promise<AccountWithBalance> {
  const db = getDb();

  if (input.id) {
    const [existing] = await db
      .select()
      .from(accounts)
      .where(eq(accounts.id, input.id))
      .limit(1);
    if (existing) {
      if (existing.userId !== userId) {
        throw new Error('ID dompet tidak tersedia.');
      }
      const all = await listAccountsWithBalance(userId, { includeArchived: true });
      const found = all.find((a) => a.id === existing.id);
      if (found) return found;
    }
  }

  const [maxOrderRow] = await db
    .select({ maxOrder: sql<string>`coalesce(max(${accounts.sortOrder}), -1)` })
    .from(accounts)
    .where(eq(accounts.userId, userId));

  const nextSortOrder = toInt(maxOrderRow?.maxOrder, -1) + 1;

  const [created] = await db
    .insert(accounts)
    .values({
      ...(input.id ? { id: input.id } : {}),
      userId,
      name: input.name.trim(),
      type: input.type,
      initialBalance: Math.trunc(input.initialBalance),
      sortOrder: nextSortOrder,
    })
    .returning();

  const initialBalance = toInt(created.initialBalance);
  return {
    id: created.id,
    userId: created.userId,
    name: created.name,
    type: created.type,
    initialBalance,
    balance: initialBalance,
    archived: created.archived,
    sortOrder: created.sortOrder,
    transactionCount: 0,
    createdAt: created.createdAt.toISOString(),
  };
}

export async function updateAccount(
  userId: string,
  accountId: string,
  patch: {
    name?: string;
    type?: AccountType;
    initialBalance?: number;
    archived?: boolean;
    sortOrder?: number;
  }
) {
  const db = getDb();
  const existing = await getAccountById(userId, accountId);
  if (!existing) return null;

  const updateValues: Partial<typeof accounts.$inferInsert> = {};
  if (patch.name !== undefined) updateValues.name = patch.name.trim();
  if (patch.type !== undefined) updateValues.type = patch.type;
  if (patch.initialBalance !== undefined)
    updateValues.initialBalance = Math.trunc(patch.initialBalance);
  if (patch.archived !== undefined) updateValues.archived = patch.archived;
  if (patch.sortOrder !== undefined) updateValues.sortOrder = patch.sortOrder;

  const [updated] = await db
    .update(accounts)
    .set(updateValues)
    .where(and(eq(accounts.id, accountId), eq(accounts.userId, userId)))
    .returning();

  return updated ?? null;
}

export async function deleteAccountIfUnused(
  userId: string,
  accountId: string
): Promise<{ status: 'not_found' | 'in_use' | 'deleted' }> {
  const db = getDb();
  const existing = await getAccountById(userId, accountId);
  if (!existing) return { status: 'not_found' };

  const [txUsage] = await db
    .select({ count: sql<string>`count(*)` })
    .from(transactions)
    .where(
      and(
        eq(transactions.userId, userId),
        sql`(${transactions.accountId} = ${accountId} or ${transactions.transferAccountId} = ${accountId})`
      )
    );

  const [recurringUsage] = await db
    .select({ count: sql<string>`count(*)` })
    .from(recurringRules)
    .where(and(eq(recurringRules.userId, userId), eq(recurringRules.accountId, accountId)));

  if (toInt(txUsage?.count) > 0 || toInt(recurringUsage?.count) > 0) {
    return { status: 'in_use' };
  }

  await db
    .delete(accounts)
    .where(and(eq(accounts.id, accountId), eq(accounts.userId, userId)));

  return { status: 'deleted' };
}
