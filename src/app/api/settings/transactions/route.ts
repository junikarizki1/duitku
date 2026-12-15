import { NextResponse } from 'next/server';
import { requireApiUser } from '@/lib/auth-helpers';
import { deleteAllUserTransactions } from '@/lib/data/user';
import { deleteAllTransactionsSchema } from '@/lib/validators';

export async function DELETE(request: Request) {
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

  const parsed = deleteAllTransactionsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Konfirmasi tidak valid.' },
      { status: 400 }
    );
  }

  try {
    await deleteAllUserTransactions(authResult.user.id);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: 'Gagal menghapus semua transaksi.' },
      { status: 500 }
    );
  }
}
