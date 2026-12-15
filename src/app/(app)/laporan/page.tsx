import type { Metadata } from 'next';
import { ReportsClient } from '@/components/reports/ReportsClient';
import { requirePageUser } from '@/lib/auth-helpers';
import { getReportData } from '@/lib/data/reports';

export const metadata: Metadata = {
  title: 'Laporan',
};

export const dynamic = 'force-dynamic';

export default async function LaporanPage() {
  const user = await requirePageUser();
  const initialReport = await getReportData(user.id, { preset: 'this_month' });

  return <ReportsClient initialReport={initialReport} />;
}
