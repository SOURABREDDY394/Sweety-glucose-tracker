import { runMigrations, closeDb } from '../config/db.js';

async function main() {
  console.log('[migrate] Applying Sweety PostgreSQL schema...');
  await runMigrations();
  console.log('[migrate] Schema applied successfully.');
  await closeDb();
}

main().catch((err) => {
  console.error('[migrate] Failed:', err);
  process.exit(1);
});
