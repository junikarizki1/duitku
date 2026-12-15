import { NextResponse } from 'next/server';
import { requireApiUser } from '@/lib/auth-helpers';
import { createAccount, listAccountsWithBalance } from '@/lib/data/accounts';
import { createAccountSchema } from '@/lib/validators';

export async function GET(request: Request) {
  const authResult = await requireApiUser();
  if (authResult.errorResponse) return authResult.errorResponse;

  const { searchParams } = new URL(request.url);
  const includeArchived = searchParams.get('includeArchived') !== 'false';

  try {
    const accounts = await listAccountsWithBalance(authResult.user.id, {
      includeArchived,
    });
    return NextResponse.json({ accounts });
  } catch {
    return NextResponse.json(
      { error: 'Gagal memuat daftar dompet.' },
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

  const parsed = createAccountSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Data dompet tidak valid.' },
      { status: 400 }
    );
  }

  try {
    const account = await createAccount(authResult.user.id, parsed.data);
    return NextResponse.json({ account }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: 'Gagal membuat dompet baru.' },
      { status: 500 }
    );
  }
}
