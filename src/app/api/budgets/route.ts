import { NextResponse } from 'next/server';
import { requireApiUser } from '@/lib/auth-helpers';
import {
  InvalidBudgetCategoryError,
  listBudgetsWithProgress,
  upsertBudget,
} from '@/lib/data/budgets';
import { getJakartaCurrentMonth, isValidMonthString } from '@/lib/date';
import { upsertBudgetSchema } from '@/lib/validators';

export async function GET(request: Request) {
  const authResult = await requireApiUser();
  if (authResult.errorResponse) return authResult.errorResponse;

  const { searchParams } = new URL(request.url);
  const rawMonth = searchParams.get('month');
  const month =
    rawMonth && isValidMonthString(rawMonth) ? rawMonth : getJakartaCurrentMonth();

  try {
    const budgets = await listBudgetsWithProgress(authResult.user.id, month);
    return NextResponse.json({ month, budgets });
  } catch {
    return NextResponse.json(
      { error: 'Gagal memuat daftar anggaran.' },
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

  const parsed = upsertBudgetSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Data anggaran tidak valid.' },
      { status: 400 }
    );
  }

  try {
    await upsertBudget(authResult.user.id, parsed.data);
    const budgets = await listBudgetsWithProgress(authResult.user.id);
    return NextResponse.json({ budgets }, { status: 201 });
  } catch (err) {
    if (err instanceof InvalidBudgetCategoryError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    return NextResponse.json(
      { error: 'Gagal menyimpan anggaran.' },
      { status: 500 }
    );
  }
}
