import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const CK = require('../calc-kit.js');
const DESCRIPTOR = require('../calc-descriptor.js');
const calc = require('../calc.js');

const indexHtml = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const styleCss = readFileSync(new URL('../style.css', import.meta.url), 'utf8');
const oracles = JSON.parse(readFileSync(new URL('./oracles/index.json', import.meta.url), 'utf8'));

test('MY-SST-INVOICE-P1-001: illegal, negative, unicode-minus, excess decimal & empty amounts retract cleanly', () => {
  const badInputs = ['', '   ', '-108.27', '−108.27', 'abc', '100.123', '1,23', '1..5', '1e4', '1000000000.01', '9007199254740992'];
  for (const raw of badInputs) {
    const res = calc.evaluateStrictInvoice({ mode: 'quick', direction: 'incl', rateId: 'svc8', quickRaw: raw });
    assert.equal(res.actionsAllowed, false, `Expected reject for ${JSON.stringify(raw)}`);
    assert.equal(res.canIssueInvoice, false, `Expected no invoice for ${JSON.stringify(raw)}`);
    assert.equal(res.snapshot, null);
    assert.equal(res.invoice, null);
  }

  // Zero amount: valid mathematical calculation (RM 0.00), but CANNOT issue/print a zero-value tax invoice
  const zeroRes = calc.evaluateStrictInvoice({ mode: 'quick', direction: 'excl', rateId: 'svc8', quickRaw: '0.00' });
  assert.equal(zeroRes.actionsAllowed, true);
  assert.equal(zeroRes.invoice.totalSen, 0);
  assert.equal(zeroRes.canIssueInvoice, false);

  // Positive round-trip 100.25 <-> 108.27 @ 8%
  const ex = calc.evaluateStrictInvoice({ mode: 'quick', direction: 'excl', rateId: 'svc8', quickRaw: '100.25' });
  assert.equal(ex.actionsAllowed, true);
  assert.equal(ex.canIssueInvoice, true);
  assert.equal(ex.invoice.baseSen, 10025);
  assert.equal(ex.invoice.sstSen, 802);
  assert.equal(ex.invoice.totalSen, 10827);

  const incl = calc.evaluateStrictInvoice({ mode: 'quick', direction: 'incl', rateId: 'svc8', quickRaw: '108.27' });
  assert.equal(incl.actionsAllowed, true);
  assert.equal(incl.canIssueInvoice, true);
  assert.equal(incl.invoice.baseSen, 10025);
  assert.equal(incl.invoice.sstSen, 802);
  assert.equal(incl.invoice.totalSen, 10827);

  // Print safety: hidden attribute enforced in both screen and print media + printBlockedNote present
  assert.match(styleCss, /@media\s+print\s*\{[\s\S]*?\[hidden\]\s*\{\s*display:\s*none\s*!important;/);
  assert.match(indexHtml, /id="printBlockedNote"/);
  assert.match(indexHtml, /id="invalidDraftCard"/);
  assert.match(indexHtml, /id="quickAmount"[^>]*type="text"[^>]*inputmode="decimal"/);
});

test('Line-item strict validation rejects bad qty, negative unit price, and subtotal overflow', () => {
  const badQty = calc.evaluateStrictInvoice({
    mode: 'items',
    direction: 'excl',
    items: [{ id: 1, desc: 'Audit', qtyRaw: '0', unitRaw: '100.00', rateId: 'svc8' }]
  });
  assert.equal(badQty.actionsAllowed, false);
  assert.equal(badQty.errorField, 'qty');

  const negUnit = calc.evaluateStrictInvoice({
    mode: 'items',
    direction: 'excl',
    items: [{ id: 1, desc: 'Audit', qtyRaw: '2', unitRaw: '-50.00', rateId: 'svc8' }]
  });
  assert.equal(negUnit.actionsAllowed, false);
  assert.equal(negUnit.errorField, 'unit');

  const overflow = calc.evaluateStrictInvoice({
    mode: 'items',
    direction: 'excl',
    items: [{ id: 1, desc: 'Huge', qtyRaw: '1000', unitRaw: '2000000.00', rateId: 'svc8' }]
  });
  assert.equal(overflow.actionsAllowed, false);
  assert.equal(overflow.reason, 'line-total-overflow');

  // Fractional qty exact HALF_UP BigInt multiplication
  const frac = calc.evaluateStrictInvoice({
    mode: 'items',
    direction: 'excl',
    items: [{ id: 1, desc: 'Hours', qtyRaw: '1.5', unitRaw: '100.01', rateId: 'svc8' }]
  });
  assert.equal(frac.actionsAllowed, true);
  // 1.5 * 10001 sen = 15001.5 -> HALF_UP = 15002 sen
  assert.equal(frac.invoice.baseSen, 15002);
  assert.equal(frac.invoice.baseSen + frac.invoice.serviceChargeSen + frac.invoice.sstSen, frac.invoice.totalSen);
});

test('Independent oracle cases all pass against compiled descriptor engine', () => {
  const engine = CK.createCalculatorEngine(DESCRIPTOR);
  for (const c of oracles.cases) {
    const res = engine.evaluate(c.input, { evaluationDate: c.evaluationDate });
    assert.equal(res.actionsAllowed, true, c.id);
    for (const [k, v] of Object.entries(c.expected)) {
      const got = typeof res.snapshot.outputs[k] === 'bigint'
        ? res.snapshot.outputs[k].toString()
        : res.snapshot.outputs[k];
      assert.equal(got, v, `${c.id}.${k}`);
    }
  }
});

test('R245 storage v1->v2 migration, rollback drill, corrupt-v2 preservation & CSV hardening', () => {
  const map = new Map();
  const makeAdapter = () => ({
    get: k => (map.has(k) ? map.get(k) : null),
    set: (k, v) => { map.set(k, String(v)); return true; },
    remove: k => { map.delete(k); return true; }
  });

  const v1Seed = {
    tab: 'calc', mode: 'quick', direction: 'excl', rateId: 'svc6', quickSen: 50000,
    serviceCharge: true, exempt: false,
    items: [{ id: 1, desc: 'Catering', qty: 2, unitSen: 25000, rateId: 'svc6' }],
    supplierName: 'Kopi Bhd', supplierSstNo: 'W10-2408-32000123', supplierAddr: 'KL',
    customerName: 'Tamu Sdn Bhd', customerAddr: 'PJ', invoiceNo: 'INV-101',
    issueDate: '2026-12-01', dueDays: 14, invoiceNotes: 'CIMB'
  };
  map.set('my-sst-invoice.state', JSON.stringify(v1Seed));

  const validateV2 = s => s && s.schemaVersion === 2 && Number.isSafeInteger(s.quickSen) && s.quickSen >= 0;
  const transformV1ToV2 = v1 => ({ ...v1, schemaVersion: 2 });
  const projectV2ToV1 = v2 => ({ lossless: true, v1State: { ...v2, schemaVersion: 1 } });

  const tabA = CK.createRevisionSafeStorage({
    appId: 'my-sst-invoice',
    legacyKey: 'my-sst-invoice.state',
    v2Key: 'my-sst-invoice.state.v2',
    defaultState: { schemaVersion: 2, quickSen: 100000 },
    validateV2,
    transformV1ToV2,
    projectV2ToV1,
    adapter: makeAdapter()
  });

  const loaded = tabA.load();
  assert.equal(loaded.status, 'migrated-v1-to-v2');
  assert.equal(loaded.state.quickSen, 50000);
  assert.equal(loaded.state.serviceCharge, true);

  // Edit in v2 and verify lossless v1 mirror updated
  const saveRes = tabA.save({ ...loaded.state, quickSen: 75000, invoiceNo: 'INV-102' });
  assert.equal(saveRes.saved, true);
  assert.equal(saveRes.mirrorSaved, true);
  assert.equal(JSON.parse(map.get('my-sst-invoice.state')).quickSen, 75000);

  // Rollback simulation: remove v2, mutate v1 directly, then re-upgrade
  map.delete('my-sst-invoice.state.v2');
  const v1Rollback = JSON.parse(map.get('my-sst-invoice.state'));
  v1Rollback.quickSen = 88000;
  map.set('my-sst-invoice.state', JSON.stringify(v1Rollback));
  const reupgraded = tabA.load();
  assert.equal(reupgraded.status, 'migrated-v1-to-v2');
  assert.equal(reupgraded.state.quickSen, 88000);
  assert.equal(reupgraded.state.invoiceNo, 'INV-102');

  // External tab conflict detection
  const tabB = CK.createRevisionSafeStorage({
    appId: 'my-sst-invoice',
    legacyKey: 'my-sst-invoice.state',
    v2Key: 'my-sst-invoice.state.v2',
    defaultState: { schemaVersion: 2, quickSen: 100000 },
    validateV2,
    transformV1ToV2,
    projectV2ToV1,
    adapter: makeAdapter()
  });
  tabB.load();
  assert.equal(tabB.save({ ...reupgraded.state, quickSen: 99000 }).saved, true);
  const staleSave = tabA.save({ ...reupgraded.state, quickSen: 12000 });
  assert.equal(staleSave.saved, false);
  assert.equal(staleSave.conflict, true);
  assert.equal(staleSave.reason, 'external-tab-conflict');

  // Corrupt v2 preservation (never overwritten by v1!)
  map.set('my-sst-invoice.state.v2', '{corrupt');
  const corruptLoad = tabB.load();
  assert.equal(corruptLoad.status, 'corrupt-v2-preserved');
  assert.equal(corruptLoad.needsRecovery, true);
  assert.equal(map.get('my-sst-invoice.state.v2'), '{corrupt');

  // Dual-track CSV hardening: leading whitespace & newline formula prefixes escaped, numeric values unquoted
  const inv = calc.calculateInvoice({
    mode: 'items', direction: 'excl',
    items: [{ id: 1, desc: '  =SUM(A1:A2)', qty: 2, unitSen: 10000, rateId: 'svc8' }]
  });
  const csv = calc.buildInvoiceCsv(inv, { invoiceNo: '\n+INV', supplierName: '\t@Corp' });
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('"\'  =SUM(A1:A2)"'));
  assert.ok(csv.includes('"\'\n+INV"'));
  assert.ok(csv.includes('"\'\t@Corp"'));
  assert.ok(csv.includes(',2.000,100.00,"8%",200.00,0.00,16.00,216.00'));
});
