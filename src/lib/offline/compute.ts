import type { AccountType, AccountWithBalance } from '@/lib/data/accounts';
import type { BudgetProgressItem, BudgetStatus } from '@/lib/data/budgets';
import type { CategoryItem, CategoryType } from '@/lib/data/categories';
import type {
  CategoryBreakdownItem,
  DailyExpensePoint,
  DashboardData,
  ReportData,
  ReportPreset,
} from '@/lib/data/reports';
import type {
  TransactionFilters,
  TransactionListItem,
  TransactionType,
} from '@/lib/data/transactions';
import {
  computeInitialNextRunOn,
  formatMonthLabel,
  getDaysInMonth,
  getJakartaCurrentMonth,
  getJakartaMonthBounds,
  getJakartaToday,
  getWeekdayOfDate,
  isValidDateString,
  isValidMonthString,
  listMonthsInRange,
  shiftMonth,
} from '@/lib/date';
import type { OfflineSnapshot, SyncOperation } from './types';

function calculateBalance(params: {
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

function calcBudgetStatus(spentAmount: number, limitAmount: number): {
  spentAmount: number;
  limitAmount: number;
  remainingAmount: number;
  overageAmount: number;
  percent: number;
  status: BudgetStatus;
} {
  const spent = Math.max(0, Math.trunc(spentAmount));
  const limit = Math.max(1, Math.trunc(limitAmount));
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

function calcDeltaPercent(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return Math.round(((current - previous) / Math.abs(previous)) * 100);
}

export function recomputeSnapshotDerivedFields(
  snapshot: OfflineSnapshot
): OfflineSnapshot {
  const accountMap = new Map(snapshot.accounts.map((a) => [a.id, a]));
  const categoryMap = new Map(snapshot.categories.map((c) => [c.id, c]));

  const hydratedTransactions = snapshot.transactions
    .map((tx) => {
      const acc = accountMap.get(tx.accountId);
      const destAcc = tx.transferAccountId
        ? accountMap.get(tx.transferAccountId)
        : undefined;
      const cat = tx.categoryId ? categoryMap.get(tx.categoryId) : undefined;
      return {
        ...tx,
        accountName: acc?.name ?? tx.accountName ?? 'Dompet',
        transferAccountName: tx.transferAccountId
          ? destAcc?.name ?? tx.transferAccountName ?? 'Dompet'
          : null,
        categoryName: tx.categoryId
          ? cat?.name ?? tx.categoryName ?? null
          : null,
        categoryIcon: tx.categoryId
          ? cat?.icon ?? tx.categoryIcon ?? null
          : null,
        categoryColor: tx.categoryId
          ? cat?.color ?? tx.categoryColor ?? null
          : null,
      };
    })
    .sort((a, b) => {
      const dateCmp = b.occurredOn.localeCompare(a.occurredOn);
      if (dateCmp !== 0) return dateCmp;
      return b.createdAt.localeCompare(a.createdAt);
    });

  const primaryStats = new Map<
    string,
    { income: number; expense: number; transferOut: number; count: number }
  >();
  const transferInStats = new Map<string, { transferIn: number; count: number }>();
  const catTxUsage = new Map<string, number>();

  for (const tx of hydratedTransactions) {
    const p = primaryStats.get(tx.accountId) ?? {
      income: 0,
      expense: 0,
      transferOut: 0,
      count: 0,
    };
    if (tx.type === 'income') p.income += tx.amount;
    else if (tx.type === 'expense') p.expense += tx.amount;
    else if (tx.type === 'transfer') p.transferOut += tx.amount;
    p.count += 1;
    primaryStats.set(tx.accountId, p);

    if (tx.type === 'transfer' && tx.transferAccountId) {
      const tIn = transferInStats.get(tx.transferAccountId) ?? {
        transferIn: 0,
        count: 0,
      };
      tIn.transferIn += tx.amount;
      tIn.count += 1;
      transferInStats.set(tx.transferAccountId, tIn);
    }

    if (tx.categoryId) {
      catTxUsage.set(tx.categoryId, (catTxUsage.get(tx.categoryId) ?? 0) + 1);
    }
  }

  const recomputedAccounts: AccountWithBalance[] = snapshot.accounts
    .map((acc) => {
      const p = primaryStats.get(acc.id);
      const tIn = transferInStats.get(acc.id);
      return {
        ...acc,
        balance: calculateBalance({
          initialBalance: acc.initialBalance,
          incomeTotal: p?.income ?? 0,
          expenseTotal: p?.expense ?? 0,
          transferInTotal: tIn?.transferIn ?? 0,
          transferOutTotal: p?.transferOut ?? 0,
        }),
        transactionCount: (p?.count ?? 0) + (tIn?.count ?? 0),
      };
    })
    .sort((a, b) => {
      if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
      return a.createdAt.localeCompare(b.createdAt);
    });

  const catBudgetUsage = new Map<string, number>();
  for (const b of snapshot.budgets) {
    catBudgetUsage.set(b.categoryId, (catBudgetUsage.get(b.categoryId) ?? 0) + 1);
  }

  const catRecurringUsage = new Map<string, number>();
  const hydratedRules = snapshot.recurringRules
    .map((r) => {
      catRecurringUsage.set(
        r.categoryId,
        (catRecurringUsage.get(r.categoryId) ?? 0) + 1
      );
      const acc = accountMap.get(r.accountId);
      const cat = categoryMap.get(r.categoryId);
      return {
        ...r,
        accountName: acc?.name ?? r.accountName ?? 'Dompet',
        categoryName: cat?.name ?? r.categoryName ?? 'Kategori',
        categoryIcon: cat?.icon ?? r.categoryIcon ?? 'Tag',
        categoryColor: cat?.color ?? r.categoryColor ?? '#64748B',
      };
    })
    .sort((a, b) => {
      if (a.active !== b.active) return a.active ? -1 : 1;
      return b.createdAt.localeCompare(a.createdAt);
    });

  const recomputedCategories: CategoryItem[] = snapshot.categories
    .map((cat) => ({
      ...cat,
      usageCount:
        (catTxUsage.get(cat.id) ?? 0) +
        (catBudgetUsage.get(cat.id) ?? 0) +
        (catRecurringUsage.get(cat.id) ?? 0),
    }))
    .sort((a, b) => {
      if (b.usageCount !== a.usageCount) return b.usageCount - a.usageCount;
      return a.name.localeCompare(b.name, 'id');
    });

  return {
    ...snapshot,
    accounts: recomputedAccounts,
    categories: recomputedCategories,
    transactions: hydratedTransactions,
    recurringRules: hydratedRules,
  };
}

export function applyOperationToSnapshot(
  snapshot: OfflineSnapshot,
  op: SyncOperation
): OfflineSnapshot {
  const nowIso = op.createdAt || new Date().toISOString();
  const payload = op.payload;
  const next: OfflineSnapshot = {
    ...snapshot,
    accounts: [...snapshot.accounts],
    categories: [...snapshot.categories],
    transactions: [...snapshot.transactions],
    budgets: [...snapshot.budgets],
    recurringRules: [...snapshot.recurringRules],
  };

  if (op.entity === 'transaction') {
    if (op.action === 'create') {
      const accountId = String(payload.accountId ?? '');
      const type = (payload.type as TransactionType) ?? 'expense';
      const amount = Math.trunc(Number(payload.amount ?? 0));
      const categoryId =
        type === 'transfer' ? null : (payload.categoryId as string | null) ?? null;
      const transferAccountId =
        type === 'transfer'
          ? (payload.transferAccountId as string | null) ?? null
          : null;
      const note = (payload.note as string | null) ?? null;
      const occurredOn = String(payload.occurredOn ?? getJakartaToday());
      const recurringRuleId =
        (payload.recurringRuleId as string | null) ?? null;

      if (!next.transactions.some((t) => t.id === op.targetId)) {
        next.transactions.unshift({
          id: op.targetId,
          userId: snapshot.userId,
          accountId,
          accountName: 'Dompet',
          type,
          amount,
          categoryId,
          categoryName: null,
          categoryIcon: null,
          categoryColor: null,
          transferAccountId,
          transferAccountName: null,
          note,
          occurredOn,
          recurringRuleId,
          createdAt: nowIso,
          updatedAt: nowIso,
        });
      }
      next.lastAccountId = accountId || next.lastAccountId;
    } else if (op.action === 'update') {
      next.transactions = next.transactions.map((tx) => {
        if (tx.id !== op.targetId) return tx;
        const type = (payload.type as TransactionType) ?? tx.type;
        return {
          ...tx,
          accountId: String(payload.accountId ?? tx.accountId),
          type,
          amount: Math.trunc(Number(payload.amount ?? tx.amount)),
          categoryId:
            type === 'transfer'
              ? null
              : (payload.categoryId as string | null) ?? null,
          transferAccountId:
            type === 'transfer'
              ? (payload.transferAccountId as string | null) ?? null
              : null,
          note:
            'note' in payload ? ((payload.note as string | null) ?? null) : tx.note,
          occurredOn: String(payload.occurredOn ?? tx.occurredOn),
          updatedAt: nowIso,
        };
      });
    } else if (op.action === 'delete') {
      next.transactions = next.transactions.filter((tx) => tx.id !== op.targetId);
    }
  } else if (op.entity === 'account') {
    if (op.action === 'create') {
      if (!next.accounts.some((a) => a.id === op.targetId)) {
        const maxOrder = next.accounts.reduce(
          (max, a) => Math.max(max, a.sortOrder),
          -1
        );
        const initialBalance = Math.trunc(Number(payload.initialBalance ?? 0));
        next.accounts.push({
          id: op.targetId,
          userId: snapshot.userId,
          name: String(payload.name ?? 'Dompet'),
          type: (payload.type as AccountType) ?? 'bank',
          initialBalance,
          balance: initialBalance,
          archived: false,
          sortOrder: maxOrder + 1,
          transactionCount: 0,
          createdAt: nowIso,
        });
      }
    } else if (op.action === 'update') {
      next.accounts = next.accounts.map((acc) => {
        if (acc.id !== op.targetId) return acc;
        return {
          ...acc,
          name: payload.name !== undefined ? String(payload.name) : acc.name,
          type:
            payload.type !== undefined
              ? (payload.type as AccountType)
              : acc.type,
          initialBalance:
            payload.initialBalance !== undefined
              ? Math.trunc(Number(payload.initialBalance))
              : acc.initialBalance,
          archived:
            payload.archived !== undefined
              ? Boolean(payload.archived)
              : acc.archived,
          sortOrder:
            payload.sortOrder !== undefined
              ? Math.trunc(Number(payload.sortOrder))
              : acc.sortOrder,
        };
      });
    } else if (op.action === 'delete') {
      next.accounts = next.accounts.filter((a) => a.id !== op.targetId);
    }
  } else if (op.entity === 'category') {
    if (op.action === 'create') {
      if (!next.categories.some((c) => c.id === op.targetId)) {
        next.categories.push({
          id: op.targetId,
          userId: snapshot.userId,
          name: String(payload.name ?? 'Kategori'),
          type: (payload.type as CategoryType) ?? 'expense',
          icon: String(payload.icon ?? 'Tag'),
          color: String(payload.color ?? '#64748B'),
          archived: false,
          usageCount: 0,
          createdAt: nowIso,
        });
      }
    } else if (op.action === 'update') {
      next.categories = next.categories.map((cat) => {
        if (cat.id !== op.targetId) return cat;
        return {
          ...cat,
          name: payload.name !== undefined ? String(payload.name) : cat.name,
          icon: payload.icon !== undefined ? String(payload.icon) : cat.icon,
          color: payload.color !== undefined ? String(payload.color) : cat.color,
          archived:
            payload.archived !== undefined
              ? Boolean(payload.archived)
              : cat.archived,
        };
      });
    } else if (op.action === 'delete') {
      next.categories = next.categories.filter((c) => c.id !== op.targetId);
    }
  } else if (op.entity === 'budget') {
    if (op.action === 'upsert' || op.action === 'create' || op.action === 'update') {
      const categoryId = String(payload.categoryId ?? '');
      const amount = Math.trunc(Number(payload.amount ?? 0));
      const existingIdx = next.budgets.findIndex(
        (b) => b.categoryId === categoryId || b.id === op.targetId
      );
      if (existingIdx >= 0) {
        next.budgets[existingIdx] = {
          ...next.budgets[existingIdx],
          amount,
        };
      } else {
        next.budgets.push({
          id: op.targetId,
          categoryId,
          amount,
          createdAt: nowIso,
        });
      }
    } else if (op.action === 'delete') {
      next.budgets = next.budgets.filter((b) => b.id !== op.targetId);
    }
  } else if (op.entity === 'recurring') {
    if (op.action === 'create') {
      if (!next.recurringRules.some((r) => r.id === op.targetId)) {
        const frequency = (payload.frequency as 'weekly' | 'monthly') ?? 'monthly';
        const startOn = String(payload.startOn ?? getJakartaToday());
        const dayOfMonth =
          frequency === 'monthly'
            ? (payload.dayOfMonth as number | null) ?? Number(startOn.slice(8, 10))
            : null;
        const weekday =
          frequency === 'weekly'
            ? (payload.weekday as number | null) ?? getWeekdayOfDate(startOn)
            : null;
        const nextRunOn = computeInitialNextRunOn({
          startOn,
          frequency,
          dayOfMonth,
          weekday,
        });
        next.recurringRules.push({
          id: op.targetId,
          userId: snapshot.userId,
          accountId: String(payload.accountId ?? ''),
          accountName: 'Dompet',
          categoryId: String(payload.categoryId ?? ''),
          categoryName: 'Kategori',
          categoryIcon: 'Tag',
          categoryColor: '#64748B',
          type: (payload.type as 'income' | 'expense') ?? 'expense',
          amount: Math.trunc(Number(payload.amount ?? 0)),
          note: (payload.note as string | null) ?? null,
          frequency,
          dayOfMonth,
          weekday,
          startOn,
          nextRunOn,
          active: payload.active !== undefined ? Boolean(payload.active) : true,
          createdAt: nowIso,
        });
      }
    } else if (op.action === 'update') {
      next.recurringRules = next.recurringRules.map((rule) => {
        if (rule.id !== op.targetId) return rule;
        if (Object.keys(payload).length === 1 && 'active' in payload) {
          return { ...rule, active: Boolean(payload.active) };
        }
        const frequency =
          (payload.frequency as 'weekly' | 'monthly') ?? rule.frequency;
        const startOn = String(payload.startOn ?? rule.startOn);
        const dayOfMonth =
          frequency === 'monthly'
            ? (payload.dayOfMonth as number | null) ?? Number(startOn.slice(8, 10))
            : null;
        const weekday =
          frequency === 'weekly'
            ? (payload.weekday as number | null) ?? getWeekdayOfDate(startOn)
            : null;
        const scheduleChanged =
          rule.frequency !== frequency ||
          rule.dayOfMonth !== dayOfMonth ||
          rule.weekday !== weekday ||
          rule.startOn !== startOn;
        return {
          ...rule,
          accountId: String(payload.accountId ?? rule.accountId),
          categoryId: String(payload.categoryId ?? rule.categoryId),
          type: (payload.type as 'income' | 'expense') ?? rule.type,
          amount: Math.trunc(Number(payload.amount ?? rule.amount)),
          note:
            'note' in payload ? ((payload.note as string | null) ?? null) : rule.note,
          frequency,
          dayOfMonth,
          weekday,
          startOn,
          nextRunOn: scheduleChanged
            ? computeInitialNextRunOn({ startOn, frequency, dayOfMonth, weekday })
            : rule.nextRunOn,
          active:
            payload.active !== undefined ? Boolean(payload.active) : rule.active,
        };
      });
    } else if (op.action === 'delete') {
      next.recurringRules = next.recurringRules.filter((r) => r.id !== op.targetId);
    }
  }

  return recomputeSnapshotDerivedFields(next);
}

export function computeLocalTransactions(
  allTransactions: TransactionListItem[],
  filters: TransactionFilters = {}
): {
  items: TransactionListItem[];
  totalCount: number;
  page: number;
  limit: number;
  hasMore: boolean;
  totals: { income: number; expense: number; net: number };
} {
  const page = Math.max(1, filters.page ?? 1);
  const limit = Math.min(10_000, Math.max(1, filters.limit ?? 30));
  const searchLower = filters.search?.trim().toLowerCase() ?? '';
  const monthBounds =
    filters.month && isValidMonthString(filters.month)
      ? getJakartaMonthBounds(filters.month)
      : null;

  const filtered = allTransactions.filter((tx) => {
    if (monthBounds) {
      if (
        tx.occurredOn < monthBounds.startDate ||
        tx.occurredOn > monthBounds.endDateInclusive
      ) {
        return false;
      }
    }
    if (filters.startDate && isValidDateString(filters.startDate)) {
      if (tx.occurredOn < filters.startDate) return false;
    }
    if (filters.endDate && isValidDateString(filters.endDate)) {
      if (tx.occurredOn > filters.endDate) return false;
    }
    if (filters.accountId) {
      if (
        tx.accountId !== filters.accountId &&
        tx.transferAccountId !== filters.accountId
      ) {
        return false;
      }
    }
    if (filters.categoryId) {
      if (tx.categoryId !== filters.categoryId) return false;
    }
    if (filters.type) {
      if (tx.type !== filters.type) return false;
    }
    if (searchLower) {
      const noteMatch = (tx.note ?? '').toLowerCase().includes(searchLower);
      const catMatch = (tx.categoryName ?? '').toLowerCase().includes(searchLower);
      if (!noteMatch && !catMatch) return false;
    }
    return true;
  });

  filtered.sort((a, b) => {
    const dateCmp = b.occurredOn.localeCompare(a.occurredOn);
    if (dateCmp !== 0) return dateCmp;
    return b.createdAt.localeCompare(a.createdAt);
  });

  let income = 0;
  let expense = 0;
  for (const tx of filtered) {
    if (tx.type === 'income') income += tx.amount;
    else if (tx.type === 'expense') expense += tx.amount;
  }

  const offset = (page - 1) * limit;
  const items = filtered.slice(offset, offset + limit);

  return {
    items,
    totalCount: filtered.length,
    page,
    limit,
    hasMore: offset + items.length < filtered.length,
    totals: {
      income,
      expense,
      net: income - expense,
    },
  };
}

export function computeLocalBudgets(
  snapshot: OfflineSnapshot,
  monthStr: string = getJakartaCurrentMonth()
): BudgetProgressItem[] {
  const bounds = getJakartaMonthBounds(monthStr);
  if (!bounds) return [];

  const catMap = new Map(snapshot.categories.map((c) => [c.id, c]));
  const spentMap = new Map<string, number>();

  for (const tx of snapshot.transactions) {
    if (
      tx.type === 'expense' &&
      tx.categoryId &&
      tx.occurredOn >= bounds.startDate &&
      tx.occurredOn <= bounds.endDateInclusive
    ) {
      spentMap.set(
        tx.categoryId,
        (spentMap.get(tx.categoryId) ?? 0) + tx.amount
      );
    }
  }

  return snapshot.budgets
    .map((b) => {
      const cat = catMap.get(b.categoryId);
      const spentAmount = spentMap.get(b.categoryId) ?? 0;
      const calc = calcBudgetStatus(spentAmount, b.amount);
      return {
        id: b.id,
        categoryId: b.categoryId,
        categoryName: cat?.name ?? 'Kategori',
        categoryIcon: cat?.icon ?? 'Tag',
        categoryColor: cat?.color ?? '#64748B',
        ...calc,
      };
    })
    .sort((a, b) => b.percent - a.percent);
}

export function computeLocalDashboard(
  snapshot: OfflineSnapshot,
  requestedMonth?: string
): DashboardData {
  const recomputed = recomputeSnapshotDerivedFields(snapshot);
  const month =
    requestedMonth && isValidMonthString(requestedMonth)
      ? requestedMonth
      : getJakartaCurrentMonth();
  const prevMonth = shiftMonth(month, -1);

  const bounds = getJakartaMonthBounds(month)!;
  const prevBounds = getJakartaMonthBounds(prevMonth)!;

  const activeAccounts = recomputed.accounts.filter((a) => !a.archived);
  const totalBalance = activeAccounts.reduce((sum, a) => sum + a.balance, 0);

  let income = 0;
  let expense = 0;
  let prevIncome = 0;
  let prevExpense = 0;

  const dailyMap = new Map<string, number>();
  const catExpenseMap = new Map<string, number>();

  for (const tx of recomputed.transactions) {
    if (
      tx.occurredOn >= bounds.startDate &&
      tx.occurredOn <= bounds.endDateInclusive
    ) {
      if (tx.type === 'income') {
        income += tx.amount;
      } else if (tx.type === 'expense') {
        expense += tx.amount;
        dailyMap.set(tx.occurredOn, (dailyMap.get(tx.occurredOn) ?? 0) + tx.amount);
        if (tx.categoryId) {
          catExpenseMap.set(
            tx.categoryId,
            (catExpenseMap.get(tx.categoryId) ?? 0) + tx.amount
          );
        }
      }
    } else if (
      tx.occurredOn >= prevBounds.startDate &&
      tx.occurredOn <= prevBounds.endDateInclusive
    ) {
      if (tx.type === 'income') prevIncome += tx.amount;
      else if (tx.type === 'expense') prevExpense += tx.amount;
    }
  }

  const net = income - expense;
  const prevNet = prevIncome - prevExpense;

  const [yearNum, monthNum] = month.split('-').map(Number);
  const daysInMonth = getDaysInMonth(yearNum, monthNum);
  const dailyExpenses: DailyExpensePoint[] = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const dayStr = String(d).padStart(2, '0');
    const fullDate = `${month}-${dayStr}`;
    dailyExpenses.push({
      day: String(d),
      date: fullDate,
      amount: dailyMap.get(fullDate) ?? 0,
    });
  }

  const catMap = new Map(recomputed.categories.map((c) => [c.id, c]));
  const categoryBreakdown: CategoryBreakdownItem[] = Array.from(
    catExpenseMap.entries()
  )
    .map(([categoryId, amount]) => {
      const cat = catMap.get(categoryId);
      return {
        categoryId,
        name: cat?.name ?? 'Kategori',
        icon: cat?.icon ?? 'Tag',
        color: cat?.color ?? '#64748B',
        amount,
        percent: expense > 0 ? Math.round((amount * 100) / expense) : 0,
      };
    })
    .filter((c) => c.amount > 0)
    .sort((a, b) => b.amount - a.amount);

  const recentRes = computeLocalTransactions(recomputed.transactions, {
    month,
    page: 1,
    limit: 5,
  });
  const budgetsList = computeLocalBudgets(recomputed, month);

  return {
    month,
    monthLabel: formatMonthLabel(month),
    totalBalance,
    accounts: activeAccounts.map((a) => ({
      id: a.id,
      name: a.name,
      type: a.type,
      balance: a.balance,
    })),
    summary: {
      income,
      expense,
      net,
      prevIncome,
      prevExpense,
      prevNet,
      incomeDeltaPercent: calcDeltaPercent(income, prevIncome),
      expenseDeltaPercent: calcDeltaPercent(expense, prevExpense),
      netDeltaPercent: calcDeltaPercent(net, prevNet),
    },
    dailyExpenses,
    categoryBreakdown,
    recentTransactions: recentRes.items,
    budgets: budgetsList,
  };
}

function resolveLocalReportRange(params: {
  preset?: string;
  startDate?: string;
  endDate?: string;
}): { preset: ReportPreset; startDate: string; endDate: string } {
  const currentMonth = getJakartaCurrentMonth();
  const currentBounds = getJakartaMonthBounds(currentMonth)!;

  if (
    params.preset === 'custom' &&
    params.startDate &&
    params.endDate &&
    isValidDateString(params.startDate) &&
    isValidDateString(params.endDate) &&
    params.startDate <= params.endDate
  ) {
    return {
      preset: 'custom',
      startDate: params.startDate,
      endDate: params.endDate,
    };
  }

  if (params.preset === '3m') {
    return {
      preset: '3m',
      startDate: `${shiftMonth(currentMonth, -2)}-01`,
      endDate: currentBounds.endDateInclusive,
    };
  }
  if (params.preset === '6m') {
    return {
      preset: '6m',
      startDate: `${shiftMonth(currentMonth, -5)}-01`,
      endDate: currentBounds.endDateInclusive,
    };
  }
  if (params.preset === '12m') {
    return {
      preset: '12m',
      startDate: `${shiftMonth(currentMonth, -11)}-01`,
      endDate: currentBounds.endDateInclusive,
    };
  }

  return {
    preset: 'this_month',
    startDate: currentBounds.startDate,
    endDate: currentBounds.endDateInclusive,
  };
}

function countDaysInclusive(startDate: string, endDate: string): number {
  const [sy, sm, sd] = startDate.split('-').map(Number);
  const [ey, em, ed] = endDate.split('-').map(Number);
  const startMs = Date.UTC(sy, sm - 1, sd);
  const endMs = Date.UTC(ey, em - 1, ed);
  return Math.max(1, Math.floor((endMs - startMs) / 86_400_000) + 1);
}

export function computeLocalReport(
  snapshot: OfflineSnapshot,
  params: { preset?: string; startDate?: string; endDate?: string } = {}
): ReportData {
  const recomputed = recomputeSnapshotDerivedFields(snapshot);
  const { preset, startDate, endDate } = resolveLocalReportRange(params);
  const daysCount = countDaysInclusive(startDate, endDate);

  let income = 0;
  let expense = 0;

  const monthlyMap = new Map<string, { income: number; expense: number }>();
  const expenseCatMap = new Map<string, number>();
  const incomeCatMap = new Map<string, number>();
  const expenseItems: TransactionListItem[] = [];

  for (const tx of recomputed.transactions) {
    if (tx.occurredOn < startDate || tx.occurredOn > endDate) continue;
    const m = tx.occurredOn.slice(0, 7);
    const mEntry = monthlyMap.get(m) ?? { income: 0, expense: 0 };

    if (tx.type === 'income') {
      income += tx.amount;
      mEntry.income += tx.amount;
      if (tx.categoryId) {
        incomeCatMap.set(
          tx.categoryId,
          (incomeCatMap.get(tx.categoryId) ?? 0) + tx.amount
        );
      }
    } else if (tx.type === 'expense') {
      expense += tx.amount;
      mEntry.expense += tx.amount;
      expenseItems.push(tx);
      if (tx.categoryId) {
        expenseCatMap.set(
          tx.categoryId,
          (expenseCatMap.get(tx.categoryId) ?? 0) + tx.amount
        );
      }
    }

    monthlyMap.set(m, mEntry);
  }

  const monthsList = listMonthsInRange(startDate.slice(0, 7), endDate.slice(0, 7));
  const monthlySeries = monthsList.map((m) => {
    const val = monthlyMap.get(m);
    return {
      month: m,
      label: formatMonthLabel(m),
      income: val?.income ?? 0,
      expense: val?.expense ?? 0,
    };
  });

  const catMap = new Map(recomputed.categories.map((c) => [c.id, c]));

  const expenseByCategory: CategoryBreakdownItem[] = Array.from(
    expenseCatMap.entries()
  )
    .map(([categoryId, amount]) => {
      const cat = catMap.get(categoryId);
      return {
        categoryId,
        name: cat?.name ?? 'Kategori',
        icon: cat?.icon ?? 'Tag',
        color: cat?.color ?? '#64748B',
        amount,
        percent: expense > 0 ? Math.round((amount * 100) / expense) : 0,
      };
    })
    .filter((c) => c.amount > 0)
    .sort((a, b) => b.amount - a.amount);

  const incomeByCategory: CategoryBreakdownItem[] = Array.from(
    incomeCatMap.entries()
  )
    .map(([categoryId, amount]) => {
      const cat = catMap.get(categoryId);
      return {
        categoryId,
        name: cat?.name ?? 'Kategori',
        icon: cat?.icon ?? 'Tag',
        color: cat?.color ?? '#64748B',
        amount,
        percent: income > 0 ? Math.round((amount * 100) / income) : 0,
      };
    })
    .filter((c) => c.amount > 0)
    .sort((a, b) => b.amount - a.amount);

  const topExpenses = expenseItems
    .sort((a, b) => {
      if (b.amount !== a.amount) return b.amount - a.amount;
      return b.occurredOn.localeCompare(a.occurredOn);
    })
    .slice(0, 5);

  return {
    preset,
    startDate,
    endDate,
    daysCount,
    totals: {
      income,
      expense,
      net: income - expense,
      avgDailyExpense: Math.round(expense / daysCount),
    },
    monthlySeries,
    expenseByCategory,
    incomeByCategory,
    topExpenses,
  };
}
