import { NextResponse } from 'next/server';
import { getSql } from '@/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const sql = getSql();
    await sql`SELECT 1`;
    return NextResponse.json({ ok: true, db: true });
  } catch {
    return NextResponse.json({ ok: false, db: false }, { status: 503 });
  }
}
