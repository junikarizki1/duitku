import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireApiUser } from '@/lib/auth-helpers';
import {
  createTransaction,
  InvalidRelationError,
} from '@/lib/data/transactions';
import { transactionSchema } from '@/lib/validators';

const restoreSchema = transactionSchema.and(
  z.object({
    id: z.string().uuid().optional(),
    recurringRuleId: z.string().uuid().nullable().optional(),
  })
);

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

  const parsed = restoreSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Data transaksi tidak valid.' },
      { status: 400 }
    );
  }

  try {
    const restored = await createTransaction(authResult.user.id, parsed.data);
    return NextResponse.json({ transaction: restored }, { status: 201 });
  } catch (err) {
    if (err instanceof InvalidRelationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    return NextResponse.json(
      { error: 'Gagal mengembalikan transaksi.' },
      { status: 500 }
    );
  }
}
