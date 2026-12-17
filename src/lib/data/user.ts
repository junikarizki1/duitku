import { eq, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { DEFAULT_CATEGORIES } from '@/db/defaults';
import {
  accounts,
  budgets,
  categories,
  recurringRules,
  transactions,
  users,
} from '@/db/schema';

export class EmailAlreadyRegisteredError extends Error {
  constructor() {
    super('Email sudah terdaftar.');
    this.name = 'EmailAlreadyRegisteredError';
  }
}

export async function findUserByEmail(email: string) {
  const db = getDb();
  const normalizedEmail = email.trim().toLowerCase();
  const [user] = await db
    .select({ id: users.id, email: users.email, name: users.name })
    .from(users)
    .where(sql`lower(${users.email}) = ${normalizedEmail}`)
    .limit(1);
  return user ?? null;
}

export async function createUserWithDefaults(input: {
  name: string;
  email: string;
  passwordHash: string | null;
}): Promise<{ id: string; email: string; name: string }> {
  const db = getDb();
  const normalizedEmail = input.email.trim().toLowerCase();

  const [existing] = await db
    .select({ id: users.id })
    .from(users)
    .where(sql`lower(${users.email}) = ${normalizedEmail}`)
    .limit(1);

  if (existing) {
    throw new EmailAlreadyRegisteredError();
  }

  let createdUser: { id: string; email: string; name: string } | undefined;
  try {
    const [inserted] = await db
      .insert(users)
      .values({
        name: input.name.trim(),
        email: normalizedEmail,
        passwordHash: input.passwordHash,
      })
      .returning({
        id: users.id,
        email: users.email,
        name: users.name,
      });
    createdUser = inserted;
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (code === '23505') {
      throw new EmailAlreadyRegisteredError();
    }
    throw err;
  }

  if (!createdUser) {
    throw new Error('Gagal membuat pengguna baru.');
  }

  try {
    await db.insert(categories).values(
      DEFAULT_CATEGORIES.map((cat) => ({
        userId: createdUser!.id,
        name: cat.name,
        type: cat.type,
        icon: cat.icon,
        color: cat.color,
        archived: false,
      }))
    );
  } catch (err) {
    await db.delete(users).where(eq(users.id, createdUser.id)).catch(() => {});
    throw err;
  }

  return createdUser;
}

export async function updateUserName(userId: string, name: string) {
  const db = getDb();
  const [updated] = await db
    .update(users)
    .set({ name: name.trim() })
    .where(eq(users.id, userId))
    .returning({ id: users.id, name: users.name, email: users.email });
  return updated ?? null;
}

export async function getUserWithPasswordHash(userId: string) {
  const db = getDb();
  const [user] = await db
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      passwordHash: users.passwordHash,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return user ? { ...user, passwordHash: user.passwordHash ?? null } : null;
}

export async function updateUserPasswordHash(userId: string, passwordHash: string) {
  const db = getDb();
  await db
    .update(users)
    .set({ passwordHash })
    .where(eq(users.id, userId));
}

export async function deleteAllUserTransactions(userId: string) {
  const db = getDb();
  await db.batch([
    db.delete(transactions).where(eq(transactions.userId, userId)),
    db.delete(recurringRules).where(eq(recurringRules.userId, userId)),
  ]);
}

export async function deleteUserAccountCompletely(userId: string) {
  const db = getDb();
  await db.batch([
    db.delete(transactions).where(eq(transactions.userId, userId)),
    db.delete(recurringRules).where(eq(recurringRules.userId, userId)),
    db.delete(budgets).where(eq(budgets.userId, userId)),
    db.delete(categories).where(eq(categories.userId, userId)),
    db.delete(accounts).where(eq(accounts.userId, userId)),
    db.delete(users).where(eq(users.id, userId)),
  ]);
}
