import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireApiUser } from '@/lib/auth-helpers';
import {
  deleteTransaction,
  getTransactionById,
  InvalidRelationError,
  updateTransaction,
} from '@/lib/data/transactions';
import { transactionSchema } from '@/lib/validators';

const uuidParam = z.string().uuid();

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireApiUser();
  if (authResult.errorResponse) return authResult.errorResponse;

  const { id } = await context.params;
  if (!uuidParam.safeParse(id).success) {
    return NextResponse.json({ error: 'Transaksi tidak ditemukan.' }, { status: 404 });
  }

  try {
    const transaction = await getTransactionById(authResult.user.id, id);
    if (!transaction) {
      return NextResponse.json(
        { error: 'Transaksi tidak ditemukan.' },
        { status: 404 }
      );
    }
    return NextResponse.json({ transaction });
  } catch {
    return NextResponse.json(
      { error: 'Gagal memuat transaksi.' },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireApiUser();
  if (authResult.errorResponse) return authResult.errorResponse;

  const { id } = await context.params;
  if (!uuidParam.safeParse(id).success) {
    return NextResponse.json({ error: 'Transaksi tidak ditemukan.' }, { status: 404 });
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

  const parsed = transactionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Data transaksi tidak valid.' },
      { status: 400 }
    );
  }

  try {
    const updated = await updateTransaction(authResult.user.id, id, parsed.data);
    if (!updated) {
      return NextResponse.json(
        { error: 'Transaksi tidak ditemukan.' },
        { status: 404 }
      );
    }
    return NextResponse.json({ transaction: updated });
  } catch (err) {
    if (err instanceof InvalidRelationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    return NextResponse.json(
      { error: 'Gagal memperbarui transaksi.' },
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
    return NextResponse.json({ error: 'Transaksi tidak ditemukan.' }, { status: 404 });
  }

  try {
    const deleted = await deleteTransaction(authResult.user.id, id);
    if (!deleted) {
      return NextResponse.json(
        { error: 'Transaksi tidak ditemukan.' },
        { status: 404 }
      );
    }
    return NextResponse.json({ ok: true, deleted });
  } catch {
    return NextResponse.json(
      { error: 'Gagal menghapus transaksi.' },
      { status: 500 }
    );
  }
}
