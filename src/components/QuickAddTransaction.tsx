'use client';

import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Calendar,
  Loader2,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useAppContext } from '@/components/AppContext';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import type { TransactionListItem, TransactionType } from '@/lib/data/transactions';
import { getCategoryIcon } from '@/lib/icons';
import { formatThousandDots, parseRupiahInput } from '@/lib/money';
import { generateUuid } from '@/lib/offline/sync-engine';
import { cn } from '@/lib/utils';

const LAST_ACCOUNT_STORAGE_KEY = 'duitku:lastAccountId';

function useIsMobile() {
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  return isMobile;
}

export function QuickAddTransaction() {
  const router = useRouter();
  const isMobile = useIsMobile();
  const {
    accounts,
    categories,
    lastAccountId,
    today,
    yesterday,
    quickAddOpen,
    editingTransaction,
    closeQuickAdd,
    setLastAccountId,
    executeMutation,
  } = useAppContext();

  const activeAccounts = useMemo(
    () => accounts.filter((a) => !a.archived),
    [accounts]
  );

  const [type, setType] = useState<TransactionType>('expense');
  const [amountInput, setAmountInput] = useState('');
  const [accountId, setAccountId] = useState('');
  const [transferAccountId, setTransferAccountId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [dateMode, setDateMode] = useState<'today' | 'yesterday' | 'custom'>('today');
  const [customDate, setCustomDate] = useState(today);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const amountRef = useRef<HTMLInputElement | null>(null);
  const wasOpenRef = useRef(false);
  const prevEditingIdRef = useRef<string | null>(null);

  const filteredCategories = useMemo(() => {
    if (type === 'transfer') return [];
    return categories.filter((c) => !c.archived && c.type === type);
  }, [categories, type]);

  // Initialize form only when modal opens or editing target changes
  useEffect(() => {
    if (!quickAddOpen) {
      wasOpenRef.current = false;
      prevEditingIdRef.current = null;
      return;
    }

    const editingId = editingTransaction?.id ?? null;
    if (wasOpenRef.current && prevEditingIdRef.current === editingId) {
      return;
    }
    wasOpenRef.current = true;
    prevEditingIdRef.current = editingId;

    setError(null);

    if (editingTransaction) {
      setType(editingTransaction.type);
      setAmountInput(formatThousandDots(editingTransaction.amount));
      setAccountId(editingTransaction.accountId);
      setTransferAccountId(editingTransaction.transferAccountId ?? '');
      setCategoryId(editingTransaction.categoryId ?? '');
      setNote(editingTransaction.note ?? '');

      if (editingTransaction.occurredOn === today) {
        setDateMode('today');
        setCustomDate(today);
      } else if (editingTransaction.occurredOn === yesterday) {
        setDateMode('yesterday');
        setCustomDate(yesterday);
      } else {
        setDateMode('custom');
        setCustomDate(editingTransaction.occurredOn);
      }
    } else {
      setType('expense');
      setAmountInput('');
      setNote('');
      setDateMode('today');
      setCustomDate(today);

      const storedId =
        typeof window !== 'undefined'
          ? window.localStorage.getItem(LAST_ACCOUNT_STORAGE_KEY)
          : null;
      const candidateIds = [storedId, lastAccountId, activeAccounts[0]?.id];
      const defaultAcc =
        candidateIds.find((id) => id && activeAccounts.some((a) => a.id === id)) ??
        accounts[0]?.id ??
        '';
      setAccountId(defaultAcc);

      const otherAcc = activeAccounts.find((a) => a.id !== defaultAcc);
      setTransferAccountId(otherAcc?.id ?? '');

      const defaultExpCat = categories.find(
        (c) => !c.archived && c.type === 'expense'
      );
      setCategoryId(defaultExpCat?.id ?? '');
    }

    const timer = window.setTimeout(() => {
      amountRef.current?.focus();
    }, 60);
    return () => window.clearTimeout(timer);
  }, [
    quickAddOpen,
    editingTransaction,
    today,
    yesterday,
    lastAccountId,
    activeAccounts,
    accounts,
    categories,
  ]);

  // Ensure valid category & destination account when switching type
  useEffect(() => {
    if (!quickAddOpen) return;
    if (type === 'transfer') {
      if (!transferAccountId || transferAccountId === accountId) {
        const other = activeAccounts.find((a) => a.id !== accountId);
        setTransferAccountId(other?.id ?? '');
      }
    } else {
      const exists = filteredCategories.some((c) => c.id === categoryId);
      if (!exists) {
        setCategoryId(filteredCategories[0]?.id ?? '');
      }
    }
  }, [
    type,
    quickAddOpen,
    accountId,
    transferAccountId,
    activeAccounts,
    filteredCategories,
    categoryId,
  ]);

  const occurredOn =
    dateMode === 'today' ? today : dateMode === 'yesterday' ? yesterday : customDate;

  const handleAmountChange = (val: string) => {
    const digits = val.replace(/\D/g, '');
    setAmountInput(digits ? formatThousandDots(digits) : '');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsedAmount = parseRupiahInput(amountInput);
    if (!parsedAmount || parsedAmount <= 0) {
      setError('Masukkan jumlah transaksi lebih dari 0.');
      amountRef.current?.focus();
      return;
    }

    if (!accountId) {
      setError('Pilih dompet terlebih dahulu.');
      return;
    }

    if (type === 'transfer') {
      if (!transferAccountId || transferAccountId === accountId) {
        setError('Pilih dompet tujuan yang berbeda dari dompet asal.');
        return;
      }
    } else if (!categoryId) {
      setError('Pilih kategori terlebih dahulu.');
      return;
    }

    const txId = editingTransaction?.id ?? generateUuid();

    const payload = {
      id: txId,
      accountId,
      type,
      amount: parsedAmount,
      categoryId: type === 'transfer' ? null : categoryId,
      transferAccountId: type === 'transfer' ? transferAccountId : null,
      note: note.trim() || null,
      occurredOn,
    };

    const selectedAccount = accounts.find((a) => a.id === accountId);
    const selectedDestAccount = accounts.find((a) => a.id === transferAccountId);
    const selectedCat = categories.find((c) => c.id === categoryId);

    const optimisticItem: TransactionListItem = {
      id: txId,
      userId: editingTransaction?.userId ?? '',
      accountId,
      accountName: selectedAccount?.name ?? 'Dompet',
      type,
      amount: parsedAmount,
      categoryId: type === 'transfer' ? null : categoryId,
      categoryName: type === 'transfer' ? null : selectedCat?.name ?? null,
      categoryIcon: type === 'transfer' ? null : selectedCat?.icon ?? null,
      categoryColor: type === 'transfer' ? null : selectedCat?.color ?? null,
      transferAccountId: type === 'transfer' ? transferAccountId : null,
      transferAccountName:
        type === 'transfer' ? selectedDestAccount?.name ?? 'Dompet' : null,
      note: payload.note,
      occurredOn,
      recurringRuleId: editingTransaction?.recurringRuleId ?? null,
      createdAt: editingTransaction?.createdAt ?? new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    setSubmitting(true);
    try {
      const url = editingTransaction
        ? `/api/transactions/${editingTransaction.id}`
        : '/api/transactions';
      const method = editingTransaction ? 'PATCH' : 'POST';

      const result = await executeMutation({
        entity: 'transaction',
        action: editingTransaction ? 'update' : 'create',
        targetId: txId,
        payload,
        optimisticTx: optimisticItem,
        txAction: editingTransaction ? 'update' : 'create',
        onlineRequest: () =>
          fetch(url, {
            method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          }),
      });

      if (!result.ok) {
        setError(result.error ?? 'Gagal menyimpan transaksi.');
        return;
      }

      if (typeof window !== 'undefined') {
        window.localStorage.setItem(LAST_ACCOUNT_STORAGE_KEY, accountId);
      }
      setLastAccountId(accountId);

      closeQuickAdd();
      if (result.offline) {
        toast.success(
          editingTransaction
            ? 'Perubahan disimpan offline'
            : 'Tersimpan offline — sinkron otomatis saat online'
        );
      } else {
        toast.success(editingTransaction ? 'Transaksi diperbarui' : 'Tersimpan');
        router.refresh();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const formContent = (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive"
        >
          {error}
        </div>
      )}

      {/* Segmented Control: Pengeluaran / Pemasukan / Transfer */}
      <div
        role="tablist"
        aria-label="Tipe transaksi"
        className="grid grid-cols-3 gap-1.5 rounded-xl bg-muted p-1"
      >
        {(
          [
            {
              value: 'expense',
              label: 'Pengeluaran',
              icon: ArrowUpRight,
              activeClass: 'bg-card text-rose-600 dark:text-rose-400 shadow-xs',
            },
            {
              value: 'income',
              label: 'Pemasukan',
              icon: ArrowDownLeft,
              activeClass: 'bg-card text-emerald-600 dark:text-emerald-400 shadow-xs',
            },
            {
              value: 'transfer',
              label: 'Transfer',
              icon: ArrowLeftRight,
              activeClass: 'bg-card text-foreground shadow-xs',
            },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = type === item.value;
          return (
            <button
              key={item.value}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setType(item.value)}
              className={cn(
                'flex items-center justify-center gap-1.5 rounded-lg min-h-11 px-2 text-xs sm:text-sm font-medium transition-all',
                active
                  ? item.activeClass
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Large Amount Input */}
      <div className="space-y-1.5">
        <Label htmlFor="quick-amount">Jumlah</Label>
        <div className="relative">
          <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-lg font-semibold text-muted-foreground">
            Rp
          </span>
          <Input
            ref={amountRef}
            id="quick-amount"
            type="text"
            inputMode="numeric"
            value={amountInput}
            onChange={(e) => handleAmountChange(e.target.value)}
            placeholder="0"
            className={cn(
              'h-14 rounded-xl pl-12 text-2xl sm:text-3xl font-bold tabular-nums tracking-tight',
              type === 'expense' && 'text-rose-600 dark:text-rose-400',
              type === 'income' && 'text-emerald-600 dark:text-emerald-400'
            )}
          />
        </div>
      </div>

      {/* Account(s) */}
      <div
        className={cn(
          'grid gap-3',
          type === 'transfer' ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'
        )}
      >
        <div className="space-y-1.5">
          <Label htmlFor="quick-account">
            {type === 'transfer' ? 'Dari Dompet' : 'Dompet'}
          </Label>
          <Select value={accountId} onValueChange={setAccountId}>
            <SelectTrigger id="quick-account" className="h-11 rounded-xl w-full">
              <SelectValue placeholder="Pilih dompet" />
            </SelectTrigger>
            <SelectContent>
              {activeAccounts.map((acc) => (
                <SelectItem key={acc.id} value={acc.id}>
                  {acc.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {type === 'transfer' && (
          <div className="space-y-1.5">
            <Label htmlFor="quick-dest-account">Ke Dompet</Label>
            <Select value={transferAccountId} onValueChange={setTransferAccountId}>
              <SelectTrigger id="quick-dest-account" className="h-11 rounded-xl w-full">
                <SelectValue placeholder="Pilih dompet tujuan" />
              </SelectTrigger>
              <SelectContent>
                {activeAccounts
                  .filter((a) => a.id !== accountId)
                  .map((acc) => (
                    <SelectItem key={acc.id} value={acc.id}>
                      {acc.name}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
            {activeAccounts.length < 2 && (
              <p className="text-xs text-muted-foreground">
                Tambahkan dompet lain di menu Dompet untuk melakukan transfer.
              </p>
            )}
          </div>
        )}
      </div>

      {/* Category Chips/Grid (most frequently used first) */}
      {type !== 'transfer' && (
        <div className="space-y-2">
          <Label>Kategori</Label>
          {filteredCategories.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Belum ada kategori aktif untuk tipe ini.
            </p>
          ) : (
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-44 overflow-y-auto pr-1">
              {filteredCategories.map((cat) => {
                const Icon = getCategoryIcon(cat.icon);
                const selected = categoryId === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryId(cat.id)}
                    className={cn(
                      'flex flex-col items-center justify-center gap-1 rounded-xl border p-2 min-h-16 text-center transition-all',
                      selected
                        ? 'border-primary bg-primary/10 ring-1 ring-primary'
                        : 'border-border bg-card hover:bg-muted/60'
                    )}
                  >
                    <span
                      className="flex h-7 w-7 items-center justify-center rounded-lg text-white"
                      style={{ backgroundColor: cat.color }}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="text-[11px] font-medium leading-tight line-clamp-1">
                      {cat.name}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Date Chips */}
      <div className="space-y-2">
        <Label>Tanggal</Label>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setDateMode('today')}
            className={cn(
              'min-h-11 px-3.5 rounded-xl border text-sm font-medium transition-colors',
              dateMode === 'today'
                ? 'border-primary bg-primary/10 text-primary'
                : 'border-border hover:bg-muted/60'
            )}
          >
            Hari ini
          </button>
          <button
            type="button"
            onClick={() => setDateMode('yesterday')}
            className={cn(
              'min-h-11 px-3.5 rounded-xl border text-sm font-medium transition-colors',
              dateMode === 'yesterday'
                ? 'border-primary bg-primary/10 text-primary'
                : 'border-border hover:bg-muted/60'
            )}
          >
            Kemarin
          </button>
          <button
            type="button"
            onClick={() => setDateMode('custom')}
            className={cn(
              'inline-flex items-center gap-1.5 min-h-11 px-3.5 rounded-xl border text-sm font-medium transition-colors',
              dateMode === 'custom'
                ? 'border-primary bg-primary/10 text-primary'
                : 'border-border hover:bg-muted/60'
            )}
          >
            <Calendar className="h-4 w-4" />
            <span>Pilih tanggal</span>
          </button>
        </div>

        {dateMode === 'custom' && (
          <Input
            type="date"
            aria-label="Tanggal transaksi"
            value={customDate}
            onChange={(e) => setCustomDate(e.target.value)}
            className="h-11 rounded-xl mt-2"
          />
        )}
      </div>

      {/* Note */}
      <div className="space-y-1.5">
        <Label htmlFor="quick-note">Catatan (opsional)</Label>
        <Input
          id="quick-note"
          type="text"
          maxLength={200}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Contoh: Makan siang, Gaji bulanan"
          className="h-11 rounded-xl"
        />
      </div>

      <div className="flex gap-2 pt-1">
        <Button
          type="button"
          variant="outline"
          className="h-11 rounded-xl flex-1"
          onClick={closeQuickAdd}
          disabled={submitting}
        >
          Batal
        </Button>
        <Button
          type="submit"
          className="h-11 rounded-xl flex-[2] font-medium"
          disabled={submitting}
        >
          {submitting ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Menyimpan...
            </>
          ) : editingTransaction ? (
            'Simpan Perubahan'
          ) : (
            'Simpan'
          )}
        </Button>
      </div>
    </form>
  );

  if (isMobile) {
    return (
      <Sheet open={quickAddOpen} onOpenChange={(open) => !open && closeQuickAdd()}>
        <SheetContent
          side="bottom"
          className="rounded-t-3xl max-h-[92vh] overflow-y-auto px-4 pb-6 pt-4"
        >
          <SheetHeader className="text-left pb-3">
            <SheetTitle>
              {editingTransaction ? 'Ubah Transaksi' : 'Catat Transaksi'}
            </SheetTitle>
            <SheetDescription>
              {editingTransaction
                ? 'Perbarui detail transaksi pilihanmu.'
                : 'Catat cepat dalam beberapa detik.'}
            </SheetDescription>
          </SheetHeader>
          {formContent}
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <Dialog open={quickAddOpen} onOpenChange={(open) => !open && closeQuickAdd()}>
      <DialogContent className="sm:max-w-lg rounded-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {editingTransaction ? 'Ubah Transaksi' : 'Catat Transaksi'}
          </DialogTitle>
          <DialogDescription>
            {editingTransaction
              ? 'Perbarui detail transaksi pilihanmu.'
              : 'Tekan "n" kapan saja untuk membuka formulir ini.'}
          </DialogDescription>
        </DialogHeader>
        {formContent}
      </DialogContent>
    </Dialog>
  );
}
