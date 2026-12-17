import bcrypt from 'bcryptjs';
import { NextResponse } from 'next/server';
import { requireApiUser } from '@/lib/auth-helpers';
import { getUserWithPasswordHash, updateUserPasswordHash } from '@/lib/data/user';
import { changePasswordSchema } from '@/lib/validators';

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

  const parsed = changePasswordSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Data kata sandi tidak valid.' },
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
            'Akun ini masuk dengan Google dan belum memiliki kata sandi untuk diganti.',
        },
        { status: 400 }
      );
    }

    const validCurrent = await bcrypt.compare(
      parsed.data.currentPassword,
      user.passwordHash
    );
    if (!validCurrent) {
      return NextResponse.json(
        { error: 'Kata sandi saat ini tidak cocok.' },
        { status: 400 }
      );
    }

    const newHash = await bcrypt.hash(parsed.data.newPassword, 10);
    await updateUserPasswordHash(authResult.user.id, newHash);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: 'Gagal mengganti kata sandi.' },
      { status: 500 }
    );
  }
}
