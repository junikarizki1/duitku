'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from 'react';
import ThemeToggle from '@/components/ThemeToggle';
import {
  formatMonthLabel,
  formatRupiah,
  formatTanggalIndonesia,
  shiftMonth,
} from '@/lib/format';
import type {
  Summary,
  Transaction,
  TransactionType,
} from '@/types/transaction';

interface DuitKuAppProps {
  initialMonth: string;
  todayDate: string;
}

const PRESET_CATEGORIES: Record<TransactionType, string[]> = {
  expense: [
    'Makan & Minum',
    'Transportasi',
    'Belanja',
    'Tagihan',
    'Hiburan',
    'Kesehatan',
    'Pendidikan',
    'Lainnya',
  ],
  income: ['Gaji', 'Bonus', 'Freelance', 'Investasi', 'Hadiah', 'Lainnya'],
};

const QUICK_AMOUNTS = [
  { label: '+10rb', value: 10_000 },
  { label: '+25rb', value: 25_000 },
  { label: '+50rb', value: 50_000 },
  { label: '+100rb', value: 100_000 },
  { label: '+500rb', value: 500_000 },
];

const CHART_COLORS = [
  '#f43f5e', // rose-500
  '#f97316', // orange-500
  '#eab308', // yellow-500
  '#10b981', // emerald-500
  '#06b6d4', // cyan-500
  '#6366f1', // indigo-500
  '#a855f7', // purple-500
];

const EMPTY_SUMMARY: Summary = {
  income: 0,
  expense: 0,
  balance: 0,
  byCategory: [],
};

function getYesterdayDate(todayStr: string): string {
  const [y, m, d] = todayStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d - 1));
  return dt.toISOString().slice(0, 10);
}

function getPercentDelta(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  const safe = /^[=+\-@]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

async function readErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { error?: unknown };
    if (typeof data.error === 'string' && data.error.trim().length > 0) {
      return data.error;
    }
  } catch {
    // Abaikan error parsing JSON
  }
  return fallback;
}

export default function DuitKuApp({
  initialMonth,
  todayDate,
}: DuitKuAppProps) {
  const yesterdayDate = useMemo(() => getYesterdayDate(todayDate), [todayDate]);
  const currentMonth = useMemo(() => todayDate.slice(0, 7), [todayDate]);

  const [selectedMonth, setSelectedMonth] = useState<string>(initialMonth);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [summary, setSummary] = useState<Summary>(EMPTY_SUMMARY);
  const [prevSummary, setPrevSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState<number>(0);

  // Mode privasi & toast
  const [hideAmounts, setHideAmounts] = useState<boolean>(false);
  const [toast, setToast] = useState<{
    message: string;
    tone: 'success' | 'error';
  } | null>(null);

  // Filter & pencarian transaksi
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);

  // Form tambah transaksi
  const [type, setType] = useState<TransactionType>('expense');
  const [amountInput, setAmountInput] = useState<string>('');
  const [category, setCategory] = useState<string>('Makan & Minum');
  const [occurredOn, setOccurredOn] = useState<string>(todayDate);
  const [note, setNote] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Modal edit transaksi
  const [editTarget, setEditTarget] = useState<Transaction | null>(null);
  const [editType, setEditType] = useState<TransactionType>('expense');
  const [editAmountInput, setEditAmountInput] = useState<string>('');
  const [editCategory, setEditCategory] = useState<string>('');
  const [editOccurredOn, setEditOccurredOn] = useState<string>('');
  const [editNote, setEditNote] = useState<string>('');
  const [editSubmitting, setEditSubmitting] = useState<boolean>(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Modal konfirmasi hapus
  const [deleteTarget, setDeleteTarget] = useState<Transaction | null>(null);
  const [deleting, setDeleting] = useState<boolean>(false);

  const showToast = useCallback(
    (message: string, tone: 'success' | 'error' = 'success') => {
      setToast({ message, tone });
    },
    []
  );

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(timer);
  }, [toast]);

  // Shortcut Esc untuk menutup modal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (deleteTarget && !deleting) setDeleteTarget(null);
        else if (editTarget && !editSubmitting) setEditTarget(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [deleteTarget, deleting, editTarget, editSubmitting]);

  const triggerReload = useCallback(() => {
    setRefreshTick((prev) => prev + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadMonthData() {
      setLoading(true);
      setFetchError(null);

      try {
        const prevMonth = shiftMonth(selectedMonth, -1);
        const [txRes, sumRes, prevSumRes] = await Promise.all([
          fetch(`/api/transactions?month=${encodeURIComponent(selectedMonth)}`, {
            cache: 'no-store',
          }),
          fetch(`/api/summary?month=${encodeURIComponent(selectedMonth)}`, {
            cache: 'no-store',
          }),
          fetch(`/api/summary?month=${encodeURIComponent(prevMonth)}`, {
            cache: 'no-store',
          }).catch(() => null),
        ]);

        if (!txRes.ok) {
          throw new Error(
            await readErrorMessage(txRes, 'Gagal memuat daftar transaksi.')
          );
        }
        if (!sumRes.ok) {
          throw new Error(
            await readErrorMessage(sumRes, 'Gagal memuat ringkasan bulanan.')
          );
        }

        const [txData, sumData] = (await Promise.all([
          txRes.json(),
          sumRes.json(),
        ])) as [Transaction[], Summary];

        let prevData: Summary | null = null;
        if (prevSumRes && prevSumRes.ok) {
          prevData = (await prevSumRes.json()) as Summary;
        }

        if (!cancelled) {
          setTransactions(txData);
          setSummary(sumData);
          setPrevSummary(prevData);
        }
      } catch (err) {
        if (!cancelled) {
          setFetchError(
            err instanceof Error
              ? err.message
              : 'Terjadi kesalahan saat menghubungi server.'
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadMonthData();

    return () => {
      cancelled = true;
    };
  }, [selectedMonth, refreshTick]);

  const displayMoney = useCallback(
    (amount: number) => (hideAmounts ? 'Rp ••••••' : formatRupiah(amount)),
    [hideAmounts]
  );

  const handleMonthChange = (delta: number) => {
    setSelectedMonth((prev) => shiftMonth(prev, delta));
    setCategoryFilter(null);
    setEditTarget(null);
  };

  const handleJumpCurrentMonth = () => {
    setSelectedMonth(currentMonth);
    setCategoryFilter(null);
  };

  const handleTypeSwitch = (nextType: TransactionType) => {
    setType(nextType);
    const currentPresets = PRESET_CATEGORIES[type];
    if (currentPresets.includes(category) || category.trim() === '') {
      setCategory(PRESET_CATEGORIES[nextType][0]);
    }
  };

  const handleQuickAddAmount = (delta: number) => {
    const current = Number(amountInput.replace(/\D/g, '')) || 0;
    const next = Math.min(1_000_000_000_000, current + delta);
    setAmountInput(String(next));
  };

  const handleAddSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);

    const parsedAmount = Number(amountInput.replace(/\D/g, ''));
    if (!Number.isInteger(parsedAmount) || parsedAmount <= 0) {
      setFormError('Jumlah harus berupa angka bulat lebih dari 0.');
      return;
    }

    const trimmedCategory = category.trim();
    if (!trimmedCategory) {
      setFormError('Kategori wajib diisi.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/transactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type,
          amount: parsedAmount,
          category: trimmedCategory,
          note: note.trim() || null,
          occurred_on: occurredOn,
        }),
      });

      if (!res.ok) {
        throw new Error(
          await readErrorMessage(res, 'Gagal menambahkan transaksi.')
        );
      }

      setAmountInput('');
      setNote('');
      const createdMonth = occurredOn.slice(0, 7);
      if (createdMonth !== selectedMonth) {
        setSelectedMonth(createdMonth);
      } else {
        triggerReload();
      }
      showToast('Transaksi berhasil dicatat!');
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Gagal menambahkan transaksi.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const openEditModal = (tx: Transaction) => {
    setEditTarget(tx);
    setEditType(tx.type);
    setEditAmountInput(String(tx.amount));
    setEditCategory(tx.category);
    setEditOccurredOn(tx.occurred_on);
    setEditNote(tx.note ?? '');
    setEditError(null);
  };

  const handleEditSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editTarget) return;
    setEditError(null);

    const parsedAmount = Number(editAmountInput.replace(/\D/g, ''));
    if (!Number.isInteger(parsedAmount) || parsedAmount <= 0) {
      setEditError('Jumlah harus angka bulat lebih dari 0.');
      return;
    }

    const trimmedCategory = editCategory.trim();
    if (!trimmedCategory) {
      setEditError('Kategori wajib diisi.');
      return;
    }

    setEditSubmitting(true);
    try {
      const res = await fetch(`/api/transactions/${editTarget.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: editType,
          amount: parsedAmount,
          category: trimmedCategory,
          note: editNote.trim() || null,
          occurred_on: editOccurredOn,
        }),
      });

      if (!res.ok) {
        throw new Error(
          await readErrorMessage(res, 'Gagal memperbarui transaksi.')
        );
      }

      setEditTarget(null);
      triggerReload();
      showToast('Transaksi berhasil diperbarui.');
    } catch (err) {
      setEditError(
        err instanceof Error ? err.message : 'Gagal memperbarui transaksi.'
      );
    } finally {
      setEditSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);

    try {
      const res = await fetch(`/api/transactions/${deleteTarget.id}`, {
        method: 'DELETE',
      });

      if (!res.ok && res.status !== 204) {
        throw new Error(
          await readErrorMessage(res, 'Gagal menghapus transaksi.')
        );
      }

      setDeleteTarget(null);
      triggerReload();
      showToast('Transaksi telah dihapus.');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Gagal menghapus transaksi.',
        'error'
      );
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const handleExportCsv = () => {
    if (transactions.length === 0) {
      showToast('Belum ada data untuk diekspor.', 'error');
      return;
    }
    const header = ['Tanggal', 'Tipe', 'Kategori', 'Jumlah (IDR)', 'Catatan'];
    const rows = transactions.map((tx) =>
      [
        escapeCsvCell(tx.occurred_on),
        escapeCsvCell(tx.type === 'income' ? 'Pemasukan' : 'Pengeluaran'),
        escapeCsvCell(tx.category),
        escapeCsvCell(tx.amount),
        escapeCsvCell(tx.note ?? ''),
      ].join(',')
    );
    const csvContent = '\uFEFF' + [header.join(','), ...rows].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `duitku-${selectedMonth}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast(`Laporan ${selectedMonth}.csv diunduh.`);
  };

  // Transaksi terfilter & dikelompokkan per tanggal
  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
      if (categoryFilter && tx.category !== categoryFilter) return false;
      if (q) {
        const matchCat = tx.category.toLowerCase().includes(q);
        const matchNote = (tx.note ?? '').toLowerCase().includes(q);
        if (!matchCat && !matchNote) return false;
      }
      return true;
    });
  }, [transactions, typeFilter, categoryFilter, searchQuery]);

  const groupedTransactions = useMemo(() => {
    const groups: {
      date: string;
      label: string;
      netTotal: number;
      items: Transaction[];
    }[] = [];

    const map = new Map<string, Transaction[]>();
    for (const tx of filteredTransactions) {
      const existing = map.get(tx.occurred_on);
      if (existing) existing.push(tx);
      else map.set(tx.occurred_on, [tx]);
    }

    for (const [date, items] of map.entries()) {
      let label = formatTanggalIndonesia(date);
      if (date === todayDate) label = `Hari Ini • ${label}`;
      else if (date === yesterdayDate) label = `Kemarin • ${label}`;

      const netTotal = items.reduce(
        (acc, item) => acc + (item.type === 'income' ? item.amount : -item.amount),
        0
      );
      groups.push({ date, label, netTotal, items });
    }
    return groups;
  }, [filteredTransactions, todayDate, yesterdayDate]);

  // Perhitungan chart donut & insight
  const chartGradient = useMemo(() => {
    if (summary.byCategory.length === 0 || summary.expense <= 0) {
      return '';
    }
    let acc = 0;
    const stops = summary.byCategory.map((item, idx) => {
      const pct = (item.total / summary.expense) * 100;
      const start = acc;
      acc += pct;
      const color = CHART_COLORS[idx % CHART_COLORS.length];
      return `${color} ${start.toFixed(2)}% ${acc.toFixed(2)}%`;
    });
    return `conic-gradient(${stops.join(', ')})`;
  }, [summary]);

  const savingRate =
    summary.income > 0
      ? Math.round(((summary.income - summary.expense) / summary.income) * 100)
      : null;

  const incomeDelta = prevSummary
    ? getPercentDelta(summary.income, prevSummary.income)
    : null;
  const expenseDelta = prevSummary
    ? getPercentDelta(summary.expense, prevSummary.expense)
    : null;

  const numericPreview = Number(amountInput.replace(/\D/g, ''));

  return (
    <div className="relative min-h-screen overflow-x-clip bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Dekorasi Gradien Latar Belakang */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 -z-0 h-80 bg-gradient-to-b from-indigo-500/10 via-emerald-500/5 to-transparent dark:from-indigo-500/15 dark:via-emerald-500/5"
      />

      <div className="relative z-10 mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:py-8">
        {/* Header Bar */}
        <header className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-md shadow-emerald-500/25">
                <svg
                  className="h-6 w-6"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1" />
                  <path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4" />
                </svg>
              </div>
              <div>
                <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                  DuitKu
                </h1>
                <p className="text-xs text-slate-600 dark:text-slate-400 sm:text-sm">
                  Kelola arus kas pribadi dengan cerdas
                </p>
              </div>
            </div>

            {/* Toggle Tema di Mobile */}
            <div className="lg:hidden">
              <ThemeToggle />
            </div>
          </div>

          {/* Kontrol Bulan & Aksi */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 sm:justify-end">
            {/* Pemilih Bulan */}
            <div className="flex flex-1 items-center justify-between gap-1 rounded-xl border border-slate-200 bg-white/90 p-1 shadow-xs backdrop-blur dark:border-slate-800 dark:bg-slate-900/90 sm:flex-initial">
              <button
                type="button"
                onClick={() => handleMonthChange(-1)}
                aria-label="Bulan sebelumnya"
                className="rounded-lg px-2.5 py-1.5 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                &larr;
              </button>
              <span className="min-w-[136px] text-center text-sm font-semibold capitalize">
                {formatMonthLabel(selectedMonth)}
              </span>
              <button
                type="button"
                onClick={() => handleMonthChange(1)}
                aria-label="Bulan berikutnya"
                className="rounded-lg px-2.5 py-1.5 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                &rarr;
              </button>
            </div>

            {selectedMonth !== currentMonth && (
              <button
                type="button"
                onClick={handleJumpCurrentMonth}
                className="rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 dark:border-indigo-900/60 dark:bg-indigo-950/60 dark:text-indigo-300 dark:hover:bg-indigo-900/60"
              >
                Bulan Ini
              </button>
            )}

            {/* Tombol Privasi */}
            <button
              type="button"
              onClick={() => setHideAmounts((prev) => !prev)}
              title={hideAmounts ? 'Tampilkan nominal' : 'Sembunyikan nominal'}
              aria-label="Mode privasi nominal"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white/90 px-3 py-2 text-xs font-medium text-slate-700 shadow-xs transition hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900/90 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {hideAmounts ? (
                <svg
                  className="h-4 w-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
                  <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" />
                  <path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61" />
                  <line x1="2" x2="22" y1="2" y2="22" />
                </svg>
              ) : (
                <svg
                  className="h-4 w-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
              )}
              <span className="hidden sm:inline">
                {hideAmounts ? 'Tampilkan' : 'Privasi'}
              </span>
            </button>

            {/* Export CSV */}
            <button
              type="button"
              onClick={handleExportCsv}
              title="Unduh laporan CSV"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white/90 px-3 py-2 text-xs font-medium text-slate-700 shadow-xs transition hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900/90 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <svg
                className="h-4 w-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" x2="12" y1="15" y2="3" />
              </svg>
              <span>CSV</span>
            </button>

            {/* Toggle Tema Desktop */}
            <div className="hidden lg:block">
              <ThemeToggle />
            </div>
          </div>
        </header>

        {/* Error Global */}
        {fetchError && (
          <div
            role="alert"
            className="mb-6 flex flex-col gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200 sm:flex-row sm:items-center sm:justify-between"
          >
            <span>{fetchError}</span>
            <button
              type="button"
              onClick={triggerReload}
              className="self-start rounded-xl bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-rose-700 sm:self-auto"
            >
              Coba Lagi
            </button>
          </div>
        )}

        {/* 3 Kartu Ringkasan */}
        <section
          aria-label="Ringkasan bulan terpilih"
          className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3"
        >
          {/* Pemasukan */}
          <div className="relative overflow-hidden rounded-2xl border border-slate-200/90 bg-white/95 p-5 shadow-sm backdrop-blur transition hover:shadow-md dark:border-slate-800 dark:bg-slate-900/90">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Total Pemasukan
              </p>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-100 text-emerald-600 dark:bg-emerald-950/80 dark:text-emerald-400">
                <svg
                  className="h-4 w-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                >
                  <path d="M12 19V5M5 12l7-7 7 7" />
                </svg>
              </span>
            </div>
            <p className="mt-3 text-2xl font-bold tracking-tight text-emerald-600 tabular-nums dark:text-emerald-400 sm:text-3xl">
              {loading ? '...' : displayMoney(summary.income)}
            </p>
            <div className="mt-2 min-h-[20px] text-xs text-slate-500 dark:text-slate-400">
              {!loading && incomeDelta !== null && (
                <span>
                  <strong
                    className={
                      incomeDelta >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }
                  >
                    {incomeDelta >= 0 ? `+${incomeDelta}%` : `${incomeDelta}%`}
                  </strong>{' '}
                  vs bulan lalu
                </span>
              )}
            </div>
          </div>

          {/* Pengeluaran */}
          <div className="relative overflow-hidden rounded-2xl border border-slate-200/90 bg-white/95 p-5 shadow-sm backdrop-blur transition hover:shadow-md dark:border-slate-800 dark:bg-slate-900/90">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Total Pengeluaran
              </p>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-100 text-rose-600 dark:bg-rose-950/80 dark:text-rose-400">
                <svg
                  className="h-4 w-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                >
                  <path d="M12 5v14M19 12l-7 7-7-7" />
                </svg>
              </span>
            </div>
            <p className="mt-3 text-2xl font-bold tracking-tight text-rose-600 tabular-nums dark:text-rose-400 sm:text-3xl">
              {loading ? '...' : displayMoney(summary.expense)}
            </p>
            <div className="mt-2 min-h-[20px] text-xs text-slate-500 dark:text-slate-400">
              {!loading && expenseDelta !== null && (
                <span>
                  <strong
                    className={
                      expenseDelta <= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }
                  >
                    {expenseDelta >= 0 ? `+${expenseDelta}%` : `${expenseDelta}%`}
                  </strong>{' '}
                  vs bulan lalu
                </span>
              )}
            </div>
          </div>

          {/* Saldo */}
          <div className="relative overflow-hidden rounded-2xl border border-slate-200/90 bg-white/95 p-5 shadow-sm backdrop-blur transition hover:shadow-md dark:border-slate-800 dark:bg-slate-900/90">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Saldo Bulan Ini
              </p>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-100 text-indigo-600 dark:bg-indigo-950/80 dark:text-indigo-400">
                <svg
                  className="h-4 w-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
                </svg>
              </span>
            </div>
            <p
              className={`mt-3 text-2xl font-bold tracking-tight tabular-nums sm:text-3xl ${
                summary.balance < 0
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-slate-900 dark:text-white'
              }`}
            >
              {loading ? '...' : displayMoney(summary.balance)}
            </p>
            <div className="mt-2 min-h-[20px] text-xs">
              {!loading && savingRate !== null ? (
                <span
                  className={`inline-flex items-center rounded-full px-2 py-0.5 font-medium ${
                    savingRate >= 20
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
                      : savingRate >= 0
                        ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300'
                        : 'bg-rose-50 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300'
                  }`}
                >
                  {savingRate >= 0
                    ? `Saving rate ${savingRate}%`
                    : 'Pengeluaran melebihi pemasukan'}
                </span>
              ) : (
                <span className="text-slate-400">
                  Selisih pemasukan &amp; pengeluaran
                </span>
              )}
            </div>
          </div>
        </section>

        {/* Grid Utama */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Kolom Kiri */}
          <div className="space-y-6 lg:col-span-5">
            {/* Form Tambah Transaksi */}
            <section className="rounded-2xl border border-slate-200/90 bg-white/95 p-5 shadow-sm backdrop-blur dark:border-slate-800 dark:bg-slate-900/90">
              <h2 className="mb-4 text-base font-semibold tracking-tight sm:text-lg">
                Catat Transaksi Baru
              </h2>

              <form onSubmit={handleAddSubmit} className="space-y-4">
                {/* Tipe */}
                <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-800/80">
                  <button
                    type="button"
                    onClick={() => handleTypeSwitch('expense')}
                    className={`rounded-lg py-2 text-sm font-semibold transition ${
                      type === 'expense'
                        ? 'bg-rose-600 text-white shadow-sm'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                    }`}
                  >
                    Pengeluaran
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTypeSwitch('income')}
                    className={`rounded-lg py-2 text-sm font-semibold transition ${
                      type === 'income'
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                    }`}
                  >
                    Pemasukan
                  </button>
                </div>

                {/* Jumlah + Quick Chips */}
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label
                      htmlFor="amount"
                      className="text-sm font-medium text-slate-700 dark:text-slate-300"
                    >
                      Jumlah (Rp)
                    </label>
                    {numericPreview > 0 && (
                      <span className="text-xs font-semibold text-indigo-600 tabular-nums dark:text-indigo-400">
                        {formatRupiah(numericPreview)}
                      </span>
                    )}
                  </div>
                  <input
                    id="amount"
                    type="number"
                    min={1}
                    max={1000000000000}
                    step={1}
                    required
                    placeholder="Contoh: 50000"
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm font-medium tabular-nums outline-none transition focus:border-indigo-500 focus:bg-white dark:border-slate-700 dark:bg-slate-950/70 dark:focus:border-indigo-400 dark:focus:bg-slate-950"
                  />
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {QUICK_AMOUNTS.map((item) => (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => handleQuickAddAmount(item.value)}
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-600 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300 dark:hover:border-indigo-700 dark:hover:bg-indigo-950 dark:hover:text-indigo-300"
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Kategori */}
                <div>
                  <label
                    htmlFor="category"
                    className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
                  >
                    Kategori
                  </label>
                  <div className="mb-2 flex flex-wrap gap-1.5">
                    {PRESET_CATEGORIES[type].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setCategory(preset)}
                        className={`rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                          category === preset
                            ? 'border-slate-900 bg-slate-900 text-white dark:border-indigo-500 dark:bg-indigo-500 dark:text-white'
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                  <input
                    id="category"
                    type="text"
                    required
                    maxLength={50}
                    placeholder="Atau ketik kategori sendiri..."
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-sm outline-none transition focus:border-indigo-500 focus:bg-white dark:border-slate-700 dark:bg-slate-950/70 dark:focus:border-indigo-400 dark:focus:bg-slate-950"
                  />
                </div>

                {/* Tanggal + Quick Date */}
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label
                      htmlFor="occurred_on"
                      className="text-sm font-medium text-slate-700 dark:text-slate-300"
                    >
                      Tanggal
                    </label>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => setOccurredOn(todayDate)}
                        className={`rounded-md px-2 py-0.5 text-xs font-medium transition ${
                          occurredOn === todayDate
                            ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300'
                            : 'text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
                        }`}
                      >
                        Hari Ini
                      </button>
                      <button
                        type="button"
                        onClick={() => setOccurredOn(yesterdayDate)}
                        className={`rounded-md px-2 py-0.5 text-xs font-medium transition ${
                          occurredOn === yesterdayDate
                            ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300'
                            : 'text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
                        }`}
                      >
                        Kemarin
                      </button>
                    </div>
                  </div>
                  <input
                    id="occurred_on"
                    type="date"
                    required
                    value={occurredOn}
                    onChange={(e) => setOccurredOn(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-sm outline-none transition focus:border-indigo-500 focus:bg-white dark:border-slate-700 dark:bg-slate-950/70 dark:focus:border-indigo-400 dark:focus:bg-slate-950"
                  />
                </div>

                {/* Catatan */}
                <div>
                  <label
                    htmlFor="note"
                    className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300"
                  >
                    Catatan <span className="text-slate-400">(opsional)</span>
                  </label>
                  <input
                    id="note"
                    type="text"
                    maxLength={200}
                    placeholder="Misal: Kopi susu & roti"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-sm outline-none transition focus:border-indigo-500 focus:bg-white dark:border-slate-700 dark:bg-slate-950/70 dark:focus:border-indigo-400 dark:focus:bg-slate-950"
                  />
                </div>

                {formError && (
                  <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-600 dark:bg-rose-950/50 dark:text-rose-400">
                    {formError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-xl bg-gradient-to-r from-slate-900 to-slate-800 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:from-slate-800 hover:to-slate-700 disabled:cursor-not-allowed disabled:opacity-60 dark:from-indigo-600 dark:to-indigo-500 dark:hover:from-indigo-500 dark:hover:to-indigo-400"
                >
                  {submitting ? 'Menyimpan...' : 'Simpan Transaksi'}
                </button>
              </form>
            </section>

            {/* Rincian Pengeluaran + Donut Chart */}
            <section className="rounded-2xl border border-slate-200/90 bg-white/95 p-5 shadow-sm backdrop-blur dark:border-slate-800 dark:bg-slate-900/90">
              <div className="mb-4 flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold tracking-tight sm:text-lg">
                  Rincian Pengeluaran
                </h2>
                {categoryFilter && (
                  <button
                    type="button"
                    onClick={() => setCategoryFilter(null)}
                    className="rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-950 dark:text-indigo-300"
                  >
                    Reset filter
                  </button>
                )}
              </div>

              {loading ? (
                <div className="space-y-3">
                  <div className="mx-auto h-36 w-36 animate-pulse rounded-full bg-slate-200 dark:bg-slate-800" />
                  <div className="h-6 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
                  <div className="h-6 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
                </div>
              ) : summary.byCategory.length === 0 ? (
                <p className="py-4 text-center text-sm text-slate-500 dark:text-slate-400">
                  Belum ada pengeluaran pada bulan ini.
                </p>
              ) : (
                <>
                  {/* Donut Chart CSS Murni */}
                  <div className="mb-5 flex justify-center">
                    <div
                      className="relative flex h-40 w-40 items-center justify-center rounded-full shadow-inner"
                      style={{ background: chartGradient }}
                    >
                      <div className="flex h-24 w-24 flex-col items-center justify-center rounded-full bg-white px-2 text-center shadow-xs dark:bg-slate-900">
                        <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                          Total
                        </span>
                        <span className="mt-0.5 text-xs font-bold text-slate-900 tabular-nums dark:text-slate-100">
                          {displayMoney(summary.expense)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* List Progress Bar per Kategori */}
                  <ul className="space-y-2.5">
                    {summary.byCategory.map((item, idx) => {
                      const percent =
                        summary.expense > 0
                          ? Math.round((item.total / summary.expense) * 100)
                          : 0;
                      const barWidth =
                        summary.expense > 0
                          ? Math.min(100, (item.total / summary.expense) * 100)
                          : 0;
                      const color = CHART_COLORS[idx % CHART_COLORS.length];
                      const isActive = categoryFilter === item.category;

                      return (
                        <li key={item.category}>
                          <button
                            type="button"
                            onClick={() =>
                              setCategoryFilter(isActive ? null : item.category)
                            }
                            className={`w-full rounded-xl p-2 text-left transition ${
                              isActive
                                ? 'bg-indigo-50 ring-1 ring-indigo-300 dark:bg-indigo-950/60 dark:ring-indigo-700'
                                : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                            }`}
                          >
                            <div className="mb-1.5 flex items-baseline justify-between gap-2 text-sm">
                              <span className="flex items-center gap-2 font-medium text-slate-800 dark:text-slate-200">
                                <span
                                  className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
                                  style={{ backgroundColor: color }}
                                />
                                {item.category}
                              </span>
                              <span className="shrink-0 text-xs text-slate-600 tabular-nums dark:text-slate-400">
                                <strong className="font-semibold text-slate-900 dark:text-slate-100">
                                  {displayMoney(item.total)}
                                </strong>{' '}
                                ({percent}%)
                              </span>
                            </div>
                            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                              <div
                                className="h-full rounded-full transition-all duration-300"
                                style={{
                                  width: `${barWidth}%`,
                                  backgroundColor: color,
                                }}
                              />
                            </div>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
            </section>
          </div>

          {/* Kolom Kanan: Daftar Transaksi */}
          <section className="rounded-2xl border border-slate-200/90 bg-white/95 p-5 shadow-sm backdrop-blur dark:border-slate-800 dark:bg-slate-900/90 lg:col-span-7">
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-semibold tracking-tight sm:text-lg">
                  Daftar Transaksi
                </h2>
                {!loading && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Menampilkan {filteredTransactions.length} dari{' '}
                    {transactions.length} transaksi
                    {categoryFilter ? ` • Kategori: ${categoryFilter}` : ''}
                  </p>
                )}
              </div>

              {/* Filter Tipe */}
              <div className="inline-flex self-start rounded-xl bg-slate-100 p-1 dark:bg-slate-800/80 sm:self-auto">
                {(
                  [
                    { key: 'all', label: 'Semua' },
                    { key: 'income', label: 'Masuk' },
                    { key: 'expense', label: 'Keluar' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setTypeFilter(tab.key)}
                    className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                      typeFilter === tab.key
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-950 dark:text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Search Bar */}
            <div className="relative mb-5">
              <svg
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.3-4.3" />
              </svg>
              <input
                type="search"
                placeholder="Cari berdasarkan kategori atau catatan..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2 pr-3.5 pl-10 text-sm outline-none transition focus:border-indigo-500 focus:bg-white dark:border-slate-700 dark:bg-slate-950/70 dark:focus:border-indigo-400 dark:focus:bg-slate-950"
              />
            </div>

            {/* Konten Daftar Transaksi */}
            {loading ? (
              <div className="space-y-3">
                <div className="h-16 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
                <div className="h-16 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
                <div className="h-16 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
              </div>
            ) : transactions.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 px-6 py-12 text-center dark:border-slate-700">
                <p className="text-sm font-medium text-slate-600 dark:text-slate-400">
                  Belum ada transaksi bulan ini
                </p>
                <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
                  Mulai catat pemasukan atau pengeluaran pertama Anda di form
                  sebelah.
                </p>
              </div>
            ) : filteredTransactions.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 px-6 py-10 text-center dark:border-slate-700">
                <p className="text-sm font-medium text-slate-600 dark:text-slate-400">
                  Tidak ada transaksi yang cocok dengan filter.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setTypeFilter('all');
                    setCategoryFilter(null);
                  }}
                  className="mt-3 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white dark:bg-indigo-500"
                >
                  Reset Filter
                </button>
              </div>
            ) : (
              <div className="space-y-5">
                {groupedTransactions.map((group) => (
                  <div key={group.date}>
                    {/* Header Tanggal */}
                    <div className="mb-2 flex items-center justify-between border-b border-slate-100 pb-1.5 dark:border-slate-800">
                      <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        {group.label}
                      </span>
                      <span
                        className={`text-xs font-semibold tabular-nums ${
                          group.netTotal >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {group.netTotal >= 0 ? '+' : ''}
                        {displayMoney(group.netTotal)}
                      </span>
                    </div>

                    <ul className="space-y-2">
                      {group.items.map((tx) => {
                        const isIncome = tx.type === 'income';
                        return (
                          <li
                            key={tx.id}
                            className="group flex flex-col gap-3 rounded-xl border border-slate-100 bg-slate-50/60 p-3.5 transition hover:border-slate-200 hover:bg-white dark:border-slate-800/80 dark:bg-slate-950/50 dark:hover:border-slate-700 dark:hover:bg-slate-950 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="flex min-w-0 flex-1 items-start gap-3">
                              <span
                                className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                                  isIncome
                                    ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400'
                                    : 'bg-rose-100 text-rose-600 dark:bg-rose-950 dark:text-rose-400'
                                }`}
                              >
                                {isIncome ? (
                                  <svg
                                    className="h-4 w-4"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="2.2"
                                  >
                                    <path d="M12 19V5M5 12l7-7 7 7" />
                                  </svg>
                                ) : (
                                  <svg
                                    className="h-4 w-4"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="2.2"
                                  >
                                    <path d="M12 5v14M19 12l-7 7-7-7" />
                                  </svg>
                                )}
                              </span>

                              <div className="min-w-0 flex-1">
                                <p className="truncate font-semibold text-slate-900 dark:text-slate-100">
                                  {tx.category}
                                </p>
                                <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                                  {tx.note ? tx.note : 'Tanpa catatan'}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center justify-between gap-3 pl-12 sm:justify-end sm:pl-0">
                              <span
                                className={`text-sm font-bold tabular-nums sm:text-base ${
                                  isIncome
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-rose-600 dark:text-rose-400'
                                }`}
                              >
                                {isIncome ? '+' : '-'} {displayMoney(tx.amount)}
                              </span>

                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openEditModal(tx)}
                                  title="Edit transaksi"
                                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(tx)}
                                  title="Hapus transaksi"
                                  className="rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-xs font-medium text-rose-600 transition hover:bg-rose-50 dark:border-rose-900/60 dark:bg-slate-900 dark:text-rose-400 dark:hover:bg-rose-950/60"
                                >
                                  Hapus
                                </button>
                              </div>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Modal Edit Transaksi */}
      {editTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between">
              <h3
                id="edit-dialog-title"
                className="text-lg font-semibold text-slate-900 dark:text-slate-100"
              >
                Edit Transaksi
              </h3>
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setEditType('expense')}
                  className={`rounded-lg py-1.5 text-xs font-semibold transition ${
                    editType === 'expense'
                      ? 'bg-rose-600 text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Pengeluaran
                </button>
                <button
                  type="button"
                  onClick={() => setEditType('income')}
                  className={`rounded-lg py-1.5 text-xs font-semibold transition ${
                    editType === 'income'
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Pemasukan
                </button>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Jumlah (Rp)
                </label>
                <input
                  type="number"
                  min={1}
                  max={1000000000000}
                  step={1}
                  required
                  value={editAmountInput}
                  onChange={(e) => setEditAmountInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm tabular-nums outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Kategori
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={50}
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Tanggal
                  </label>
                  <input
                    type="date"
                    required
                    value={editOccurredOn}
                    onChange={(e) => setEditOccurredOn(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Catatan (opsional)
                </label>
                <input
                  type="text"
                  maxLength={200}
                  value={editNote}
                  onChange={(e) => setEditNote(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                />
              </div>

              {editError && (
                <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                  {editError}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={editSubmitting}
                  onClick={() => setEditTarget(null)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={editSubmitting}
                  className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                >
                  {editSubmitting ? 'Menyimpan...' : 'Simpan Perubahan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Hapus */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <h3
              id="delete-dialog-title"
              className="text-base font-semibold text-slate-900 dark:text-slate-100"
            >
              Hapus Transaksi?
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Anda yakin ingin menghapus transaksi{' '}
              <strong>{deleteTarget.category}</strong> sebesar{' '}
              <strong>{formatRupiah(deleteTarget.amount)}</strong> pada{' '}
              {formatTanggalIndonesia(deleteTarget.occurred_on)}?
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {deleting ? 'Menghapus...' : 'Ya, Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notifikasi */}
      {toast && (
        <div
          role="status"
          className={`fixed right-4 bottom-4 z-50 rounded-xl px-4 py-3 text-sm font-medium text-white shadow-lg transition ${
            toast.tone === 'error'
              ? 'bg-rose-600'
              : 'bg-slate-900 dark:bg-indigo-600'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}