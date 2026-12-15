import type { Metadata } from 'next';
import { DashboardClient } from '@/components/dashboard/DashboardClient';
import { requirePageUser } from '@/lib/auth-helpers';
import { getDashboardData } from '@/lib/data/reports';

export const metadata: Metadata = {
  title: 'Beranda',
};

export const dynamic = 'force-dynamic';

export default async function BerandaPage() {
  const user = await requirePageUser();
  const initialData = await getDashboardData(user.id);

  return <DashboardClient userName={user.name} initialData={initialData} />;
}
