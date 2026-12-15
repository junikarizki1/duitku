import type { Metadata } from 'next';
import { RecurringClient } from '@/components/recurring/RecurringClient';
import { requirePageUser } from '@/lib/auth-helpers';
import { listRecurringRules } from '@/lib/data/recurring';

export const metadata: Metadata = {
  title: 'Transaksi Berulang',
};

export const dynamic = 'force-dynamic';

export default async function BerulangPage() {
  const user = await requirePageUser();
  const initialRules = await listRecurringRules(user.id);

  return <RecurringClient initialRules={initialRules} />;
}
