'use client';

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import type { AccountWithBalance } from '@/lib/data/accounts';
import type { CategoryItem } from '@/lib/data/categories';
import type { TransactionListItem } from '@/lib/data/transactions';

interface AppContextValue {
  accounts: AccountWithBalance[];
  categories: CategoryItem[];
  lastAccountId: string | null;
  today: string;
  yesterday: string;
  quickAddOpen: boolean;
  editingTransaction: TransactionListItem | null;
  openQuickAdd: (tx?: TransactionListItem | null) => void;
  closeQuickAdd: () => void;
  setAccounts: (accounts: AccountWithBalance[]) => void;
  setCategories: (categories: CategoryItem[]) => void;
  setLastAccountId: (id: string) => void;
  notifyDataChanged: (optimisticTx?: TransactionListItem, action?: 'create' | 'update' | 'delete') => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const DATA_CHANGED_EVENT = 'duitku:data-changed';

export interface DataChangedDetail {
  optimisticTx?: TransactionListItem;
  action?: 'create' | 'update' | 'delete';
}

export function AppProvider({
  initialAccounts,
  initialCategories,
  initialLastAccountId,
  today,
  yesterday,
  children,
}: {
  initialAccounts: AccountWithBalance[];
  initialCategories: CategoryItem[];
  initialLastAccountId: string | null;
  today: string;
  yesterday: string;
  children: ReactNode;
}) {
  const [accounts, setAccounts] = useState<AccountWithBalance[]>(initialAccounts);
  const [categories, setCategories] = useState<CategoryItem[]>(initialCategories);
  const [lastAccountId, setLastAccountId] = useState<string | null>(
    initialLastAccountId
  );
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [editingTransaction, setEditingTransaction] =
    useState<TransactionListItem | null>(null);

  useEffect(() => {
    setAccounts(initialAccounts);
  }, [initialAccounts]);

  useEffect(() => {
    setCategories(initialCategories);
  }, [initialCategories]);

  const openQuickAdd = useCallback((tx: TransactionListItem | null = null) => {
    setEditingTransaction(tx);
    setQuickAddOpen(true);
  }, []);

  const closeQuickAdd = useCallback(() => {
    setQuickAddOpen(false);
    setEditingTransaction(null);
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
        accounts,
        categories,
        lastAccountId,
        today,
        yesterday,
        quickAddOpen,
        editingTransaction,
        openQuickAdd,
        closeQuickAdd,
        setAccounts,
        setCategories,
        setLastAccountId,
        notifyDataChanged,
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
