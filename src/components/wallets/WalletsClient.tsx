'use client';

import {
  Archive,
  ArchiveRestore,
  Banknote,
  Building2,
  Loader2,
  Pencil,
  Plus,
  Smartphone,
  Trash2,
  Wallet,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useAppContext } from '@/components/AppContext';
import { WalletAllocationChart } from '@/components/charts/WalletAllocationChart';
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
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
import type { AccountType, AccountWithBalance } from '@/lib/data/accounts';
import {
  formatRupiah,
  formatThousandDots,
  parseRupiahInput,
} from '@/lib/money';
import { generateUuid, isBrowserOnline } from '@/lib/offline/sync-engine';

const ACCOUNT_TYPE_META: Record<
  AccountType,
  { label: string; icon: typeof Wallet }
> = {
  bank: { label: 'Bank', icon: Building2 },
  cash: { label: 'Tunai', icon: Banknote },
  ewallet: { label: 'E-Wallet', icon: Smartphone },
  other: { label: 'Lainnya', icon: Wallet },
};

export function WalletsClient({
  initialAccounts,
}: {
  initialAccounts: AccountWithBalance[];
}) {
  const router = useRouter();
  const {
    accounts: contextAccounts,
    setAccounts: setContextAccounts,
    executeMutation,
    isOnline,
    pendingCount,
    snapshotVersion,
  } = useAppContext();
  const [items, setItems] = useState<AccountWithBalance[]>(initialAccounts);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<AccountWithBalance | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AccountWithBalance | null>(null);
  const [showArchived, setShowArchived] = useState(false);

  const [name, setName] = useState('');
  const [type, setType] = useState<AccountType>('bank');
  const [balanceInput, setBalanceInput] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const activeAccounts = useMemo(
    () => items.filter((a) => !a.archived),
    [items]
  );
  const archivedAccounts = useMemo(
    () => items.filter((a) => a.archived),
    [items]
  );
  const totalBalance = useMemo(
    () => activeAccounts.reduce((sum, a) => sum + a.balance, 0),
    [activeAccounts]
  );

  useEffect(() => {
    if (snapshotVersion > 0) {
      setItems(contextAccounts);
    }
  }, [snapshotVersion, contextAccounts]);

  const syncAccountsFromServer = async (offline: boolean) => {
    if (offline || !isOnline || !isBrowserOnline() || pendingCount > 0) {
      return;
    }
    const res = await fetch('/api/accounts?includeArchived=true');
    if (res.ok) {
      const data = (await res.json()) as { accounts: AccountWithBalance[] };
      setItems(data.accounts);
      setContextAccounts(data.accounts);
    }
    router.refresh();
  };

  const openCreate = () => {
    setEditing(null);
    setName('');
    setType('bank');
    setBalanceInput('');
    setFormError(null);
    setDialogOpen(true);
  };

  const openEdit = (acc: AccountWithBalance) => {
    setEditing(acc);
    setName(acc.name);
    setType(acc.type);
    setBalanceInput(acc.initialBalance ? formatThousandDots(acc.initialBalance) : '');
    setFormError(null);
    setDialogOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmed = name.trim();
    if (!trimmed) {
      setFormError('Nama dompet wajib diisi.');
      return;
    }

    const parsedInitial = balanceInput.trim() ? parseRupiahInput(balanceInput) : 0;
    if (parsedInitial === null) {
      setFormError('Saldo awal harus berupa bilangan bulat yang valid.');
      return;
    }

    setSaving(true);
    try {
      const targetId = editing ? editing.id : generateUuid();
      const url = editing ? `/api/accounts/${editing.id}` : '/api/accounts';
      const method = editing ? 'PATCH' : 'POST';
      const payload = {
        ...(editing ? {} : { id: targetId }),
        name: trimmed,
        type,
        initialBalance: parsedInitial,
      };

      const result = await executeMutation({
        entity: 'account',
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
        setFormError(result.error ?? 'Gagal menyimpan dompet.');
        return;
      }

      setDialogOpen(false);
      toast.success(
        result.offline
          ? editing
            ? 'Perubahan dompet disimpan offline'
            : 'Dompet ditambahkan offline'
          : editing
          ? 'Dompet diperbarui'
          : 'Dompet ditambahkan'
      );
      await syncAccountsFromServer(result.offline);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleArchive = async (acc: AccountWithBalance) => {
    const result = await executeMutation({
      entity: 'account',
      action: 'update',
      targetId: acc.id,
      payload: { archived: !acc.archived },
      onlineRequest: () =>
        fetch(`/api/accounts/${acc.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ archived: !acc.archived }),
        }),
    });

    if (!result.ok) {
      toast.error(result.error ?? 'Gagal mengubah status arsip dompet.');
      return;
    }
    toast.success(acc.archived ? 'Dompet dipulihkan' : 'Dompet diarsipkan');
    await syncAccountsFromServer(result.offline);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    if (target.transactionCount > 0) {
      toast.error(
        'Dompet yang sudah memiliki transaksi tidak dapat dihapus permanen. Gunakan arsip sebagai gantinya.'
      );
      setDeleteTarget(null);
      return;
    }

    const result = await executeMutation({
      entity: 'account',
      action: 'delete',
      targetId: target.id,
      payload: {},
      onlineRequest: () =>
        fetch(`/api/accounts/${target.id}`, {
          method: 'DELETE',
        }),
    });

    if (!result.ok) {
      toast.error(result.error ?? 'Gagal menghapus dompet.');
      return;
    }
    setDeleteTarget(null);
    toast.success('Dompet dihapus');
    await syncAccountsFromServer(result.offline);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Dompet & Rekening</h1>
          <p className="text-sm text-muted-foreground">
            Saldo dihitung otomatis dari saldo awal, transaksi, dan transfer.
          </p>
        </div>
        <Button onClick={openCreate} className="h-11 rounded-xl gap-2">
          <Plus className="h-4 w-4" />
          <span>Tambah Dompet</span>
        </Button>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="rounded-2xl shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total Saldo Dompet Aktif
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold tracking-tight tabular-nums">
              {formatRupiah(totalBalance)}
            </p>
          </CardContent>
        </Card>

        <Card className="rounded-2xl shadow-sm lg:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold">
              Alokasi Saldo per Dompet
            </CardTitle>
          </CardHeader>
          <CardContent>
            <WalletAllocationChart accounts={activeAccounts} />
          </CardContent>
        </Card>
      </div>

      {activeAccounts.length === 0 ? (
        <Card className="rounded-2xl shadow-sm">
          <CardContent className="py-10 text-center space-y-3">
            <p className="text-sm text-muted-foreground">
              Semua dompet sedang diarsipkan. Pulihkan salah satu atau buat dompet baru.
            </p>
            <Button onClick={openCreate} className="h-11 rounded-xl">
              Tambah Dompet Baru
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {activeAccounts.map((acc) => {
            const meta = ACCOUNT_TYPE_META[acc.type];
            const Icon = meta.icon;
            return (
              <Card key={acc.id} className="rounded-2xl shadow-sm">
                <CardContent className="p-4 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                        <Icon className="h-5 w-5" />
                      </span>
                      <div className="min-w-0">
                        <p className="font-semibold truncate">{acc.name}</p>
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                          <span>{meta.label}</span>
                          <span>•</span>
                          <span>{acc.transactionCount} transaksi</span>
                        </div>
                      </div>
                    </div>
                    <p
                      className={`text-lg font-bold tabular-nums shrink-0 ${
                        acc.balance < 0 ? 'text-rose-600 dark:text-rose-400' : ''
                      }`}
                    >
                      {formatRupiah(acc.balance)}
                    </p>
                  </div>

                  <div className="flex items-center justify-between border-t pt-3 gap-2">
                    <span className="text-xs text-muted-foreground tabular-nums">
                      Saldo awal: {formatRupiah(acc.initialBalance)}
                    </span>
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-11 w-11 rounded-xl"
                        onClick={() => openEdit(acc)}
                        aria-label={`Ubah ${acc.name}`}
                        title="Ubah dompet"
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-11 w-11 rounded-xl"
                        onClick={() => handleToggleArchive(acc)}
                        aria-label={`Arsipkan ${acc.name}`}
                        title="Arsipkan dompet"
                      >
                        <Archive className="h-4 w-4" />
                      </Button>
                      {acc.transactionCount === 0 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-11 w-11 rounded-xl text-destructive hover:text-destructive"
                          onClick={() => setDeleteTarget(acc)}
                          aria-label={`Hapus ${acc.name}`}
                          title="Hapus permanen"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {archivedAccounts.length > 0 && (
        <div className="space-y-3">
          <Button
            type="button"
            variant="ghost"
            className="h-11 rounded-xl text-muted-foreground"
            onClick={() => setShowArchived((v) => !v)}
          >
            {showArchived ? 'Sembunyikan' : 'Tampilkan'} dompet diarsipkan (
            {archivedAccounts.length})
          </Button>

          {showArchived && (
            <div className="grid gap-3 sm:grid-cols-2">
              {archivedAccounts.map((acc) => {
                const meta = ACCOUNT_TYPE_META[acc.type];
                const Icon = meta.icon;
                return (
                  <Card
                    key={acc.id}
                    className="rounded-2xl shadow-sm opacity-80 bg-muted/30"
                  >
                    <CardContent className="p-4 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
                          <Icon className="h-5 w-5" />
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="font-medium truncate">{acc.name}</p>
                            <Badge variant="secondary">Diarsipkan</Badge>
                          </div>
                          <p className="text-xs text-muted-foreground tabular-nums">
                            {formatRupiah(acc.balance)}
                          </p>
                        </div>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-10 rounded-xl gap-1.5"
                        onClick={() => handleToggleArchive(acc)}
                      >
                        <ArchiveRestore className="h-4 w-4" />
                        <span>Pulihkan</span>
                      </Button>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Create / Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>
              {editing ? 'Ubah Dompet' : 'Tambah Dompet Baru'}
            </DialogTitle>
            <DialogDescription>
              Atur nama, jenis, dan saldo awal dompet atau rekeningmu.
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

            <div className="space-y-1.5">
              <Label htmlFor="acc-name">Nama Dompet</Label>
              <Input
                id="acc-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={60}
                placeholder="Misal: Mandiri, GoPay, Tunai"
                className="h-11 rounded-xl"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="acc-type">Jenis Dompet</Label>
              <Select
                value={type}
                onValueChange={(v) => setType(v as AccountType)}
              >
                <SelectTrigger id="acc-type" className="h-11 rounded-xl w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="bank">Bank</SelectItem>
                  <SelectItem value="cash">Tunai</SelectItem>
                  <SelectItem value="ewallet">E-Wallet</SelectItem>
                  <SelectItem value="other">Lainnya</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="acc-balance">Saldo Awal (Rp)</Label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-medium text-muted-foreground">
                  Rp
                </span>
                <Input
                  id="acc-balance"
                  type="text"
                  inputMode="numeric"
                  value={balanceInput}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, '');
                    setBalanceInput(digits ? formatThousandDots(digits) : '');
                  }}
                  placeholder="0"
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

      {/* Delete Confirmation */}
      <AlertDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus dompet &ldquo;{deleteTarget?.name}&rdquo;?</AlertDialogTitle>
            <AlertDialogDescription>
              Dompet ini belum memiliki transaksi dan akan dihapus permanen.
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
