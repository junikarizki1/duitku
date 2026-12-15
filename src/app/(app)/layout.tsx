import type { ReactNode } from 'react';
import { AppShell } from '@/components/AppShell';
import { OnboardingWallet } from '@/components/OnboardingWallet';
import { requirePageUser } from '@/lib/auth-helpers';
import { listAccountsWithBalance } from '@/lib/data/accounts';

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

  return (
    <AppShell userName={user.name} userEmail={user.email}>
      {children}
    </AppShell>
  );
}
