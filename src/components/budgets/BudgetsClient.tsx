'use client';

import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Pencil,
  PiggyBank,
  Plus,
  Trash2,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useAppContext } from '@/components/AppContext';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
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
import type { BudgetProgressItem } from '@/lib/data/budgets';
import { formatMonthLabel } from '@/lib/date';
import { getCategoryIcon } from '@/lib/icons';
import {
  formatRupiah,
  formatThousandDots,
  parseRupiahInput,
} from '@/lib/money';
import { computeLocalBudgets } from '@/lib/offline/compute';
import { generateUuid, isBrowserOnline } from '@/lib/offline/sync-engine';
import { cn } from '@/lib/utils';

export function BudgetsClient({
  month,
  initialBudgets,
}: {
  month: string;
  initialBudgets: BudgetProgressItem[];
}) {
  const router = useRouter();
  const {
    categories,
    snapshot,
    snapshotVersion,
    isOnline,
    pendingCount,
    executeMutation,
  } = useAppContext();
  const [budgets, setBudgets] = useState<BudgetProgressItem[]>(initialBudgets);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<BudgetProgressItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<BudgetProgressItem | null>(null);

  const [categoryId, setCategoryId] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const expenseCategories = useMemo(
    () => categories.filter((c) => !c.archived && c.type === 'expense'),
    [categories]
  );

  const availableCategoriesForAdd = useMemo(() => {
    const usedIds = new Set(budgets.map((b) => b.categoryId));
    return expenseCategories.filter((c) => !usedIds.has(c.id));
  }, [budgets, expenseCategories]);

  useEffect(() => {
    if (snapshotVersion === 0 || !snapshot) return;
    if (!isOnline || !isBrowserOnline() || pendingCount > 0 || snapshot.syncedAt) {
      setBudgets(computeLocalBudgets(snapshot, month));
    }
  }, [snapshotVersion, snapshot, month, isOnline, pendingCount]);

  const reloadBudgets = async (offline: boolean) => {
    if (offline || !isOnline || !isBrowserOnline() || pendingCount > 0) {
      if (snapshot) setBudgets(computeLocalBudgets(snapshot, month));
      return;
    }
    const res = await fetch(`/api/budgets?month=${encodeURIComponent(month)}`);
    if (res.ok) {
      const data = (await res.json()) as { budgets: BudgetProgressItem[] };
      setBudgets(data.budgets);
    }
    router.refresh();
  };

  const openCreate = () => {
    setEditing(null);
    setCategoryId(availableCategoriesForAdd[0]?.id ?? '');
    setAmountInput('');
    setFormError(null);
    setDialogOpen(true);
  };

  const openEdit = (b: BudgetProgressItem) => {
    setEditing(b);
    setCategoryId(b.categoryId);
    setAmountInput(formatThousandDots(b.limitAmount));
    setFormError(null);
    setDialogOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!categoryId) {
      setFormError('Pilih kategori pengeluaran terlebih dahulu.');
      return;
    }

    const parsedAmount = parseRupiahInput(amountInput);
    if (!parsedAmount || parsedAmount <= 0) {
      setFormError('Masukkan batas anggaran lebih dari 0.');
      return;
    }

    setSaving(true);
    try {
      const existingBudget = budgets.find((b) => b.categoryId === categoryId);
      const targetId = editing?.id ?? existingBudget?.id ?? generateUuid();
      const payload = {
        id: targetId,
        categoryId,
        amount: parsedAmount,
      };

      const result = await executeMutation({
        entity: 'budget',
        action: 'upsert',
        targetId,
        payload,
        onlineRequest: () =>
          fetch('/api/budgets', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          }),
      });

      if (!result.ok) {
        setFormError(result.error ?? 'Gagal menyimpan anggaran.');
        return;
      }

      setDialogOpen(false);
      toast.success(
        result.offline
          ? editing
            ? 'Anggaran diperbarui offline'
            : 'Anggaran ditambahkan offline'
          : editing
          ? 'Anggaran diperbarui'
          : 'Anggaran ditambahkan'
      );
      await reloadBudgets(result.offline);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    const result = await executeMutation({
      entity: 'budget',
      action: 'delete',
      targetId: target.id,
      payload: {},
      onlineRequest: () =>
        fetch(`/api/budgets/${target.id}`, {
          method: 'DELETE',
        }),
    });

    if (!result.ok) {
      toast.error(result.error ?? 'Gagal menghapus anggaran.');
      return;
    }
    setDeleteTarget(null);
    toast.success('Anggaran dihapus');
    await reloadBudgets(result.offline);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Anggaran Bulanan</h1>
          <p className="text-sm text-muted-foreground">
            Progres pengeluaran bulan {formatMonthLabel(month)}.
          </p>
        </div>
        <Button
          onClick={openCreate}
          disabled={availableCategoriesForAdd.length === 0}
          className="h-11 rounded-xl gap-2"
        >
          <Plus className="h-4 w-4" />
          <span>Atur Anggaran</span>
        </Button>
      </div>

      {budgets.length === 0 ? (
        <Card className="rounded-2xl shadow-sm">
          <CardContent className="py-12 text-center space-y-3">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <PiggyBank className="h-6 w-6" />
            </div>
            <p className="font-medium">Belum ada anggaran bulanan</p>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">
              Tetapkan batas pengeluaran per kategori agar keuangan tetap terkendali.
            </p>
            <Button onClick={openCreate} className="h-11 rounded-xl gap-2">
              <Plus className="h-4 w-4" />
              <span>Buat Anggaran Pertama</span>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {budgets.map((b) => {
            const Icon = getCategoryIcon(b.categoryIcon);
            const barWidth = Math.min(100, b.percent);
            return (
              <Card key={b.id} className="rounded-2xl shadow-sm">
                <CardContent className="p-4 space-y-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white"
                        style={{ backgroundColor: b.categoryColor }}
                      >
                        <Icon className="h-5 w-5" />
                      </span>
                      <div className="min-w-0">
                        <p className="font-semibold truncate">{b.categoryName}</p>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          {b.status === 'exceeded' ? (
                            <Badge variant="destructive" className="gap-1">
                              <AlertTriangle className="h-3 w-3" />
                              Melebihi ({b.percent}%)
                            </Badge>
                          ) : b.status === 'warning' ? (
                            <Badge className="bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30 gap-1">
                              <AlertTriangle className="h-3 w-3" />
                              Peringatan ({b.percent}%)
                            </Badge>
                          ) : (
                            <Badge
                              variant="secondary"
                              className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 gap-1"
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              Aman ({b.percent}%)
                            </Badge>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-11 w-11 rounded-xl"
                        onClick={() => openEdit(b)}
                        aria-label={`Ubah anggaran ${b.categoryName}`}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-11 w-11 rounded-xl text-destructive hover:text-destructive"
                        onClick={() => setDeleteTarget(b)}
                        aria-label={`Hapus anggaran ${b.categoryName}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>

                  <div className="h-2.5 w-full rounded-full bg-muted overflow-hidden">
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

                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span className="text-muted-foreground">
                      Terpakai{' '}
                      <strong className="text-foreground">
                        {formatRupiah(b.spentAmount)}
                      </strong>{' '}
                      / {formatRupiah(b.limitAmount)}
                    </span>
                    {b.overageAmount > 0 ? (
                      <span className="font-semibold text-rose-600 dark:text-rose-400">
                        Lebih {formatRupiah(b.overageAmount)}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">
                        Sisa {formatRupiah(b.remainingAmount)}
                      </span>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>
              {editing ? `Ubah Anggaran ${editing.categoryName}` : 'Atur Anggaran Bulanan'}
            </DialogTitle>
            <DialogDescription>
              Batas pengeluaran ini berlaku setiap bulan untuk kategori terpilih.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave} className="space-y-4">
            {formError && (
              <div
                role="alert"
                className="rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive"
              >
                {formError}
              </div>
            )}

            {!editing && (
              <div className="space-y-1.5">
                <Label htmlFor="budget-category">Kategori Pengeluaran</Label>
                <Select value={categoryId} onValueChange={setCategoryId}>
                  <SelectTrigger id="budget-category" className="h-11 rounded-xl w-full">
                    <SelectValue placeholder="Pilih kategori" />
                  </SelectTrigger>
                  <SelectContent>
                    {availableCategoriesForAdd.map((cat) => (
                      <SelectItem key={cat.id} value={cat.id}>
                        {cat.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="budget-amount">Batas per Bulan (Rp)</Label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-medium text-muted-foreground">
                  Rp
                </span>
                <Input
                  id="budget-amount"
                  type="text"
                  inputMode="numeric"
                  value={amountInput}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, '');
                    setAmountInput(digits ? formatThousandDots(digits) : '');
                  }}
                  placeholder="300.000"
                  className="h-11 rounded-xl pl-10 font-semibold tabular-nums"
                />
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                className="h-11 rounded-xl"
                onClick={() => setDialogOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit" className="h-11 rounded-xl" disabled={saving}>
                {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Simpan
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>
              Hapus anggaran &ldquo;{deleteTarget?.categoryName}&rdquo;?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Transaksi tidak akan terhapus, hanya batas anggarannya yang dihapus.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11 rounded-xl">Batal</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="h-11 rounded-xl bg-destructive text-white hover:bg-destructive/90"
            >
              Hapus
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
