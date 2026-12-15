import type { Metadata } from 'next';
import { SettingsClient } from '@/components/settings/SettingsClient';
import { requirePageUser } from '@/lib/auth-helpers';

export const metadata: Metadata = {
  title: 'Pengaturan',
};

export const dynamic = 'force-dynamic';

export default async function PengaturanPage() {
  const user = await requirePageUser();
  return <SettingsClient initialName={user.name} email={user.email} />;
}
