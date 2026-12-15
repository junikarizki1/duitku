import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { requirePageUser } from '@/lib/auth-helpers';
import { listAccountsWithBalance } from '@/lib/data/accounts';
import { formatRupiah } from '@/lib/money';

export const dynamic = 'force-dynamic';

export default async function BerandaPage() {
  const user = await requirePageUser();
  const accounts = await listAccountsWithBalance(user.id, {
    includeArchived: false,
  });

  const totalSaldo = accounts.reduce((sum, acc) => sum + acc.balance, 0);

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <p className="text-sm text-muted-foreground">Selamat datang kembali,</p>
        <h1 className="text-2xl font-bold tracking-tight">{user.name}</h1>
      </div>

      <Card className="rounded-2xl shadow-sm">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">
            Total Saldo Semua Dompet
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-3xl font-bold tracking-tight tabular-nums">
            {formatRupiah(totalSaldo)}
          </p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {accounts.map((acc) => (
              <div
                key={acc.id}
                className="flex items-center justify-between rounded-xl border bg-muted/30 px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="font-medium text-sm truncate">{acc.name}</p>
                  <p className="text-xs text-muted-foreground capitalize">
                    {acc.type === 'cash'
                      ? 'Tunai'
                      : acc.type === 'bank'
                      ? 'Bank'
                      : acc.type === 'ewallet'
                      ? 'E-Wallet'
                      : 'Lainnya'}
                  </p>
                </div>
                <p className="font-semibold text-sm tabular-nums">
                  {formatRupiah(acc.balance)}
                </p>
              </div>
            ))}
          </div>
          <div className="pt-1">
            <Link
              href="/dompet"
              className="text-sm font-medium text-primary hover:underline"
            >
              Kelola dompet →
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
