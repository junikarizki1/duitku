export type TransactionType = 'income' | 'expense';

export interface Transaction {
  id: string;
  type: TransactionType;
  amount: number;
  category: string;
  note: string | null;
  occurred_on: string; // YYYY-MM-DD
  created_at: string;  // ISO 8601
}

export interface CategorySummary {
  category: string;
  total: number;
}

export interface Summary {
  income: number;
  expense: number;
  balance: number;
  byCategory: CategorySummary[];
}

export interface CreateTransactionPayload {
  type: TransactionType;
  amount: number;
  category: string;
  note?: string | null;
  occurred_on: string;
}

export type UpdateTransactionPayload = Partial<CreateTransactionPayload>;