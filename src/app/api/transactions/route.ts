import { NextRequest, NextResponse } from 'next/server';
import { getSql } from '@/lib/db';
import {
  getMonthDateRange,
  mapTransactionRow,
  validateCreatePayload,
} from '@/lib/validation';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const month = request.nextUrl.searchParams.get('month');
  if (!month) {
    return NextResponse.json(
      { error: "Parameter query 'month' wajib diisi (format YYYY-MM)." },
      { status: 400 }
    );
  }

  const range = getMonthDateRange(month);
  if (!range) {
    return NextResponse.json(
      { error: "Format 'month' tidak valid. Gunakan format YYYY-MM." },
      { status: 400 }
    );
  }

  try {
    const sql = getSql();
    const rows = (await sql`
      SELECT
        id,
        type,
        amount,
        category,
        note,
        to_char(occurred_on, 'YYYY-MM-DD') AS occurred_on,
        created_at
      FROM transactions
      WHERE occurred_on >= ${range.startDate}::date
        AND occurred_on < ${range.endDate}::date
      ORDER BY occurred_on DESC, created_at DESC
    `) as Record<string, unknown>[];

    const transactions = rows.map(mapTransactionRow);
    return NextResponse.json(transactions);
  } catch (error) {
    console.error('GET /api/transactions error:', error);
    return NextResponse.json(
      { error: 'Gagal mengambil daftar transaksi dari database.' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'Body permintaan harus berupa JSON yang valid.' },
      { status: 400 }
    );
  }

  const validation = validateCreatePayload(body);
  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  const { type, amount, category, note, occurred_on } = validation.data;

  try {
    const sql = getSql();
    const rows = (await sql`
      INSERT INTO transactions (type, amount, category, note, occurred_on)
      VALUES (${type}, ${amount}, ${category}, ${note ?? null}, ${occurred_on}::date)
      RETURNING
        id,
        type,
        amount,
        category,
        note,
        to_char(occurred_on, 'YYYY-MM-DD') AS occurred_on,
        created_at
    `) as Record<string, unknown>[];

    const created = mapTransactionRow(rows[0]);
    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    console.error('POST /api/transactions error:', error);
    return NextResponse.json(
      { error: 'Gagal menyimpan transaksi ke database.' },
      { status: 500 }
    );
  }
}