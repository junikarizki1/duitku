import { NextResponse } from 'next/server';
import { requireApiUser } from '@/lib/auth-helpers';
import { updateUserName } from '@/lib/data/user';
import { updateProfileSchema } from '@/lib/validators';

export async function PATCH(request: Request) {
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

  const parsed = updateProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Nama tidak valid.' },
      { status: 400 }
    );
  }

  try {
    const updated = await updateUserName(authResult.user.id, parsed.data.name);
    if (!updated) {
      return NextResponse.json({ error: 'Pengguna tidak ditemukan.' }, { status: 404 });
    }
    return NextResponse.json({ user: updated });
  } catch {
    return NextResponse.json(
      { error: 'Gagal memperbarui profil.' },
      { status: 500 }
    );
  }
}
