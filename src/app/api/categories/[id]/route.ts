import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireApiUser } from '@/lib/auth-helpers';
import {
  CategoryDuplicateError,
  deleteCategoryIfUnused,
  listCategories,
  updateCategory,
} from '@/lib/data/categories';
import { updateCategorySchema } from '@/lib/validators';

const uuidParam = z.string().uuid();

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireApiUser();
  if (authResult.errorResponse) return authResult.errorResponse;

  const { id } = await context.params;
  if (!uuidParam.safeParse(id).success) {
    return NextResponse.json({ error: 'Kategori tidak ditemukan.' }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'Format permintaan tidak valid.' },
      { status: 400 }
    );
  }

  const parsed = updateCategorySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Data pembaruan tidak valid.' },
      { status: 400 }
    );
  }

  try {
    const updated = await updateCategory(authResult.user.id, id, parsed.data);
    if (!updated) {
      return NextResponse.json(
        { error: 'Kategori tidak ditemukan.' },
        { status: 404 }
      );
    }
    const all = await listCategories(authResult.user.id);
    const enriched = all.find((c) => c.id === updated.id);
    return NextResponse.json({ category: enriched ?? updated });
  } catch (err) {
    if (err instanceof CategoryDuplicateError) {
      return NextResponse.json({ error: err.message }, { status: 409 });
    }
    return NextResponse.json(
      { error: 'Gagal memperbarui kategori.' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireApiUser();
  if (authResult.errorResponse) return authResult.errorResponse;

  const { id } = await context.params;
  if (!uuidParam.safeParse(id).success) {
    return NextResponse.json({ error: 'Kategori tidak ditemukan.' }, { status: 404 });
  }

  try {
    const res = await deleteCategoryIfUnused(authResult.user.id, id);
    if (res.status === 'not_found') {
      return NextResponse.json(
        { error: 'Kategori tidak ditemukan.' },
        { status: 404 }
      );
    }
    if (res.status === 'in_use') {
      return NextResponse.json(
        {
          error:
            'Kategori yang sudah digunakan tidak dapat dihapus permanen. Gunakan arsip sebagai gantinya.',
        },
        { status: 409 }
      );
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: 'Gagal menghapus kategori.' },
      { status: 500 }
    );
  }
}
