'use client';

import { Banknote, Building2, Loader2, LogOut, Smartphone, Wallet } from 'lucide-react';
import { signOut } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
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
import { formatThousandDots, parseRupiahInput } from '@/lib/money';
import type { AccountType } from '@/lib/data/accounts';
import { cn } from '@/lib/utils';

const WALLET_TYPES: {
  value: AccountType;
  label: string;
  hint: string;
  icon: typeof Wallet;
}[] = [
  { value: 'bank', label: 'Bank', hint: 'Rekening tabungan', icon: Building2 },
  { value: 'cash', label: 'Tunai', hint: 'Uang di dompet', icon: Banknote },
  { value: 'ewallet', label: 'E-Wallet', hint: 'GoPay, OVO, DANA', icon: Smartphone },
  { value: 'other', label: 'Lainnya', hint: 'Simpanan lain', icon: Wallet },
];

export function OnboardingWallet({ userName }: { userName: string }) {
  const router = useRouter();
  const [name, setName] = useState('Dompet Utama');
  const [type, setType] = useState<AccountType>('cash');
  const [balanceInput, setBalanceInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleBalanceChange = (value: string) => {
    const digits = value.replace(/\D/g, '');
    setBalanceInput(digits ? formatThousandDots(digits) : '');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Nama dompet wajib diisi.');
      return;
    }

    const parsedBalance = balanceInput.trim() ? parseRupiahInput(balanceInput) : 0;
    if (parsedBalance === null) {
      setError('Saldo awal harus berupa angka bulat yang valid.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: trimmedName,
          type,
          initialBalance: parsedBalance,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? 'Gagal membuat dompet pertama.');
        return;
      }

      toast.success('Dompet pertama berhasil dibuat!');
      router.refresh();
    } catch {
      setError('Terjadi kendala jaringan. Silakan coba lagi.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <header className="flex items-center justify-between px-4 py-3 sm:px-6 border-b">
        <div className="inline-flex items-center gap-2 font-semibold text-lg tracking-tight">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
            <Wallet className="h-5 w-5" />
          </span>
          <span>DuitKu</span>
        </div>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <Button
            variant="ghost"
            size="sm"
            className="h-11 rounded-xl gap-2"
            onClick={() => signOut({ callbackUrl: '/masuk' })}
          >
            <LogOut className="h-4 w-4" />
            <span>Keluar</span>
          </Button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4">
        <Card className="w-full max-w-lg rounded-2xl shadow-sm">
          <CardHeader className="space-y-1.5">
            <CardTitle className="text-2xl font-bold tracking-tight">
              Halo, {userName}!
            </CardTitle>
            <CardDescription className="text-base">
              Buat dompet pertamamu agar mulai bisa mencatat pemasukan dan pengeluaran.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-5">
              {error && (
                <div
                  role="alert"
                  className="rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive"
                >
                  {error}
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="wallet-name">Nama Dompet</Label>
                <Input
                  id="wallet-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Misal: BCA, Dompet Tunai, GoPay"
                  maxLength={60}
                  className="h-11 rounded-xl"
                />
              </div>

              <div className="space-y-2">
                <Label>Jenis Dompet</Label>
                <div className="grid grid-cols-2 gap-2.5">
                  {WALLET_TYPES.map((item) => {
                    const Icon = item.icon;
                    const active = type === item.value;
                    return (
                      <button
                        key={item.value}
                        type="button"
                        onClick={() => setType(item.value)}
                        className={cn(
                          'flex items-center gap-3 rounded-xl border p-3 text-left transition-colors min-h-14',
                          active
                            ? 'border-primary bg-primary/10 text-foreground'
                            : 'border-border bg-card hover:bg-muted/60'
                        )}
                      >
                        <span
                          className={cn(
                            'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg',
                            active
                              ? 'bg-primary text-primary-foreground'
                              : 'bg-muted text-muted-foreground'
                          )}
                        >
                          <Icon className="h-4 w-4" />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-sm font-medium leading-tight">
                            {item.label}
                          </span>
                          <span className="block text-xs text-muted-foreground truncate">
                            {item.hint}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="wallet-balance">Saldo Awal (Rp)</Label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-medium text-muted-foreground">
                    Rp
                  </span>
                  <Input
                    id="wallet-balance"
                    type="text"
                    inputMode="numeric"
                    value={balanceInput}
                    onChange={(e) => handleBalanceChange(e.target.value)}
                    placeholder="0"
                    className="h-12 rounded-xl pl-10 text-lg font-semibold tabular-nums"
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  Kosongkan atau isi 0 bila ingin memulai dari nol.
                </p>
              </div>

              <Button
                type="submit"
                className="w-full h-12 rounded-xl text-base font-medium"
                disabled={submitting}
              >
                {submitting ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Menyimpan...
                  </>
                ) : (
                  'Mulai Catat Keuangan'
                )}
              </Button>
            </form>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
