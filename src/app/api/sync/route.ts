import { NextResponse } from 'next/server';
import { requireApiUser } from '@/lib/auth-helpers';
import {
  createAccount,
  deleteAccountIfUnused,
  listAccountsWithBalance,
  updateAccount,
} from '@/lib/data/accounts';
import {
  deleteBudget,
  InvalidBudgetCategoryError,
  listRawBudgetsForSync,
  upsertBudget,
} from '@/lib/data/budgets';
import {
  CategoryDuplicateError,
  createCategory,
  deleteCategoryIfUnused,
  getLastUsedAccountId,
  listCategories,
  updateCategory,
} from '@/lib/data/categories';
import {
  createRecurringRule,
  deleteRecurringRule,
  InvalidRecurringRelationError,
  listRecurringRules,
  processDueRecurringRules,
  toggleRecurringRuleActive,
  updateRecurringRule,
} from '@/lib/data/recurring';
import {
  createTransaction,
  deleteTransaction,
  exportFilteredTransactions,
  InvalidRelationError,
  updateTransaction,
} from '@/lib/data/transactions';
import {
  createAccountSchema,
  createCategorySchema,
  recurringRuleSchema,
  syncBatchSchema,
  transactionSchema,
  updateAccountSchema,
  updateCategorySchema,
  upsertBudgetSchema,
} from '@/lib/validators';
import { z } from 'zod';

const toggleActiveSchema = z.object({ active: z.boolean() });

async function buildSyncSnapshot(user: { id: string; name: string; email: string }) {
  await processDueRecurringRules(user.id);

  const [accounts, categories, transactions, budgets, recurringRules, lastAccountId] =
    await Promise.all([
      listAccountsWithBalance(user.id, { includeArchived: true }),
      listCategories(user.id, { includeArchived: true }),
      exportFilteredTransactions(user.id, {}),
      listRawBudgetsForSync(user.id),
      listRecurringRules(user.id),
      getLastUsedAccountId(user.id),
    ]);

  return {
    userId: user.id,
    userName: user.name,
    userEmail: user.email,
    accounts,
    categories,
    transactions,
    budgets,
    recurringRules,
    lastAccountId,
    syncedAt: new Date().toISOString(),
  };
}

export async function GET() {
  const authResult = await requireApiUser();
  if (authResult.errorResponse) return authResult.errorResponse;

  try {
    const snapshot = await buildSyncSnapshot(authResult.user);
    return NextResponse.json({ snapshot });
  } catch {
    return NextResponse.json(
      { error: 'Gagal memuat data sinkronisasi.' },
      { status: 500 }
    );
  }
}

interface OpResult {
  opId: string;
  ok: boolean;
  permanent?: boolean;
  error?: string;
}

export async function POST(request: Request) {
  const authResult = await requireApiUser();
  if (authResult.errorResponse) return authResult.errorResponse;
  const userId = authResult.user.id;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'Format permintaan sinkronisasi tidak valid.' },
      { status: 400 }
    );
  }

  const parsed = syncBatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Data sinkronisasi tidak valid.' },
      { status: 400 }
    );
  }

  const results: OpResult[] = [];

  for (const op of parsed.data.operations) {
    try {
      if (op.entity === 'account') {
        if (op.action === 'create') {
          const v = createAccountSchema.safeParse({ ...op.payload, id: op.targetId });
          if (!v.success) {
            results.push({
              opId: op.opId,
              ok: false,
              permanent: true,
              error: v.error.issues[0]?.message ?? 'Data dompet tidak valid.',
            });
            continue;
          }
          await createAccount(userId, { ...v.data, id: op.targetId });
          results.push({ opId: op.opId, ok: true });
        } else if (op.action === 'update') {
          const v = updateAccountSchema.safeParse(op.payload);
          if (!v.success) {
            results.push({
              opId: op.opId,
              ok: false,
              permanent: true,
              error: v.error.issues[0]?.message ?? 'Data pembaruan dompet tidak valid.',
            });
            continue;
          }
          const updated = await updateAccount(userId, op.targetId, v.data);
          if (!updated) {
            results.push({
              opId: op.opId,
              ok: false,
              permanent: true,
              error: 'Dompet tidak ditemukan di server.',
            });
            continue;
          }
          results.push({ opId: op.opId, ok: true });
        } else if (op.action === 'delete') {
          const del = await deleteAccountIfUnused(userId, op.targetId);
          if (del.status === 'in_use') {
            results.push({
              opId: op.opId,
              ok: false,
              permanent: true,
              error: 'Dompet tidak dapat dihapus karena memiliki transaksi.',
            });
            continue;
          }
          results.push({ opId: op.opId, ok: true });
        }
      } else if (op.entity === 'category') {
        if (op.action === 'create') {
          const v = createCategorySchema.safeParse({ ...op.payload, id: op.targetId });
          if (!v.success) {
            results.push({
              opId: op.opId,
              ok: false,
              permanent: true,
              error: v.error.issues[0]?.message ?? 'Data kategori tidak valid.',
            });
            continue;
          }
          await createCategory(userId, { ...v.data, id: op.targetId });
          results.push({ opId: op.opId, ok: true });
        } else if (op.action === 'update') {
          const v = updateCategorySchema.safeParse(op.payload);
          if (!v.success) {
            results.push({
              opId: op.opId,
              ok: false,
              permanent: true,
              error: v.error.issues[0]?.message ?? 'Data pembaruan kategori tidak valid.',
            });
            continue;
          }
          const updated = await updateCategory(userId, op.targetId, v.data);
          if (!updated) {
            results.push({
              opId: op.opId,
              ok: false,
              permanent: true,
              error: 'Kategori tidak ditemukan di server.',
            });
            continue;
          }
          results.push({ opId: op.opId, ok: true });
        } else if (op.action === 'delete') {
          const del = await deleteCategoryIfUnused(userId, op.targetId);
          if (del.status === 'in_use') {
            results.push({
              opId: op.opId,
              ok: false,
              permanent: true,
              error: 'Kategori tidak dapat dihapus karena sudah digunakan.',
            });
            continue;
          }
          results.push({ opId: op.opId, ok: true });
        }
      } else if (op.entity === 'transaction') {
        if (op.action === 'create') {
          const v = transactionSchema.safeParse({ ...op.payload, id: op.targetId });
          if (!v.success) {
            results.push({
              opId: op.opId,
              ok: false,
              permanent: true,
              error: v.error.issues[0]?.message ?? 'Data transaksi tidak valid.',
            });
            continue;
          }
          const recurringRuleId =
            typeof op.payload.recurringRuleId === 'string'
              ? op.payload.recurringRuleId
              : null;
          await createTransaction(userId, {
            ...v.data,
            id: op.targetId,
            recurringRuleId,
          });
          results.push({ opId: op.opId, ok: true });
        } else if (op.action === 'update') {
          const v = transactionSchema.safeParse(op.payload);
          if (!v.success) {
            results.push({
              opId: op.opId,
              ok: false,
              permanent: true,
              error: v.error.issues[0]?.message ?? 'Data pembaruan transaksi tidak valid.',
            });
            continue;
          }
          const updated = await updateTransaction(userId, op.targetId, v.data);
          if (!updated) {
            results.push({
              opId: op.opId,
              ok: false,
              permanent: true,
              error: 'Transaksi tidak ditemukan di server.',
            });
            continue;
          }
          results.push({ opId: op.opId, ok: true });
        } else if (op.action === 'delete') {
          await deleteTransaction(userId, op.targetId);
          results.push({ opId: op.opId, ok: true });
        }
      } else if (op.entity === 'budget') {
        if (op.action === 'upsert' || op.action === 'create' || op.action === 'update') {
          const v = upsertBudgetSchema.safeParse({ ...op.payload, id: op.targetId });
          if (!v.success) {
            results.push({
              opId: op.opId,
              ok: false,
              permanent: true,
              error: v.error.issues[0]?.message ?? 'Data anggaran tidak valid.',
            });
            continue;
          }
          await upsertBudget(userId, { ...v.data, id: op.targetId });
          results.push({ opId: op.opId, ok: true });
        } else if (op.action === 'delete') {
          await deleteBudget(userId, op.targetId);
          results.push({ opId: op.opId, ok: true });
        }
      } else if (op.entity === 'recurring') {
        if (op.action === 'create') {
          const v = recurringRuleSchema.safeParse({ ...op.payload, id: op.targetId });
          if (!v.success) {
            results.push({
              opId: op.opId,
              ok: false,
              permanent: true,
              error: v.error.issues[0]?.message ?? 'Data jadwal berulang tidak valid.',
            });
            continue;
          }
          await createRecurringRule(userId, { ...v.data, id: op.targetId });
          results.push({ opId: op.opId, ok: true });
        } else if (op.action === 'update') {
          if (
            Object.keys(op.payload).length === 1 &&
            'active' in op.payload
          ) {
            const tv = toggleActiveSchema.safeParse(op.payload);
            if (!tv.success) {
              results.push({
                opId: op.opId,
                ok: false,
                permanent: true,
                error: 'Status aktif jadwal berulang tidak valid.',
              });
              continue;
            }
            const updated = await toggleRecurringRuleActive(
              userId,
              op.targetId,
              tv.data.active
            );
            if (!updated) {
              results.push({
                opId: op.opId,
                ok: false,
                permanent: true,
                error: 'Jadwal berulang tidak ditemukan di server.',
              });
              continue;
            }
            results.push({ opId: op.opId, ok: true });
          } else {
            const v = recurringRuleSchema.safeParse(op.payload);
            if (!v.success) {
              results.push({
                opId: op.opId,
                ok: false,
                permanent: true,
                error: v.error.issues[0]?.message ?? 'Data pembaruan jadwal berulang tidak valid.',
              });
              continue;
            }
            const updated = await updateRecurringRule(userId, op.targetId, v.data);
            if (!updated) {
              results.push({
                opId: op.opId,
                ok: false,
                permanent: true,
                error: 'Jadwal berulang tidak ditemukan di server.',
              });
              continue;
            }
            results.push({ opId: op.opId, ok: true });
          }
        } else if (op.action === 'delete') {
          await deleteRecurringRule(userId, op.targetId);
          results.push({ opId: op.opId, ok: true });
        }
      }
    } catch (err) {
      if (
        err instanceof InvalidRelationError ||
        err instanceof CategoryDuplicateError ||
        err instanceof InvalidBudgetCategoryError ||
        err instanceof InvalidRecurringRelationError
      ) {
        results.push({
          opId: op.opId,
          ok: false,
          permanent: true,
          error: err.message,
        });
      } else {
        results.push({
          opId: op.opId,
          ok: false,
          permanent: false,
          error: 'Terjadi gangguan sementara pada server.',
        });
      }
    }
  }

  try {
    const snapshot = await buildSyncSnapshot(authResult.user);
    return NextResponse.json({ results, snapshot });
  } catch {
    return NextResponse.json(
      { results, snapshot: null, error: 'Gagal memuat ulang data setelah sinkronisasi.' },
      { status: 207 }
    );
  }
}
