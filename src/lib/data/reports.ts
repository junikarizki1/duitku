import { and, desc, eq, gte, lte, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { categories, transactions } from '@/db/schema';
import { listAccountsWithBalance } from '@/lib/data/accounts';
import {
  type BudgetProgressItem,
  listBudgetsWithProgress,
} from '@/lib/data/budgets';
import {
  hydrateTransactionRows,
  listTransactions,
  type TransactionListItem,
} from '@/lib/data/transactions';
import {
  formatMonthLabel,
  getDaysInMonth,
  getJakartaCurrentMonth,
  getJakartaMonthBounds,
  getJakartaToday,
  isValidDateString,
  isValidMonthString,
  listMonthsInRange,
  shiftMonth,
} from '@/lib/date';
import { toInt } from '@/lib/money';

export interface CategoryBreakdownItem {
  categoryId: string;
  name: string;
  icon: string;
  color: string;
  amount: number;
  percent: number;
}

export interface DailyExpensePoint {
  day: string;
  date: string;
  amount: number;
}

export interface DashboardData {
  month: string;
  monthLabel: string;
  totalBalance: number;
  accounts: Array<{
    id: string;
    name: string;
    type: 'cash' | 'bank' | 'ewallet' | 'other';
    balance: number;
  }>;
  summary: {
    income: number;
    expense: number;
    net: number;
    prevIncome: number;
    prevExpense: number;
    prevNet: number;
    incomeDeltaPercent: number | null;
    expenseDeltaPercent: number | null;
    netDeltaPercent: number | null;
  };
  dailyExpenses: DailyExpensePoint[];
  categoryBreakdown: CategoryBreakdownItem[];
  recentTransactions: TransactionListItem[];
  budgets: BudgetProgressItem[];
}

export function calcDeltaPercent(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return Math.round(((current - previous) / Math.abs(previous)) * 100);
}

export async function getDashboardData(
  userId: string,
  requestedMonth?: string
): Promise<DashboardData> {
  const db = getDb();
  const month =
    requestedMonth && isValidMonthString(requestedMonth)
      ? requestedMonth
      : getJakartaCurrentMonth();
  const prevMonth = shiftMonth(month, -1);

  const bounds = getJakartaMonthBounds(month)!;
  const prevBounds = getJakartaMonthBounds(prevMonth)!;

  const [accountsList, currentSums, prevSums, dailyRows, catRows, recentRes, budgetsList] =
    await Promise.all([
      listAccountsWithBalance(userId, { includeArchived: false }),
      db
        .select({
          income: sql<string>`coalesce(sum(case when ${transactions.type} = 'income' then ${transactions.amount} else 0 end), 0)`,
          expense: sql<string>`coalesce(sum(case when ${transactions.type} = 'expense' then ${transactions.amount} else 0 end), 0)`,
        })
        .from(transactions)
        .where(
          and(
            eq(transactions.userId, userId),
            gte(transactions.occurredOn, bounds.startDate),
            lte(transactions.occurredOn, bounds.endDateInclusive)
          )
        ),
      db
        .select({
          income: sql<string>`coalesce(sum(case when ${transactions.type} = 'income' then ${transactions.amount} else 0 end), 0)`,
          expense: sql<string>`coalesce(sum(case when ${transactions.type} = 'expense' then ${transactions.amount} else 0 end), 0)`,
        })
        .from(transactions)
        .where(
          and(
            eq(transactions.userId, userId),
            gte(transactions.occurredOn, prevBounds.startDate),
            lte(transactions.occurredOn, prevBounds.endDateInclusive)
          )
        ),
      db
        .select({
          occurredOn: transactions.occurredOn,
          total: sql<string>`coalesce(sum(${transactions.amount}), 0)`,
        })
        .from(transactions)
        .where(
          and(
            eq(transactions.userId, userId),
            eq(transactions.type, 'expense'),
            gte(transactions.occurredOn, bounds.startDate),
            lte(transactions.occurredOn, bounds.endDateInclusive)
          )
        )
        .groupBy(transactions.occurredOn),
      db
        .select({
          categoryId: categories.id,
          name: categories.name,
          icon: categories.icon,
          color: categories.color,
          total: sql<string>`coalesce(sum(${transactions.amount}), 0)`,
        })
        .from(transactions)
        .innerJoin(categories, eq(transactions.categoryId, categories.id))
        .where(
          and(
            eq(transactions.userId, userId),
            eq(categories.userId, userId),
            eq(transactions.type, 'expense'),
            gte(transactions.occurredOn, bounds.startDate),
            lte(transactions.occurredOn, bounds.endDateInclusive)
          )
        )
        .groupBy(categories.id, categories.name, categories.icon, categories.color),
      listTransactions(userId, { month, page: 1, limit: 5 }),
      listBudgetsWithProgress(userId, month),
    ]);

  const totalBalance = accountsList.reduce((sum, a) => sum + a.balance, 0);

  const income = toInt(currentSums[0]?.income);
  const expense = toInt(currentSums[0]?.expense);
  const net = income - expense;

  const prevIncome = toInt(prevSums[0]?.income);
  const prevExpense = toInt(prevSums[0]?.expense);
  const prevNet = prevIncome - prevExpense;

  // Build full daily series for the month
  const [yearNum, monthNum] = month.split('-').map(Number);
  const daysInMonth = getDaysInMonth(yearNum, monthNum);
  const dailyMap = new Map(dailyRows.map((r) => [r.occurredOn, toInt(r.total)]));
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

  const categoryBreakdown: CategoryBreakdownItem[] = catRows
    .map((r) => {
      const amount = toInt(r.total);
      return {
        categoryId: r.categoryId,
        name: r.name,
        icon: r.icon,
        color: r.color,
        amount,
        percent: expense > 0 ? Math.round((amount * 100) / expense) : 0,
      };
    })
    .filter((c) => c.amount > 0)
    .sort((a, b) => b.amount - a.amount);

  return {
    month,
    monthLabel: formatMonthLabel(month),
    totalBalance,
    accounts: accountsList.map((a) => ({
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

export type ReportPreset = 'this_month' | '3m' | '6m' | '12m' | 'custom';

export interface ReportData {
  preset: ReportPreset;
  startDate: string;
  endDate: string;
  daysCount: number;
  totals: {
    income: number;
    expense: number;
    net: number;
    avgDailyExpense: number;
  };
  monthlySeries: Array<{
    month: string;
    label: string;
    income: number;
    expense: number;
  }>;
  expenseByCategory: CategoryBreakdownItem[];
  incomeByCategory: CategoryBreakdownItem[];
  topExpenses: TransactionListItem[];
}

export function resolveReportRange(params: {
  preset?: string;
  startDate?: string;
  endDate?: string;
}): { preset: ReportPreset; startDate: string; endDate: string } {
  const currentMonth = getJakartaCurrentMonth();
  const today = getJakartaToday();
  const currentBounds = getJakartaMonthBounds(currentMonth)!;

  const rawPreset = params.preset;
  if (
    rawPreset === 'custom' &&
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

  if (rawPreset === '3m') {
    const startMonth = shiftMonth(currentMonth, -2);
    return {
      preset: '3m',
      startDate: `${startMonth}-01`,
      endDate: currentBounds.endDateInclusive,
    };
  }

  if (rawPreset === '6m') {
    const startMonth = shiftMonth(currentMonth, -5);
    return {
      preset: '6m',
      startDate: `${startMonth}-01`,
      endDate: currentBounds.endDateInclusive,
    };
  }

  if (rawPreset === '12m') {
    const startMonth = shiftMonth(currentMonth, -11);
    return {
      preset: '12m',
      startDate: `${startMonth}-01`,
      endDate: currentBounds.endDateInclusive,
    };
  }

  // Default: this_month
  return {
    preset: 'this_month',
    startDate: currentBounds.startDate,
    endDate: today >= currentBounds.startDate && today <= currentBounds.endDateInclusive
      ? currentBounds.endDateInclusive
      : currentBounds.endDateInclusive,
  };
}

function countDaysInclusive(startDate: string, endDate: string): number {
  const [sy, sm, sd] = startDate.split('-').map(Number);
  const [ey, em, ed] = endDate.split('-').map(Number);
  const startMs = Date.UTC(sy, sm - 1, sd);
  const endMs = Date.UTC(ey, em - 1, ed);
  return Math.max(1, Math.floor((endMs - startMs) / 86_400_000) + 1);
}

export async function getReportData(
  userId: string,
  params: { preset?: string; startDate?: string; endDate?: string } = {}
): Promise<ReportData> {
  const db = getDb();
  const { preset, startDate, endDate } = resolveReportRange(params);
  const daysCount = countDaysInclusive(startDate, endDate);

  const [sumRows, monthlyRows, categoryRows, topExpenseRows] = await Promise.all([
    db
      .select({
        income: sql<string>`coalesce(sum(case when ${transactions.type} = 'income' then ${transactions.amount} else 0 end), 0)`,
        expense: sql<string>`coalesce(sum(case when ${transactions.type} = 'expense' then ${transactions.amount} else 0 end), 0)`,
      })
      .from(transactions)
      .where(
        and(
          eq(transactions.userId, userId),
          gte(transactions.occurredOn, startDate),
          lte(transactions.occurredOn, endDate)
        )
      ),
    db
      .select({
        month: sql<string>`to_char(${transactions.occurredOn}, 'YYYY-MM')`,
        income: sql<string>`coalesce(sum(case when ${transactions.type} = 'income' then ${transactions.amount} else 0 end), 0)`,
        expense: sql<string>`coalesce(sum(case when ${transactions.type} = 'expense' then ${transactions.amount} else 0 end), 0)`,
      })
      .from(transactions)
      .where(
        and(
          eq(transactions.userId, userId),
          gte(transactions.occurredOn, startDate),
          lte(transactions.occurredOn, endDate)
        )
      )
      .groupBy(sql`to_char(${transactions.occurredOn}, 'YYYY-MM')`),
    db
      .select({
        categoryId: categories.id,
        name: categories.name,
        icon: categories.icon,
        color: categories.color,
        type: transactions.type,
        total: sql<string>`coalesce(sum(${transactions.amount}), 0)`,
      })
      .from(transactions)
      .innerJoin(categories, eq(transactions.categoryId, categories.id))
      .where(
        and(
          eq(transactions.userId, userId),
          eq(categories.userId, userId),
          sql`${transactions.type} in ('income', 'expense')`,
          gte(transactions.occurredOn, startDate),
          lte(transactions.occurredOn, endDate)
        )
      )
      .groupBy(
        categories.id,
        categories.name,
        categories.icon,
        categories.color,
        transactions.type
      ),
    db
      .select()
      .from(transactions)
      .where(
        and(
          eq(transactions.userId, userId),
          eq(transactions.type, 'expense'),
          gte(transactions.occurredOn, startDate),
          lte(transactions.occurredOn, endDate)
        )
      )
      .orderBy(desc(transactions.amount), desc(transactions.occurredOn))
      .limit(5),
  ]);

  const income = toInt(sumRows[0]?.income);
  const expense = toInt(sumRows[0]?.expense);
  const avgDailyExpense = Math.round(expense / daysCount);

  const monthsList = listMonthsInRange(startDate.slice(0, 7), endDate.slice(0, 7));
  const monthlyMap = new Map(
    monthlyRows.map((r) => [
      r.month,
      { income: toInt(r.income), expense: toInt(r.expense) },
    ])
  );

  const monthlySeries = monthsList.map((m) => {
    const val = monthlyMap.get(m);
    return {
      month: m,
      label: formatMonthLabel(m),
      income: val?.income ?? 0,
      expense: val?.expense ?? 0,
    };
  });

  const expenseByCategory: CategoryBreakdownItem[] = categoryRows
    .filter((r) => r.type === 'expense')
    .map((r) => {
      const amount = toInt(r.total);
      return {
        categoryId: r.categoryId,
        name: r.name,
        icon: r.icon,
        color: r.color,
        amount,
        percent: expense > 0 ? Math.round((amount * 100) / expense) : 0,
      };
    })
    .filter((c) => c.amount > 0)
    .sort((a, b) => b.amount - a.amount);

  const incomeByCategory: CategoryBreakdownItem[] = categoryRows
    .filter((r) => r.type === 'income')
    .map((r) => {
      const amount = toInt(r.total);
      return {
        categoryId: r.categoryId,
        name: r.name,
        icon: r.icon,
        color: r.color,
        amount,
        percent: income > 0 ? Math.round((amount * 100) / income) : 0,
      };
    })
    .filter((c) => c.amount > 0)
    .sort((a, b) => b.amount - a.amount);

  const topExpenses = await hydrateTransactionRows(userId, topExpenseRows);

  return {
    preset,
    startDate,
    endDate,
    daysCount,
    totals: {
      income,
      expense,
      net: income - expense,
      avgDailyExpense,
    },
    monthlySeries,
    expenseByCategory,
    incomeByCategory,
    topExpenses,
  };
}
