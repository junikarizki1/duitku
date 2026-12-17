'use client';

import { PieChart as PieIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { Skeleton } from '@/components/ui/skeleton';
import type { AccountWithBalance } from '@/lib/data/accounts';
import { formatRupiah } from '@/lib/money';

const PALETTE = [
  '#2563EB',
  '#16A34A',
  '#9333EA',
  '#EA580C',
  '#0891B2',
  '#DB2777',
  '#D97706',
  '#64748B',
];

interface AllocationItem {
  accountId: string;
  name: string;
  balance: number;
  percent: number;
  color: string;
}

export function WalletAllocationChart({
  accounts,
}: {
  accounts: AccountWithBalance[];
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const positiveAccounts = accounts
    .filter((a) => !a.archived && a.balance > 0)
    .sort((a, b) => b.balance - a.balance);
  const total = positiveAccounts.reduce((s, a) => s + a.balance, 0);

  if (positiveAccounts.length === 0 || total <= 0) {
    return (
      <div className="h-60 flex flex-col items-center justify-center text-center rounded-xl border border-dashed p-4 text-muted-foreground">
        <PieIcon className="h-8 w-8 mb-2 opacity-60" />
        <p className="text-sm font-medium text-foreground">
          Belum ada alokasi saldo dompet
        </p>
        <p className="text-xs mt-1">
          Isi saldo awal atau catat pemasukan agar porsi tiap dompet terlihat.
        </p>
      </div>
    );
  }

  const data: AllocationItem[] = positiveAccounts.map((acc, idx) => ({
    accountId: acc.id,
    name: acc.name,
    balance: acc.balance,
    percent: Math.round((acc.balance * 100) / total),
    color: PALETTE[idx % PALETTE.length],
  }));

  const top = data[0];
  const ariaLabel = `Diagram donat alokasi saldo dompet. Total ${formatRupiah(
    total
  )}. Terbesar ${top.name} sebesar ${formatRupiah(top.balance)} (${
    top.percent
  }%).`;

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
              dataKey="balance"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={52}
              outerRadius={82}
              paddingAngle={2}
            >
              {data.map((entry) => (
                <Cell key={entry.accountId} fill={entry.color} stroke="none" />
              ))}
            </Pie>
            <Tooltip
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const item = payload[0]?.payload as AllocationItem;
                return (
                  <div className="rounded-xl border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md">
                    <p className="font-medium">{item.name}</p>
                    <p className="mt-0.5 font-semibold tabular-nums">
                      {formatRupiah(item.balance)} ({item.percent}%)
                    </p>
                  </div>
                );
              }}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>

      <ul className="space-y-2">
        {data.map((item) => (
          <li
            key={item.accountId}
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
              {formatRupiah(item.balance)} ({item.percent}%)
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
