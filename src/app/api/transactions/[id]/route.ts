import { NextRequest, NextResponse } from 'next/server';
import { getSql } from '@/lib/db';
import {
  isValidUuid,
  mapTransactionRow,
  validatePatchPayload,
} from '@/lib/validation';

export const dynamic = 'force-dynamic';

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function PATCH(request: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json(
      { error: 'Format ID transaksi tidak valid (harus UUID).' },
      { status: 400 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'Body permintaan harus berupa JSON yang valid.' },
      { status: 400 }
    );
  }

  const validation = validatePatchPayload(body);
  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  try {
    const sql = getSql();
    const existingRows = (await sql`
      SELECT
        id,
        type,
        amount,
        category,
        note,
        to_char(occurred_on, 'YYYY-MM-DD') AS occurred_on,
        created_at
      FROM transactions
      WHERE id = ${id}::uuid
    `) as Record<string, unknown>[];

    if (existingRows.length === 0) {
      return NextResponse.json(
        { error: 'Transaksi tidak ditemukan.' },
        { status: 404 }
      );
    }

    const existing = mapTransactionRow(existingRows[0]);
    const patch = validation.data;

    const nextType = patch.type ?? existing.type;
    const nextAmount = patch.amount ?? existing.amount;
    const nextCategory = patch.category ?? existing.category;
    const nextNote = patch.note !== undefined ? patch.note : existing.note;
    const nextOccurredOn = patch.occurred_on ?? existing.occurred_on;

    const updatedRows = (await sql`
      UPDATE transactions
      SET
        type = ${nextType},
        amount = ${nextAmount},
        category = ${nextCategory},
        note = ${nextNote},
        occurred_on = ${nextOccurredOn}::date
      WHERE id = ${id}::uuid
      RETURNING
        id,
        type,
        amount,
        category,
        note,
        to_char(occurred_on, 'YYYY-MM-DD') AS occurred_on,
        created_at
    `) as Record<string, unknown>[];

    if (updatedRows.length === 0) {
      return NextResponse.json(
        { error: 'Transaksi tidak ditemukan.' },
        { status: 404 }
      );
    }

    return NextResponse.json(mapTransactionRow(updatedRows[0]));
  } catch (error) {
    console.error('PATCH /api/transactions/[id] error:', error);
    return NextResponse.json(
      { error: 'Gagal memperbarui transaksi.' },
      { status: 500 }
    );
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json(
      { error: 'Format ID transaksi tidak valid (harus UUID).' },
      { status: 400 }
    );
  }

  try {
    const sql = getSql();
    const deletedRows = (await sql`
      DELETE FROM transactions
      WHERE id = ${id}::uuid
      RETURNING id
    `) as Record<string, unknown>[];

    if (deletedRows.length === 0) {
      return NextResponse.json(
        { error: 'Transaksi tidak ditemukan.' },
        { status: 404 }
      );
    }

    return new NextResponse(null, { status: 204 });
  } catch (error) {
    console.error('DELETE /api/transactions/[id] error:', error);
    return NextResponse.json(
      { error: 'Gagal menghapus transaksi.' },
      { status: 500 }
    );
  }
}