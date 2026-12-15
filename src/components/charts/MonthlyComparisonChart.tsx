'use client';

import { BarChart3 } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Skeleton } from '@/components/ui/skeleton';
import { formatRupiah, formatRupiahShort } from '@/lib/money';

interface MonthlySeriesItem {
  month: string;
  label: string;
  income: number;
  expense: number;
}

export function MonthlyComparisonChart({
  data,
}: {
  data: MonthlySeriesItem[];
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const hasData = data.some((d) => d.income > 0 || d.expense > 0);
  const totalIncome = data.reduce((s, d) => s + d.income, 0);
  const totalExpense = data.reduce((s, d) => s + d.expense, 0);

  if (!hasData) {
    return (
      <div className="h-64 flex flex-col items-center justify-center text-center rounded-xl border border-dashed p-4 text-muted-foreground">
        <BarChart3 className="h-8 w-8 mb-2 opacity-60" />
        <p className="text-sm font-medium text-foreground">
          Belum ada data pada rentang ini
        </p>
        <p className="text-xs mt-1">
          Catat pemasukan atau pengeluaran untuk melihat perbandingan bulanan.
        </p>
      </div>
    );
  }

  const ariaLabel = `Grafik perbandingan pemasukan dan pengeluaran per bulan. Total pemasukan ${formatRupiah(
    totalIncome
  )}, total pengeluaran ${formatRupiah(totalExpense)}.`;

  if (!mounted) {
    return <Skeleton className="h-64 w-full rounded-xl" />;
  }

  const chartData = data.map((d) => ({
    ...d,
    shortLabel: d.month,
  }));

  return (
    <div role="img" aria-label={ariaLabel} className="h-72 w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={chartData}
          margin={{ top: 8, right: 12, left: -8, bottom: 0 }}
        >
          <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-border" />
          <XAxis
            dataKey="shortLabel"
            tick={{ fontSize: 11 }}
            tickLine={false}
            axisLine={false}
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
              const item = payload[0]?.payload as MonthlySeriesItem;
              return (
                <div className="rounded-xl border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md space-y-1">
                  <p className="font-semibold">{item.label}</p>
                  <p className="text-emerald-600 dark:text-emerald-400 tabular-nums">
                    + Pemasukan: {formatRupiah(item.income)}
                  </p>
                  <p className="text-rose-600 dark:text-rose-400 tabular-nums">
                    - Pengeluaran: {formatRupiah(item.expense)}
                  </p>
                </div>
              );
            }}
          />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Bar
            dataKey="income"
            name="Pemasukan (+)"
            fill="#16a34a"
            radius={[4, 4, 0, 0]}
            maxBarSize={28}
          />
          <Bar
            dataKey="expense"
            name="Pengeluaran (-)"
            fill="#e11d48"
            radius={[4, 4, 0, 0]}
            maxBarSize={28}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
