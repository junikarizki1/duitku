import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getVerifiedSessionUser } from '@/lib/auth-helpers';
import { isGoogleAuthEnabled, isRegistrationAllowed } from '@/lib/google-auth';
import { RegisterForm } from '@/components/auth/RegisterForm';

export const metadata: Metadata = {
  title: 'Daftar',
};

export const dynamic = 'force-dynamic';

const ERROR_MESSAGES: Record<string, string> = {
  'google-daftar-nonaktif':
    'Pendaftaran akun baru sedang dinonaktifkan. Masuk dengan akun Google yang sudah terdaftar.',
  'google-gagal': 'Gagal mendaftar dengan Google. Silakan coba lagi.',
  AccessDenied:
    'Akses ditolak. Akun Google ini tidak dapat digunakan untuk mendaftar.',
};

export default async function DaftarPage({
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
    <RegisterForm
      allowRegistration={isRegistrationAllowed()}
      googleEnabled={isGoogleAuthEnabled()}
      initialError={initialError}
    />
  );
}
