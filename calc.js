'use strict';

// Malaysia SST (Service Tax 8% / 6% & Sales Tax 10% / 5%) Invoice Calculation Engine.
// Legal basis: Service Tax Act 2018, Service Tax (Rate of Tax) (Amendment) Order 2024,
// Sales Tax Act 2018 — Royal Malaysian Customs Department (RMCD / JKDM).
// All monetary arithmetic uses integer sen (1 MYR = 100 sen) for zero rounding drift.

const LAW_META = Object.freeze({
  region: 'MY',
  taxYear: '2025-2026',
  effectiveFrom: '2024-03-01',
  reviewDue: '2027-01-01',
  authority: 'Royal Malaysian Customs Department (Jabatan Kastam Diraja Malaysia, RMCD)',
  officialUrl: 'https://mysst.customs.gov.my/'
});

const MAX_SEN = 100_000_000_000; // RM 1,000,000,000.00
const SERVICE_CHARGE_BPS = 1000; // 10.00% optional F&B service charge

const SST_RATES = Object.freeze({
  svc8: Object.freeze({ id: 'svc8', category: 'service', pct: 8, bps: 800 }),
  svc6: Object.freeze({ id: 'svc6', category: 'service', pct: 6, bps: 600 }),
  sls10: Object.freeze({ id: 'sls10', category: 'sales', pct: 10, bps: 1000 }),
  sls5: Object.freeze({ id: 'sls5', category: 'sales', pct: 5, bps: 500 }),
  exempt0: Object.freeze({ id: 'exempt0', category: 'exempt', pct: 0, bps: 0 })
});

const RATE_IDS = Object.freeze(['svc8', 'svc6', 'sls10', 'sls5']);

function getRateSpec(rateId, exempt = false) {
  if (exempt) return SST_RATES.exempt0;
  return Object.hasOwn(SST_RATES, rateId) ? SST_RATES[rateId] : SST_RATES.svc8;
}

function clampSen(val, fallback = 0) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(MAX_SEN, Math.max(0, Math.round(n)));
}

function myrToSen(myrInput, fallbackSen = 0) {
  if (myrInput === '' || myrInput === null || myrInput === undefined) return fallbackSen;
  const cleaned = String(myrInput).replaceAll(',', '').trim();
  if (!cleaned) return fallbackSen;
  const n = Number(cleaned);
  if (!Number.isFinite(n)) return fallbackSen;
  return clampSen(Math.round(n * 100), fallbackSen);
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
  return (sen / 100).toFixed(2);
}

function calculateBreakdownSen(amountSenInput, rateId = 'svc8', direction = 'excl', options = {}) {
  const amountSen = clampSen(amountSenInput, 0);
  const dir = direction === 'incl' ? 'incl' : 'excl';
  const exempt = Boolean(options.exempt);
  const spec = getRateSpec(rateId, exempt);
  const applyServiceCharge = Boolean(options.serviceCharge) && spec.category === 'service' && !exempt;
  const rateBps = spec.bps;
  const scBps = applyServiceCharge ? SERVICE_CHARGE_BPS : 0;

  let baseSen = 0;
  let serviceChargeSen = 0;
  let taxableSen = 0;
  let sstSen = 0;
  let totalSen = 0;

  if (dir === 'excl') {
    baseSen = amountSen;
    serviceChargeSen = scBps > 0 ? Math.round((baseSen * scBps) / 10000) : 0;
    taxableSen = baseSen + serviceChargeSen;
    sstSen = Math.round((taxableSen * rateBps) / 10000);
    totalSen = taxableSen + sstSen;
  } else {
    totalSen = amountSen;
    if (scBps > 0) {
      // Total = Base * (1 + sc) * (1 + sst) -> solve taxable first for exact conservation.
      taxableSen = Math.round((totalSen * 10000) / (10000 + rateBps));
      sstSen = totalSen - taxableSen;
      baseSen = Math.round((taxableSen * 10000) / (10000 + scBps));
      serviceChargeSen = taxableSen - baseSen;
    } else {
      baseSen = Math.round((totalSen * 10000) / (10000 + rateBps));
      serviceChargeSen = 0;
      taxableSen = baseSen;
      sstSen = totalSen - taxableSen;
    }
  }

  return {
    rateId: spec.id,
    category: spec.category,
    ratePct: spec.pct,
    direction: dir,
    applyServiceCharge,
    exempt,
    baseSen,
    serviceChargeSen,
    taxableSen,
    sstSen,
    totalSen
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

  let baseSen = 0;
  let serviceChargeSen = 0;
  let taxableSen = 0;
  let sstSen = 0;
  let totalSen = 0;
  const byRate = {};

  const lines = rawLines.map(line => {
    const enteredSen = clampSen(Math.round(line.qty * line.unitSen), 0);
    const lineRateId = mode === 'quick' ? rateId : line.rateId;
    const bd = calculateBreakdownSen(enteredSen, lineRateId, direction, { exempt, serviceCharge });
    baseSen += bd.baseSen;
    serviceChargeSen += bd.serviceChargeSen;
    taxableSen += bd.taxableSen;
    sstSen += bd.sstSen;
    totalSen += bd.totalSen;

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

    return {
      ...line,
      enteredSen,
      ...bd
    };
  });

  const activeRates = Object.values(byRate);
  const primaryRate = activeRates.length === 1 ? activeRates[0] : getRateSpec(rateId, exempt);

  return {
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
    baseSen,
    serviceChargeSen,
    taxableSen,
    sstSen,
    totalSen
  };
}

function addDaysUtc(isoDateStr, daysInput = 0) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoDateStr || '').trim());
  const days = Math.round(Number(daysInput) || 0);
  let y, m, d;
  if (match) {
    y = Number(match[1]);
    m = Number(match[2]) - 1;
    d = Number(match[3]);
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

function validateSstNo(raw) {
  const cleaned = String(raw || '').trim().toUpperCase();
  if (!cleaned) return { state: 'empty', normalized: '' };
  // RMCD MySST registration pattern: e.g. W10-2408-32000123 or B16-1808-32100001
  const valid = /^[A-Z]\d{2}-\d{4}-\d{8}$/.test(cleaned);
  return { state: valid ? 'valid' : 'hint', normalized: cleaned };
}

function escapeCsvCell(value) {
  const s = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replaceAll('"', '""')}"`;
}

function buildInvoiceCsv(invoice, meta = {}) {
  const rows = [
    ['Invoice No', meta.invoiceNo || '', 'Issue Date', meta.issueDate || '', 'Due Date', meta.dueDate || ''],
    ['Supplier', meta.supplierName || '', 'SST Reg No', meta.supplierSstNo || '', 'Customer', meta.customerName || ''],
    [],
    ['Item', 'Qty', 'Unit Price (MYR)', 'Tax Rate', 'Pre-Tax (MYR)', 'Service Charge 10% (MYR)', 'SST (MYR)', 'Line Total (MYR)']
  ];
  for (const line of invoice.lines) {
    rows.push([
      line.desc || 'Taxable supply',
      String(line.qty),
      formatInputMyr(line.unitSen),
      `${line.ratePct}%`,
      formatInputMyr(line.baseSen),
      formatInputMyr(line.serviceChargeSen),
      formatInputMyr(line.sstSen),
      formatInputMyr(line.totalSen)
    ]);
  }
  rows.push([]);
  rows.push(['TOTAL', '', '', '', formatInputMyr(invoice.baseSen), formatInputMyr(invoice.serviceChargeSen), formatInputMyr(invoice.sstSen), formatInputMyr(invoice.totalSen)]);
  return '\uFEFF' + rows.map(r => r.map(escapeCsvCell).join(',')).join('\r\n');
}

if (typeof module !== 'undefined') {
  module.exports = {
    LAW_META,
    MAX_SEN,
    SERVICE_CHARGE_BPS,
    SST_RATES,
    RATE_IDS,
    getRateSpec,
    clampSen,
    myrToSen,
    formatMyr,
    formatInputMyr,
    calculateBreakdownSen,
    calculateInvoice,
    addDaysUtc,
    isLawReviewDue,
    validateSstNo,
    escapeCsvCell,
    buildInvoiceCsv
  };
}
