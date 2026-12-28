import { PGlite } from '@electric-sql/pglite';
import { setDbClient, runMigrations, type DbClient } from '../src/config/db.js';
import { seedDatabase } from '../src/db/seed.js';
import { createApp } from '../src/app.js';

/**
 * Zero-daemon local preview server.
 * Runs the EXACT production Express app + real PostgreSQL schema (schema.sql)
 * inside PGlite, seeded with 68 days of clinical data for instant exploration
 * when Docker / local Postgres is not started.
 */
async function main() {
  const port = Number(process.env.PORT || 4000);
  const pglite = new PGlite();

  const adapter: DbClient = {
    async query(text: string, params?: unknown[]) {
      const result = await pglite.query(text, params);
      return {
        rows: result.rows as never[],
        rowCount: result.affectedRows ?? result.rows.length,
      };
    },
    async exec(sql: string) {
      await pglite.exec(sql);
    },
    async end() {
      await pglite.close();
    },
  };

  setDbClient(adapter);
  await runMigrations(adapter);
  const seeded = await seedDatabase(adapter);
  console.log('[preview] Embedded PostgreSQL ready & seeded:', seeded);

  const app = createApp();
  app.listen(port, '127.0.0.1', () => {
    console.log(`[preview] Sweety API listening on http://127.0.0.1:${port}`);
  });
}

main().catch((err) => {
  console.error('[preview] Failed:', err);
  process.exit(1);
});
