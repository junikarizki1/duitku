import { NextResponse } from 'next/server';
import { requireApiUser } from '@/lib/auth-helpers';
import {
  deleteAccountIfUnused,
  listAccountsWithBalance,
  updateAccount,
} from '@/lib/data/accounts';
import { updateAccountSchema } from '@/lib/validators';
import { z } from 'zod';

const uuidParam = z.string().uuid();

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireApiUser();
  if (authResult.errorResponse) return authResult.errorResponse;

  const { id } = await context.params;
  if (!uuidParam.safeParse(id).success) {
    return NextResponse.json({ error: 'Dompet tidak ditemukan.' }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'Format permintaan tidak valid.' },
      { status: 400 }
    );
  }

  const parsed = updateAccountSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Data pembaruan tidak valid.' },
      { status: 400 }
    );
  }

  try {
    const updated = await updateAccount(authResult.user.id, id, parsed.data);
    if (!updated) {
      return NextResponse.json({ error: 'Dompet tidak ditemukan.' }, { status: 404 });
    }
    const allAccounts = await listAccountsWithBalance(authResult.user.id);
    const enriched = allAccounts.find((a) => a.id === updated.id);
    return NextResponse.json({ account: enriched ?? updated });
  } catch {
    return NextResponse.json(
      { error: 'Gagal memperbarui dompet.' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireApiUser();
  if (authResult.errorResponse) return authResult.errorResponse;

  const { id } = await context.params;
  if (!uuidParam.safeParse(id).success) {
    return NextResponse.json({ error: 'Dompet tidak ditemukan.' }, { status: 404 });
  }

  try {
    const res = await deleteAccountIfUnused(authResult.user.id, id);
    if (res.status === 'not_found') {
      return NextResponse.json({ error: 'Dompet tidak ditemukan.' }, { status: 404 });
    }
    if (res.status === 'in_use') {
      return NextResponse.json(
        {
          error:
            'Dompet yang sudah memiliki transaksi tidak dapat dihapus permanen. Gunakan arsip sebagai gantinya.',
        },
        { status: 409 }
      );
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: 'Gagal menghapus dompet.' },
      { status: 500 }
    );
  }
}
