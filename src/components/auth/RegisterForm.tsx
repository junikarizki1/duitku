'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2, Wallet } from 'lucide-react';
import { signIn } from 'next-auth/react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { GoogleSignInButton } from '@/components/auth/GoogleSignInButton';
import { ThemeToggle } from '@/components/ThemeToggle';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { registerSchema } from '@/lib/validators';

type RegisterFormValues = z.infer<typeof registerSchema>;

export function RegisterForm({
  allowRegistration,
  googleEnabled = false,
  initialError = null,
}: {
  allowRegistration: boolean;
  googleEnabled?: boolean;
  initialError?: string | null;
}) {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(initialError);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      name: '',
      email: '',
      password: '',
    },
  });

  const onSubmit = async (values: RegisterFormValues) => {
    setServerError(null);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      });

      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setServerError(data.error ?? 'Gagal mendaftarkan akun.');
        return;
      }

      const signInRes = await signIn('credentials', {
        email: values.email,
        password: values.password,
        redirect: false,
      });

      if (!signInRes || signInRes.error) {
        router.push('/masuk');
        return;
      }

      router.push('/');
      router.refresh();
    } catch {
      setServerError('Terjadi kendala jaringan. Silakan coba lagi.');
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <header className="flex items-center justify-between px-4 py-3 sm:px-6">
        <Link
          href="/masuk"
          className="inline-flex items-center gap-2 font-semibold text-lg tracking-tight"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
            <Wallet className="h-5 w-5" />
          </span>
          <span>DuitKu</span>
        </Link>
        <ThemeToggle />
      </header>

      <main className="flex-1 flex items-center justify-center p-4">
        <Card className="w-full max-w-md rounded-2xl shadow-sm">
          <CardHeader className="space-y-1.5 pb-4">
            <CardTitle className="text-2xl font-bold tracking-tight">
              Buat Akun Baru
            </CardTitle>
            <CardDescription>
              Mulai catat keuangan pribadimu dengan kategori bawaan yang siap pakai.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {!allowRegistration ? (
              <div className="space-y-4">
                <div className="rounded-xl border bg-muted/60 px-4 py-3 text-sm text-muted-foreground">
                  Pendaftaran akun baru saat ini sedang dinonaktifkan oleh administrator.
                </div>
                <Button asChild className="w-full h-11 rounded-xl">
                  <Link href="/masuk">Kembali ke halaman Masuk</Link>
                </Button>
              </div>
            ) : (
              <>
                <form
                  onSubmit={handleSubmit(onSubmit)}
                  className="space-y-4"
                  noValidate
                >
                  {serverError && (
                    <div
                      role="alert"
                      className="rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive"
                    >
                      {serverError}
                    </div>
                  )}

                  <div className="space-y-2">
                    <Label htmlFor="name">Nama</Label>
                    <Input
                      id="name"
                      type="text"
                      autoComplete="name"
                      placeholder="Contoh: Budi Santoso"
                      className="h-11 rounded-xl"
                      aria-invalid={!!errors.name}
                      {...register('name')}
                    />
                    {errors.name && (
                      <p className="text-xs text-destructive">{errors.name.message}</p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="email">Email</Label>
                    <Input
                      id="email"
                      type="email"
                      autoComplete="email"
                      placeholder="nama@contoh.com"
                      className="h-11 rounded-xl"
                      aria-invalid={!!errors.email}
                      {...register('email')}
                    />
                    {errors.email && (
                      <p className="text-xs text-destructive">{errors.email.message}</p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="password">Kata Sandi</Label>
                    <Input
                      id="password"
                      type="password"
                      autoComplete="new-password"
                      placeholder="Minimal 8 karakter"
                      className="h-11 rounded-xl"
                      aria-invalid={!!errors.password}
                      {...register('password')}
                    />
                    {errors.password && (
                      <p className="text-xs text-destructive">
                        {errors.password.message}
                      </p>
                    )}
                  </div>

                  <Button
                    type="submit"
                    className="w-full h-11 rounded-xl font-medium"
                    disabled={isSubmitting}
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Mendaftarkan...
                      </>
                    ) : (
                      'Daftar'
                    )}
                  </Button>
                </form>

                {googleEnabled && (
                  <>
                    <div className="my-4 flex items-center gap-3">
                      <span className="h-px flex-1 bg-border" />
                      <span className="text-xs text-muted-foreground">atau</span>
                      <span className="h-px flex-1 bg-border" />
                    </div>
                    <GoogleSignInButton label="Daftar dengan Google" />
                  </>
                )}

                <p className="mt-6 text-center text-sm text-muted-foreground">
                  Sudah punya akun?{' '}
                  <Link
                    href="/masuk"
                    className="font-medium text-primary underline-offset-4 hover:underline"
                  >
                    Masuk di sini
                  </Link>
                </p>
              </>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
