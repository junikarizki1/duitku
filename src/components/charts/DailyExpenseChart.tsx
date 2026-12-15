'use client';

import { BarChart3 } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Skeleton } from '@/components/ui/skeleton';
import type { DailyExpensePoint } from '@/lib/data/reports';
import { formatTanggalIndonesia } from '@/lib/date';
import { formatRupiah, formatRupiahShort } from '@/lib/money';

export function DailyExpenseChart({
  data,
  monthLabel,
}: {
  data: DailyExpensePoint[];
  monthLabel: string;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const totalExpense = data.reduce((s, d) => s + d.amount, 0);
  const peakDay = data.reduce<DailyExpensePoint | null>(
    (max, d) => (!max || d.amount > max.amount ? d : max),
    null
  );

  if (totalExpense === 0) {
    return (
      <div className="h-60 flex flex-col items-center justify-center text-center rounded-xl border border-dashed p-4 text-muted-foreground">
        <BarChart3 className="h-8 w-8 mb-2 opacity-60" />
        <p className="text-sm font-medium text-foreground">
          Belum ada pengeluaran di {monthLabel}
        </p>
        <p className="text-xs mt-1">
          Grafik pengeluaran harian akan muncul setelah ada transaksi keluar.
        </p>
      </div>
    );
  }

  const ariaLabel = `Grafik batang pengeluaran harian ${monthLabel}. Total ${formatRupiah(
    totalExpense
  )}${
    peakDay && peakDay.amount > 0
      ? `, tertinggi pada tanggal ${peakDay.day} sebesar ${formatRupiah(peakDay.amount)}`
      : ''
  }.`;

  if (!mounted) {
    return <Skeleton className="h-60 w-full rounded-xl" />;
  }

  return (
    <div role="img" aria-label={ariaLabel} className="h-60 w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-border" />
          <XAxis
            dataKey="day"
            tick={{ fontSize: 11 }}
            tickLine={false}
            axisLine={false}
            interval="preserveStartEnd"
          />
          <YAxis
            tick={{ fontSize: 11 }}
            tickLine={false}
            axisLine={false}
            tickFormatter={(v) => formatRupiahShort(Number(v)).replace('Rp ', '')}
          />
          <Tooltip
            cursor={{ fill: 'var(--muted)', opacity: 0.45 }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const point = payload[0]?.payload as DailyExpensePoint;
              return (
                <div className="rounded-xl border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md">
                  <p className="font-medium">{formatTanggalIndonesia(point.date)}</p>
                  <p className="mt-0.5 font-semibold text-rose-600 dark:text-rose-400 tabular-nums">
                    -{formatRupiah(point.amount)}
                  </p>
                </div>
              );
            }}
          />
          <Bar
            dataKey="amount"
            name="Pengeluaran"
            fill="#e11d48"
            radius={[4, 4, 0, 0]}
            maxBarSize={18}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
