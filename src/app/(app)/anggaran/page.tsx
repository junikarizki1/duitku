import type { Metadata } from 'next';
import { BudgetsClient } from '@/components/budgets/BudgetsClient';
import { requirePageUser } from '@/lib/auth-helpers';
import { listBudgetsWithProgress } from '@/lib/data/budgets';
import { getJakartaCurrentMonth } from '@/lib/date';

export const metadata: Metadata = {
  title: 'Anggaran',
};

export const dynamic = 'force-dynamic';

export default async function AnggaranPage() {
  const user = await requirePageUser();
  const month = getJakartaCurrentMonth();
  const initialBudgets = await listBudgetsWithProgress(user.id, month);

  return <BudgetsClient month={month} initialBudgets={initialBudgets} />;
}
