import type { Metadata } from 'next';
import { TransactionsClient } from '@/components/transactions/TransactionsClient';
import { requirePageUser } from '@/lib/auth-helpers';
import { listTransactions } from '@/lib/data/transactions';

export const metadata: Metadata = {
  title: 'Transaksi',
};

export const dynamic = 'force-dynamic';

export default async function TransaksiPage() {
  const user = await requirePageUser();
  const data = await listTransactions(user.id, { page: 1, limit: 30 });

  return (
    <TransactionsClient
      initialItems={data.items}
      initialTotalCount={data.totalCount}
      initialHasMore={data.hasMore}
      initialTotals={data.totals}
    />
  );
}
