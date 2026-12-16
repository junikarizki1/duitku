import type { ReactNode } from 'react';
import { AppProvider } from '@/components/AppContext';
import { AppShell } from '@/components/AppShell';
import { OnboardingWallet } from '@/components/OnboardingWallet';
import { requirePageUser } from '@/lib/auth-helpers';
import { listAccountsWithBalance } from '@/lib/data/accounts';
import { getLastUsedAccountId, listCategories } from '@/lib/data/categories';
import { getJakartaToday, getYesterdayJakarta } from '@/lib/date';

export const dynamic = 'force-dynamic';

export default async function ProtectedAppLayout({
  children,
}: {
  children: ReactNode;
}) {
  const user = await requirePageUser();
  const accounts = await listAccountsWithBalance(user.id, {
    includeArchived: true,
  });

  if (accounts.length === 0) {
    return <OnboardingWallet userName={user.name} />;
  }

  const [categories, lastAccountId] = await Promise.all([
    listCategories(user.id, { includeArchived: true }),
    getLastUsedAccountId(user.id),
  ]);

  return (
    <AppProvider
      userId={user.id}
      userName={user.name}
      userEmail={user.email}
      initialAccounts={accounts}
      initialCategories={categories}
      initialLastAccountId={lastAccountId}
      today={getJakartaToday()}
      yesterday={getYesterdayJakarta()}
    >
      <AppShell userName={user.name} userEmail={user.email}>
        {children}
      </AppShell>
    </AppProvider>
  );
}
