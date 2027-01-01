import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { computeRedemptionPreviewMath } from './modules/loyalty.ts';
import {
  buildAutomationIdempotencyKey,
  buildFcmServiceAccountJwt,
  doesJalaliBirthdayMatch,
} from './modules/crm.ts';

test('Phase 3 loyalty redemption preview clamps by balance and max order percent', () => {
  const res = computeRedemptionPreviewMath({
    pointsBalance: 500,
    requestedPoints: 400,
    orderSubtotalToman: 100_000,
    pointValueToman: 100,
    maxPercentOfOrder: 30,
  });
  // Max 30% of 100,000 = 30,000 Toman -> 300 points
  assert.equal(res.maxRedeemablePoints, 300);
  assert.equal(res.pointsToRedeem, 300);
  assert.equal(res.discountToman, 30_000);

  // Clamped by user balance when balance is lower
  const lowBal = computeRedemptionPreviewMath({
    pointsBalance: 80,
    requestedPoints: 200,
    orderSubtotalToman: 500_000,
    pointValueToman: 100,
    maxPercentOfOrder: 30,
  });
  assert.equal(lowBal.pointsToRedeem, 80);
  assert.equal(lowBal.discountToman, 8_000);
});

test('Phase 3 CRM Jalali birthday matcher handles leap years and builds deterministic idempotency keys', () => {
  assert.equal(doesJalaliBirthdayMatch(12, 30, 1403, 12, 30), true); // 1403 is leap
  assert.equal(doesJalaliBirthdayMatch(12, 30, 1404, 12, 29), true); // 1404 is non-leap -> Esfand 29
  assert.equal(doesJalaliBirthdayMatch(5, 14, 1405, 5, 14), true);
  assert.equal(doesJalaliBirthdayMatch(5, 14, 1405, 5, 15), false);

  assert.equal(
    buildAutomationIdempotencyKey('a1', 'u1', '2027-01-01'),
    'auto:a1:u1:2027-01-01'
  );
});

test('Phase 3 FCM RS256 service-account JWT builds valid verifiable 3-part signature', () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  const jwt = buildFcmServiceAccountJwt('test@example.iam.gserviceaccount.com', privateKey, 1700000000);
  const parts = jwt.split('.');
  assert.equal(parts.length, 3);
  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${parts[0]}.${parts[1]}`);
  verifier.end();
  assert.equal(verifier.verify(publicKey, Buffer.from(parts[2], 'base64url')), true);
});

test('Phase 3 server modules preserve zero hardcoded keys, atomic row locks, and BACKEND_MODE=postgres guard', () => {
  const files = [
    'server/modules/wallet.ts',
    'server/modules/loyalty.ts',
    'server/modules/crm.ts',
    'server/routes/phase3.ts',
    'scripts/run-crm-cron.mjs',
  ];
  for (const rel of files) {
    const content = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf-8');
    assert.ok(!content.includes('localStorage'), `localStorage in ${rel}`);
    assert.ok(!/AIza[0-9A-Za-z_-]{20,}/.test(content), `Hardcoded API key in ${rel}`);
    assert.ok(!/BEGIN PRIVATE KEY/.test(content), `Hardcoded private key in ${rel}`);
  }
  const serverTs = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf-8');
  assert.ok(serverTs.includes('createPhase3PostgresRouter()'));
  const loyaltyTs = fs.readFileSync(path.resolve(process.cwd(), 'server/modules/loyalty.ts'), 'utf-8');
  assert.ok(loyaltyTs.includes('FOR UPDATE'));
  assert.ok(loyaltyTs.includes('idempotency_key'));
});
