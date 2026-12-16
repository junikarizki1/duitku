import type { AccountWithBalance } from '@/lib/data/accounts';
import type { RawBudgetItem } from '@/lib/data/budgets';
import type { CategoryItem } from '@/lib/data/categories';
import type { RecurringRuleItem } from '@/lib/data/recurring';
import type { TransactionListItem } from '@/lib/data/transactions';

export type SyncEntity =
  | 'transaction'
  | 'account'
  | 'category'
  | 'budget'
  | 'recurring';

export type SyncAction = 'create' | 'update' | 'delete' | 'upsert';

export interface SyncOperation {
  opId: string;
  userId: string;
  entity: SyncEntity;
  action: SyncAction;
  targetId: string;
  payload: Record<string, unknown>;
  createdAt: string;
  retryCount: number;
  lastError?: string | null;
}

export interface OfflineSnapshot {
  userId: string;
  userName: string;
  userEmail: string;
  accounts: AccountWithBalance[];
  categories: CategoryItem[];
  transactions: TransactionListItem[];
  budgets: RawBudgetItem[];
  recurringRules: RecurringRuleItem[];
  lastAccountId: string | null;
  syncedAt: string | null;
}

export interface OfflineSyncState {
  isOnline: boolean;
  isSyncing: boolean;
  pendingCount: number;
  lastSyncedAt: string | null;
  lastError: string | null;
  offlineReady: boolean;
}
