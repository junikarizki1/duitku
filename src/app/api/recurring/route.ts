import { NextResponse } from 'next/server';
import { requireApiUser } from '@/lib/auth-helpers';
import {
  createRecurringRule,
  InvalidRecurringRelationError,
  listRecurringRules,
} from '@/lib/data/recurring';
import { recurringRuleSchema } from '@/lib/validators';

export async function GET() {
  const authResult = await requireApiUser();
  if (authResult.errorResponse) return authResult.errorResponse;

  try {
    const rules = await listRecurringRules(authResult.user.id);
    return NextResponse.json({ rules });
  } catch {
    return NextResponse.json(
      { error: 'Gagal memuat daftar transaksi berulang.' },
      { status: 500 }
    );
  }
}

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

  const parsed = recurringRuleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Data transaksi berulang tidak valid.' },
      { status: 400 }
    );
  }

  try {
    const rule = await createRecurringRule(authResult.user.id, parsed.data);
    return NextResponse.json({ rule }, { status: 201 });
  } catch (err) {
    if (err instanceof InvalidRecurringRelationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    return NextResponse.json(
      { error: 'Gagal membuat transaksi berulang.' },
      { status: 500 }
    );
  }
}
