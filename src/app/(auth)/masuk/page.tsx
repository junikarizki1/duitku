import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getVerifiedSessionUser } from '@/lib/auth-helpers';
import { LoginForm } from '@/components/auth/LoginForm';

export const metadata: Metadata = {
  title: 'Masuk',
};

export const dynamic = 'force-dynamic';

export default async function MasukPage() {
  const user = await getVerifiedSessionUser();
  if (user) {
    redirect('/');
  }

  const allowRegistration = process.env.ALLOW_REGISTRATION !== 'false';
  return <LoginForm allowRegistration={allowRegistration} />;
}
