import { ChevronRight, LogOut, PiggyBank, CalendarClock, Settings, Tags, Wallet } from 'lucide-react';
import Link from 'next/link';
import { signOut } from '@/auth';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { requirePageUser } from '@/lib/auth-helpers';

export const dynamic = 'force-dynamic';

const MENU_ITEMS = [
  {
    href: '/dompet',
    label: 'Dompet & Rekening',
    description: 'Kelola dompet tunai, bank, dan e-wallet',
    icon: Wallet,
  },
  {
    href: '/kategori',
    label: 'Kategori',
    description: 'Atur ikon dan warna kategori transaksi',
    icon: Tags,
  },
  {
    href: '/anggaran',
    label: 'Anggaran Bulanan',
    description: 'Pantau batas pengeluaran tiap kategori',
    icon: PiggyBank,
  },
  {
    href: '/berulang',
    label: 'Transaksi Berulang',
    description: 'Jadwal tagihan dan pemasukan rutin',
    icon: CalendarClock,
  },
  {
    href: '/pengaturan',
    label: 'Pengaturan',
    description: 'Profil, kata sandi, ekspor dan kelola data',
    icon: Settings,
  },
];

export default async function LainnyaPage() {
  const user = await requirePageUser();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Lainnya</h1>
        <p className="text-sm text-muted-foreground">
          {user.name} ({user.email})
        </p>
      </div>

      <Card className="rounded-2xl shadow-sm overflow-hidden">
        <CardContent className="p-0 divide-y">
          {MENU_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="flex items-center gap-3.5 px-4 py-3.5 min-h-14 hover:bg-muted/60 transition-colors"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Icon className="h-5 w-5" />
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block font-medium text-sm">{item.label}</span>
                  <span className="block text-xs text-muted-foreground truncate">
                    {item.description}
                  </span>
                </span>
                <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
              </Link>
            );
          })}
        </CardContent>
      </Card>

      <form
        action={async () => {
          'use server';
          await signOut({ redirectTo: '/masuk' });
        }}
      >
        <Button
          type="submit"
          variant="outline"
          className="w-full h-11 rounded-xl gap-2 text-destructive hover:text-destructive"
        >
          <LogOut className="h-4 w-4" />
          <span>Keluar dari Akun</span>
        </Button>
      </form>
    </div>
  );
}
