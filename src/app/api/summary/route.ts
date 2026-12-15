import { NextRequest, NextResponse } from 'next/server';
import { getSql } from '@/lib/db';
import { getMonthDateRange } from '@/lib/validation';
import type { CategorySummary, Summary } from '@/types/transaction';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const month = request.nextUrl.searchParams.get('month');
  if (!month) {
    return NextResponse.json(
      { error: "Parameter query 'month' wajib diisi (format YYYY-MM)." },
      { status: 400 }
    );
  }

  const range = getMonthDateRange(month);
  if (!range) {
    return NextResponse.json(
      { error: "Format 'month' tidak valid. Gunakan format YYYY-MM." },
      { status: 400 }
    );
  }

  try {
    const sql = getSql();

    const [totalsRows, categoryRows] = (await Promise.all([
      sql`
        SELECT
          COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) AS income,
          COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) AS expense
        FROM transactions
        WHERE occurred_on >= ${range.startDate}::date
          AND occurred_on < ${range.endDate}::date
      `,
      sql`
        SELECT
          category,
          COALESCE(SUM(amount), 0) AS total
        FROM transactions
        WHERE type = 'expense'
          AND occurred_on >= ${range.startDate}::date
          AND occurred_on < ${range.endDate}::date
        GROUP BY category
        ORDER BY total DESC, category ASC
      `,
    ])) as [Record<string, unknown>[], Record<string, unknown>[]];

    const totals = totalsRows[0] ?? {};
    const income = Number(totals.income ?? 0);
    const expense = Number(totals.expense ?? 0);
    const balance = income - expense;

    const byCategory: CategorySummary[] = categoryRows.map((row) => ({
      category: String(row.category),
      total: Number(row.total),
    }));

    const summary: Summary = {
      income,
      expense,
      balance,
      byCategory,
    };

    return NextResponse.json(summary);
  } catch (error) {
    console.error('GET /api/summary error:', error);
    return NextResponse.json(
      { error: 'Gagal mengambil ringkasan transaksi dari database.' },
      { status: 500 }
    );
  }
}