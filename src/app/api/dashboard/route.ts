import { NextResponse } from 'next/server';
import { requireApiUser } from '@/lib/auth-helpers';
import { getDashboardData } from '@/lib/data/reports';

export async function GET(request: Request) {
  const authResult = await requireApiUser();
  if (authResult.errorResponse) return authResult.errorResponse;

  const { searchParams } = new URL(request.url);
  const month = searchParams.get('month') ?? undefined;

  try {
    const data = await getDashboardData(authResult.user.id, month);
    return NextResponse.json(data);
  } catch {
    return NextResponse.json(
      { error: 'Gagal memuat ringkasan beranda.' },
      { status: 500 }
    );
  }
}
