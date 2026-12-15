import { NextResponse } from 'next/server';
import { requireApiUser } from '@/lib/auth-helpers';
import { getReportData } from '@/lib/data/reports';

export async function GET(request: Request) {
  const authResult = await requireApiUser();
  if (authResult.errorResponse) return authResult.errorResponse;

  const { searchParams } = new URL(request.url);
  const preset = searchParams.get('preset') ?? undefined;
  const startDate = searchParams.get('startDate') ?? undefined;
  const endDate = searchParams.get('endDate') ?? undefined;

  try {
    const report = await getReportData(authResult.user.id, {
      preset,
      startDate,
      endDate,
    });
    return NextResponse.json(report);
  } catch {
    return NextResponse.json(
      { error: 'Gagal memuat laporan keuangan.' },
      { status: 500 }
    );
  }
}
