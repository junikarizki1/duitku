import bcrypt from 'bcryptjs';
import { NextResponse } from 'next/server';
import { requireApiUser } from '@/lib/auth-helpers';
import {
  deleteUserAccountCompletely,
  getUserWithPasswordHash,
} from '@/lib/data/user';
import { deleteUserAccountSchema } from '@/lib/validators';

export async function DELETE(request: Request) {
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

  const parsed = deleteUserAccountSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Kata sandi wajib diisi.' },
      { status: 400 }
    );
  }

  try {
    const user = await getUserWithPasswordHash(authResult.user.id);
    if (!user) {
      return NextResponse.json({ error: 'Pengguna tidak ditemukan.' }, { status: 404 });
    }

    if (!user.passwordHash) {
      return NextResponse.json(
        {
          error:
            'Akun ini masuk dengan Google. Penghapusan akun dengan kata sandi belum tersedia untuk akun Google.',
        },
        { status: 400 }
      );
    }

    const valid = await bcrypt.compare(parsed.data.password, user.passwordHash);
    if (!valid) {
      return NextResponse.json(
        { error: 'Kata sandi tidak cocok.' },
        { status: 400 }
      );
    }

    await deleteUserAccountCompletely(authResult.user.id);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: 'Gagal menghapus akun.' },
      { status: 500 }
    );
  }
}
