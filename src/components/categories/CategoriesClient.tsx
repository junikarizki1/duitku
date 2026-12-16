'use client';

import {
  Archive,
  ArchiveRestore,
  Loader2,
  Pencil,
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { CategoryItem, CategoryType } from '@/lib/data/categories';
import {
  CATEGORY_COLORS,
  CATEGORY_ICONS,
  getCategoryIcon,
} from '@/lib/icons';
import { generateUuid, isBrowserOnline } from '@/lib/offline/sync-engine';
import { cn } from '@/lib/utils';

export function CategoriesClient({
  initialCategories,
}: {
  initialCategories: CategoryItem[];
}) {
  const router = useRouter();
  const {
    categories: contextCategories,
    setCategories: setContextCategories,
    executeMutation,
    isOnline,
    pendingCount,
    snapshotVersion,
  } = useAppContext();
  const [items, setItems] = useState<CategoryItem[]>(initialCategories);
  const [activeTab, setActiveTab] = useState<CategoryType>('expense');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<CategoryItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CategoryItem | null>(null);
  const [showArchived, setShowArchived] = useState(false);

  const [name, setName] = useState('');
  const [type, setType] = useState<CategoryType>('expense');
  const [icon, setIcon] = useState('Tag');
  const [color, setColor] = useState(CATEGORY_COLORS[0]);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const activeList = useMemo(
    () => items.filter((c) => !c.archived && c.type === activeTab),
    [items, activeTab]
  );
  const archivedList = useMemo(
    () => items.filter((c) => c.archived && c.type === activeTab),
    [items, activeTab]
  );

  useEffect(() => {
    if (snapshotVersion > 0) {
      setItems(contextCategories);
    }
  }, [snapshotVersion, contextCategories]);

  const syncCategories = async (offline: boolean) => {
    if (offline || !isOnline || !isBrowserOnline() || pendingCount > 0) {
      return;
    }
    const res = await fetch('/api/categories?includeArchived=true');
    if (res.ok) {
      const data = (await res.json()) as { categories: CategoryItem[] };
      setItems(data.categories);
      setContextCategories(data.categories);
    }
    router.refresh();
  };

  const openCreate = () => {
    setEditing(null);
    setName('');
    setType(activeTab);
    setIcon(activeTab === 'expense' ? 'Utensils' : 'Briefcase');
    setColor(CATEGORY_COLORS[0]);
    setFormError(null);
    setDialogOpen(true);
  };

  const openEdit = (cat: CategoryItem) => {
    setEditing(cat);
    setName(cat.name);
    setType(cat.type);
    setIcon(cat.icon);
    setColor(cat.color);
    setFormError(null);
    setDialogOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmed = name.trim();
    if (!trimmed) {
      setFormError('Nama kategori wajib diisi.');
      return;
    }

    setSaving(true);
    try {
      const targetId = editing ? editing.id : generateUuid();
      const url = editing ? `/api/categories/${editing.id}` : '/api/categories';
      const method = editing ? 'PATCH' : 'POST';
      const payload = editing
        ? { name: trimmed, icon, color }
        : { id: targetId, name: trimmed, type, icon, color };

      const result = await executeMutation({
        entity: 'category',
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
        setFormError(result.error ?? 'Gagal menyimpan kategori.');
        return;
      }

      setDialogOpen(false);
      toast.success(
        result.offline
          ? editing
            ? 'Perubahan kategori disimpan offline'
            : 'Kategori ditambahkan offline'
          : editing
          ? 'Kategori diperbarui'
          : 'Kategori ditambahkan'
      );
      await syncCategories(result.offline);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleArchive = async (cat: CategoryItem) => {
    const result = await executeMutation({
      entity: 'category',
      action: 'update',
      targetId: cat.id,
      payload: { archived: !cat.archived },
      onlineRequest: () =>
        fetch(`/api/categories/${cat.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ archived: !cat.archived }),
        }),
    });

    if (!result.ok) {
      toast.error(result.error ?? 'Gagal mengubah status arsip kategori.');
      return;
    }
    toast.success(cat.archived ? 'Kategori dipulihkan' : 'Kategori diarsipkan');
    await syncCategories(result.offline);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    if (target.usageCount > 0) {
      toast.error(
        'Kategori yang sudah digunakan tidak dapat dihapus permanen. Gunakan arsip sebagai gantinya.'
      );
      setDeleteTarget(null);
      return;
    }

    const result = await executeMutation({
      entity: 'category',
      action: 'delete',
      targetId: target.id,
      payload: {},
      onlineRequest: () =>
        fetch(`/api/categories/${target.id}`, {
          method: 'DELETE',
        }),
    });

    if (!result.ok) {
      toast.error(result.error ?? 'Gagal menghapus kategori.');
      return;
    }
    setDeleteTarget(null);
    toast.success('Kategori dihapus');
    await syncCategories(result.offline);
  };

  const renderCategoryList = (list: CategoryItem[], isArchivedSection = false) => {
    if (list.length === 0) {
      return (
        <Card className="rounded-2xl shadow-sm">
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            Belum ada kategori di bagian ini.
          </CardContent>
        </Card>
      );
    }

    return (
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((cat) => {
          const Icon = getCategoryIcon(cat.icon);
          return (
            <Card
              key={cat.id}
              className={cn(
                'rounded-2xl shadow-sm',
                isArchivedSection && 'opacity-80 bg-muted/30'
              )}
            >
              <CardContent className="p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white shadow-xs"
                    style={{ backgroundColor: cat.color }}
                  >
                    <Icon className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="font-medium text-sm truncate">{cat.name}</p>
                      {cat.archived && <Badge variant="secondary">Arsip</Badge>}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Dipakai {cat.usageCount} kali
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {!cat.archived && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-11 w-11 rounded-xl"
                      onClick={() => openEdit(cat)}
                      aria-label={`Ubah ${cat.name}`}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-11 w-11 rounded-xl"
                    onClick={() => handleToggleArchive(cat)}
                    aria-label={
                      cat.archived ? `Pulihkan ${cat.name}` : `Arsipkan ${cat.name}`
                    }
                    title={cat.archived ? 'Pulihkan' : 'Arsipkan'}
                  >
                    {cat.archived ? (
                      <ArchiveRestore className="h-4 w-4" />
                    ) : (
                      <Archive className="h-4 w-4" />
                    )}
                  </Button>
                  {cat.usageCount === 0 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-11 w-11 rounded-xl text-destructive hover:text-destructive"
                      onClick={() => setDeleteTarget(cat)}
                      aria-label={`Hapus ${cat.name}`}
                      title="Hapus permanen"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Kategori</h1>
          <p className="text-sm text-muted-foreground">
            Atur kategori pemasukan dan pengeluaran beserta ikon serta warnanya.
          </p>
        </div>
        <Button onClick={openCreate} className="h-11 rounded-xl gap-2">
          <Plus className="h-4 w-4" />
          <span>Tambah Kategori</span>
        </Button>
      </div>

      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as CategoryType)}
      >
        <TabsList className="h-11 rounded-xl">
          <TabsTrigger value="expense" className="h-9 rounded-lg px-4">
            Pengeluaran
          </TabsTrigger>
          <TabsTrigger value="income" className="h-9 rounded-lg px-4">
            Pemasukan
          </TabsTrigger>
        </TabsList>

        <TabsContent value={activeTab} className="space-y-4 mt-4">
          {renderCategoryList(activeList)}

          {archivedList.length > 0 && (
            <div className="space-y-3 pt-2">
              <Button
                type="button"
                variant="ghost"
                className="h-11 rounded-xl text-muted-foreground"
                onClick={() => setShowArchived((v) => !v)}
              >
                {showArchived ? 'Sembunyikan' : 'Tampilkan'} kategori diarsipkan (
                {archivedList.length})
              </Button>
              {showArchived && renderCategoryList(archivedList, true)}
            </div>
          )}
        </TabsContent>
      </Tabs>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md rounded-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editing ? 'Ubah Kategori' : 'Tambah Kategori Baru'}
            </DialogTitle>
            <DialogDescription>
              Pilih nama, ikon, dan warna agar mudah dikenali saat mencatat.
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
              <Label htmlFor="cat-name">Nama Kategori</Label>
              <Input
                id="cat-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={50}
                placeholder="Misal: Kopi, Cicilan, Freelance"
                className="h-11 rounded-xl"
              />
            </div>

            <div className="space-y-2">
              <Label>Warna</Label>
              <div className="flex flex-wrap gap-2">
                {CATEGORY_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    aria-label={`Pilih warna ${c}`}
                    className={cn(
                      'h-9 w-9 rounded-full transition-transform',
                      color === c
                        ? 'ring-2 ring-offset-2 ring-foreground scale-110'
                        : 'hover:scale-105'
                    )}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <Label>Ikon</Label>
              <div className="grid grid-cols-6 gap-2 max-h-48 overflow-y-auto p-1">
                {CATEGORY_ICONS.map((entry) => {
                  const IconComp = entry.icon;
                  const active = icon === entry.name;
                  return (
                    <button
                      key={entry.name}
                      type="button"
                      onClick={() => setIcon(entry.name)}
                      aria-label={entry.label}
                      title={entry.label}
                      className={cn(
                        'flex h-11 items-center justify-center rounded-xl border transition-colors',
                        active
                          ? 'border-primary bg-primary/10 text-primary ring-1 ring-primary'
                          : 'border-border hover:bg-muted/60'
                      )}
                    >
                      <IconComp className="h-5 w-5" />
                    </button>
                  );
                })}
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
              Hapus kategori &ldquo;{deleteTarget?.name}&rdquo;?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Kategori ini belum digunakan dan akan dihapus permanen.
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
