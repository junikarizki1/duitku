'use client';

import {
  ArrowLeftRight,
  BarChart3,
  CalendarClock,
  Home,
  LayoutGrid,
  LogOut,
  Menu,
  PiggyBank,
  Plus,
  Settings,
  Tags,
  Wallet,
} from 'lucide-react';
import { signOut } from 'next-auth/react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { type ReactNode, useState } from 'react';
import { toast } from 'sonner';
import { ThemeToggle } from '@/components/ThemeToggle';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

interface AppShellProps {
  userName: string;
  userEmail: string;
  children: ReactNode;
}

const DESKTOP_NAV = [
  { href: '/', label: 'Beranda', icon: Home },
  { href: '/transaksi', label: 'Transaksi', icon: ArrowLeftRight },
  { href: '/laporan', label: 'Laporan', icon: BarChart3 },
  { href: '/anggaran', label: 'Anggaran', icon: PiggyBank },
  { href: '/berulang', label: 'Berulang', icon: CalendarClock },
  { href: '/dompet', label: 'Dompet', icon: Wallet },
  { href: '/kategori', label: 'Kategori', icon: Tags },
  { href: '/pengaturan', label: 'Pengaturan', icon: Settings },
];

export function AppShell({ userName, userEmail, children }: AppShellProps) {
  const pathname = usePathname();
  const [quickAddOpen, setQuickAddOpen] = useState(false);

  const isActive = (href: string) =>
    href === '/' ? pathname === '/' : pathname.startsWith(href);

  const handleOpenQuickAdd = () => {
    setQuickAddOpen(true);
  };

  return (
    <div className="min-h-screen flex bg-background text-foreground">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 border-r border-sidebar-border bg-sidebar">
        <div className="flex items-center justify-between px-5 h-16 border-b border-sidebar-border">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 font-bold text-lg tracking-tight"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
              <Wallet className="h-5 w-5" />
            </span>
            <span>DuitKu</span>
          </Link>
          <ThemeToggle />
        </div>

        <div className="p-4">
          <Button
            type="button"
            onClick={handleOpenQuickAdd}
            className="w-full h-11 rounded-xl font-medium gap-2 shadow-sm"
          >
            <Plus className="h-5 w-5" />
            <span>Catat Transaksi</span>
          </Button>
        </div>

        <nav
          aria-label="Navigasi utama"
          className="flex-1 overflow-y-auto px-3 space-y-1"
        >
          {DESKTOP_NAV.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex items-center gap-3 rounded-xl px-3.5 py-2.5 min-h-11 text-sm font-medium transition-colors',
                  active
                    ? 'bg-sidebar-accent text-sidebar-accent-foreground'
                    : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground'
                )}
              >
                <Icon className="h-5 w-5 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-sidebar-border space-y-3">
          <div className="px-1">
            <p className="text-sm font-medium truncate">{userName}</p>
            <p className="text-xs text-muted-foreground truncate">{userEmail}</p>
          </div>
          <Button
            variant="ghost"
            className="w-full justify-start h-11 rounded-xl gap-2.5 text-muted-foreground hover:text-destructive"
            onClick={() => signOut({ callbackUrl: '/masuk' })}
          >
            <LogOut className="h-4 w-4" />
            <span>Keluar</span>
          </Button>
        </div>
      </aside>

      {/* Main Content Wrapper */}
      <div className="flex-1 flex flex-col min-w-0 md:pl-64">
        {/* Mobile Header */}
        <header className="sticky top-0 z-30 flex md:hidden items-center justify-between px-4 h-14 border-b bg-background/90 backdrop-blur">
          <Link
            href="/"
            className="inline-flex items-center gap-2 font-bold text-base tracking-tight"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Wallet className="h-4 w-4" />
            </span>
            <span>DuitKu</span>
          </Link>
          <div className="flex items-center gap-1">
            <ThemeToggle />
          </div>
        </header>

        <main className="flex-1 w-full max-w-5xl mx-auto px-4 py-5 sm:px-6 md:py-8 pb-24 md:pb-10">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Navigasi bawah"
        className="fixed bottom-0 inset-x-0 z-40 md:hidden border-t bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80"
      >
        <div className="grid grid-cols-5 items-center h-16 px-1">
          <Link
            href="/"
            className={cn(
              'flex flex-col items-center justify-center gap-0.5 min-h-11 rounded-xl text-[11px] font-medium',
              isActive('/') ? 'text-primary' : 'text-muted-foreground'
            )}
          >
            <Home className="h-5 w-5" />
            <span>Beranda</span>
          </Link>

          <Link
            href="/transaksi"
            className={cn(
              'flex flex-col items-center justify-center gap-0.5 min-h-11 rounded-xl text-[11px] font-medium',
              isActive('/transaksi') ? 'text-primary' : 'text-muted-foreground'
            )}
          >
            <ArrowLeftRight className="h-5 w-5" />
            <span>Transaksi</span>
          </Link>

          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={handleOpenQuickAdd}
              aria-label="Tambah transaksi cepat"
              className="flex h-12 w-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-md transition-transform active:scale-95"
            >
              <Plus className="h-6 w-6" />
            </button>
          </div>

          <Link
            href="/laporan"
            className={cn(
              'flex flex-col items-center justify-center gap-0.5 min-h-11 rounded-xl text-[11px] font-medium',
              isActive('/laporan') ? 'text-primary' : 'text-muted-foreground'
            )}
          >
            <BarChart3 className="h-5 w-5" />
            <span>Laporan</span>
          </Link>

          <Link
            href="/lainnya"
            className={cn(
              'flex flex-col items-center justify-center gap-0.5 min-h-11 rounded-xl text-[11px] font-medium',
              isActive('/lainnya') ||
                isActive('/dompet') ||
                isActive('/kategori') ||
                isActive('/anggaran') ||
                isActive('/berulang') ||
                isActive('/pengaturan')
                ? 'text-primary'
                : 'text-muted-foreground'
            )}
          >
            <Menu className="h-5 w-5" />
            <span>Lainnya</span>
          </Link>
        </div>
      </nav>

      {/* Placeholder Quick Add Dialog for Fase 1 (expanded in Fase 2) */}
      <Dialog open={quickAddOpen} onOpenChange={setQuickAddOpen}>
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <LayoutGrid className="h-5 w-5 text-primary" />
              <span>Catat Transaksi</span>
            </DialogTitle>
            <DialogDescription>
              Formulir catat transaksi cepat akan dilengkapi pada Fase 2.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end">
            <Button
              type="button"
              variant="secondary"
              className="h-11 rounded-xl"
              onClick={() => {
                setQuickAddOpen(false);
                toast.info('Siap dilanjutkan di Fase 2.');
              }}
            >
              Tutup
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
