import { NextResponse } from 'next/server';
import { getSql } from '@/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const sql = getSql();
    const rows = (await sql`SELECT to_regclass('public.users') AS users_table`) as Array<{
      users_table: string | null;
    }>;
    const migrated = Boolean(rows[0]?.users_table);
    if (!migrated) {
      return NextResponse.json({ ok: false, db: false }, { status: 503 });
    }
    return NextResponse.json({ ok: true, db: true });
  } catch {
    return NextResponse.json({ ok: false, db: false }, { status: 503 });
  }
}
