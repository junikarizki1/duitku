import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireApiUser } from '@/lib/auth-helpers';
import {
  createTransaction,
  InvalidRelationError,
  listTransactions,
  type TransactionFilters,
  type TransactionType,
} from '@/lib/data/transactions';
import { isValidDateString, isValidMonthString } from '@/lib/date';
import { transactionSchema } from '@/lib/validators';

const uuidCheck = z.string().uuid();

export function parseTransactionFiltersFromUrl(url: URL): TransactionFilters {
  const sp = url.searchParams;
  const search = sp.get('search')?.trim() || undefined;
  const rawMonth = sp.get('month')?.trim() || undefined;
  const rawStart = sp.get('startDate')?.trim() || undefined;
  const rawEnd = sp.get('endDate')?.trim() || undefined;
  const rawAccount = sp.get('accountId')?.trim() || undefined;
  const rawCategory = sp.get('categoryId')?.trim() || undefined;
  const rawType = sp.get('type')?.trim() || undefined;
  const rawPage = Number(sp.get('page') ?? '1');
  const rawLimit = Number(sp.get('limit') ?? '30');

  const type: TransactionType | undefined =
    rawType === 'income' || rawType === 'expense' || rawType === 'transfer'
      ? rawType
      : undefined;

  return {
    search,
    month: rawMonth && isValidMonthString(rawMonth) ? rawMonth : undefined,
    startDate: rawStart && isValidDateString(rawStart) ? rawStart : undefined,
    endDate: rawEnd && isValidDateString(rawEnd) ? rawEnd : undefined,
    accountId: rawAccount && uuidCheck.safeParse(rawAccount).success ? rawAccount : undefined,
    categoryId:
      rawCategory && uuidCheck.safeParse(rawCategory).success ? rawCategory : undefined,
    type,
    page: Number.isFinite(rawPage) && rawPage >= 1 ? Math.trunc(rawPage) : 1,
    limit:
      Number.isFinite(rawLimit) && rawLimit >= 1 && rawLimit <= 200
        ? Math.trunc(rawLimit)
        : 30,
  };
}

export async function GET(request: Request) {
  const authResult = await requireApiUser();
  if (authResult.errorResponse) return authResult.errorResponse;

  const filters = parseTransactionFiltersFromUrl(new URL(request.url));

  try {
    const result = await listTransactions(authResult.user.id, filters);
    return NextResponse.json(result);
  } catch {
    return NextResponse.json(
      { error: 'Gagal memuat daftar transaksi.' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const authResult = await requireApiUser();
  if (authResult.errorResponse) return authResult.errorResponse;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'Format permintaan tidak valid.' },
      { status: 400 }
    );
  }

  const parsed = transactionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Data transaksi tidak valid.' },
      { status: 400 }
    );
  }

  try {
    const transaction = await createTransaction(authResult.user.id, parsed.data);
    return NextResponse.json({ transaction }, { status: 201 });
  } catch (err) {
    if (err instanceof InvalidRelationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    return NextResponse.json(
      { error: 'Gagal menyimpan transaksi.' },
      { status: 500 }
    );
  }
}
