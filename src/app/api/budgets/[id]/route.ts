import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireApiUser } from '@/lib/auth-helpers';
import { deleteBudget } from '@/lib/data/budgets';

const uuidParam = z.string().uuid();

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireApiUser();
  if (authResult.errorResponse) return authResult.errorResponse;

  const { id } = await context.params;
  if (!uuidParam.safeParse(id).success) {
    return NextResponse.json({ error: 'Anggaran tidak ditemukan.' }, { status: 404 });
  }

  try {
    const deleted = await deleteBudget(authResult.user.id, id);
    if (!deleted) {
      return NextResponse.json(
        { error: 'Anggaran tidak ditemukan.' },
        { status: 404 }
      );
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: 'Gagal menghapus anggaran.' },
      { status: 500 }
    );
  }
}
