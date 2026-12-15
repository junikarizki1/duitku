import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getVerifiedSessionUser } from '@/lib/auth-helpers';
import { RegisterForm } from '@/components/auth/RegisterForm';

export const metadata: Metadata = {
  title: 'Daftar',
};

export const dynamic = 'force-dynamic';

export default async function DaftarPage() {
  const user = await getVerifiedSessionUser();
  if (user) {
    redirect('/');
  }

  const allowRegistration = process.env.ALLOW_REGISTRATION !== 'false';
  return <RegisterForm allowRegistration={allowRegistration} />;
}
