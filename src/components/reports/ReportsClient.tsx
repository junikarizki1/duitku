'use client';

import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarDays,
  Loader2,
  RotateCcw,
  Scale,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { DATA_CHANGED_EVENT, useAppContext } from '@/components/AppContext';
import { MonthlyComparisonChart } from '@/components/charts/MonthlyComparisonChart';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { ReportData, ReportPreset } from '@/lib/data/reports';
import { formatTanggalIndonesia } from '@/lib/date';
import { getCategoryIcon } from '@/lib/icons';
import { formatRupiah } from '@/lib/money';
import { computeLocalReport } from '@/lib/offline/compute';
import { isBrowserOnline } from '@/lib/offline/sync-engine';
import { cn } from '@/lib/utils';

const PRESET_OPTIONS: { value: ReportPreset; label: string }[] = [
  { value: 'this_month', label: 'Bulan ini' },
  { value: '3m', label: '3 bulan' },
  { value: '6m', label: '6 bulan' },
  { value: '12m', label: '12 bulan' },
  { value: 'custom', label: 'Kustom' },
];

export function ReportsClient({ initialReport }: { initialReport: ReportData }) {
  const { snapshot, snapshotVersion, isOnline, pendingCount } = useAppContext();
  const [report, setReport] = useState<ReportData>(initialReport);
  const [preset, setPreset] = useState<ReportPreset>(initialReport.preset);
  const [customStart, setCustomStart] = useState(initialReport.startDate);
  const [customEnd, setCustomEnd] = useState(initialReport.endDate);
  const [categoryTab, setCategoryTab] = useState<'expense' | 'income'>('expense');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchReport = useCallback(
    async (nextPreset: ReportPreset, start?: string, end?: string) => {
      setError(null);

      if ((!isOnline || !isBrowserOnline() || pendingCount > 0) && snapshot) {
        const local = computeLocalReport(snapshot, {
          preset: nextPreset,
          startDate: start,
          endDate: end,
        });
        setReport(local);
        setCustomStart(local.startDate);
        setCustomEnd(local.endDate);
        return;
      }

      setLoading(true);
      try {
        const params = new URLSearchParams({ preset: nextPreset });
        if (nextPreset === 'custom' && start && end) {
          params.set('startDate', start);
          params.set('endDate', end);
        }
        const res = await fetch(`/api/reports?${params.toString()}`);
        if (!res.ok) throw new Error('Gagal memuat laporan');
        const data = (await res.json()) as ReportData;
        setReport(data);
        setCustomStart(data.startDate);
        setCustomEnd(data.endDate);
      } catch {
        if (snapshot) {
          const local = computeLocalReport(snapshot, {
            preset: nextPreset,
            startDate: start,
            endDate: end,
          });
          setReport(local);
          setCustomStart(local.startDate);
          setCustomEnd(local.endDate);
        } else {
          setError('Gagal memuat data laporan.');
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
      const local = computeLocalReport(snapshot, {
        preset,
        startDate: customStart,
        endDate: customEnd,
      });
      setReport(local);
    }
  }, [snapshotVersion, snapshot, isOnline, pendingCount, preset, customStart, customEnd]);

  useEffect(() => {
    const handler = () => {
      void fetchReport(preset, customStart, customEnd);
    };
    window.addEventListener(DATA_CHANGED_EVENT, handler);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, handler);
  }, [fetchReport, preset, customStart, customEnd]);

  const handlePresetClick = (value: ReportPreset) => {
    setPreset(value);
    if (value !== 'custom') {
      void fetchReport(value);
    }
  };

  const handleApplyCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customStart || !customEnd || customStart > customEnd) {
      setError('Rentang tanggal kustom tidak valid.');
      return;
    }
    void fetchReport('custom', customStart, customEnd);
  };

  const activeCategoryList =
    categoryTab === 'expense' ? report.expenseByCategory : report.incomeByCategory;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Laporan Keuangan</h1>
          <p className="text-sm text-muted-foreground">
            Periode {formatTanggalIndonesia(report.startDate)} –{' '}
            {formatTanggalIndonesia(report.endDate)} ({report.daysCount} hari)
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {PRESET_OPTIONS.map((opt) => (
            <Button
              key={opt.value}
              type="button"
              variant={preset === opt.value ? 'default' : 'outline'}
              size="sm"
              className="h-10 rounded-xl"
              onClick={() => handlePresetClick(opt.value)}
            >
              {opt.label}
            </Button>
          ))}
        </div>
      </div>

      {preset === 'custom' && (
        <Card className="rounded-2xl shadow-sm">
          <CardContent className="p-4">
            <form
              onSubmit={handleApplyCustom}
              className="flex flex-wrap items-end gap-3"
            >
              <div className="flex-1 min-w-36 space-y-1">
                <label htmlFor="custom-start-date" className="text-xs text-muted-foreground">Dari Tanggal</label>
                <Input
                  id="custom-start-date"
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="h-11 rounded-xl"
                />
              </div>
              <div className="flex-1 min-w-36 space-y-1">
                <label htmlFor="custom-end-date" className="text-xs text-muted-foreground">Sampai Tanggal</label>
                <Input
                  id="custom-end-date"
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="h-11 rounded-xl"
                />
              </div>
              <Button type="submit" className="h-11 rounded-xl" disabled={loading}>
                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Terapkan
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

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
            onClick={() => void fetchReport(preset, customStart, customEnd)}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Coba Lagi</span>
          </Button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="rounded-2xl shadow-sm">
          <CardContent className="p-4 space-y-1">
            <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <ArrowDownLeft className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              Total Pemasukan
            </span>
            <p className="text-xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
              +{formatRupiah(report.totals.income)}
            </p>
          </CardContent>
        </Card>

        <Card className="rounded-2xl shadow-sm">
          <CardContent className="p-4 space-y-1">
            <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <ArrowUpRight className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />
              Total Pengeluaran
            </span>
            <p className="text-xl font-bold tabular-nums text-rose-600 dark:text-rose-400">
              -{formatRupiah(report.totals.expense)}
            </p>
          </CardContent>
        </Card>

        <Card className="rounded-2xl shadow-sm">
          <CardContent className="p-4 space-y-1">
            <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <Scale className="h-3.5 w-3.5" />
              Selisih Bersih
            </span>
            <p
              className={cn(
                'text-xl font-bold tabular-nums',
                report.totals.net > 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : report.totals.net < 0
                  ? 'text-rose-600 dark:text-rose-400'
                  : ''
              )}
            >
              {report.totals.net > 0 ? '+' : ''}
              {formatRupiah(report.totals.net)}
            </p>
          </CardContent>
        </Card>

        <Card className="rounded-2xl shadow-sm">
          <CardContent className="p-4 space-y-1">
            <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <CalendarDays className="h-3.5 w-3.5" />
              Rata-rata Keluar / Hari
            </span>
            <p className="text-xl font-bold tabular-nums">
              {formatRupiah(report.totals.avgDailyExpense)}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Monthly Income vs Expense Chart */}
      <Card className="rounded-2xl shadow-sm">
        <CardHeader className="pb-2">
          <CardTitle className="text-base font-semibold">
            Pemasukan vs Pengeluaran per Bulan
          </CardTitle>
        </CardHeader>
        <CardContent>
          <MonthlyComparisonChart data={report.monthlySeries} />
        </CardContent>
      </Card>

      {/* Breakdown & Top 5 Expenses */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="rounded-2xl shadow-sm">
          <CardHeader className="pb-3 flex flex-row items-center justify-between gap-2">
            <CardTitle className="text-base font-semibold">
              Rincian per Kategori
            </CardTitle>
            <Tabs
              value={categoryTab}
              onValueChange={(v) => setCategoryTab(v as 'expense' | 'income')}
            >
              <TabsList className="h-9 rounded-lg">
                <TabsTrigger value="expense" className="text-xs px-2.5">
                  Keluar
                </TabsTrigger>
                <TabsTrigger value="income" className="text-xs px-2.5">
                  Masuk
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </CardHeader>
          <CardContent>
            {activeCategoryList.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                Belum ada transaksi {categoryTab === 'expense' ? 'pengeluaran' : 'pemasukan'}{' '}
                pada periode ini.
              </p>
            ) : (
              <div className="space-y-3.5">
                {activeCategoryList.map((cat) => {
                  const Icon = getCategoryIcon(cat.icon);
                  return (
                    <div key={cat.categoryId} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-sm">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white"
                            style={{ backgroundColor: cat.color }}
                          >
                            <Icon className="h-3.5 w-3.5" />
                          </span>
                          <span className="font-medium truncate">{cat.name}</span>
                        </div>
                        <span className="tabular-nums font-semibold shrink-0">
                          {categoryTab === 'expense' ? '-' : '+'}
                          {formatRupiah(cat.amount)}{' '}
                          <span className="text-xs font-normal text-muted-foreground">
                            ({cat.percent}%)
                          </span>
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.min(100, cat.percent)}%`,
                            backgroundColor: cat.color,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="rounded-2xl shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold">
              5 Pengeluaran Terbesar
            </CardTitle>
          </CardHeader>
          <CardContent>
            {report.topExpenses.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                Belum ada pengeluaran pada periode ini.
              </p>
            ) : (
              <div className="divide-y">
                {report.topExpenses.map((tx, idx) => {
                  const Icon = getCategoryIcon(tx.categoryIcon ?? 'Tag');
                  return (
                    <div
                      key={tx.id}
                      className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="text-xs font-bold text-muted-foreground w-4 shrink-0 tabular-nums">
                          {idx + 1}.
                        </span>
                        <span
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white"
                          style={{ backgroundColor: tx.categoryColor ?? '#64748B' }}
                        >
                          <Icon className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate">
                            {tx.categoryName ?? 'Pengeluaran'}
                          </p>
                          <p className="text-xs text-muted-foreground truncate">
                            {formatTanggalIndonesia(tx.occurredOn)} • {tx.accountName}
                            {tx.note ? ` • ${tx.note}` : ''}
                          </p>
                        </div>
                      </div>
                      <span className="text-sm font-semibold tabular-nums text-rose-600 dark:text-rose-400 shrink-0">
                        -{formatRupiah(tx.amount)}
                      </span>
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
