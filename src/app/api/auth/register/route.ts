import bcrypt from 'bcryptjs';
import { NextResponse } from 'next/server';
import {
  createUserWithDefaults,
  EmailAlreadyRegisteredError,
} from '@/lib/data/user';
import { registerSchema } from '@/lib/validators';

export function isRegistrationAllowed(): boolean {
  return process.env.ALLOW_REGISTRATION !== 'false';
}

export async function POST(request: Request) {
  if (!isRegistrationAllowed()) {
    return NextResponse.json(
      { error: 'Pendaftaran akun baru saat ini dinonaktifkan.' },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'Format data tidak valid.' },
      { status: 400 }
    );
  }

  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    const firstMessage = parsed.error.issues[0]?.message ?? 'Data pendaftaran tidak valid.';
    return NextResponse.json({ error: firstMessage }, { status: 400 });
  }

  try {
    const passwordHash = await bcrypt.hash(parsed.data.password, 10);
    const user = await createUserWithDefaults({
      name: parsed.data.name,
      email: parsed.data.email,
      passwordHash,
    });

    return NextResponse.json(
      {
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof EmailAlreadyRegisteredError) {
      return NextResponse.json({ error: err.message }, { status: 409 });
    }
    return NextResponse.json(
      { error: 'Terjadi kesalahan saat mendaftarkan akun. Silakan coba lagi.' },
      { status: 500 }
    );
  }
}
