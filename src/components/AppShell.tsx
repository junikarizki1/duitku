'use client';

import {
  ArrowLeftRight,
  BarChart3,
  CalendarClock,
  CloudOff,
  Home,
  Loader2,
  LogOut,
  Menu,
  PiggyBank,
  Plus,
  RefreshCw,
  Settings,
  Tags,
  Wallet,
  WifiOff,
} from 'lucide-react';
import { signOut } from 'next-auth/react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { useAppContext } from '@/components/AppContext';
import { QuickAddTransaction } from '@/components/QuickAddTransaction';
import { ThemeToggle } from '@/components/ThemeToggle';
import { Button } from '@/components/ui/button';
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
  const {
    openQuickAdd,
    isOnline,
    isSyncing,
    pendingCount,
    syncNow,
    clearBrowserCachesForSignOut,
  } = useAppContext();

  const isActive = (href: string) =>
    href === '/' ? pathname === '/' : pathname.startsWith(href);

  const handleSignOut = async () => {
    await clearBrowserCachesForSignOut();
    await signOut({ callbackUrl: '/masuk' });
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
            onClick={() => openQuickAdd(null)}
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
          {(!isOnline || isSyncing || pendingCount > 0) && (
            <div
              role="status"
              className={cn(
                'flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs',
                !isOnline
                  ? 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300'
                  : 'border-primary/30 bg-primary/10 text-primary'
              )}
            >
              <div className="flex items-center gap-2 min-w-0">
                {!isOnline ? (
                  <WifiOff className="h-3.5 w-3.5 shrink-0" />
                ) : isSyncing ? (
                  <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                ) : (
                  <CloudOff className="h-3.5 w-3.5 shrink-0" />
                )}
                <span className="truncate font-medium">
                  {!isOnline
                    ? pendingCount > 0
                      ? `Offline (${pendingCount} tertunda)`
                      : 'Mode Offline'
                    : isSyncing
                    ? 'Menyinkronkan...'
                    : `${pendingCount} belum sinkron`}
                </span>
              </div>
              {isOnline && !isSyncing && pendingCount > 0 && (
                <button
                  type="button"
                  onClick={() => void syncNow()}
                  className="shrink-0 font-semibold underline underline-offset-2"
                >
                  Sinkron
                </button>
              )}
            </div>
          )}

          <div className="px-1">
            <p className="text-sm font-medium truncate">{userName}</p>
            <p className="text-xs text-muted-foreground truncate">{userEmail}</p>
          </div>
          <Button
            variant="ghost"
            className="w-full justify-start h-11 rounded-xl gap-2.5 text-muted-foreground hover:text-destructive"
            onClick={() => void handleSignOut()}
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
          <div className="flex items-center gap-1.5">
            {!isOnline && (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-[11px] font-medium text-amber-800 dark:text-amber-300">
                <WifiOff className="h-3 w-3" />
                <span>Offline</span>
              </span>
            )}
            {isOnline && (isSyncing || pendingCount > 0) && (
              <button
                type="button"
                onClick={() => void syncNow()}
                disabled={isSyncing}
                className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2 py-1 text-[11px] font-medium text-primary"
              >
                <RefreshCw className={cn('h-3 w-3', isSyncing && 'animate-spin')} />
                <span>{isSyncing ? 'Sinkron...' : `${pendingCount}`}</span>
              </button>
            )}
            <ThemeToggle />
          </div>
        </header>

        {(!isOnline || isSyncing || pendingCount > 0) && (
          <div
            role="status"
            className={cn(
              'px-4 py-2.5 text-xs border-b flex flex-wrap items-start sm:items-center justify-between gap-2',
              !isOnline
                ? 'bg-amber-500/10 border-amber-500/20 text-amber-900 dark:text-amber-200'
                : 'bg-primary/10 border-primary/20 text-primary'
            )}
          >
            <div className="flex items-start sm:items-center gap-2 min-w-0 flex-1">
              {!isOnline ? (
                <WifiOff className="h-3.5 w-3.5 shrink-0 mt-0.5 sm:mt-0" />
              ) : isSyncing ? (
                <Loader2 className="h-3.5 w-3.5 shrink-0 mt-0.5 sm:mt-0 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5 shrink-0 mt-0.5 sm:mt-0" />
              )}
              <span className="leading-relaxed break-words">
                {!isOnline
                  ? pendingCount > 0
                    ? `Mode offline aktif. ${pendingCount} perubahan tersimpan di perangkat dan akan disinkronkan otomatis saat online.`
                    : 'Mode offline aktif. Perubahan tersimpan di perangkat dan akan sinkron otomatis saat online.'
                  : isSyncing
                  ? `Menyinkronkan ${pendingCount} perubahan offline ke server...`
                  : `${pendingCount} perubahan offline menunggu sinkronisasi.`}
              </span>
            </div>
            {isOnline && !isSyncing && pendingCount > 0 && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8 px-2.5 text-xs rounded-lg shrink-0"
                onClick={() => void syncNow()}
              >
                Sinkronkan
              </Button>
            )}
          </div>
        )}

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
              onClick={() => openQuickAdd(null)}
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

      <QuickAddTransaction />
    </div>
  );
}
