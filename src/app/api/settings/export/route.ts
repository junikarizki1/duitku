import { NextResponse } from 'next/server';
import { requireApiUser } from '@/lib/auth-helpers';
import { buildCsv } from '@/lib/csv';
import { listAccountsWithBalance } from '@/lib/data/accounts';
import { listBudgetsWithProgress } from '@/lib/data/budgets';
import { listCategories } from '@/lib/data/categories';
import { listRecurringRules } from '@/lib/data/recurring';
import { exportFilteredTransactions } from '@/lib/data/transactions';
import { getJakartaToday } from '@/lib/date';

export async function GET(request: Request) {
  const authResult = await requireApiUser();
  if (authResult.errorResponse) return authResult.errorResponse;

  const { searchParams } = new URL(request.url);
  const format = searchParams.get('format') === 'csv' ? 'csv' : 'json';
  const userId = authResult.user.id;
  const today = getJakartaToday();

  try {
    const [accounts, categories, transactions, budgets, recurringRules] =
      await Promise.all([
        listAccountsWithBalance(userId, { includeArchived: true }),
        listCategories(userId, { includeArchived: true }),
        exportFilteredTransactions(userId, {}),
        listBudgetsWithProgress(userId),
        listRecurringRules(userId),
      ]);

    if (format === 'csv') {
      const csv = buildCsv(
        [
          'Tanggal',
          'Tipe',
          'Dompet',
          'Dompet Tujuan',
          'Kategori',
          'Jumlah (Rp)',
          'Catatan',
        ],
        transactions.map((t) => [
          t.occurredOn,
          t.type,
          t.accountName,
          t.transferAccountName ?? '',
          t.categoryName ?? '',
          t.amount,
          t.note ?? '',
        ])
      );

      return new NextResponse(csv, {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="duitku-semua-data-${today}.csv"`,
        },
      });
    }

    const payload = {
      exportedAt: new Date().toISOString(),
      user: {
        id: authResult.user.id,
        name: authResult.user.name,
        email: authResult.user.email,
      },
      accounts,
      categories,
      transactions,
      budgets,
      recurringRules,
    };

    return new NextResponse(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="duitku-cadangan-${today}.json"`,
      },
    });
  } catch {
    return NextResponse.json(
      { error: 'Gagal mengekspor data.' },
      { status: 500 }
    );
  }
}
