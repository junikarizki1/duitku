import type { Metadata } from 'next';
import { CategoriesClient } from '@/components/categories/CategoriesClient';
import { requirePageUser } from '@/lib/auth-helpers';
import { listCategories } from '@/lib/data/categories';

export const metadata: Metadata = {
  title: 'Kategori',
};

export const dynamic = 'force-dynamic';

export default async function KategoriPage() {
  const user = await requirePageUser();
  const categories = await listCategories(user.id, { includeArchived: true });

  return <CategoriesClient initialCategories={categories} />;
}
