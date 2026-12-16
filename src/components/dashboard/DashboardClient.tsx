'use client';

import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Plus,
  RotateCcw,
  Scale,
  Wallet,
} from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { DATA_CHANGED_EVENT, useAppContext } from '@/components/AppContext';
import { CategoryDonutChart } from '@/components/charts/CategoryDonutChart';
import { DailyExpenseChart } from '@/components/charts/DailyExpenseChart';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import type { DashboardData } from '@/lib/data/reports';
import { formatTanggalIndonesia, shiftMonth } from '@/lib/date';
import { getCategoryIcon } from '@/lib/icons';
import {
  formatRupiah,
  formatRupiahShort,
  formatRupiahSigned,
} from '@/lib/money';
import { computeLocalDashboard } from '@/lib/offline/compute';
import { isBrowserOnline } from '@/lib/offline/sync-engine';
import { cn } from '@/lib/utils';

function DeltaBadge({
  delta,
  prevValue,
}: {
  delta: number | null;
  prevValue: number;
}) {
  if (delta === null) {
    return (
      <span className="text-xs text-muted-foreground tabular-nums">
        Bulan lalu: {formatRupiah(prevValue)}
      </span>
    );
  }

  const prefix = delta > 0 ? '+' : '';
  return (
    <span className="text-xs text-muted-foreground tabular-nums">
      {prefix}
      {delta}% vs bulan lalu
    </span>
  );
}

export function DashboardClient({
  userName,
  initialData,
}: {
  userName: string;
  initialData: DashboardData;
}) {
  const { openQuickAdd, snapshot, snapshotVersion, isOnline, pendingCount } =
    useAppContext();
  const [data, setData] = useState<DashboardData>(initialData);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadMonth = useCallback(
    async (targetMonth: string) => {
      setError(null);

      if ((!isOnline || !isBrowserOnline() || pendingCount > 0) && snapshot) {
        setData(computeLocalDashboard(snapshot, targetMonth));
        return;
      }

      setLoading(true);
      try {
        const res = await fetch(
          `/api/dashboard?month=${encodeURIComponent(targetMonth)}`
        );
        if (!res.ok) throw new Error('Gagal memuat');
        const next = (await res.json()) as DashboardData;
        setData(next);
      } catch {
        if (snapshot) {
          setData(computeLocalDashboard(snapshot, targetMonth));
        } else {
          setError('Gagal memuat ringkasan bulan ini.');
        }
      } finally {
        setLoading(false);
      }
    },
    [isOnline, pendingCount, snapshot]
  );

  useEffect(() => {
    if (snapshotVersion === 0 || !snapshot) return;
    if (!isOnline || !isBrowserOnline() || pendingCount > 0 || snapshot.syncedAt) {
      setData(computeLocalDashboard(snapshot, data.month));
    }
  }, [snapshotVersion, snapshot, isOnline, pendingCount, data.month]);

  useEffect(() => {
    const handler = () => {
      void loadMonth(data.month);
    };
    window.addEventListener(DATA_CHANGED_EVENT, handler);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, handler);
  }, [data.month, loadMonth]);

  const warningBudgets = data.budgets.filter(
    (b) => b.status === 'warning' || b.status === 'exceeded'
  );
  const exceededCount = data.budgets.filter((b) => b.status === 'exceeded').length;

  return (
    <div className="space-y-6">
      {/* Greeting & Month Picker */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Halo, {userName}</h1>
          <p className="text-sm text-muted-foreground">
            Ringkasan dompet dan arus kas pribadimu.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-xl border bg-card p-1 shadow-xs">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-11 w-11 rounded-lg"
            aria-label="Bulan sebelumnya"
            disabled={loading}
            onClick={() => void loadMonth(shiftMonth(data.month, -1))}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="min-w-32 text-center text-sm font-semibold px-2">
            {data.monthLabel}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-11 w-11 rounded-lg"
            aria-label="Bulan berikutnya"
            disabled={loading}
            onClick={() => void loadMonth(shiftMonth(data.month, 1))}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          <span>{error}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 rounded-xl gap-1.5"
            onClick={() => void loadMonth(data.month)}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Coba Lagi</span>
          </Button>
        </div>
      )}

      {/* Total Balance Card */}
      <Card className="rounded-2xl shadow-sm">
        <CardHeader className="pb-2 flex flex-row items-center justify-between">
          <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
            <Wallet className="h-4 w-4 text-primary" />
            <span>Total Saldo Semua Dompet</span>
          </CardTitle>
          <Link
            href="/dompet"
            className="text-xs font-medium text-primary hover:underline"
          >
            Kelola dompet →
          </Link>
        </CardHeader>
        <CardContent className="space-y-4">
          <Tooltip>
            <TooltipTrigger asChild>
              <p className="inline-block text-3xl sm:text-4xl font-bold tracking-tight tabular-nums cursor-default">
                {Math.abs(data.totalBalance) >= 100_000_000
                  ? formatRupiahShort(data.totalBalance)
                  : formatRupiah(data.totalBalance)}
              </p>
            </TooltipTrigger>
            <TooltipContent>
              <span className="tabular-nums">{formatRupiah(data.totalBalance)}</span>
            </TooltipContent>
          </Tooltip>

          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {data.accounts.map((acc) => (
              <div
                key={acc.id}
                className="flex items-center justify-between rounded-xl border bg-muted/30 px-3.5 py-2.5"
              >
                <span className="text-sm font-medium truncate pr-2">
                  {acc.name}
                </span>
                <span className="text-sm font-semibold tabular-nums shrink-0">
                  {formatRupiah(acc.balance)}
                </span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Budget Alert Banner */}
      {warningBudgets.length > 0 && (
        <div
          role="status"
          className={cn(
            'flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm',
            exceededCount > 0
              ? 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
              : 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300'
          )}
        >
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              {exceededCount > 0
                ? `${exceededCount} anggaran kategori melebihi batas bulan ini.`
                : `${warningBudgets.length} anggaran kategori mendekati batas (≥ 80%).`}
            </span>
          </div>
          <Link href="/anggaran" className="font-semibold underline underline-offset-4">
            Lihat anggaran
          </Link>
        </div>
      )}

      {/* Monthly Summary KPIs */}
      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="rounded-2xl shadow-sm">
          <CardContent className="p-4 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
              <span>Pemasukan ({data.monthLabel})</span>
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                <ArrowDownLeft className="h-4 w-4" />
              </span>
            </div>
            <p className="text-xl sm:text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
              +{formatRupiah(data.summary.income)}
            </p>
            <DeltaBadge
              delta={data.summary.incomeDeltaPercent}
              prevValue={data.summary.prevIncome}
            />
          </CardContent>
        </Card>

        <Card className="rounded-2xl shadow-sm">
          <CardContent className="p-4 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
              <span>Pengeluaran ({data.monthLabel})</span>
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400">
                <ArrowUpRight className="h-4 w-4" />
              </span>
            </div>
            <p className="text-xl sm:text-2xl font-bold tabular-nums text-rose-600 dark:text-rose-400">
              -{formatRupiah(data.summary.expense)}
            </p>
            <DeltaBadge
              delta={data.summary.expenseDeltaPercent}
              prevValue={data.summary.prevExpense}
            />
          </CardContent>
        </Card>

        <Card className="rounded-2xl shadow-sm">
          <CardContent className="p-4 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
              <span>Selisih Bulan Ini</span>
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                <Scale className="h-4 w-4" />
              </span>
            </div>
            <p
              className={cn(
                'text-xl sm:text-2xl font-bold tabular-nums',
                data.summary.net > 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : data.summary.net < 0
                  ? 'text-rose-600 dark:text-rose-400'
                  : ''
              )}
            >
              {data.summary.net > 0 ? '+' : ''}
              {formatRupiah(data.summary.net)}
            </p>
            <DeltaBadge
              delta={data.summary.netDeltaPercent}
              prevValue={data.summary.prevNet}
            />
          </CardContent>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="rounded-2xl shadow-sm lg:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold">
              Pengeluaran Harian
            </CardTitle>
          </CardHeader>
          <CardContent>
            <DailyExpenseChart
              data={data.dailyExpenses}
              monthLabel={data.monthLabel}
            />
          </CardContent>
        </Card>

        <Card className="rounded-2xl shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold">
              Pengeluaran per Kategori
            </CardTitle>
          </CardHeader>
          <CardContent>
            <CategoryDonutChart
              data={data.categoryBreakdown}
              monthLabel={data.monthLabel}
            />
          </CardContent>
        </Card>
      </div>

      {/* Recent Transactions & Top Budgets */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="rounded-2xl shadow-sm">
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <CardTitle className="text-base font-semibold">
              5 Transaksi Terakhir
            </CardTitle>
            <Link
              href="/transaksi"
              className="text-xs font-medium text-primary hover:underline"
            >
              Lihat semua →
            </Link>
          </CardHeader>
          <CardContent>
            {data.recentTransactions.length === 0 ? (
              <div className="py-8 text-center space-y-3">
                <p className="text-sm text-muted-foreground">
                  Belum ada transaksi pada {data.monthLabel}.
                </p>
                <Button
                  type="button"
                  size="sm"
                  className="h-10 rounded-xl gap-1.5"
                  onClick={() => openQuickAdd(null)}
                >
                  <Plus className="h-4 w-4" />
                  <span>Catat Transaksi</span>
                </Button>
              </div>
            ) : (
              <div className="divide-y">
                {data.recentTransactions.map((tx) => {
                  const isTransfer = tx.type === 'transfer';
                  const Icon = isTransfer
                    ? ArrowLeftRight
                    : getCategoryIcon(tx.categoryIcon ?? 'Tag');
                  const title = isTransfer
                    ? `Transfer: ${tx.accountName} → ${tx.transferAccountName ?? ''}`
                    : tx.categoryName ?? 'Kategori';
                  return (
                    <div
                      key={tx.id}
                      className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={cn(
                            'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl',
                            isTransfer
                              ? 'bg-muted text-muted-foreground'
                              : 'text-white'
                          )}
                          style={
                            isTransfer
                              ? undefined
                              : { backgroundColor: tx.categoryColor ?? '#64748B' }
                          }
                        >
                          <Icon className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate">{title}</p>
                          <p className="text-xs text-muted-foreground truncate">
                            {formatTanggalIndonesia(tx.occurredOn)}
                            {tx.note ? ` • ${tx.note}` : ''}
                          </p>
                        </div>
                      </div>
                      <span
                        className={cn(
                          'text-sm font-semibold tabular-nums shrink-0',
                          tx.type === 'income' &&
                            'text-emerald-600 dark:text-emerald-400',
                          tx.type === 'expense' &&
                            'text-rose-600 dark:text-rose-400',
                          tx.type === 'transfer' && 'text-muted-foreground'
                        )}
                      >
                        {formatRupiahSigned(tx.amount, tx.type)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="rounded-2xl shadow-sm">
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <CardTitle className="text-base font-semibold">
              Progres Anggaran Teratas
            </CardTitle>
            <Link
              href="/anggaran"
              className="text-xs font-medium text-primary hover:underline"
            >
              Atur anggaran →
            </Link>
          </CardHeader>
          <CardContent>
            {data.budgets.length === 0 ? (
              <div className="py-8 text-center space-y-3">
                <p className="text-sm text-muted-foreground">
                  Belum ada batas anggaran bulanan yang ditetapkan.
                </p>
                <Button asChild variant="outline" size="sm" className="h-10 rounded-xl">
                  <Link href="/anggaran">Buat Anggaran Pertama</Link>
                </Button>
              </div>
            ) : (
              <div className="space-y-4">
                {data.budgets.slice(0, 4).map((b) => {
                  const Icon = getCategoryIcon(b.categoryIcon);
                  const barWidth = Math.min(100, b.percent);
                  return (
                    <div key={b.id} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white"
                            style={{ backgroundColor: b.categoryColor }}
                          >
                            <Icon className="h-3.5 w-3.5" />
                          </span>
                          <span className="text-sm font-medium truncate">
                            {b.categoryName}
                          </span>
                          {b.status === 'exceeded' && (
                            <Badge variant="destructive" className="text-[10px] px-1.5 py-0">
                              Melebihi
                            </Badge>
                          )}
                          {b.status === 'warning' && (
                            <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30 text-[10px] px-1.5 py-0">
                              Hati-hati
                            </Badge>
                          )}
                        </div>
                        <span className="text-xs font-semibold tabular-nums shrink-0">
                          {b.percent}%
                        </span>
                      </div>

                      <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                        <div
                          className={cn(
                            'h-full rounded-full transition-all',
                            b.status === 'exceeded'
                              ? 'bg-rose-600'
                              : b.status === 'warning'
                              ? 'bg-amber-500'
                              : 'bg-emerald-600'
                          )}
                          style={{ width: `${barWidth}%` }}
                        />
                      </div>

                      <div className="flex items-center justify-between text-xs text-muted-foreground tabular-nums">
                        <span>
                          {formatRupiah(b.spentAmount)} / {formatRupiah(b.limitAmount)}
                        </span>
                        {b.overageAmount > 0 ? (
                          <span className="text-rose-600 dark:text-rose-400 font-medium">
                            Lebih {formatRupiah(b.overageAmount)}
                          </span>
                        ) : (
                          <span>Sisa {formatRupiah(b.remainingAmount)}</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
