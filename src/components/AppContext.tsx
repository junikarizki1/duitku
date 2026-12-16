'use client';

import { useRouter } from 'next/navigation';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { toast } from 'sonner';
import type { AccountWithBalance } from '@/lib/data/accounts';
import type { CategoryItem } from '@/lib/data/categories';
import type { TransactionListItem } from '@/lib/data/transactions';
import { recomputeSnapshotDerivedFields } from '@/lib/offline/compute';
import {
  applySnapshotLocallyWithoutQueue,
  isBrowserOnline,
  isNetworkError,
  loadSnapshotWithPending,
  queueOfflineOperation,
  syncWithServer,
} from '@/lib/offline/sync-engine';
import type {
  OfflineSnapshot,
  SyncAction,
  SyncEntity,
} from '@/lib/offline/types';

export interface MutationParams {
  entity: SyncEntity;
  action: SyncAction;
  targetId: string;
  payload: Record<string, unknown>;
  onlineRequest?: () => Promise<Response>;
  optimisticTx?: TransactionListItem;
  txAction?: 'create' | 'update' | 'delete';
}

export interface MutationResult {
  ok: boolean;
  offline: boolean;
  error?: string;
  data?: Record<string, unknown>;
}

interface AppContextValue {
  userId: string;
  userName: string;
  userEmail: string;
  accounts: AccountWithBalance[];
  categories: CategoryItem[];
  lastAccountId: string | null;
  today: string;
  yesterday: string;
  quickAddOpen: boolean;
  editingTransaction: TransactionListItem | null;
  snapshot: OfflineSnapshot | null;
  snapshotVersion: number;
  isOnline: boolean;
  isSyncing: boolean;
  pendingCount: number;
  lastSyncedAt: string | null;
  syncError: string | null;
  openQuickAdd: (tx?: TransactionListItem | null) => void;
  closeQuickAdd: () => void;
  setAccounts: (accounts: AccountWithBalance[]) => void;
  setCategories: (categories: CategoryItem[]) => void;
  setLastAccountId: (id: string) => void;
  notifyDataChanged: (
    optimisticTx?: TransactionListItem,
    action?: 'create' | 'update' | 'delete'
  ) => void;
  syncNow: (options?: {
    silent?: boolean;
    hydrateIfEmpty?: boolean;
  }) => Promise<void>;
  executeMutation: (params: MutationParams) => Promise<MutationResult>;
  clearBrowserCachesForSignOut: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export const DATA_CHANGED_EVENT = 'duitku:data-changed';

export interface DataChangedDetail {
  optimisticTx?: TransactionListItem;
  action?: 'create' | 'update' | 'delete';
}

export function AppProvider({
  userId,
  userName,
  userEmail,
  initialAccounts,
  initialCategories,
  initialLastAccountId,
  today,
  yesterday,
  children,
}: {
  userId: string;
  userName: string;
  userEmail: string;
  initialAccounts: AccountWithBalance[];
  initialCategories: CategoryItem[];
  initialLastAccountId: string | null;
  today: string;
  yesterday: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const [accounts, setAccounts] = useState<AccountWithBalance[]>(initialAccounts);
  const [categories, setCategories] = useState<CategoryItem[]>(initialCategories);
  const [lastAccountId, setLastAccountId] = useState<string | null>(
    initialLastAccountId
  );
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [editingTransaction, setEditingTransaction] =
    useState<TransactionListItem | null>(null);

  const fallbackSnapshot = useMemo<OfflineSnapshot>(
    () => ({
      userId,
      userName,
      userEmail,
      accounts: initialAccounts,
      categories: initialCategories,
      transactions: [],
      budgets: [],
      recurringRules: [],
      lastAccountId: initialLastAccountId,
      syncedAt: null,
    }),
    [userId, userName, userEmail, initialAccounts, initialCategories, initialLastAccountId]
  );

  const [snapshot, setSnapshot] = useState<OfflineSnapshot | null>(fallbackSnapshot);
  const [snapshotVersion, setSnapshotVersion] = useState(0);
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  const pendingCountRef = useRef(0);
  pendingCountRef.current = pendingCount;
  const fallbackRef = useRef(fallbackSnapshot);
  fallbackRef.current = fallbackSnapshot;

  useEffect(() => {
    if (pendingCountRef.current === 0) {
      setAccounts(initialAccounts);
    }
  }, [initialAccounts]);

  useEffect(() => {
    if (pendingCountRef.current === 0) {
      setCategories(initialCategories);
    }
  }, [initialCategories]);

  const applySnapshotToState = useCallback((next: OfflineSnapshot | null) => {
    if (!next) return;
    const recomputed = recomputeSnapshotDerivedFields(next);
    setSnapshot(recomputed);
    setAccounts(recomputed.accounts);
    setCategories(recomputed.categories);
    if (recomputed.lastAccountId) {
      setLastAccountId(recomputed.lastAccountId);
    }
    if (recomputed.syncedAt) {
      setLastSyncedAt(recomputed.syncedAt);
    }
    setSnapshotVersion((v) => v + 1);
  }, []);

  const notifyDataChanged = useCallback(
    (optimisticTx?: TransactionListItem, action?: 'create' | 'update' | 'delete') => {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent<DataChangedDetail>(DATA_CHANGED_EVENT, {
            detail: { optimisticTx, action },
          })
        );
      }
    },
    []
  );

  const syncNow = useCallback(
    async (options: { silent?: boolean; hydrateIfEmpty?: boolean } = {}) => {
      if (!isBrowserOnline()) {
        setIsOnline(false);
        return;
      }

      setIsSyncing(true);
      setSyncError(null);
      try {
        const result = await syncWithServer(userId, {
          hydrateIfEmpty: options.hydrateIfEmpty ?? true,
        });

        setPendingCount(result.remainingCount);

        if (result.networkError) {
          setIsOnline(false);
          return;
        }

        setIsOnline(true);

        if (result.authError) {
          setSyncError(
            result.failedMessages[0] ?? 'Sesi berakhir. Silakan masuk kembali.'
          );
          if (!options.silent) {
            toast.error('Sesi berakhir. Masuk kembali untuk sinkronisasi.');
          }
          return;
        }

        if (result.snapshot) {
          applySnapshotToState(result.snapshot);
        }

        if (result.failedMessages.length > 0) {
          setSyncError(result.failedMessages[0]);
          toast.error(
            `Sebagian perubahan gagal disinkronkan: ${result.failedMessages[0]}`
          );
        }

        if (result.syncedCount > 0) {
          toast.success(
            `${result.syncedCount} perubahan offline berhasil disinkronkan`
          );
          notifyDataChanged();
          router.refresh();
        } else if (result.snapshot && !options.silent) {
          toast.success('Data sudah sinkron dengan server');
          notifyDataChanged();
        } else if (result.snapshot) {
          notifyDataChanged();
        }
      } finally {
        setIsSyncing(false);
      }
    },
    [userId, applySnapshotToState, notifyDataChanged, router]
  );

  // Register Service Worker & hydrate offline store on mount
  useEffect(() => {
    setIsOnline(isBrowserOnline());

    let cancelled = false;

    let precacheTimer: number | undefined;
    const triggerPrecache = (reg?: ServiceWorkerRegistration) => {
      if (!isBrowserOnline() || cancelled) return;
      if (precacheTimer) window.clearTimeout(precacheTimer);
      precacheTimer = window.setTimeout(() => {
        if (!isBrowserOnline() || cancelled) return;
        const target =
          navigator.serviceWorker.controller ?? reg?.active ?? reg?.waiting;
        target?.postMessage({ type: 'PRECACHE_ROUTES' });
      }, 1500);
    };

    if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/sw.js')
        .then((reg) => {
          if (cancelled) return;
          triggerPrecache(reg);
          navigator.serviceWorker.ready
            .then((readyReg) => {
              if (!cancelled) triggerPrecache(readyReg);
            })
            .catch(() => undefined);
        })
        .catch(() => undefined);
    }

    (async () => {
      const { snapshot: localSnap, pendingCount: pending } =
        await loadSnapshotWithPending(userId, fallbackRef.current);
      if (cancelled) return;

      setPendingCount(pending);
      if (localSnap) {
        applySnapshotToState(localSnap);
      }

      if (isBrowserOnline()) {
        await syncNow({ silent: true, hydrateIfEmpty: true });
      }
    })();

    return () => {
      cancelled = true;
      if (precacheTimer) window.clearTimeout(precacheTimer);
    };
  }, [userId, applySnapshotToState, syncNow]);

  // Listen to browser online/offline/visibility events for automatic sync
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      if (
        typeof navigator !== 'undefined' &&
        'serviceWorker' in navigator &&
        navigator.serviceWorker.controller
      ) {
        navigator.serviceWorker.controller.postMessage({
          type: 'PRECACHE_ROUTES',
        });
      }
      void syncNow({ silent: pendingCountRef.current === 0, hydrateIfEmpty: true });
    };

    const handleOffline = () => {
      setIsOnline(false);
    };

    const handleVisibility = () => {
      if (
        document.visibilityState === 'visible' &&
        isBrowserOnline() &&
        pendingCountRef.current > 0
      ) {
        void syncNow({ silent: true, hydrateIfEmpty: true });
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [syncNow]);

  // Background retry timer while pending operations exist and browser reports online
  useEffect(() => {
    if (pendingCount === 0) return;
    const interval = window.setInterval(() => {
      if (isBrowserOnline()) {
        void syncNow({ silent: true, hydrateIfEmpty: false });
      }
    }, 15_000);
    return () => window.clearInterval(interval);
  }, [pendingCount, syncNow]);

  const executeMutation = useCallback(
    async (params: MutationParams): Promise<MutationResult> => {
      const queueLocally = async (): Promise<MutationResult> => {
        const queued = await queueOfflineOperation({
          userId,
          entity: params.entity,
          action: params.action,
          targetId: params.targetId,
          payload: params.payload,
          fallbackSnapshot: snapshot ?? fallbackRef.current,
        });
        setPendingCount(queued.pendingCount);
        applySnapshotToState(queued.snapshot);
        notifyDataChanged(params.optimisticTx, params.txAction);

        if (isBrowserOnline()) {
          void syncNow({ silent: true, hydrateIfEmpty: false });
        }
        return { ok: true, offline: true };
      };

      if (!isBrowserOnline() || pendingCountRef.current > 0 || !params.onlineRequest) {
        if (!isBrowserOnline()) setIsOnline(false);
        return queueLocally();
      }

      try {
        const res = await params.onlineRequest();
        const data = (await res.json().catch(() => ({}))) as Record<
          string,
          unknown
        >;

        if (!res.ok) {
          if (res.status >= 500) {
            setIsOnline(false);
            return queueLocally();
          }
          return {
            ok: false,
            offline: false,
            error:
              typeof data.error === 'string'
                ? data.error
                : 'Gagal memproses permintaan.',
          };
        }

        const updatedSnap = await applySnapshotLocallyWithoutQueue(
          userId,
          params.entity,
          params.action,
          params.targetId,
          params.payload,
          snapshot ?? fallbackRef.current
        );
        if (updatedSnap) {
          applySnapshotToState(updatedSnap);
        }
        notifyDataChanged(params.optimisticTx, params.txAction);
        return { ok: true, offline: false, data };
      } catch (err) {
        if (isNetworkError(err)) {
          setIsOnline(false);
          return queueLocally();
        }
        return {
          ok: false,
          offline: false,
          error: 'Terjadi kesalahan. Silakan coba lagi.',
        };
      }
    },
    [userId, snapshot, applySnapshotToState, notifyDataChanged, syncNow]
  );

  const clearBrowserCachesForSignOut = useCallback(async () => {
    if (
      typeof navigator !== 'undefined' &&
      'serviceWorker' in navigator &&
      navigator.serviceWorker.controller
    ) {
      navigator.serviceWorker.controller.postMessage({
        type: 'CLEAR_USER_CACHES',
      });
    }
  }, []);

  const openQuickAdd = useCallback((tx: TransactionListItem | null = null) => {
    setEditingTransaction(tx);
    setQuickAddOpen(true);
  }, []);

  const closeQuickAdd = useCallback(() => {
    setQuickAddOpen(false);
    setEditingTransaction(null);
  }, []);

  // Desktop keyboard shortcut "n" to open Quick Add
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'n' && e.key !== 'N') return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const target = e.target as HTMLElement | null;
      if (!target) return;
      const tag = target.tagName.toLowerCase();
      if (
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        target.isContentEditable
      ) {
        return;
      }

      if (quickAddOpen) return;
      e.preventDefault();
      openQuickAdd(null);
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [openQuickAdd, quickAddOpen]);

  return (
    <AppContext.Provider
      value={{
        userId,
        userName,
        userEmail,
        accounts,
        categories,
        lastAccountId,
        today,
        yesterday,
        quickAddOpen,
        editingTransaction,
        snapshot,
        snapshotVersion,
        isOnline,
        isSyncing,
        pendingCount,
        lastSyncedAt,
        syncError,
        openQuickAdd,
        closeQuickAdd,
        setAccounts,
        setCategories,
        setLastAccountId,
        notifyDataChanged,
        syncNow,
        executeMutation,
        clearBrowserCachesForSignOut,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useAppContext() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useAppContext harus digunakan di dalam AppProvider.');
  }
  return ctx;
}
