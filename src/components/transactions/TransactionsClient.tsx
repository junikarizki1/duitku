'use client';

import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Download,
  FilterX,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  DATA_CHANGED_EVENT,
  type DataChangedDetail,
  useAppContext,
} from '@/components/AppContext';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { TransactionListItem, TransactionType } from '@/lib/data/transactions';
import { buildCsv } from '@/lib/csv';
import { formatTanggalGrup } from '@/lib/date';
import { getCategoryIcon } from '@/lib/icons';
import { formatRupiah, formatRupiahSigned } from '@/lib/money';
import { computeLocalTransactions } from '@/lib/offline/compute';
import { isBrowserOnline } from '@/lib/offline/sync-engine';
import { cn } from '@/lib/utils';

interface TransactionsClientProps {
  initialItems: TransactionListItem[];
  initialTotalCount: number;
  initialHasMore: boolean;
  initialTotals: { income: number; expense: number; net: number };
}

export function TransactionsClient({
  initialItems,
  initialTotalCount,
  initialHasMore,
  initialTotals,
}: TransactionsClientProps) {
  const router = useRouter();
  const {
    accounts,
    categories,
    today,
    openQuickAdd,
    snapshot,
    snapshotVersion,
    isOnline,
    pendingCount,
    executeMutation,
  } = useAppContext();

  const [items, setItems] = useState<TransactionListItem[]>(initialItems);
  const [totalCount, setTotalCount] = useState(initialTotalCount);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [totals, setTotals] = useState(initialTotals);
  const [page, setPage] = useState(1);

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [month, setMonth] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [accountId, setAccountId] = useState('all');
  const [categoryId, setCategoryId] = useState('all');
  const [type, setType] = useState<'all' | TransactionType>('all');

  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const isFirstRender = useRef(true);

  // Debounce search input
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  const buildQueryString = useCallback(
    (pageNum = 1, includePagination = true) => {
      const params = new URLSearchParams();
      if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim());
      if (month) params.set('month', month);
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);
      if (accountId !== 'all') params.set('accountId', accountId);
      if (categoryId !== 'all') params.set('categoryId', categoryId);
      if (type !== 'all') params.set('type', type);
      if (includePagination) {
        params.set('page', String(pageNum));
        params.set('limit', '30');
      }
      return params.toString();
    },
    [debouncedSearch, month, startDate, endDate, accountId, categoryId, type]
  );

  const buildLocalFilters = useCallback(
    (pageNum = 1, limit = 30) => ({
      search: debouncedSearch.trim() || undefined,
      month: month || undefined,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      accountId: accountId !== 'all' ? accountId : undefined,
      categoryId: categoryId !== 'all' ? categoryId : undefined,
      type: type !== 'all' ? type : undefined,
      page: pageNum,
      limit,
    }),
    [debouncedSearch, month, startDate, endDate, accountId, categoryId, type]
  );

  const fetchTransactions = useCallback(
    async (pageNum = 1, append = false) => {
      setFetchError(null);

      if ((!isOnline || !isBrowserOnline() || pendingCount > 0) && snapshot) {
        const localData = computeLocalTransactions(
          snapshot.transactions,
          buildLocalFilters(pageNum, 30)
        );
        setItems((prev) => (append ? [...prev, ...localData.items] : localData.items));
        setTotalCount(localData.totalCount);
        setHasMore(localData.hasMore);
        setTotals(localData.totals);
        setPage(pageNum);
        return;
      }

      if (append) setLoadingMore(true);
      else setLoading(true);

      try {
        const qs = buildQueryString(pageNum, true);
        const res = await fetch(`/api/transactions?${qs}`);
        if (!res.ok) {
          throw new Error('Gagal memuat transaksi.');
        }
        const data = (await res.json()) as {
          items: TransactionListItem[];
          totalCount: number;
          hasMore: boolean;
          totals: { income: number; expense: number; net: number };
        };

        setItems((prev) => (append ? [...prev, ...data.items] : data.items));
        setTotalCount(data.totalCount);
        setHasMore(data.hasMore);
        setTotals(data.totals);
        setPage(pageNum);
      } catch {
        if (snapshot) {
          const localData = computeLocalTransactions(
            snapshot.transactions,
            buildLocalFilters(pageNum, 30)
          );
          setItems((prev) => (append ? [...prev, ...localData.items] : localData.items));
          setTotalCount(localData.totalCount);
          setHasMore(localData.hasMore);
          setTotals(localData.totals);
          setPage(pageNum);
        } else {
          setFetchError('Gagal memuat daftar transaksi.');
        }
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [buildQueryString, buildLocalFilters, isOnline, pendingCount, snapshot]
  );

  useEffect(() => {
    if (snapshotVersion === 0 || !snapshot) return;
    if (!isOnline || !isBrowserOnline() || pendingCount > 0) {
      const localData = computeLocalTransactions(
        snapshot.transactions,
        buildLocalFilters(1, 30)
      );
      setItems(localData.items);
      setTotalCount(localData.totalCount);
      setHasMore(localData.hasMore);
      setTotals(localData.totals);
      setPage(1);
    }
  }, [snapshotVersion, snapshot, isOnline, pendingCount, buildLocalFilters]);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    void fetchTransactions(1, false);
  }, [fetchTransactions]);

  // Listen for Quick Add / Edit optimistic updates
  useEffect(() => {
    const handler = (event: Event) => {
      const custom = event as CustomEvent<DataChangedDetail>;
      const tx = custom.detail?.optimisticTx;
      const action = custom.detail?.action;

      if (tx && action === 'create') {
        setItems((prev) => {
          if (prev.some((p) => p.id === tx.id)) return prev;
          return [tx, ...prev];
        });
      } else if (tx && action === 'update') {
        setItems((prev) => prev.map((p) => (p.id === tx.id ? tx : p)));
      }

      void fetchTransactions(1, false);
    };

    window.addEventListener(DATA_CHANGED_EVENT, handler);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, handler);
  }, [fetchTransactions]);

  const handleRestore = async (deletedTx: TransactionListItem) => {
    const payload = {
      id: deletedTx.id,
      accountId: deletedTx.accountId,
      type: deletedTx.type,
      amount: deletedTx.amount,
      categoryId: deletedTx.categoryId,
      transferAccountId: deletedTx.transferAccountId,
      note: deletedTx.note,
      occurredOn: deletedTx.occurredOn,
      recurringRuleId: deletedTx.recurringRuleId,
    };

    const result = await executeMutation({
      entity: 'transaction',
      action: 'create',
      targetId: deletedTx.id,
      payload,
      optimisticTx: deletedTx,
      txAction: 'create',
      onlineRequest: () =>
        fetch('/api/transactions/restore', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }),
    });

    if (!result.ok) {
      toast.error(result.error ?? 'Gagal mengembalikan transaksi.');
      return;
    }

    toast.success('Transaksi dikembalikan');
    await fetchTransactions(1, false);
    if (!result.offline) {
      router.refresh();
    }
  };

  const handleDelete = async (tx: TransactionListItem) => {
    const prevItems = items;
    const prevTotalCount = totalCount;
    const prevTotals = totals;

    // Optimistic removal
    setItems((curr) => curr.filter((item) => item.id !== tx.id));
    setTotalCount((c) => Math.max(0, c - 1));
    setTotals((t) => {
      const income =
        tx.type === 'income' ? Math.max(0, t.income - tx.amount) : t.income;
      const expense =
        tx.type === 'expense' ? Math.max(0, t.expense - tx.amount) : t.expense;
      return { income, expense, net: income - expense };
    });

    const result = await executeMutation({
      entity: 'transaction',
      action: 'delete',
      targetId: tx.id,
      payload: {},
      optimisticTx: tx,
      txAction: 'delete',
      onlineRequest: () =>
        fetch(`/api/transactions/${tx.id}`, {
          method: 'DELETE',
        }),
    });

    if (!result.ok) {
      setItems(prevItems);
      setTotalCount(prevTotalCount);
      setTotals(prevTotals);
      toast.error(result.error ?? 'Gagal menghapus transaksi.');
      return;
    }

    if (!result.offline) {
      router.refresh();
    }
    toast('Transaksi dihapus', {
      action: {
        label: 'Urungkan',
        onClick: () => {
          void handleRestore(tx);
        },
      },
      duration: 6000,
    });
  };

  const resetFilters = () => {
    setSearch('');
    setDebouncedSearch('');
    setMonth('');
    setStartDate('');
    setEndDate('');
    setAccountId('all');
    setCategoryId('all');
    setType('all');
  };

  const hasActiveFilters = Boolean(
    search.trim() ||
      month ||
      startDate ||
      endDate ||
      accountId !== 'all' ||
      categoryId !== 'all' ||
      type !== 'all'
  );

  // Group items by date (occurredOn)
  const groupedDays = useMemo(() => {
    const map = new Map<string, TransactionListItem[]>();
    for (const item of items) {
      const list = map.get(item.occurredOn) ?? [];
      list.push(item);
      map.set(item.occurredOn, list);
    }

    return Array.from(map.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([date, dayItems]) => {
        const dayIncome = dayItems
          .filter((i) => i.type === 'income')
          .reduce((s, i) => s + i.amount, 0);
        const dayExpense = dayItems
          .filter((i) => i.type === 'expense')
          .reduce((s, i) => s + i.amount, 0);
        return {
          date,
          label: formatTanggalGrup(date, today),
          items: dayItems,
          dayNet: dayIncome - dayExpense,
        };
      });
  }, [items, today]);

  const exportUrl = `/api/transactions/export?${buildQueryString(1, false)}`;

  const handleExportCsv = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (isOnline && isBrowserOnline() && pendingCount === 0) {
      return;
    }
    if (!snapshot) return;

    e.preventDefault();
    const { items: exportRows } = computeLocalTransactions(
      snapshot.transactions,
      buildLocalFilters(1, 10_000)
    );
    const typeLabels: Record<TransactionType, string> = {
      income: 'Pemasukan',
      expense: 'Pengeluaran',
      transfer: 'Transfer',
    };
    const csv = buildCsv(
      ['Tanggal', 'Tipe', 'Dompet', 'Dompet Tujuan', 'Kategori', 'Jumlah (Rp)', 'Catatan'],
      exportRows.map((row) => [
        row.occurredOn,
        typeLabels[row.type],
        row.accountName,
        row.transferAccountName ?? '',
        row.categoryName ?? '',
        row.amount,
        row.note ?? '',
      ])
    );
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `duitku-transaksi-${today}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Transaksi</h1>
          <p className="text-sm text-muted-foreground">
            {totalCount} transaksi ditemukan
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button asChild variant="outline" className="h-11 rounded-xl gap-2">
            <a href={exportUrl} download onClick={handleExportCsv}>
              <Download className="h-4 w-4" />
              <span>Ekspor CSV</span>
            </a>
          </Button>
          <Button
            type="button"
            onClick={() => openQuickAdd(null)}
            className="h-11 rounded-xl gap-2"
          >
            <Plus className="h-4 w-4" />
            <span>Catat</span>
          </Button>
        </div>
      </div>

      {/* Filters */}
      <Card className="rounded-2xl shadow-sm">
        <CardContent className="p-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative sm:col-span-2">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                type="search"
                aria-label="Cari transaksi"
                placeholder="Cari catatan atau kategori..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-11 rounded-xl pl-10"
              />
            </div>

            <Select
              value={type}
              onValueChange={(v) => setType(v as 'all' | TransactionType)}
            >
              <SelectTrigger aria-label="Filter tipe" className="h-11 rounded-xl w-full">
                <SelectValue placeholder="Semua Tipe" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua Tipe</SelectItem>
                <SelectItem value="expense">Pengeluaran</SelectItem>
                <SelectItem value="income">Pemasukan</SelectItem>
                <SelectItem value="transfer">Transfer</SelectItem>
              </SelectContent>
            </Select>

            <Select value={accountId} onValueChange={setAccountId}>
              <SelectTrigger aria-label="Filter dompet" className="h-11 rounded-xl w-full">
                <SelectValue placeholder="Semua Dompet" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua Dompet</SelectItem>
                {accounts.map((acc) => (
                  <SelectItem key={acc.id} value={acc.id}>
                    {acc.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 items-end">
            <Select value={categoryId} onValueChange={setCategoryId}>
              <SelectTrigger
                aria-label="Filter kategori"
                className="h-11 rounded-xl w-full"
              >
                <SelectValue placeholder="Semua Kategori" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua Kategori</SelectItem>
                {categories.map((cat) => (
                  <SelectItem key={cat.id} value={cat.id}>
                    {cat.name} ({cat.type === 'expense' ? 'Keluar' : 'Masuk'})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <div>
              <label htmlFor="filter-month" className="block text-xs text-muted-foreground mb-1">
                Bulan
              </label>
              <Input
                id="filter-month"
                type="month"
                aria-label="Filter bulan"
                value={month}
                onChange={(e) => {
                  setMonth(e.target.value);
                  if (e.target.value) {
                    setStartDate('');
                    setEndDate('');
                  }
                }}
                className="h-11 rounded-xl"
              />
            </div>

            <div>
              <label htmlFor="filter-start-date" className="block text-xs text-muted-foreground mb-1">
                Dari Tanggal
              </label>
              <Input
                id="filter-start-date"
                type="date"
                aria-label="Dari tanggal"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  if (e.target.value) setMonth('');
                }}
                className="h-11 rounded-xl"
              />
            </div>

            <div>
              <label htmlFor="filter-end-date" className="block text-xs text-muted-foreground mb-1">
                Sampai Tanggal
              </label>
              <Input
                id="filter-end-date"
                type="date"
                aria-label="Sampai tanggal"
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  if (e.target.value) setMonth('');
                }}
                className="h-11 rounded-xl"
              />
            </div>
          </div>

          {hasActiveFilters && (
            <div className="flex justify-end">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-10 rounded-xl gap-1.5 text-muted-foreground"
                onClick={resetFilters}
              >
                <FilterX className="h-4 w-4" />
                <span>Reset Filter</span>
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Filter Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Card className="rounded-2xl shadow-sm">
          <CardContent className="p-3.5 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <ArrowDownLeft className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              Pemasukan
            </span>
            <span className="font-semibold text-sm tabular-nums text-emerald-600 dark:text-emerald-400">
              +{formatRupiah(totals.income)}
            </span>
          </CardContent>
        </Card>

        <Card className="rounded-2xl shadow-sm">
          <CardContent className="p-3.5 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <ArrowUpRight className="h-4 w-4 text-rose-600 dark:text-rose-400" />
              Pengeluaran
            </span>
            <span className="font-semibold text-sm tabular-nums text-rose-600 dark:text-rose-400">
              -{formatRupiah(totals.expense)}
            </span>
          </CardContent>
        </Card>

        <Card className="rounded-2xl shadow-sm">
          <CardContent className="p-3.5 flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">
              Selisih Bersih
            </span>
            <span
              className={cn(
                'font-semibold text-sm tabular-nums',
                totals.net > 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : totals.net < 0
                  ? 'text-rose-600 dark:text-rose-400'
                  : ''
              )}
            >
              {totals.net > 0 ? '+' : ''}
              {formatRupiah(totals.net)}
            </span>
          </CardContent>
        </Card>
      </div>

      {/* Transaction List */}
      {fetchError ? (
        <Card className="rounded-2xl shadow-sm">
          <CardContent className="py-10 text-center space-y-3">
            <p className="text-sm text-destructive">{fetchError}</p>
            <Button
              type="button"
              variant="outline"
              className="h-11 rounded-xl gap-2"
              onClick={() => void fetchTransactions(1, false)}
            >
              <RotateCcw className="h-4 w-4" />
              <span>Coba Lagi</span>
            </Button>
          </CardContent>
        </Card>
      ) : loading ? (
        <Card className="rounded-2xl shadow-sm">
          <CardContent className="py-12 flex items-center justify-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Memuat transaksi...</span>
          </CardContent>
        </Card>
      ) : groupedDays.length === 0 ? (
        <Card className="rounded-2xl shadow-sm">
          <CardContent className="py-12 text-center space-y-3">
            <p className="font-medium">Belum ada transaksi</p>
            <p className="text-sm text-muted-foreground">
              {hasActiveFilters
                ? 'Tidak ada transaksi yang sesuai dengan filter saat ini.'
                : 'Catat pemasukan, pengeluaran, atau transfer pertamamu.'}
            </p>
            <Button
              type="button"
              onClick={() => openQuickAdd(null)}
              className="h-11 rounded-xl gap-2"
            >
              <Plus className="h-4 w-4" />
              <span>Catat Transaksi</span>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {groupedDays.map((group) => (
            <section key={group.date} className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {group.label}
                </h2>
                <span className="text-xs font-medium tabular-nums text-muted-foreground">
                  {group.dayNet > 0 ? '+' : ''}
                  {formatRupiah(group.dayNet)}
                </span>
              </div>

              <Card className="rounded-2xl shadow-sm overflow-hidden">
                <CardContent className="p-0 divide-y">
                  {group.items.map((tx) => {
                    const isTransfer = tx.type === 'transfer';
                    const CatIcon = isTransfer
                      ? ArrowLeftRight
                      : getCategoryIcon(tx.categoryIcon ?? 'Tag');
                    const title = isTransfer
                      ? `Transfer: ${tx.accountName} → ${tx.transferAccountName ?? 'Dompet'}`
                      : tx.categoryName ?? 'Tanpa Kategori';

                    return (
                      <div
                        key={tx.id}
                        className="flex items-center gap-3 px-4 py-3 hover:bg-muted/40 transition-colors"
                      >
                        <span
                          className={cn(
                            'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl',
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
                          <CatIcon className="h-5 w-5" />
                        </span>

                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium truncate">{title}</p>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                            {!isTransfer && <span>{tx.accountName}</span>}
                            {tx.note && (
                              <>
                                {!isTransfer && <span>•</span>}
                                <span className="truncate">{tx.note}</span>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
                          <span
                            className={cn(
                              'inline-flex items-center gap-1 text-sm font-semibold tabular-nums',
                              tx.type === 'income' &&
                                'text-emerald-600 dark:text-emerald-400',
                              tx.type === 'expense' &&
                                'text-rose-600 dark:text-rose-400',
                              tx.type === 'transfer' && 'text-muted-foreground'
                            )}
                          >
                            {tx.type === 'income' && (
                              <ArrowDownLeft className="h-3.5 w-3.5 hidden sm:inline" />
                            )}
                            {tx.type === 'expense' && (
                              <ArrowUpRight className="h-3.5 w-3.5 hidden sm:inline" />
                            )}
                            {formatRupiahSigned(tx.amount, tx.type)}
                          </span>

                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-11 w-11 rounded-xl"
                            onClick={() => openQuickAdd(tx)}
                            aria-label={`Ubah transaksi ${title}`}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>

                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-11 w-11 rounded-xl text-destructive hover:text-destructive"
                            onClick={() => handleDelete(tx)}
                            aria-label={`Hapus transaksi ${title}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </CardContent>
              </Card>
            </section>
          ))}

          {hasMore && (
            <div className="flex justify-center pt-2">
              <Button
                type="button"
                variant="outline"
                className="h-11 rounded-xl gap-2"
                disabled={loadingMore}
                onClick={() => void fetchTransactions(page + 1, true)}
              >
                {loadingMore && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Muat Lebih Banyak</span>
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
