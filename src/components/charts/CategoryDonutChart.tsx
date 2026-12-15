'use client';

import { PieChart as PieIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { Skeleton } from '@/components/ui/skeleton';
import type { CategoryBreakdownItem } from '@/lib/data/reports';
import { formatRupiah } from '@/lib/money';

export function CategoryDonutChart({
  data,
  monthLabel,
}: {
  data: CategoryBreakdownItem[];
  monthLabel: string;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const total = data.reduce((s, d) => s + d.amount, 0);

  if (data.length === 0 || total === 0) {
    return (
      <div className="h-60 flex flex-col items-center justify-center text-center rounded-xl border border-dashed p-4 text-muted-foreground">
        <PieIcon className="h-8 w-8 mb-2 opacity-60" />
        <p className="text-sm font-medium text-foreground">
          Belum ada rincian kategori
        </p>
        <p className="text-xs mt-1">
          Catat pengeluaran di {monthLabel} untuk melihat porsi tiap kategori.
        </p>
      </div>
    );
  }

  const top = data[0];
  const ariaLabel = `Diagram donat pengeluaran per kategori ${monthLabel}. Terbesar ${
    top.name
  } sebesar ${formatRupiah(top.amount)} (${top.percent}%).`;

  if (!mounted) {
    return <Skeleton className="h-60 w-full rounded-xl" />;
  }

  return (
    <div className="space-y-4">
      <div role="img" aria-label={ariaLabel} className="h-52 w-full min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="amount"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={52}
              outerRadius={82}
              paddingAngle={2}
            >
              {data.map((entry) => (
                <Cell key={entry.categoryId} fill={entry.color} stroke="none" />
              ))}
            </Pie>
            <Tooltip
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const item = payload[0]?.payload as CategoryBreakdownItem;
                return (
                  <div className="rounded-xl border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md">
                    <p className="font-medium">{item.name}</p>
                    <p className="mt-0.5 font-semibold tabular-nums">
                      -{formatRupiah(item.amount)} ({item.percent}%)
                    </p>
                  </div>
                );
              }}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>

      <ul className="space-y-2">
        {data.slice(0, 5).map((item) => (
          <li
            key={item.categoryId}
            className="flex items-center justify-between text-xs gap-2"
          >
            <span className="flex items-center gap-2 min-w-0">
              <span
                className="h-2.5 w-2.5 rounded-full shrink-0"
                style={{ backgroundColor: item.color }}
              />
              <span className="truncate font-medium">{item.name}</span>
            </span>
            <span className="shrink-0 tabular-nums text-muted-foreground">
              -{formatRupiah(item.amount)} ({item.percent}%)
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
