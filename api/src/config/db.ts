import { Pool, type QueryResultRow } from 'pg';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { env } from './env.js';

export interface DbClient {
  query<T extends QueryResultRow = QueryResultRow>(
    text: string,
    params?: unknown[],
  ): Promise<{ rows: T[]; rowCount: number | null }>;
  exec?(sql: string): Promise<unknown>;
  end?(): Promise<void>;
}

const isLocalDb =
  env.DATABASE_URL.includes('localhost') ||
  env.DATABASE_URL.includes('127.0.0.1') ||
  env.DATABASE_URL.includes('@postgres:');

const pool = new Pool({
  connectionString: env.DATABASE_URL,
  max: process.env.VERCEL ? 5 : 20,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
  ssl: isLocalDb ? undefined : { rejectUnauthorized: false },
});

pool.on('error', (err) => {
  console.error('[db] Unexpected idle client error:', err.message);
});

let activeDb: DbClient = pool;

/**
 * Allows automated tests to inject an isolated Postgres engine (e.g. PGlite)
 * while production always uses the real pg.Pool connection.
 */
export function setDbClient(client: DbClient) {
  activeDb = client;
}

export function getDb(): DbClient {
  return activeDb;
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[],
): Promise<{ rows: T[]; rowCount: number | null }> {
  return activeDb.query<T>(text, params);
}

export function getSchemaSql(): string {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.resolve(__dirname, '../db/schema.sql'),
    path.resolve(process.cwd(), 'src/db/schema.sql'),
    path.resolve(process.cwd(), 'dist/db/schema.sql'),
  ];
  for (const file of candidates) {
    if (fs.existsSync(file)) {
      return fs.readFileSync(file, 'utf-8');
    }
  }
  throw new Error('Could not locate schema.sql');
}

export async function runMigrations(client: DbClient = activeDb): Promise<void> {
  const sql = getSchemaSql();
  if (client.exec) {
    await client.exec(sql);
  } else {
    await client.query(sql);
  }
}

export async function checkDbHealth(): Promise<{
  ok: boolean;
  latencyMs: number;
  pool?: { total: number; idle: number; waiting: number };
  error?: string;
}> {
  const start = Date.now();
  try {
    await query('SELECT 1 AS ok');
    const poolStats =
      activeDb === pool
        ? {
            total: pool.totalCount,
            idle: pool.idleCount,
            waiting: pool.waitingCount,
          }
        : undefined;
    return { ok: true, latencyMs: Date.now() - start, pool: poolStats };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Date.now() - start,
      error: err instanceof Error ? err.message : 'Database unreachable',
    };
  }
}

export async function closeDb(): Promise<void> {
  if (activeDb === pool) {
    await pool.end();
  } else if (activeDb.end) {
    await activeDb.end();
  }
}
