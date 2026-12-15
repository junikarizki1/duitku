import type { Metadata } from 'next';
import { WalletsClient } from '@/components/wallets/WalletsClient';
import { requirePageUser } from '@/lib/auth-helpers';
import { listAccountsWithBalance } from '@/lib/data/accounts';

export const metadata: Metadata = {
  title: 'Dompet',
};

export const dynamic = 'force-dynamic';

export default async function DompetPage() {
  const user = await requirePageUser();
  const accounts = await listAccountsWithBalance(user.id, {
    includeArchived: true,
  });

  return <WalletsClient initialAccounts={accounts} />;
}
