'use client';

import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarClock,
  Loader2,
  Pause,
  Pencil,
  Play,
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
import type { RecurringRuleItem } from '@/lib/data/recurring';
import { formatTanggalIndonesia } from '@/lib/date';
import { getCategoryIcon } from '@/lib/icons';
import {
  formatRupiahSigned,
  formatThousandDots,
  parseRupiahInput,
} from '@/lib/money';
import { generateUuid, isBrowserOnline } from '@/lib/offline/sync-engine';
import { cn } from '@/lib/utils';

const WEEKDAY_NAMES = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
];

export function RecurringClient({
  initialRules,
}: {
  initialRules: RecurringRuleItem[];
}) {
  const router = useRouter();
  const {
    accounts,
    categories,
    today,
    snapshot,
    snapshotVersion,
    isOnline,
    pendingCount,
    executeMutation,
    syncNow,
  } = useAppContext();
  const [rules, setRules] = useState<RecurringRuleItem[]>(initialRules);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<RecurringRuleItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<RecurringRuleItem | null>(null);

  const activeAccounts = useMemo(
    () => accounts.filter((a) => !a.archived),
    [accounts]
  );

  const [type, setType] = useState<'expense' | 'income'>('expense');
  const [accountId, setAccountId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [frequency, setFrequency] = useState<'monthly' | 'weekly'>('monthly');
  const [dayOfMonth, setDayOfMonth] = useState('1');
  const [weekday, setWeekday] = useState('1');
  const [startOn, setStartOn] = useState(today);
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const filteredCategories = useMemo(
    () => categories.filter((c) => !c.archived && c.type === type),
    [categories, type]
  );

  useEffect(() => {
    if (snapshotVersion === 0 || !snapshot) return;
    if (!isOnline || !isBrowserOnline() || pendingCount > 0 || snapshot.syncedAt) {
      setRules(snapshot.recurringRules);
    }
  }, [snapshotVersion, snapshot, isOnline, pendingCount]);

  const reloadRules = async (offline: boolean) => {
    if (offline || !isOnline || !isBrowserOnline() || pendingCount > 0) {
      return;
    }
    const res = await fetch('/api/recurring');
    if (res.ok) {
      const data = (await res.json()) as { rules: RecurringRuleItem[] };
      setRules(data.rules);
    }
    void syncNow({ silent: true, hydrateIfEmpty: true });
    router.refresh();
  };

  const openCreate = () => {
    setEditing(null);
    setType('expense');
    setAccountId(activeAccounts[0]?.id ?? '');
    const firstCat = categories.find((c) => !c.archived && c.type === 'expense');
    setCategoryId(firstCat?.id ?? '');
    setAmountInput('');
    setFrequency('monthly');
    setDayOfMonth(String(Number(today.slice(8, 10))));
    setWeekday('1');
    setStartOn(today);
    setNote('');
    setFormError(null);
    setDialogOpen(true);
  };

  const openEdit = (rule: RecurringRuleItem) => {
    setEditing(rule);
    setType(rule.type);
    setAccountId(rule.accountId);
    setCategoryId(rule.categoryId);
    setAmountInput(formatThousandDots(rule.amount));
    setFrequency(rule.frequency);
    setDayOfMonth(String(rule.dayOfMonth ?? 1));
    setWeekday(String(rule.weekday ?? 1));
    setStartOn(rule.startOn);
    setNote(rule.note ?? '');
    setFormError(null);
    setDialogOpen(true);
  };

  const handleTypeChange = (nextType: 'expense' | 'income') => {
    setType(nextType);
    const firstCat = categories.find((c) => !c.archived && c.type === nextType);
    setCategoryId(firstCat?.id ?? '');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const parsedAmount = parseRupiahInput(amountInput);
    if (!parsedAmount || parsedAmount <= 0) {
      setFormError('Masukkan jumlah lebih dari 0.');
      return;
    }

    if (!accountId || !categoryId) {
      setFormError('Dompet dan kategori wajib dipilih.');
      return;
    }

    const domNum = Number(dayOfMonth);
    if (frequency === 'monthly' && (!Number.isInteger(domNum) || domNum < 1 || domNum > 31)) {
      setFormError('Tanggal bulanan harus antara 1 sampai 31.');
      return;
    }

    setSaving(true);
    try {
      const targetId = editing ? editing.id : generateUuid();
      const payload = {
        ...(editing ? {} : { id: targetId }),
        accountId,
        categoryId,
        type,
        amount: parsedAmount,
        note: note.trim() || null,
        frequency,
        dayOfMonth: frequency === 'monthly' ? domNum : null,
        weekday: frequency === 'weekly' ? Number(weekday) : null,
        startOn,
        active: editing ? editing.active : true,
      };

      const url = editing ? `/api/recurring/${editing.id}` : '/api/recurring';
      const method = editing ? 'PATCH' : 'POST';

      const result = await executeMutation({
        entity: 'recurring',
        action: editing ? 'update' : 'create',
        targetId,
        payload,
        onlineRequest: () =>
          fetch(url, {
            method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          }),
      });

      if (!result.ok) {
        setFormError(result.error ?? 'Gagal menyimpan aturan berulang.');
        return;
      }

      setDialogOpen(false);
      toast.success(
        result.offline
          ? editing
            ? 'Jadwal berulang diperbarui offline'
            : 'Jadwal berulang dibuat offline'
          : editing
          ? 'Jadwal berulang diperbarui'
          : 'Jadwal berulang dibuat'
      );
      await reloadRules(result.offline);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (rule: RecurringRuleItem) => {
    const result = await executeMutation({
      entity: 'recurring',
      action: 'update',
      targetId: rule.id,
      payload: { active: !rule.active },
      onlineRequest: () =>
        fetch(`/api/recurring/${rule.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ active: !rule.active }),
        }),
    });

    if (!result.ok) {
      toast.error(result.error ?? 'Gagal mengubah status jadwal.');
      return;
    }
    toast.success(rule.active ? 'Jadwal dijeda' : 'Jadwal diaktifkan');
    await reloadRules(result.offline);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    const result = await executeMutation({
      entity: 'recurring',
      action: 'delete',
      targetId: target.id,
      payload: {},
      onlineRequest: () =>
        fetch(`/api/recurring/${target.id}`, {
          method: 'DELETE',
        }),
    });

    if (!result.ok) {
      toast.error(result.error ?? 'Gagal menghapus jadwal.');
      return;
    }
    setDeleteTarget(null);
    toast.success('Jadwal berulang dihapus');
    await reloadRules(result.offline);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Transaksi Berulang</h1>
          <p className="text-sm text-muted-foreground">
            Transaksi jatuh tempo dibuat otomatis saat aplikasi dibuka.
          </p>
        </div>
        <Button onClick={openCreate} className="h-11 rounded-xl gap-2">
          <Plus className="h-4 w-4" />
          <span>Tambah Jadwal</span>
        </Button>
      </div>

      {rules.length === 0 ? (
        <Card className="rounded-2xl shadow-sm">
          <CardContent className="py-12 text-center space-y-3">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <CalendarClock className="h-6 w-6" />
            </div>
            <p className="font-medium">Belum ada transaksi berulang</p>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">
              Cocok untuk gaji bulanan, sewa kos, langganan internet, atau tagihan rutin.
            </p>
            <Button onClick={openCreate} className="h-11 rounded-xl gap-2">
              <Plus className="h-4 w-4" />
              <span>Buat Jadwal Pertama</span>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {rules.map((rule) => {
            const Icon = getCategoryIcon(rule.categoryIcon);
            const scheduleText =
              rule.frequency === 'monthly'
                ? `Bulanan • tiap tanggal ${rule.dayOfMonth ?? 1}`
                : `Mingguan • tiap hari ${WEEKDAY_NAMES[rule.weekday ?? 0]}`;
            return (
              <Card
                key={rule.id}
                className={cn(
                  'rounded-2xl shadow-sm',
                  !rule.active && 'opacity-75 bg-muted/30'
                )}
              >
                <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white"
                      style={{ backgroundColor: rule.categoryColor }}
                    >
                      <Icon className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-sm truncate">
                          {rule.categoryName}
                        </p>
                        <Badge variant={rule.active ? 'secondary' : 'outline'}>
                          {rule.active ? 'Aktif' : 'Dijeda'}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground truncate">
                        {rule.accountName} • {scheduleText}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Berikutnya: {formatTanggalIndonesia(rule.nextRunOn)}
                        {rule.note ? ` • ${rule.note}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 ml-auto">
                    <span
                      className={cn(
                        'inline-flex items-center gap-1 text-sm font-bold tabular-nums mr-1',
                        rule.type === 'income'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      )}
                    >
                      {rule.type === 'income' ? (
                        <ArrowDownLeft className="h-4 w-4" />
                      ) : (
                        <ArrowUpRight className="h-4 w-4" />
                      )}
                      {formatRupiahSigned(rule.amount, rule.type)}
                    </span>

                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-11 w-11 rounded-xl"
                      onClick={() => handleToggleActive(rule)}
                      aria-label={rule.active ? 'Jeda jadwal' : 'Aktifkan jadwal'}
                      title={rule.active ? 'Jeda' : 'Aktifkan'}
                    >
                      {rule.active ? (
                        <Pause className="h-4 w-4" />
                      ) : (
                        <Play className="h-4 w-4" />
                      )}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-11 w-11 rounded-xl"
                      onClick={() => openEdit(rule)}
                      aria-label={`Ubah ${rule.categoryName}`}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-11 w-11 rounded-xl text-destructive hover:text-destructive"
                      onClick={() => setDeleteTarget(rule)}
                      aria-label={`Hapus ${rule.categoryName}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-lg rounded-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editing ? 'Ubah Transaksi Berulang' : 'Tambah Transaksi Berulang'}
            </DialogTitle>
            <DialogDescription>
              Atur jadwal mingguan atau bulanan yang tercatat otomatis.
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

            <div className="grid grid-cols-2 gap-2 rounded-xl bg-muted p-1">
              <button
                type="button"
                onClick={() => handleTypeChange('expense')}
                className={cn(
                  'h-10 rounded-lg text-sm font-medium transition-colors',
                  type === 'expense'
                    ? 'bg-card text-rose-600 dark:text-rose-400 shadow-xs'
                    : 'text-muted-foreground'
                )}
              >
                Pengeluaran
              </button>
              <button
                type="button"
                onClick={() => handleTypeChange('income')}
                className={cn(
                  'h-10 rounded-lg text-sm font-medium transition-colors',
                  type === 'income'
                    ? 'bg-card text-emerald-600 dark:text-emerald-400 shadow-xs'
                    : 'text-muted-foreground'
                )}
              >
                Pemasukan
              </button>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="rec-amount">Jumlah (Rp)</Label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-medium text-muted-foreground">
                  Rp
                </span>
                <Input
                  id="rec-amount"
                  type="text"
                  inputMode="numeric"
                  value={amountInput}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, '');
                    setAmountInput(digits ? formatThousandDots(digits) : '');
                  }}
                  placeholder="0"
                  className="h-11 rounded-xl pl-10 font-semibold tabular-nums"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="rec-account">Dompet</Label>
                <Select value={accountId} onValueChange={setAccountId}>
                  <SelectTrigger id="rec-account" className="h-11 rounded-xl w-full">
                    <SelectValue placeholder="Pilih dompet" />
                  </SelectTrigger>
                  <SelectContent>
                    {activeAccounts.map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {a.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="rec-category">Kategori</Label>
                <Select value={categoryId} onValueChange={setCategoryId}>
                  <SelectTrigger id="rec-category" className="h-11 rounded-xl w-full">
                    <SelectValue placeholder="Pilih kategori" />
                  </SelectTrigger>
                  <SelectContent>
                    {filteredCategories.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="rec-freq">Frekuensi</Label>
                <Select
                  value={frequency}
                  onValueChange={(v) => setFrequency(v as 'monthly' | 'weekly')}
                >
                  <SelectTrigger id="rec-freq" className="h-11 rounded-xl w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="monthly">Bulanan</SelectItem>
                    <SelectItem value="weekly">Mingguan</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {frequency === 'monthly' ? (
                <div className="space-y-1.5">
                  <Label htmlFor="rec-dom">Tanggal (1–31)</Label>
                  <Input
                    id="rec-dom"
                    type="number"
                    min={1}
                    max={31}
                    value={dayOfMonth}
                    onChange={(e) => setDayOfMonth(e.target.value)}
                    className="h-11 rounded-xl tabular-nums"
                  />
                </div>
              ) : (
                <div className="space-y-1.5">
                  <Label htmlFor="rec-weekday">Hari</Label>
                  <Select value={weekday} onValueChange={setWeekday}>
                    <SelectTrigger id="rec-weekday" className="h-11 rounded-xl w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {WEEKDAY_NAMES.map((dayName, idx) => (
                        <SelectItem key={dayName} value={String(idx)}>
                          {dayName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>

            {frequency === 'monthly' && (
              <p className="text-xs text-muted-foreground">
                Untuk tanggal 29–31 pada bulan yang lebih pendek, otomatis dicatat di hari terakhir bulan tersebut.
              </p>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="rec-start">Mulai Tanggal</Label>
                <Input
                  id="rec-start"
                  type="date"
                  value={startOn}
                  onChange={(e) => setStartOn(e.target.value)}
                  className="h-11 rounded-xl"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="rec-note">Catatan (opsional)</Label>
                <Input
                  id="rec-note"
                  maxLength={200}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Misal: WiFi rumah"
                  className="h-11 rounded-xl"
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
              Hapus jadwal berulang &ldquo;{deleteTarget?.categoryName}&rdquo;?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Transaksi yang sudah pernah dibuat sebelumnya tetap tersimpan.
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
