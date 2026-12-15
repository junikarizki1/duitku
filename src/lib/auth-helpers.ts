import { eq } from 'drizzle-orm';
import { redirect } from 'next/navigation';
import { NextResponse } from 'next/server';
import { cache } from 'react';
import { auth } from '@/auth';
import { getDb } from '@/db';
import { users } from '@/db/schema';
import { processDueRecurringRules } from '@/lib/data/recurring';

export interface SessionUser {
  id: string;
  email: string;
  name: string;
}

const runRecurringCatchUpOnce = cache(async (userId: string) => {
  await processDueRecurringRules(userId);
});

export async function getVerifiedSessionUser(): Promise<SessionUser | null> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return null;

  const db = getDb();
  const [user] = await db
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  return user ?? null;
}

export async function requirePageUser(): Promise<SessionUser> {
  const user = await getVerifiedSessionUser();
  if (!user) {
    redirect('/masuk');
  }
  await runRecurringCatchUpOnce(user.id);
  return user;
}

export async function requireApiUser(): Promise<
  { user: SessionUser; errorResponse?: never } | { user?: never; errorResponse: NextResponse }
> {
  const user = await getVerifiedSessionUser();
  if (!user) {
    return {
      errorResponse: NextResponse.json(
        { error: 'Sesi tidak valid atau telah berakhir. Silakan masuk kembali.' },
        { status: 401 }
      ),
    };
  }
  return { user };
}
