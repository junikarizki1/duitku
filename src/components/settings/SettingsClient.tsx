'use client';

import {
  CheckCircle2,
  Download,
  FileJson,
  FileSpreadsheet,
  KeyRound,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Trash2,
  User,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { signOut, useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { useAppContext } from '@/components/AppContext';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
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

export function SettingsClient({
  initialName,
  email,
}: {
  initialName: string;
  email: string;
}) {
  const router = useRouter();
  const { update: updateSession } = useSession();
  const {
    notifyDataChanged,
    isOnline,
    isSyncing,
    pendingCount,
    lastSyncedAt,
    syncError,
    syncNow,
    clearBrowserCachesForSignOut,
  } = useAppContext();

  // Profile
  const [name, setName] = useState(initialName);
  const [savingProfile, setSavingProfile] = useState(false);

  // Password
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  // Delete all transactions dialog
  const [deleteTxOpen, setDeleteTxOpen] = useState(false);
  const [deleteTxConfirm, setDeleteTxConfirm] = useState('');
  const [deletingTx, setDeletingTx] = useState(false);

  // Delete account dialog
  const [deleteAccOpen, setDeleteAccOpen] = useState(false);
  const [deleteAccPassword, setDeleteAccPassword] = useState('');
  const [deletingAcc, setDeletingAcc] = useState(false);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      toast.error('Nama minimal 2 karakter.');
      return;
    }

    setSavingProfile(true);
    try {
      const res = await fetch('/api/settings/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim() }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        toast.error(data.error ?? 'Gagal memperbarui nama.');
        return;
      }

      await updateSession({ name: name.trim() });
      toast.success('Nama berhasil diperbarui');
      router.refresh();
    } catch {
      toast.error('Kendala jaringan. Silakan coba lagi.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      toast.error('Kata sandi baru minimal 8 karakter.');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('Konfirmasi kata sandi tidak cocok.');
      return;
    }

    setSavingPassword(true);
    try {
      const res = await fetch('/api/settings/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentPassword,
          newPassword,
          confirmPassword,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        toast.error(data.error ?? 'Gagal mengganti kata sandi.');
        return;
      }

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast.success('Kata sandi berhasil diubah');
    } catch {
      toast.error('Kendala jaringan. Silakan coba lagi.');
    } finally {
      setSavingPassword(false);
    }
  };

  const handleDeleteAllTransactions = async (e: React.FormEvent) => {
    e.preventDefault();
    if (deleteTxConfirm !== 'HAPUS') {
      toast.error('Ketik HAPUS dengan huruf kapital untuk konfirmasi.');
      return;
    }

    setDeletingTx(true);
    try {
      const res = await fetch('/api/settings/transactions', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirmation: 'HAPUS' }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        toast.error(data.error ?? 'Gagal menghapus data transaksi.');
        return;
      }

      setDeleteTxOpen(false);
      setDeleteTxConfirm('');
      toast.success('Semua data transaksi telah dihapus');
      await syncNow({ silent: true, hydrateIfEmpty: true });
      notifyDataChanged();
      router.refresh();
    } catch {
      toast.error('Kendala jaringan. Silakan coba lagi.');
    } finally {
      setDeletingTx(false);
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deleteAccPassword) {
      toast.error('Masukkan kata sandi untuk konfirmasi.');
      return;
    }

    setDeletingAcc(true);
    try {
      const res = await fetch('/api/settings/account', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: deleteAccPassword }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        toast.error(data.error ?? 'Gagal menghapus akun.');
        return;
      }

      toast.success('Akun berhasil dihapus');
      await clearBrowserCachesForSignOut();
      await signOut({ callbackUrl: '/masuk' });
    } catch {
      toast.error('Kendala jaringan. Silakan coba lagi.');
    } finally {
      setDeletingAcc(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Pengaturan</h1>
        <p className="text-sm text-muted-foreground">
          Kelola profil, keamanan, cadangan data, dan akun DuitKu kamu.
        </p>
      </div>

      {/* Offline & Sync */}
      <Card className="rounded-2xl shadow-sm">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            {isOnline ? (
              <Wifi className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <WifiOff className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            )}
            <span>Mode Offline & Sinkronisasi</span>
          </CardTitle>
          <CardDescription>
            Data tersimpan di perangkat agar tetap bisa mencatat transaksi tanpa sinyal, lalu otomatis sinkron saat online.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border bg-muted/30 p-3">
              <p className="text-xs text-muted-foreground">Status Koneksi</p>
              <p className="text-sm font-semibold mt-0.5 flex items-center gap-1.5">
                {isOnline ? (
                  <>
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    <span>Online</span>
                  </>
                ) : (
                  <>
                    <WifiOff className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                    <span>Offline</span>
                  </>
                )}
              </p>
            </div>
            <div className="rounded-xl border bg-muted/30 p-3">
              <p className="text-xs text-muted-foreground">Antrean Sinkron</p>
              <p className="text-sm font-semibold mt-0.5 tabular-nums">
                {pendingCount} perubahan
              </p>
            </div>
            <div className="rounded-xl border bg-muted/30 p-3">
              <p className="text-xs text-muted-foreground">Sinkron Terakhir</p>
              <p className="text-sm font-semibold mt-0.5 truncate">
                {lastSyncedAt
                  ? new Date(lastSyncedAt).toLocaleString('id-ID', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })
                  : 'Belum pernah'}
              </p>
            </div>
          </div>

          {syncError && (
            <div
              role="alert"
              className="rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive"
            >
              {syncError}
            </div>
          )}

          <Button
            type="button"
            variant="outline"
            className="h-11 rounded-xl gap-2"
            disabled={!isOnline || isSyncing}
            onClick={() => void syncNow({ silent: false, hydrateIfEmpty: true })}
          >
            <RefreshCw className={`h-4 w-4 ${isSyncing ? 'animate-spin' : ''}`} />
            <span>
              {isSyncing
                ? 'Menyinkronkan...'
                : pendingCount > 0
                ? 'Sinkronkan Perubahan Sekarang'
                : 'Perbarui Data Offline'}
            </span>
          </Button>
        </CardContent>
      </Card>

      {/* Profile */}
      <Card className="rounded-2xl shadow-sm">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <User className="h-4 w-4 text-primary" />
            <span>Profil</span>
          </CardTitle>
          <CardDescription>Informasi akun yang digunakan di DuitKu.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="settings-email">Email</Label>
              <Input
                id="settings-email"
                value={email}
                disabled
                className="h-11 rounded-xl bg-muted"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="settings-name">Nama</Label>
              <Input
                id="settings-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={80}
                className="h-11 rounded-xl"
              />
            </div>

            <Button type="submit" className="h-11 rounded-xl" disabled={savingProfile}>
              {savingProfile && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Simpan Profil
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Change Password */}
      <Card className="rounded-2xl shadow-sm">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-primary" />
            <span>Ganti Kata Sandi</span>
          </CardTitle>
          <CardDescription>
            Masukkan kata sandi lama sebelum menetapkan kata sandi baru.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleChangePassword} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="current-password">Kata Sandi Saat Ini</Label>
              <Input
                id="current-password"
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="h-11 rounded-xl"
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="new-password">Kata Sandi Baru</Label>
                <Input
                  id="new-password"
                  type="password"
                  autoComplete="new-password"
                  placeholder="Minimal 8 karakter"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="h-11 rounded-xl"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="confirm-password">Konfirmasi Kata Sandi Baru</Label>
                <Input
                  id="confirm-password"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="h-11 rounded-xl"
                />
              </div>
            </div>
            <Button type="submit" className="h-11 rounded-xl" disabled={savingPassword}>
              {savingPassword && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Ubah Kata Sandi
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Export Data */}
      <Card className="rounded-2xl shadow-sm">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Download className="h-4 w-4 text-primary" />
            <span>Ekspor Semua Data</span>
          </CardTitle>
          <CardDescription>
            Unduh salinan data keuanganmu kapan saja dalam format CSV atau JSON.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-3">
          <Button asChild variant="outline" className="h-11 rounded-xl gap-2">
            <a href="/api/settings/export?format=csv" download>
              <FileSpreadsheet className="h-4 w-4" />
              <span>Ekspor Semua (CSV)</span>
            </a>
          </Button>
          <Button asChild variant="outline" className="h-11 rounded-xl gap-2">
            <a href="/api/settings/export?format=json" download>
              <FileJson className="h-4 w-4" />
              <span>Cadangan Lengkap (JSON)</span>
            </a>
          </Button>
        </CardContent>
      </Card>

      {/* Danger Zone */}
      <Card className="rounded-2xl shadow-sm border-destructive/40">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2 text-destructive">
            <ShieldAlert className="h-4 w-4" />
            <span>Zona Berbahaya</span>
          </CardTitle>
          <CardDescription>
            Tindakan berikut bersifat permanen dan tidak dapat dibatalkan.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/20 p-4">
            <div>
              <p className="font-medium text-sm">Hapus Semua Data Transaksi</p>
              <p className="text-xs text-muted-foreground">
                Menghapus seluruh riwayat transaksi dan jadwal berulang. Dompet & kategori tetap ada.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              className="h-11 rounded-xl border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive gap-2"
              onClick={() => {
                setDeleteTxConfirm('');
                setDeleteTxOpen(true);
              }}
            >
              <Trash2 className="h-4 w-4" />
              <span>Hapus Semua Transaksi</span>
            </Button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/20 p-4">
            <div>
              <p className="font-medium text-sm">Hapus Akun Permanen</p>
              <p className="text-xs text-muted-foreground">
                Menghapus akun serta seluruh dompet, kategori, transaksi, dan anggaranmu.
              </p>
            </div>
            <Button
              type="button"
              variant="destructive"
              className="h-11 rounded-xl gap-2"
              onClick={() => {
                setDeleteAccPassword('');
                setDeleteAccOpen(true);
              }}
            >
              <Trash2 className="h-4 w-4" />
              <span>Hapus Akun</span>
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Delete All Transactions Dialog */}
      <Dialog open={deleteTxOpen} onOpenChange={setDeleteTxOpen}>
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>Hapus Semua Data Transaksi?</DialogTitle>
            <DialogDescription>
              Ketik <strong>HAPUS</strong> untuk mengonfirmasi penghapusan seluruh riwayat transaksi.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleDeleteAllTransactions} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="confirm-hapus">Konfirmasi</Label>
              <Input
                id="confirm-hapus"
                value={deleteTxConfirm}
                onChange={(e) => setDeleteTxConfirm(e.target.value)}
                placeholder="Ketik HAPUS"
                className="h-11 rounded-xl"
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                className="h-11 rounded-xl"
                onClick={() => setDeleteTxOpen(false)}
              >
                Batal
              </Button>
              <Button
                type="submit"
                variant="destructive"
                className="h-11 rounded-xl"
                disabled={deletingTx || deleteTxConfirm !== 'HAPUS'}
              >
                {deletingTx && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Hapus Permanen
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Account Dialog */}
      <Dialog open={deleteAccOpen} onOpenChange={setDeleteAccOpen}>
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>Hapus Akun DuitKu?</DialogTitle>
            <DialogDescription>
              Masukkan kata sandimu untuk menghapus akun secara permanen.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleDeleteAccount} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="delete-acc-password">Kata Sandi</Label>
              <Input
                id="delete-acc-password"
                type="password"
                value={deleteAccPassword}
                onChange={(e) => setDeleteAccPassword(e.target.value)}
                className="h-11 rounded-xl"
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                className="h-11 rounded-xl"
                onClick={() => setDeleteAccOpen(false)}
              >
                Batal
              </Button>
              <Button
                type="submit"
                variant="destructive"
                className="h-11 rounded-xl"
                disabled={deletingAcc || !deleteAccPassword}
              >
                {deletingAcc && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Hapus Akun Saya
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
