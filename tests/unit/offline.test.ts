import { describe, expect, it } from 'vitest';
import {
  applyOperationToSnapshot,
  computeLocalBudgets,
  computeLocalDashboard,
  computeLocalReport,
  computeLocalTransactions,
} from '@/lib/offline/compute';
import type { OfflineSnapshot, SyncOperation } from '@/lib/offline/types';

const USER_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ACC_CASH = '11111111-1111-4111-8111-111111111111';
const ACC_BANK = '22222222-2222-4222-8222-222222222222';
const CAT_FOOD = '33333333-3333-4333-8333-333333333333';
const CAT_SALARY = '44444444-4444-4444-8444-444444444444';

function makeBaseSnapshot(): OfflineSnapshot {
  return {
    userId: USER_ID,
    userName: 'Budi',
    userEmail: 'budi@duitku.test',
    accounts: [
      {
        id: ACC_CASH,
        userId: USER_ID,
        name: 'Tunai',
        type: 'cash',
        initialBalance: 500_000,
        balance: 500_000,
        archived: false,
        sortOrder: 0,
        transactionCount: 0,
        createdAt: '2026-12-01T00:00:00.000Z',
      },
      {
        id: ACC_BANK,
        userId: USER_ID,
        name: 'BCA',
        type: 'bank',
        initialBalance: 2_000_000,
        balance: 2_000_000,
        archived: false,
        sortOrder: 1,
        transactionCount: 0,
        createdAt: '2026-12-01T00:00:00.000Z',
      },
    ],
    categories: [
      {
        id: CAT_FOOD,
        userId: USER_ID,
        name: 'Makan',
        type: 'expense',
        icon: 'Utensils',
        color: '#EF4444',
        archived: false,
        usageCount: 0,
        createdAt: '2026-12-01T00:00:00.000Z',
      },
      {
        id: CAT_SALARY,
        userId: USER_ID,
        name: 'Gaji',
        type: 'income',
        icon: 'Briefcase',
        color: '#10B981',
        archived: false,
        usageCount: 0,
        createdAt: '2026-12-01T00:00:00.000Z',
      },
    ],
    transactions: [],
    budgets: [],
    recurringRules: [],
    lastAccountId: ACC_CASH,
    syncedAt: '2026-12-01T00:00:00.000Z',
  };
}

function makeOp(
  partial: Omit<SyncOperation, 'opId' | 'userId' | 'createdAt' | 'retryCount'>
): SyncOperation {
  return {
    opId: `op-${Math.random()}`,
    userId: USER_ID,
    createdAt: '2026-12-10T08:00:00.000Z',
    retryCount: 0,
    ...partial,
  };
}

describe('offline compute & mutation engine', () => {
  it('updates wallet balances, category usage, dashboard & reports across offline transactions and transfers', () => {
    let snap = makeBaseSnapshot();

    // 1. Add offline expense
    const tx1 = '55555555-5555-4555-8555-555555555551';
    snap = applyOperationToSnapshot(
      snap,
      makeOp({
        entity: 'transaction',
        action: 'create',
        targetId: tx1,
        payload: {
          accountId: ACC_CASH,
          type: 'expense',
          amount: 120_000,
          categoryId: CAT_FOOD,
          note: 'Makan siang',
          occurredOn: '2026-12-10',
        },
      })
    );

    // 2. Add offline income
    const tx2 = '55555555-5555-4555-8555-555555555552';
    snap = applyOperationToSnapshot(
      snap,
      makeOp({
        entity: 'transaction',
        action: 'create',
        targetId: tx2,
        payload: {
          accountId: ACC_BANK,
          type: 'income',
          amount: 3_000_000,
          categoryId: CAT_SALARY,
          note: 'Bonus akhir tahun',
          occurredOn: '2026-12-11',
        },
      })
    );

    // 3. Add offline transfer from BCA to Tunai
    const tx3 = '55555555-5555-4555-8555-555555555553';
    snap = applyOperationToSnapshot(
      snap,
      makeOp({
        entity: 'transaction',
        action: 'create',
        targetId: tx3,
        payload: {
          accountId: ACC_BANK,
          type: 'transfer',
          amount: 300_000,
          transferAccountId: ACC_CASH,
          note: 'Tarik tunai',
          occurredOn: '2026-12-12',
        },
      })
    );

    const cash = snap.accounts.find((a) => a.id === ACC_CASH)!;
    const bank = snap.accounts.find((a) => a.id === ACC_BANK)!;

    // Cash: 500k - 120k + 300k = 680k
    expect(cash.balance).toBe(680_000);
    // Bank: 2M + 3M - 300k = 4.7M
    expect(bank.balance).toBe(4_700_000);

    const dash = computeLocalDashboard(snap, '2026-12');
    expect(dash.totalBalance).toBe(5_380_000);
    expect(dash.summary.income).toBe(3_000_000);
    expect(dash.summary.expense).toBe(120_000);
    expect(dash.summary.net).toBe(2_880_000);
    expect(dash.recentTransactions).toHaveLength(3);
    expect(dash.categoryBreakdown[0]?.name).toBe('Makan');

    const report = computeLocalReport(snap, {
      preset: 'custom',
      startDate: '2026-12-01',
      endDate: '2026-12-31',
    });
    expect(report.totals.income).toBe(3_000_000);
    expect(report.totals.expense).toBe(120_000);
    expect(report.topExpenses[0]?.id).toBe(tx1);
  });

  it('handles offline wallet/category creation and cascading edits/deletes', () => {
    let snap = makeBaseSnapshot();
    const newWalletId = '66666666-6666-4666-8666-666666666661';
    const newCatId = '77777777-7777-4777-8777-777777777771';
    const txId = '88888888-8888-4888-8888-888888888881';

    snap = applyOperationToSnapshot(
      snap,
      makeOp({
        entity: 'account',
        action: 'create',
        targetId: newWalletId,
        payload: { name: 'GoPay', type: 'ewallet', initialBalance: 250_000 },
      })
    );

    snap = applyOperationToSnapshot(
      snap,
      makeOp({
        entity: 'category',
        action: 'create',
        targetId: newCatId,
        payload: { name: 'Kopi', type: 'expense', icon: 'Coffee', color: '#8B5CF6' },
      })
    );

    snap = applyOperationToSnapshot(
      snap,
      makeOp({
        entity: 'transaction',
        action: 'create',
        targetId: txId,
        payload: {
          accountId: newWalletId,
          type: 'expense',
          amount: 50_000,
          categoryId: newCatId,
          note: 'Es kopi susu',
          occurredOn: '2026-12-15',
        },
      })
    );

    // Rename category offline -> hydrated transaction name should update
    snap = applyOperationToSnapshot(
      snap,
      makeOp({
        entity: 'category',
        action: 'update',
        targetId: newCatId,
        payload: { name: 'Ngopi' },
      })
    );

    const tx = snap.transactions.find((t) => t.id === txId)!;
    expect(tx.accountName).toBe('GoPay');
    expect(tx.categoryName).toBe('Ngopi');
    expect(snap.accounts.find((a) => a.id === newWalletId)!.balance).toBe(200_000);

    // Edit transaction amount offline
    snap = applyOperationToSnapshot(
      snap,
      makeOp({
        entity: 'transaction',
        action: 'update',
        targetId: txId,
        payload: {
          accountId: newWalletId,
          type: 'expense',
          amount: 80_000,
          categoryId: newCatId,
          note: 'Ngopi berdua',
          occurredOn: '2026-12-15',
        },
      })
    );
    expect(snap.accounts.find((a) => a.id === newWalletId)!.balance).toBe(170_000);

    // Filter transactions locally
    const filtered = computeLocalTransactions(snap.transactions, {
      search: 'berdua',
      accountId: newWalletId,
    });
    expect(filtered.totalCount).toBe(1);
    expect(filtered.totals.expense).toBe(80_000);

    // Delete transaction offline -> balance restored
    snap = applyOperationToSnapshot(
      snap,
      makeOp({
        entity: 'transaction',
        action: 'delete',
        targetId: txId,
        payload: {},
      })
    );
    expect(snap.accounts.find((a) => a.id === newWalletId)!.balance).toBe(250_000);
    expect(snap.transactions).toHaveLength(0);
  });

  it('computes budget progress locally after offline budget & transaction ops', () => {
    let snap = makeBaseSnapshot();
    const budgetId = '99999999-9999-4999-8999-999999999991';
    const txId = '99999999-9999-4999-8999-999999999992';

    snap = applyOperationToSnapshot(
      snap,
      makeOp({
        entity: 'budget',
        action: 'upsert',
        targetId: budgetId,
        payload: { categoryId: CAT_FOOD, amount: 100_000 },
      })
    );

    snap = applyOperationToSnapshot(
      snap,
      makeOp({
        entity: 'transaction',
        action: 'create',
        targetId: txId,
        payload: {
          accountId: ACC_CASH,
          type: 'expense',
          amount: 90_000,
          categoryId: CAT_FOOD,
          occurredOn: '2026-12-10',
        },
      })
    );

    const budgets = computeLocalBudgets(snap, '2026-12');
    expect(budgets).toHaveLength(1);
    expect(budgets[0].percent).toBe(90);
    expect(budgets[0].status).toBe('warning');
    expect(budgets[0].remainingAmount).toBe(10_000);
  });
});
