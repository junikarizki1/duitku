import { config } from 'dotenv';
import bcrypt from 'bcryptjs';
import { eq, sql } from 'drizzle-orm';

config({ path: '.env.local' });
config();

import { getDb } from './index';
import { DEFAULT_CATEGORIES } from './defaults';
import { accounts, budgets, categories, recurringRules, transactions, users } from './schema';

const DEMO_EMAIL = 'demo@duitku.test';
const DEMO_PASS = 'Demo12345!';

async function main() {
  if (process.env.NODE_ENV === 'production') {
    console.error('Error: seed:demo dilarang berjalan ketika NODE_ENV=production.');
    process.exit(1);
  }

  const db = getDb();

  console.log('Menyiapkan data skenario demo DuitKu...');

  const [existingUser] = await db
    .select({ id: users.id })
    .from(users)
    .where(sql`lower(${users.email}) = ${DEMO_EMAIL}`)
    .limit(1);

  if (existingUser) {
    console.log('Pengguna demo sudah ada, mereset data skenario...');
    await db.batch([
      db.delete(transactions).where(eq(transactions.userId, existingUser.id)),
      db.delete(recurringRules).where(eq(recurringRules.userId, existingUser.id)),
      db.delete(budgets).where(eq(budgets.userId, existingUser.id)),
      db.delete(categories).where(eq(categories.userId, existingUser.id)),
      db.delete(accounts).where(eq(accounts.userId, existingUser.id)),
      db.delete(users).where(eq(users.id, existingUser.id)),
    ]);
  }

  const passwordHash = await bcrypt.hash(DEMO_PASS, 10);
  const [user] = await db
    .insert(users)
    .values({
      email: DEMO_EMAIL,
      name: 'Budi Demo',
      passwordHash,
    })
    .returning();

  const insertedCategories = await db
    .insert(categories)
    .values(
      DEFAULT_CATEGORIES.map((cat) => ({
        userId: user.id,
        name: cat.name,
        type: cat.type,
        icon: cat.icon,
        color: cat.color,
      }))
    )
    .returning();

  const findCategory = (name: string, type: 'income' | 'expense') => {
    const found = insertedCategories.find((c) => c.name === name && c.type === type);
    if (!found) {
      throw new Error(`Kategori default tidak ditemukan: ${name} (${type})`);
    }
    return found;
  };

  const [bcaAccount, dompetAccount] = await db
    .insert(accounts)
    .values([
      {
        userId: user.id,
        name: 'BCA',
        type: 'bank',
        initialBalance: 1_000_000,
        sortOrder: 0,
      },
      {
        userId: user.id,
        name: 'Dompet',
        type: 'cash',
        initialBalance: 200_000,
        sortOrder: 1,
      },
    ])
    .returning();

  const catMakan = findCategory('Makan & Minum', 'expense');
  const catTransport = findCategory('Transport', 'expense');
  const catBelanja = findCategory('Belanja', 'expense');
  const catGaji = findCategory('Gaji', 'income');

  await db.insert(transactions).values([
    {
      userId: user.id,
      accountId: bcaAccount.id,
      type: 'expense',
      amount: 400_000,
      categoryId: catMakan.id,
      note: 'Makan malam bersama keluarga',
      occurredOn: '2026-11-20',
    },
    {
      userId: user.id,
      accountId: bcaAccount.id,
      type: 'income',
      amount: 8_000_000,
      categoryId: catGaji.id,
      note: 'Gaji bulanan Desember',
      occurredOn: '2026-12-01',
    },
    {
      userId: user.id,
      accountId: dompetAccount.id,
      type: 'expense',
      amount: 45_000,
      categoryId: catMakan.id,
      note: 'Makan siang dan kopi',
      occurredOn: '2026-12-02',
    },
    {
      userId: user.id,
      accountId: dompetAccount.id,
      type: 'expense',
      amount: 20_000,
      categoryId: catTransport.id,
      note: 'Ojek ke stasiun',
      occurredOn: '2026-12-03',
    },
    {
      userId: user.id,
      accountId: bcaAccount.id,
      type: 'expense',
      amount: 600_000,
      categoryId: catBelanja.id,
      note: 'Kebutuhan bulanan rumah tangga',
      occurredOn: '2026-12-05',
    },
    {
      userId: user.id,
      accountId: bcaAccount.id,
      type: 'transfer',
      amount: 500_000,
      transferAccountId: dompetAccount.id,
      note: 'Tarik tunai ke dompet',
      occurredOn: '2026-12-10',
    },
  ]);

  await db.insert(budgets).values({
    userId: user.id,
    categoryId: catMakan.id,
    amount: 300_000,
  });

  console.log(`Seed demo selesai! Akun demo: ${DEMO_EMAIL} / ${DEMO_PASS}`);
}

main().catch((err) => {
  console.error('Gagal menjalankan seed:demo:', err);
  process.exit(1);
});
