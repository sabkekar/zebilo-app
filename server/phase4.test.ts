import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { canTransitionMissionStatus } from './modules/safir.ts';
import { sanitizeOkalaSyncItem, verifyConstantTimeApiKey } from './modules/okalaSync.ts';
import { isAllowedTarazOrderStatus } from './modules/taraz.ts';

test('Phase 4 Safir mission state machine enforces valid one-way transitions', () => {
  assert.equal(canTransitionMissionStatus('assigned', 'departed'), true);
  assert.equal(canTransitionMissionStatus('assigned', 'cancelled'), true);
  assert.equal(canTransitionMissionStatus('assigned', 'delivered'), false);
  assert.equal(canTransitionMissionStatus('departed', 'delivered'), true);
  assert.equal(canTransitionMissionStatus('delivered', 'departed'), false);
  assert.equal(canTransitionMissionStatus('cancelled', 'assigned'), false);
});

test('Phase 4 Okala sync validates constant-time API key and sanitizes price/stock batches', () => {
  assert.equal(verifyConstantTimeApiKey('secret-key-1234', 'secret-key-1234'), true);
  assert.equal(verifyConstantTimeApiKey('secret-key-1235', 'secret-key-1234'), false);
  assert.equal(verifyConstantTimeApiKey('', 'secret-key-1234'), false);
  assert.equal(verifyConstantTimeApiKey('secret-key-1234', ''), false);

  assert.equal(sanitizeOkalaSyncItem({ sku: '', priceToman: 1000 }), null);
  assert.equal(sanitizeOkalaSyncItem({ sku: 'ABC', priceToman: -50 }), null);

  const ok = sanitizeOkalaSyncItem({
    sku: '  ZBL-101  ',
    priceToman: 50_000,
    salePriceToman: 60_000, // invalid (> regular) -> cleared to null
    stockQty: 0,
  });
  assert.deepEqual(ok, {
    sku: 'ZBL-101',
    priceToman: 50_000,
    salePriceToman: null,
    stockQty: 0,
    stockStatus: 'outofstock',
  });
});

test('Phase 4 Taraz order status allowlist blocks invalid statuses', () => {
  assert.equal(isAllowedTarazOrderStatus('processing'), true);
  assert.equal(isAllowedTarazOrderStatus('completed'), true);
  assert.equal(isAllowedTarazOrderStatus('hacked'), false);
});

test('Phase 4 modules enforce auth guards, zero hardcoded keys, and BACKEND_MODE=postgres wiring', () => {
  const files = [
    'server/modules/safir.ts',
    'server/modules/okalaSync.ts',
    'server/modules/taraz.ts',
    'server/routes/phase4.ts',
    'scripts/migrate-from-wp.mjs',
  ];
  for (const rel of files) {
    const content = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf-8');
    assert.ok(!content.includes('localStorage'), `localStorage in ${rel}`);
    assert.ok(!/AIza[0-9A-Za-z_-]{20,}/.test(content), `Hardcoded API key in ${rel}`);
    assert.ok(!/ck_[0-9a-f]{20,}/.test(content), `Hardcoded WC key in ${rel}`);
  }
  const serverTs = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf-8');
  assert.ok(serverTs.includes('createPhase4PostgresRouter()'));
  const safirTs = fs.readFileSync(path.resolve(process.cwd(), 'server/modules/safir.ts'), 'utf-8');
  assert.ok(safirTs.includes('verifySecret(`${row.order_number}:${cleanCode}`'));
});
