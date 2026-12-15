import { NextResponse } from 'next/server';
import { requireApiUser } from '@/lib/auth-helpers';
import {
  CategoryDuplicateError,
  type CategoryType,
  createCategory,
  listCategories,
} from '@/lib/data/categories';
import { createCategorySchema } from '@/lib/validators';

export async function GET(request: Request) {
  const authResult = await requireApiUser();
  if (authResult.errorResponse) return authResult.errorResponse;

  const { searchParams } = new URL(request.url);
  const includeArchived = searchParams.get('includeArchived') !== 'false';
  const rawType = searchParams.get('type');
  const type: CategoryType | undefined =
    rawType === 'income' || rawType === 'expense' ? rawType : undefined;

  try {
    const categories = await listCategories(authResult.user.id, {
      includeArchived,
      type,
    });
    return NextResponse.json({ categories });
  } catch {
    return NextResponse.json(
      { error: 'Gagal memuat daftar kategori.' },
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

  const parsed = createCategorySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Data kategori tidak valid.' },
      { status: 400 }
    );
  }

  try {
    const category = await createCategory(authResult.user.id, parsed.data);
    return NextResponse.json({ category }, { status: 201 });
  } catch (err) {
    if (err instanceof CategoryDuplicateError) {
      return NextResponse.json({ error: err.message }, { status: 409 });
    }
    return NextResponse.json(
      { error: 'Gagal membuat kategori baru.' },
      { status: 500 }
    );
  }
}
