import { neon, type NeonQueryFunction } from '@neondatabase/serverless';
import { drizzle, type NeonHttpDatabase } from 'drizzle-orm/neon-http';
import * as schema from './schema';

export type Database = NeonHttpDatabase<typeof schema>;

let cachedSql: NeonQueryFunction<false, false> | null = null;
let cachedDb: Database | null = null;

export function getSql(): NeonQueryFunction<false, false> {
  if (cachedSql) return cachedSql;
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL belum diatur di environment (.env.local).');
  }
  cachedSql = neon(databaseUrl);
  return cachedSql;
}

export function getDb(): Database {
  if (cachedDb) return cachedDb;
  cachedDb = drizzle(getSql(), { schema });
  return cachedDb;
}
