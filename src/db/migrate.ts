import { config } from 'dotenv';
import { neon } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-http';
import { migrate } from 'drizzle-orm/neon-http/migrator';

config({ path: '.env.local' });
config();

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL belum diatur di environment (.env.local).');
  }

  const sql = neon(databaseUrl);
  const db = drizzle(sql);

  console.log('Menjalankan migrasi database DuitKu v2...');
  await migrate(db, { migrationsFolder: './drizzle' });
  console.log('Migrasi selesai.');
}

main().catch((err) => {
  console.error('Migrasi gagal:', err);
  process.exit(1);
});
