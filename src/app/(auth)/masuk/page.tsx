import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getVerifiedSessionUser } from '@/lib/auth-helpers';
import { isGoogleAuthEnabled, isRegistrationAllowed } from '@/lib/google-auth';
import { LoginForm } from '@/components/auth/LoginForm';

export const metadata: Metadata = {
  title: 'Masuk',
};

export const dynamic = 'force-dynamic';

const ERROR_MESSAGES: Record<string, string> = {
  'google-daftar-nonaktif':
    'Pendaftaran akun baru sedang dinonaktifkan. Masuk dengan akun Google yang sudah terdaftar.',
  'google-gagal': 'Gagal masuk dengan Google. Silakan coba lagi.',
  AccessDenied:
    'Akses ditolak. Akun Google ini tidak dapat digunakan untuk masuk.',
};

export default async function MasukPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const user = await getVerifiedSessionUser();
  if (user) {
    redirect('/');
  }

  const params = await searchParams;
  const errorKey = typeof params.error === 'string' ? params.error : '';
  const initialError = ERROR_MESSAGES[errorKey] ?? null;

  return (
    <LoginForm
      allowRegistration={isRegistrationAllowed()}
      googleEnabled={isGoogleAuthEnabled()}
      initialError={initialError}
    />
  );
}
