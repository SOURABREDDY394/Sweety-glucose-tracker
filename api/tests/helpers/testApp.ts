import { PGlite } from '@electric-sql/pglite';
import { setDbClient, runMigrations, type DbClient } from '../../src/config/db.js';
import { createApp } from '../../src/app.js';

export async function setupTestApp() {
  process.env.NODE_ENV = 'test';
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
  const app = createApp();

  return { app, db: adapter, close: () => pglite.close() };
}
