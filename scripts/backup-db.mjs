#!/usr/bin/env node
/**
 * Daily PostgreSQL backup script for cPanel Cron Job (MihanWebHost).
 * Usage:
 *   npm run db:backup
 * Recommended cPanel Cron (daily at 03:30):
 *   30 3 * * * cd /home/YOUR_USER/zebilo-backend && npm run db:backup >> backup.log 2>&1
 */
import 'dotenv/config';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const backupDir = path.resolve(process.env.BACKUP_DIR || './backups');
const keepDays = Math.max(3, Number.parseInt(process.env.BACKUP_KEEP_DAYS || '14', 10) || 14);

fs.mkdirSync(backupDir, { recursive: true, mode: 0o700 });

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const outFile = path.join(backupDir, `zabilo-pg-${stamp}.sql.gz`);

const env = { ...process.env };
const args = ['--format=plain', '--no-owner', '--no-privileges'];

if (process.env.DATABASE_URL?.trim()) {
  args.push(process.env.DATABASE_URL.trim());
} else {
  const host = (process.env.PGHOST || '127.0.0.1').trim();
  const port = (process.env.PGPORT || '5432').trim();
  const user = (process.env.PGUSER || '').trim();
  const db = (process.env.PGDATABASE || '').trim();
  if (!user || !db) {
    console.error('[db:backup] Missing DATABASE_URL or PGUSER/PGDATABASE env vars.');
    process.exit(1);
  }
  if (process.env.PGPASSWORD) env.PGPASSWORD = process.env.PGPASSWORD;
  args.push('-h', host, '-p', port, '-U', user, db);
}

try {
  // Run pg_dump without a shell and pipe compressed output directly to disk
  const dumpBuffer = execFileSync('pg_dump', args, {
    env,
    maxBuffer: 256 * 1024 * 1024,
  });
  const { gzipSync } = await import('node:zlib');
  fs.writeFileSync(outFile, gzipSync(dumpBuffer), { mode: 0o600 });
  console.log(`[db:backup] Saved ${outFile}`);
} catch (err) {
  console.error('[db:backup] Backup failed:', err instanceof Error ? err.message : err);
  process.exit(1);
}

// Rotate old backups safely inside backupDir
const cutoffMs = Date.now() - keepDays * 24 * 60 * 60 * 1000;
const resolvedBase = path.resolve(backupDir) + path.sep;
for (const name of fs.readdirSync(backupDir)) {
  if (!name.startsWith('zabilo-pg-') || !name.endsWith('.sql.gz')) continue;
  const target = path.resolve(backupDir, name);
  if (!target.startsWith(resolvedBase)) continue;
  const stat = fs.statSync(target);
  if (stat.mtimeMs < cutoffMs) {
    fs.unlinkSync(target);
    console.log(`[db:backup] Pruned old backup ${name}`);
  }
}
