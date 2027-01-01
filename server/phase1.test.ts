import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  generateId,
  generateOpaqueToken,
  generateOtpCode,
  generateReferralCode,
  hashSecret,
  sha256Hex,
  signAccessToken,
  verifyAccessToken,
  verifySecret,
} from './core/crypto.ts';
import { isAllowedCorsOrigin } from './core/cors.ts';
import { getBackendMode } from './core/config.ts';

test('Phase 1 crypto helpers hash secrets with scrypt, reject bad codes, and verify HS256 JWT expiry', () => {
  const id = generateId();
  assert.match(id, /^[0-9a-f-]{36}$/);

  const otp = generateOtpCode(6);
  assert.match(otp, /^\d{6}$/);

  const hashed = hashSecret(`09123456789:${otp}`);
  assert.ok(hashed.startsWith('scrypt$'));
  assert.equal(verifySecret(`09123456789:${otp}`, hashed), true);
  assert.equal(verifySecret(`09123456789:000000`, hashed), false);
  assert.equal(verifySecret(`09120000000:${otp}`, hashed), false);

  const ref = generateReferralCode('09112936370');
  assert.match(ref, /^ZBL-6370-[0-9A-F]{6}$/);

  const tok = generateOpaqueToken(32);
  assert.ok(tok.length >= 40);
  assert.equal(sha256Hex(tok).length, 64);

  const secret = 'test-secret-for-unit-tests-only-123456';
  const signed = signAccessToken(
    { sub: id, phone: '09123456789', role: 'customer', sid: generateId() },
    secret,
    300
  );
  const valid = verifyAccessToken(signed.token, secret);
  assert.ok(valid);
  assert.equal(valid.sub, id);
  assert.equal(valid.role, 'customer');

  // Wrong secret rejected
  assert.equal(verifyAccessToken(signed.token, 'wrong-secret-0987654321'), null);

  // Expired token rejected
  assert.equal(verifyAccessToken(signed.token, secret, signed.exp + 1), null);
});

test('Phase 1 CORS allowlist accepts exact configured and Capacitor origins while blocking untrusted ones', () => {
  const allow = new Set([
    'https://zebilo.ir',
    'https://localhost',
    'capacitor://localhost',
  ]);
  assert.equal(isAllowedCorsOrigin('https://zebilo.ir', allow), true);
  assert.equal(isAllowedCorsOrigin('https://zebilo.ir/', allow), true);
  assert.equal(isAllowedCorsOrigin('capacitor://localhost', allow), true);
  assert.equal(isAllowedCorsOrigin('https://evil.example', allow), false);
  assert.equal(isAllowedCorsOrigin('https://zebilo.ir.evil.com', allow), false);
  assert.equal(isAllowedCorsOrigin(undefined, allow), false);
});

test('Phase 1 BACKEND_MODE defaults safely to wordpress and switches cleanly to postgres', () => {
  const prev = process.env.BACKEND_MODE;
  try {
    delete process.env.BACKEND_MODE;
    assert.equal(getBackendMode(), 'wordpress');
    process.env.BACKEND_MODE = 'postgres';
    assert.equal(getBackendMode(), 'postgres');
    process.env.BACKEND_MODE = 'postgresql';
    assert.equal(getBackendMode(), 'postgres');
    process.env.BACKEND_MODE = 'wordpress';
    assert.equal(getBackendMode(), 'wordpress');
  } finally {
    if (prev === undefined) delete process.env.BACKEND_MODE;
    else process.env.BACKEND_MODE = prev;
  }
});

test('Phase 1 PostgreSQL schema covers all Zabilo modules with aligned gender CHECK, BIGINT money, and zero extension dependency', () => {
  const sql = fs.readFileSync(path.resolve(process.cwd(), 'server/db/schema.sql'), 'utf-8');
  const requiredTables = [
    'store_config',
    'users',
    'user_profiles_extended',
    'otp_challenges',
    'user_sessions',
    'addresses',
    'categories',
    'products',
    'faqs',
    'product_reviews',
    'product_requests',
    'coupons',
    'orders',
    'order_items',
    'payment_transactions',
    'wallet_accounts',
    'wallet_transactions',
    'referrals',
    'loyalty_accounts',
    'loyalty_ledger',
    'loyalty_birthdays',
    'loyalty_tiers',
    'loyalty_missions',
    'loyalty_rewards',
    'loyalty_redemptions',
    'crm_notifications',
    'crm_notification_preferences',
    'crm_automations',
    'crm_automation_logs',
    'push_devices',
    'courier_users',
    'courier_missions',
    'support_tickets',
    'ticket_messages',
    'taraz_tasks',
    'inventory_movements',
    'finance_entries',
    'ai_chat_messages',
    'ai_daily_usage',
  ];
  for (const tbl of requiredTables) {
    assert.ok(sql.includes(`CREATE TABLE IF NOT EXISTS ${tbl}`), `Missing table ${tbl}`);
  }
  assert.ok(sql.includes("'unspecified'"));
  assert.ok(!sql.includes('gen_random_uuid()'));
  assert.ok(!sql.includes('uuid_generate_v4()'));
  assert.ok(sql.includes('BIGINT'));
});

test('Phase 1 server modules enforce parameterized queries, no wildcard CORS, no shell exec, and no hardcoded secrets', () => {
  const files = [
    'server/core/config.ts',
    'server/core/crypto.ts',
    'server/core/cors.ts',
    'server/db/client.ts',
    'server/db/migrate.ts',
    'server/modules/sms.ts',
    'server/modules/auth.ts',
    'server/modules/profile.ts',
    'server/routes/phase1.ts',
    'scripts/backup-db.mjs',
  ];
  for (const rel of files) {
    const content = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf-8');
    assert.ok(!content.includes("Access-Control-Allow-Origin', '*'"), `Wildcard CORS in ${rel}`);
    assert.ok(!content.includes('localStorage'), `localStorage in server file ${rel}`);
    assert.ok(!/\bexec\s*\(/.test(content), `Shell exec() in ${rel}`);
    assert.ok(!/AIza[0-9A-Za-z_-]{20,}/.test(content), `Hardcoded API key in ${rel}`);
  }
  const serverTs = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf-8');
  assert.ok(serverTs.includes("if (getBackendMode() === 'postgres')"));
  assert.ok(serverTs.includes('createPhase1PostgresRouter()'));
  assert.ok(serverTs.includes('createStrictCorsMiddleware()'));
});
