'use strict';

// Single-source-of-truth adapter delegating all Malaysia SST (Service Tax 8%/6% & Sales Tax 10%/5%)
// calculations, rate tables, thresholds, rounding, and review dates to calculator-kit + descriptor.
const CK = typeof CalculatorKit !== 'undefined'
  ? CalculatorKit
  : (typeof require === 'function' ? require('./calc-kit.js') : null);
const DESCRIPTOR = typeof CalculatorDescriptor !== 'undefined'
  ? CalculatorDescriptor
  : (typeof require === 'function' ? require('./calc-descriptor.js') : null);

if (!CK || !DESCRIPTOR) {
  throw new Error('CalculatorKit runtime and CalculatorDescriptor must be loaded before calc.js');
}

const kitEngine = CK.createCalculatorEngine(DESCRIPTOR);
const MY_PARAMS = DESCRIPTOR.params.my2026;

const LAW_META = Object.freeze({
  region: DESCRIPTOR.LAW_META.region,
  taxYear: DESCRIPTOR.LAW_META.taxYear,
  effectiveFrom: DESCRIPTOR.LAW_META.effectiveFrom,
  reviewDue: DESCRIPTOR.LAW_META.reviewDue,
  authority: DESCRIPTOR.LAW_META.authority,
  officialUrl: DESCRIPTOR.LAW_META.officialUrl
});

const MAX_SEN = Number(MY_PARAMS.maxInputSen);
const SERVICE_CHARGE_BPS = Number(MY_PARAMS.serviceChargeBps);

const SST_RATES = Object.freeze(
  Object.fromEntries(
    Object.entries(MY_PARAMS.rates).map(([id, spec]) => [
      id,
      Object.freeze({
        id,
        category: spec.category,
        pct: Number(spec.pct),
        bps: Number(spec.bps)
      })
    ])
  )
);

const RATE_IDS = Object.freeze(['svc8', 'svc6', 'sls10', 'sls5']);

function getRateSpec(rateId, exempt = false) {
  if (exempt) return SST_RATES.exempt0;
  return Object.hasOwn(SST_RATES, rateId) ? SST_RATES[rateId] : SST_RATES.svc8;
}

function parseMyrSenStrict(raw) {
  if (typeof raw === 'number' && !Number.isFinite(raw)) {
    return { ok: false, status: 'invalid', reason: 'non-finite-number', value: null };
  }
  const str = typeof raw === 'number'
    ? String(raw)
    : (typeof raw === 'bigint' ? raw.toString() : (raw === undefined || raw === null ? '' : String(raw)));
  const parsed = CK.parseStrictInputNumber(str, {
    digits: DESCRIPTOR.format.moneyDigits,
    decimal: DESCRIPTOR.format.decimal,
    group: DESCRIPTOR.format.group,
    allowGrouping: true,
    signed: false,
    min: 0n,
    max: BigInt(MAX_SEN)
  });
  if (parsed.status !== 'ok') {
    return { ok: false, status: parsed.status, reason: parsed.reason || parsed.status, value: null };
  }
  return {
    ok: true,
    status: 'ok',
    reason: null,
    value: CK.toSafeIntegerOrThrow(parsed.value)
  };
}

function parseQtyMilliStrict(raw) {
  if (typeof raw === 'number' && !Number.isFinite(raw)) {
    return { ok: false, status: 'invalid', reason: 'non-finite-qty', value: null };
  }
  const str = typeof raw === 'number'
    ? String(raw)
    : (typeof raw === 'bigint' ? raw.toString() : (raw === undefined || raw === null ? '' : String(raw)));
  const parsed = CK.parseStrictInputNumber(str, {
    digits: 3,
    decimal: '.',
    group: ',',
    allowGrouping: true,
    signed: false,
    min: 1n,
    max: 99_999_000n
  });
  if (parsed.status !== 'ok') {
    return { ok: false, status: parsed.status, reason: parsed.reason || parsed.status, value: null };
  }
  return {
    ok: true,
    status: 'ok',
    reason: null,
    value: parsed.value
  };
}

function clampSen(val, fallback = 0) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(MAX_SEN, Math.max(0, Math.round(n)));
}

function myrToSen(myrInput, fallbackSen = 0) {
  if (myrInput === '' || myrInput === null || myrInput === undefined) return fallbackSen;
  const parsed = parseMyrSenStrict(myrInput);
  return parsed.ok ? parsed.value : fallbackSen;
}

function formatMyr(senInput) {
  const sen = Math.round(Number(senInput) || 0);
  const sign = sen < 0 ? '-' : '';
  const abs = Math.abs(sen);
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, '0');
  const grouped = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${sign}RM ${grouped}.${frac}`;
}

function formatInputMyr(senInput) {
  const sen = clampSen(senInput, 0);
  return CK.formatMinorToDecimalString(BigInt(sen), 2, '.');
}

function projectEvalToBreakdown(evalRes, direction) {
  const out = evalRes.snapshot.outputs;
  return {
    rateId: String(out.effectiveRateId),
    category: String(out.rateCategory),
    ratePct: CK.toSafeIntegerOrThrow(out.ratePct),
    direction,
    applyServiceCharge: Boolean(out.applyServiceCharge),
    exempt: String(out.effectiveRateId) === 'exempt0',
    baseSen: CK.toSafeIntegerOrThrow(out.baseSen),
    serviceChargeSen: CK.toSafeIntegerOrThrow(out.serviceChargeSen),
    taxableSen: CK.toSafeIntegerOrThrow(out.taxableSen),
    sstSen: CK.toSafeIntegerOrThrow(out.sstSen),
    totalSen: CK.toSafeIntegerOrThrow(out.totalSen)
  };
}

function evaluateStrictBreakdown(rawAmountStr, rateId = 'svc8', direction = 'excl', options = {}) {
  const dir = direction === 'incl' ? 'incl' : 'excl';
  const exempt = Boolean(options.exempt);
  const safeRateId = Object.hasOwn(SST_RATES, rateId) ? rateId : 'svc8';
  const evalDate = options.evaluationDate ?? DESCRIPTOR.LAW_META.effectiveFrom;
  const parsedAmt = parseMyrSenStrict(rawAmountStr);
  if (!parsedAmt.ok) {
    return {
      status: parsedAmt.status,
      errorField: 'amount',
      reason: parsedAmt.reason,
      actionsAllowed: false,
      snapshot: null,
      result: null
    };
  }
  const evalRes = kitEngine.evaluate({
    amount: CK.formatMinorToDecimalString(BigInt(parsedAmt.value), 2, '.'),
    rateId: safeRateId,
    direction: dir,
    serviceCharge: Boolean(options.serviceCharge),
    exempt
  }, { evaluationDate: evalDate, now: options.now });

  if (!evalRes.actionsAllowed || !evalRes.snapshot) {
    return {
      status: evalRes.status,
      errorField: evalRes.errorField,
      reason: evalRes.reason,
      actionsAllowed: false,
      snapshot: null,
      result: null
    };
  }
  return {
    status: 'ok',
    errorField: null,
    reason: null,
    actionsAllowed: true,
    snapshot: evalRes.snapshot,
    result: projectEvalToBreakdown(evalRes, dir)
  };
}

function calculateBreakdownSen(amountSenInput, rateId = 'svc8', direction = 'excl', options = {}) {
  const amountSen = clampSen(amountSenInput, 0);
  const amountStr = CK.formatMinorToDecimalString(BigInt(amountSen), 2, '.');
  const strict = evaluateStrictBreakdown(amountStr, rateId, direction, options);
  if (!strict.actionsAllowed || !strict.result) {
    throw new Error(`Calculation failed (${strict.status}): ${strict.reason}`);
  }
  return {
    ...strict.result,
    exempt: Boolean(options.exempt)
  };
}

function normalizeItems(items, defaultRateId = 'svc8') {
  if (!Array.isArray(items) || !items.length) {
    return [{ id: 1, desc: '', qty: 1, unitSen: 100000, rateId: defaultRateId }];
  }
  return items.slice(0, 50).map((item, idx) => {
    const qtyRaw = Number(item?.qty);
    const qty = Number.isFinite(qtyRaw) && qtyRaw > 0 ? Math.min(99999, Math.round(qtyRaw * 1000) / 1000) : 1;
    const unitSen = clampSen(item?.unitSen, 0);
    const rateId = Object.hasOwn(SST_RATES, item?.rateId) ? item.rateId : defaultRateId;
    return {
      id: Number(item?.id) || idx + 1,
      desc: String(item?.desc ?? '').slice(0, 140),
      qty,
      unitSen,
      rateId
    };
  });
}

function aggregateValidatedLines(mode, direction, rateId, exempt, serviceCharge, preparedLines, options = {}) {
  let baseSen = 0n;
  let serviceChargeSen = 0n;
  let taxableSen = 0n;
  let sstSen = 0n;
  let totalSen = 0n;
  let lastSnapshot = null;
  const byRate = {};
  const evalDate = options.evaluationDate ?? DESCRIPTOR.LAW_META.effectiveFrom;

  const lines = [];
  for (let i = 0; i < preparedLines.length; i++) {
    const line = preparedLines[i];
    const enteredSenBig = CK.divRoundBigInt(line.qtyMilli * BigInt(line.unitSen), 1000n, 'HALF_UP');
    if (enteredSenBig > BigInt(MAX_SEN)) {
      return {
        status: 'outOfRange',
        errorField: 'unit',
        errorLineIndex: i,
        reason: 'line-total-overflow',
        actionsAllowed: false,
        canIssueInvoice: false,
        snapshot: null,
        invoice: null
      };
    }
    const lineRateId = mode === 'quick' ? rateId : line.rateId;
    const evalRes = kitEngine.evaluate({
      amount: CK.formatMinorToDecimalString(enteredSenBig, 2, '.'),
      rateId: lineRateId,
      direction,
      serviceCharge,
      exempt
    }, { evaluationDate: evalDate, now: options.now });

    if (!evalRes.actionsAllowed || !evalRes.snapshot) {
      return {
        status: evalRes.status,
        errorField: evalRes.errorField,
        errorLineIndex: i,
        reason: evalRes.reason,
        actionsAllowed: false,
        canIssueInvoice: false,
        snapshot: null,
        invoice: null
      };
    }
    lastSnapshot = evalRes.snapshot;
    const bd = projectEvalToBreakdown(evalRes, direction);
    bd.exempt = exempt;

    baseSen += BigInt(bd.baseSen);
    serviceChargeSen += BigInt(bd.serviceChargeSen);
    taxableSen += BigInt(bd.taxableSen);
    sstSen += BigInt(bd.sstSen);
    totalSen += BigInt(bd.totalSen);

    if (!byRate[bd.rateId]) {
      byRate[bd.rateId] = {
        rateId: bd.rateId,
        ratePct: bd.ratePct,
        category: bd.category,
        baseSen: 0,
        serviceChargeSen: 0,
        sstSen: 0,
        totalSen: 0
      };
    }
    byRate[bd.rateId].baseSen += bd.baseSen;
    byRate[bd.rateId].serviceChargeSen += bd.serviceChargeSen;
    byRate[bd.rateId].sstSen += bd.sstSen;
    byRate[bd.rateId].totalSen += bd.totalSen;

    lines.push({
      id: line.id,
      desc: line.desc,
      qty: Number(line.qtyMilli) / 1000,
      unitSen: line.unitSen,
      enteredSen: CK.toSafeIntegerOrThrow(enteredSenBig),
      ...bd
    });
  }

  const activeRates = Object.values(byRate);
  const primaryRate = activeRates.length === 1 ? activeRates[0] : getRateSpec(rateId, exempt);
  const totalSenNum = CK.toSafeIntegerOrThrow(totalSen);
  const invoice = {
    mode,
    direction,
    rateId,
    exempt,
    serviceCharge,
    lines,
    byRate: activeRates,
    isMixedRates: activeRates.length > 1,
    primaryRatePct: primaryRate.ratePct ?? primaryRate.pct,
    primaryCategory: primaryRate.category,
    baseSen: CK.toSafeIntegerOrThrow(baseSen),
    serviceChargeSen: CK.toSafeIntegerOrThrow(serviceChargeSen),
    taxableSen: CK.toSafeIntegerOrThrow(taxableSen),
    sstSen: CK.toSafeIntegerOrThrow(sstSen),
    totalSen: totalSenNum
  };

  return {
    status: 'ok',
    errorField: null,
    errorLineIndex: null,
    reason: null,
    actionsAllowed: true,
    canIssueInvoice: totalSen > 0n,
    snapshot: lastSnapshot,
    invoice
  };
}

function evaluateStrictInvoice(config = {}, options = {}) {
  const mode = config.mode === 'items' ? 'items' : 'quick';
  const direction = config.direction === 'incl' ? 'incl' : 'excl';
  const rateId = Object.hasOwn(SST_RATES, config.rateId) ? config.rateId : 'svc8';
  const exempt = Boolean(config.exempt);
  const serviceCharge = Boolean(config.serviceCharge);

  if (mode === 'quick') {
    const raw = config.quickRaw !== undefined ? config.quickRaw : formatInputMyr(config.quickSen ?? 0);
    const amt = parseMyrSenStrict(raw);
    if (!amt.ok) {
      return {
        status: amt.status,
        errorField: 'quickAmount',
        errorLineIndex: null,
        reason: amt.reason,
        actionsAllowed: false,
        canIssueInvoice: false,
        snapshot: null,
        invoice: null
      };
    }
    return aggregateValidatedLines(
      mode, direction, rateId, exempt, serviceCharge,
      [{ id: 1, desc: String(config.quickDesc ?? '').slice(0, 140), qtyMilli: 1000n, unitSen: amt.value, rateId }],
      options
    );
  }

  const rawItems = Array.isArray(config.items) ? config.items.slice(0, 50) : [];
  if (!rawItems.length) {
    return {
      status: 'missing',
      errorField: 'items',
      errorLineIndex: 0,
      reason: 'empty-items',
      actionsAllowed: false,
      canIssueInvoice: false,
      snapshot: null,
      invoice: null
    };
  }

  const prepared = [];
  for (let i = 0; i < rawItems.length; i++) {
    const item = rawItems[i];
    const qtyRaw = item?.qtyRaw !== undefined ? item.qtyRaw : String(item?.qty ?? '');
    const unitRaw = item?.unitRaw !== undefined ? item.unitRaw : formatInputMyr(item?.unitSen ?? 0);
    const qCheck = parseQtyMilliStrict(qtyRaw);
    if (!qCheck.ok) {
      return {
        status: qCheck.status,
        errorField: 'qty',
        errorLineIndex: i,
        reason: qCheck.reason,
        actionsAllowed: false,
        canIssueInvoice: false,
        snapshot: null,
        invoice: null
      };
    }
    const uCheck = parseMyrSenStrict(unitRaw);
    if (!uCheck.ok) {
      return {
        status: uCheck.status,
        errorField: 'unit',
        errorLineIndex: i,
        reason: uCheck.reason,
        actionsAllowed: false,
        canIssueInvoice: false,
        snapshot: null,
        invoice: null
      };
    }
    prepared.push({
      id: Number(item?.id) || i + 1,
      desc: String(item?.desc ?? '').slice(0, 140),
      qtyMilli: qCheck.value,
      unitSen: uCheck.value,
      rateId: Object.hasOwn(SST_RATES, item?.rateId) ? item.rateId : rateId
    });
  }

  return aggregateValidatedLines(mode, direction, rateId, exempt, serviceCharge, prepared, options);
}

function calculateInvoice(config = {}) {
  const mode = config.mode === 'items' ? 'items' : 'quick';
  const direction = config.direction === 'incl' ? 'incl' : 'excl';
  const rateId = Object.hasOwn(SST_RATES, config.rateId) ? config.rateId : 'svc8';
  const exempt = Boolean(config.exempt);
  const serviceCharge = Boolean(config.serviceCharge);
  const quickSen = clampSen(config.quickSen, 100000);
  const quickDesc = String(config.quickDesc ?? '').slice(0, 140);

  const rawLines = mode === 'quick'
    ? [{ id: 1, desc: quickDesc, qty: 1, unitSen: quickSen, rateId }]
    : normalizeItems(config.items, rateId);

  const prepared = rawLines.map(line => ({
    ...line,
    qtyMilli: BigInt(Math.round(line.qty * 1000))
  }));

  const agg = aggregateValidatedLines(mode, direction, rateId, exempt, serviceCharge, prepared);
  if (!agg.actionsAllowed || !agg.invoice) {
    throw new Error(`Invoice calculation failed (${agg.status}): ${agg.reason}`);
  }
  return agg.invoice;
}

function addDaysUtc(isoDateStr, daysInput = 0) {
  const parsed = isoDateStr ? CK.parseStrictIsoDate(String(isoDateStr).trim()) : { status: 'missing' };
  const days = Math.round(Number(daysInput) || 0);
  let y, m, d;
  if (parsed.status === 'ok') {
    y = parsed.value.year;
    m = parsed.value.month - 1;
    d = parsed.value.day;
  } else {
    const now = new Date();
    y = now.getUTCFullYear();
    m = now.getUTCMonth();
    d = now.getUTCDate();
  }
  const dt = new Date(Date.UTC(y, m, d + days));
  const yy = String(dt.getUTCFullYear()).padStart(4, '0');
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function isLawReviewDue(nowInput = new Date(), meta = LAW_META) {
  const dt = nowInput instanceof Date ? nowInput : new Date(nowInput);
  if (Number.isNaN(dt.getTime())) return false;
  const isoToday = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
  return isoToday >= String(meta.reviewDue || '2027-01-01');
}

function needsLawReview(now = new Date()) {
  return isLawReviewDue(now, LAW_META);
}

function validateSstNo(raw) {
  const cleaned = String(raw || '').trim().toUpperCase();
  if (!cleaned) return { state: 'empty', normalized: '' };
  const valid = /^[A-Z]\d{2}-\d{4}-\d{8}$/.test(cleaned);
  return { state: valid ? 'valid' : 'hint', normalized: cleaned };
}

function escapeCsvCell(value) {
  const s = String(value ?? '');
  const safe = /^[\s\u0000-\u001F]*[=+\-@\t\r\n]/.test(s) ? `'${s}` : s;
  return `"${safe.replaceAll('"', '""')}"`;
}

function formatCsvNumber(minorSen) {
  return CK.formatCsvCell({ kind: 'validated-number', minor: BigInt(minorSen), digits: 2 });
}

function buildInvoiceCsv(invoice, meta = {}) {
  const rows = [
    ['Invoice No', meta.invoiceNo || '', 'Issue Date', meta.issueDate || '', 'Due Date', meta.dueDate || ''],
    ['Supplier', meta.supplierName || '', 'SST Reg No', meta.supplierSstNo || '', 'Customer', meta.customerName || ''],
    [],
    ['Item', 'Qty', 'Unit Price (MYR)', 'Tax Rate', 'Pre-Tax (MYR)', 'Service Charge 10% (MYR)', 'SST (MYR)', 'Line Total (MYR)']
  ];
  const lines = rows.map(r => r.map(escapeCsvCell).join(','));
  for (const line of invoice.lines) {
    lines.push([
      escapeCsvCell(line.desc || 'Taxable supply'),
      CK.formatCsvCell({ kind: 'validated-number', minor: BigInt(Math.round(line.qty * 1000)), digits: 3 }),
      formatCsvNumber(line.unitSen),
      escapeCsvCell(`${line.ratePct}%`),
      formatCsvNumber(line.baseSen),
      formatCsvNumber(line.serviceChargeSen),
      formatCsvNumber(line.sstSen),
      formatCsvNumber(line.totalSen)
    ].join(','));
  }
  lines.push('');
  lines.push([
    escapeCsvCell('TOTAL'),
    '',
    '',
    '',
    formatCsvNumber(invoice.baseSen),
    formatCsvNumber(invoice.serviceChargeSen),
    formatCsvNumber(invoice.sstSen),
    formatCsvNumber(invoice.totalSen)
  ].join(','));
  return '\uFEFF' + lines.join('\r\n');
}

if (typeof module !== 'undefined') {
  module.exports = {
    LAW_META,
    MAX_SEN,
    SERVICE_CHARGE_BPS,
    SST_RATES,
    RATE_IDS,
    getRateSpec,
    parseMyrSenStrict,
    parseQtyMilliStrict,
    clampSen,
    myrToSen,
    formatMyr,
    formatInputMyr,
    evaluateStrictBreakdown,
    evaluateStrictInvoice,
    calculateBreakdownSen,
    calculateInvoice,
    addDaysUtc,
    isLawReviewDue,
    needsLawReview,
    validateSstNo,
    escapeCsvCell,
    buildInvoiceCsv
  };
}
