import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireApiUser } from '@/lib/auth-helpers';
import {
  deleteRecurringRule,
  InvalidRecurringRelationError,
  toggleRecurringRuleActive,
  updateRecurringRule,
} from '@/lib/data/recurring';
import { recurringRuleSchema } from '@/lib/validators';

const uuidParam = z.string().uuid();
const toggleActiveSchema = z.object({ active: z.boolean() });

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireApiUser();
  if (authResult.errorResponse) return authResult.errorResponse;

  const { id } = await context.params;
  if (!uuidParam.safeParse(id).success) {
    return NextResponse.json(
      { error: 'Transaksi berulang tidak ditemukan.' },
      { status: 404 }
    );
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

  // Support lightweight pause/resume { active: boolean }
  if (
    body &&
    typeof body === 'object' &&
    Object.keys(body).length === 1 &&
    'active' in body
  ) {
    const toggleParsed = toggleActiveSchema.safeParse(body);
    if (!toggleParsed.success) {
      return NextResponse.json(
        { error: 'Status aktif tidak valid.' },
        { status: 400 }
      );
    }
    try {
      const updated = await toggleRecurringRuleActive(
        authResult.user.id,
        id,
        toggleParsed.data.active
      );
      if (!updated) {
        return NextResponse.json(
          { error: 'Transaksi berulang tidak ditemukan.' },
          { status: 404 }
        );
      }
      return NextResponse.json({ rule: updated });
    } catch {
      return NextResponse.json(
        { error: 'Gagal mengubah status transaksi berulang.' },
        { status: 500 }
      );
    }
  }

  const parsed = recurringRuleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Data transaksi berulang tidak valid.' },
      { status: 400 }
    );
  }

  try {
    const updated = await updateRecurringRule(authResult.user.id, id, parsed.data);
    if (!updated) {
      return NextResponse.json(
        { error: 'Transaksi berulang tidak ditemukan.' },
        { status: 404 }
      );
    }
    return NextResponse.json({ rule: updated });
  } catch (err) {
    if (err instanceof InvalidRecurringRelationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    return NextResponse.json(
      { error: 'Gagal memperbarui transaksi berulang.' },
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
    return NextResponse.json(
      { error: 'Transaksi berulang tidak ditemukan.' },
      { status: 404 }
    );
  }

  try {
    const deleted = await deleteRecurringRule(authResult.user.id, id);
    if (!deleted) {
      return NextResponse.json(
        { error: 'Transaksi berulang tidak ditemukan.' },
        { status: 404 }
      );
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: 'Gagal menghapus transaksi berulang.' },
      { status: 500 }
    );
  }
}
