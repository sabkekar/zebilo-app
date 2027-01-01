import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sha256Hex } from '../core/crypto.ts';
import { closePool, withTransaction } from './client.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export async function runMigrations(): Promise<{
  applied: boolean;
  migrationName: string;
  checksum: string;
}> {
  const migrationName = '001_initial_schema.sql';
  const schemaPath = path.join(__dirname, 'schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf-8');
  const checksum = sha256Hex(sql);

  const applied = await withTransaction(async (client) => {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        name        TEXT PRIMARY KEY,
        checksum    TEXT NOT NULL,
        applied_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    const existing = await client.query<{ checksum: string }>(
      'SELECT checksum FROM schema_migrations WHERE name = $1',
      [migrationName]
    );

    if (existing.rowCount && existing.rowCount > 0) {
      if (existing.rows[0].checksum === checksum) {
        return false;
      }
      // Schema evolved idempotently (CREATE TABLE/INDEX IF NOT EXISTS)
      await client.query(sql);
      await client.query(
        'UPDATE schema_migrations SET checksum = $2, applied_at = NOW() WHERE name = $1',
        [migrationName, checksum]
      );
      return true;
    }

    await client.query(sql);

    // Seed baseline store_config defaults safely without overwriting existing values
    await client.query(
      `INSERT INTO store_config (key, value)
       VALUES ('loyalty_rules', $1::jsonb)
       ON CONFLICT (key) DO NOTHING`,
      [
        JSON.stringify({
          profile_completion_enabled: true,
          profile_completion_points: 50,
          points_per_10000_toman: 1,
        }),
      ]
    );

    await client.query(
      'INSERT INTO schema_migrations (name, checksum) VALUES ($1, $2)',
      [migrationName, checksum]
    );
    return true;
  });

  return { applied, migrationName, checksum };
}

// Allow direct CLI execution: `npm run db:migrate`
const isDirectCli =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectCli) {
  runMigrations()
    .then((result) => {
      console.log(
        result.applied
          ? `[db:migrate] Applied ${result.migrationName} (checksum ${result.checksum.slice(0, 12)})`
          : `[db:migrate] ${result.migrationName} already up to date.`
      );
    })
    .catch((err) => {
      console.error('[db:migrate] Migration failed:', err instanceof Error ? err.message : err);
      process.exitCode = 1;
    })
    .finally(() => closePool());
}
