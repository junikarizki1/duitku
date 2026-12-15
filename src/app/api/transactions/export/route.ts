import { NextResponse } from 'next/server';
import { requireApiUser } from '@/lib/auth-helpers';
import { buildCsv } from '@/lib/csv';
import { exportFilteredTransactions } from '@/lib/data/transactions';
import { getJakartaToday } from '@/lib/date';
import { parseTransactionFiltersFromUrl } from '../route';

export async function GET(request: Request) {
  const authResult = await requireApiUser();
  if (authResult.errorResponse) return authResult.errorResponse;

  const filters = parseTransactionFiltersFromUrl(new URL(request.url));

  try {
    const items = await exportFilteredTransactions(authResult.user.id, filters);
    const typeLabel = (type: string) =>
      type === 'income' ? 'Pemasukan' : type === 'expense' ? 'Pengeluaran' : 'Transfer';

    const csv = buildCsv(
      ['Tanggal', 'Tipe', 'Dompet', 'Dompet Tujuan', 'Kategori', 'Jumlah (Rp)', 'Catatan'],
      items.map((item) => [
        item.occurredOn,
        typeLabel(item.type),
        item.accountName,
        item.transferAccountName ?? '',
        item.categoryName ?? '',
        item.amount,
        item.note ?? '',
      ])
    );

    const filename = `duitku-transaksi-${getJakartaToday()}.csv`;
    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    });
  } catch {
    return NextResponse.json(
      { error: 'Gagal mengekspor transaksi ke CSV.' },
      { status: 500 }
    );
  }
}
