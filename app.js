'use strict';

const el = id => document.getElementById(id);
const langStorageKey = 'my-sst-invoice.language';
const stateStorageKey = 'my-sst-invoice.state';
const language = el('language');
const dialog = document.querySelector('dialog');
const toast = el('toast');
const toastText = el('toastText');
const toastUndo = el('toastUndo');

let toastTimer = 0;
let undoHandler = null;
let isDirty = false;
let nextItemId = 3;

function currentLang() {
  return choice || detectLanguage(navigator.languages, navigator.language);
}

function showToast(message, options = {}) {
  if (!toast || !toastText) return;
  clearTimeout(toastTimer);
  toastText.textContent = String(message ?? '');
  if (typeof options.onUndo === 'function' && toastUndo) {
    undoHandler = options.onUndo;
    toastUndo.hidden = false;
  } else if (toastUndo) {
    undoHandler = null;
    toastUndo.hidden = true;
  }
  if (typeof toast.showPopover === 'function') {
    try { if (toast.matches(':popover-open')) toast.hidePopover(); } catch {}
    try { toast.showPopover(); } catch {}
  }
  toast.classList.add('show');
  toastTimer = setTimeout(hideToast, options.durationMs || 2600);
}

function hideToast() {
  if (!toast) return;
  clearTimeout(toastTimer);
  toast.classList.remove('show');
  undoHandler = null;
  if (toastUndo) toastUndo.hidden = true;
  if (typeof toast.hidePopover === 'function') {
    try { if (toast.matches(':popover-open')) toast.hidePopover(); } catch {}
  }
}

if (toastUndo) {
  toastUndo.onclick = () => {
    const fn = undoHandler;
    hideToast();
    if (fn) fn();
  };
}

let choice = matchLanguage(new URLSearchParams(location.search).get('lang'));
try { choice ||= matchLanguage(localStorage.getItem(langStorageKey)); } catch {}
el('version').textContent = RELEASE;
language.add(new Option('', 'auto'));
for (const [code, text] of Object.entries(messages)) language.add(new Option(text.name, code));

function defaultState() {
  const today = addDaysUtc(null, 0);
  return {
    tab: 'calc',
    mode: 'quick',
    direction: 'excl',
    rateId: 'svc8',
    quickSen: 100000, // RM 1,000.00
    serviceCharge: false,
    exempt: false,
    items: [
      { id: 1, desc: '', qty: 1, unitSen: 100000, rateId: 'svc8' }
    ],
    supplierName: '',
    supplierSstNo: '',
    supplierAddr: '',
    customerName: '',
    customerAddr: '',
    invoiceNo: 'INV-2026-001',
    issueDate: today,
    dueDays: 14,
    invoiceNotes: ''
  };
}

function loadState() {
  const base = defaultState();
  try {
    const raw = localStorage.getItem(stateStorageKey);
    if (!raw) return base;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return base;
    return {
      ...base,
      mode: parsed.mode === 'items' ? 'items' : 'quick',
      direction: parsed.direction === 'incl' ? 'incl' : 'excl',
      rateId: Object.hasOwn(SST_RATES, parsed.rateId) && parsed.rateId !== 'exempt0' ? parsed.rateId : 'svc8',
      quickSen: clampSen(parsed.quickSen, base.quickSen),
      serviceCharge: Boolean(parsed.serviceCharge),
      exempt: Boolean(parsed.exempt),
      items: Array.isArray(parsed.items) && parsed.items.length ? parsed.items.slice(0, 50) : base.items,
      supplierName: String(parsed.supplierName || '').slice(0, 120),
      supplierSstNo: String(parsed.supplierSstNo || '').slice(0, 40),
      supplierAddr: String(parsed.supplierAddr || '').slice(0, 200),
      customerName: String(parsed.customerName || '').slice(0, 120),
      customerAddr: String(parsed.customerAddr || '').slice(0, 200),
      invoiceNo: String(parsed.invoiceNo || base.invoiceNo).slice(0, 60),
      issueDate: /^\d{4}-\d{2}-\d{2}$/.test(parsed.issueDate || '') ? parsed.issueDate : base.issueDate,
      dueDays: [0, 7, 14, 30].includes(Number(parsed.dueDays)) ? Number(parsed.dueDays) : 14,
      invoiceNotes: String(parsed.invoiceNotes || '').slice(0, 200)
    };
  } catch {
    return base;
  }
}

let state = loadState();
nextItemId = Math.max(2, ...state.items.map(it => Number(it.id) || 0)) + 1;

function saveState() {
  try { localStorage.setItem(stateStorageKey, JSON.stringify(state)); } catch {}
}

function cloneState(src) {
  return JSON.parse(JSON.stringify(src));
}

function setTab(tab) {
  const valid = ['calc', 'details', 'preview'].includes(tab) ? tab : 'calc';
  state.tab = valid;
  document.body.dataset.tab = valid;
  const map = {
    calc: ['tabCalc', 'panelCalc'],
    details: ['tabDetails', 'panelDetails'],
    preview: ['tabPreview', 'panelPreview']
  };
  for (const [key, [tabId, panelId]] of Object.entries(map)) {
    const active = key === valid;
    el(tabId).setAttribute('aria-selected', String(active));
    el(panelId).classList.toggle('is-active', active);
  }
  const detailsBox = el('invoiceDetailsBox');
  if (detailsBox && valid === 'details') detailsBox.open = true;
}

function syncInputsFromState() {
  el('quickAmount').value = formatInputMyr(state.quickSen);
  el('optServiceCharge').checked = state.serviceCharge;
  el('optExempt').checked = state.exempt;
  el('supplierName').value = state.supplierName;
  el('supplierSstNo').value = state.supplierSstNo;
  el('supplierAddr').value = state.supplierAddr;
  el('customerName').value = state.customerName;
  el('customerAddr').value = state.customerAddr;
  el('invoiceNo').value = state.invoiceNo;
  el('issueDate').value = state.issueDate;
  el('dueTerms').value = String(state.dueDays);
  el('invoiceNotes').value = state.invoiceNotes;
}

function renderItemRows() {
  const t = messages[currentLang()];
  const list = el('itemsList');
  list.textContent = '';

  state.items.forEach((item, index) => {
    const row = document.createElement('div');
    row.className = 'item-row';

    const descInput = document.createElement('input');
    descInput.type = 'text';
    descInput.size = 1;
    descInput.placeholder = t.itemDescPlaceholder;
    descInput.value = item.desc || '';
    descInput.setAttribute('aria-label', t.itemDescPlaceholder);
    descInput.oninput = () => {
      item.desc = descInput.value.slice(0, 140);
      isDirty = true;
      saveState();
      renderCalculated();
    };

    const sub = document.createElement('div');
    sub.className = 'item-sub';

    const qtyLabel = document.createElement('label');
    qtyLabel.className = 'field';
    const qtySpan = document.createElement('span');
    qtySpan.textContent = t.itemQtyLabel;
    const qtyInput = document.createElement('input');
    qtyInput.type = 'number';
    qtyInput.size = 1;
    qtyInput.min = '0.01';
    qtyInput.max = '99999';
    qtyInput.step = '1';
    qtyInput.inputMode = 'decimal';
    qtyInput.dir = 'ltr';
    qtyInput.value = String(item.qty);
    qtyInput.oninput = () => {
      const q = Number(qtyInput.value);
      item.qty = Number.isFinite(q) && q > 0 ? Math.min(99999, Math.round(q * 1000) / 1000) : 1;
      isDirty = true;
      saveState();
      renderCalculated();
    };
    qtyLabel.append(qtySpan, qtyInput);

    const unitLabel = document.createElement('label');
    unitLabel.className = 'field';
    const unitSpan = document.createElement('span');
    unitSpan.textContent = t.itemUnitLabel;
    const unitInput = document.createElement('input');
    unitInput.type = 'number';
    unitInput.size = 1;
    unitInput.min = '0';
    unitInput.max = '1000000000';
    unitInput.step = '0.01';
    unitInput.inputMode = 'decimal';
    unitInput.dir = 'ltr';
    unitInput.value = formatInputMyr(item.unitSen);
    unitInput.oninput = () => {
      item.unitSen = myrToSen(unitInput.value, 0);
      isDirty = true;
      saveState();
      renderCalculated();
    };
    unitLabel.append(unitSpan, unitInput);

    const rateLabel = document.createElement('label');
    rateLabel.className = 'field';
    const rateSpan = document.createElement('span');
    rateSpan.textContent = t.itemRateLabel;
    const rateSel = document.createElement('select');
    const opts = [
      ['svc8', '8% Svc'],
      ['svc6', '6% Svc'],
      ['sls10', '10% Sls'],
      ['sls5', '5% Sls'],
      ['exempt0', '0% Exm']
    ];
    for (const [val, label] of opts) rateSel.add(new Option(label, val));
    rateSel.value = Object.hasOwn(SST_RATES, item.rateId) ? item.rateId : 'svc8';
    rateSel.onchange = () => {
      item.rateId = rateSel.value;
      isDirty = true;
      saveState();
      renderCalculated();
    };
    rateLabel.append(rateSpan, rateSel);

    const rmBtn = document.createElement('button');
    rmBtn.type = 'button';
    rmBtn.className = 'item-remove';
    rmBtn.textContent = '×';
    rmBtn.setAttribute('aria-label', t.removeItem);
    rmBtn.disabled = state.items.length <= 1;
    rmBtn.onclick = () => {
      if (state.items.length <= 1) return;
      state.items.splice(index, 1);
      isDirty = true;
      saveState();
      renderItemRows();
      renderCalculated();
    };

    sub.append(qtyLabel, unitLabel, rateLabel, rmBtn);
    row.append(descInput, sub);
    list.append(row);
  });
}

function getRatePillText(inv, t) {
  if (inv.exempt) return t.pillExempt;
  if (inv.isMixedRates) return t.pillMixed;
  const rid = inv.lines[0]?.rateId || state.rateId;
  if (rid === 'svc8') return t.pillSvc8;
  if (rid === 'svc6') return t.pillSvc6;
  if (rid === 'sls10') return t.pillSls10;
  if (rid === 'sls5') return t.pillSls5;
  return t.pillExempt;
}

function renderCalculated() {
  const t = messages[currentLang()];
  const inv = calculateInvoice({
    mode: state.mode,
    direction: state.direction,
    rateId: state.rateId,
    quickSen: state.quickSen,
    quickDesc: t.defaultItemDesc,
    items: state.items,
    serviceCharge: state.serviceCharge,
    exempt: state.exempt
  });

  // Update toggles & pressed states
  el('modeQuickBtn').setAttribute('aria-pressed', String(state.mode === 'quick'));
  el('modeItemsBtn').setAttribute('aria-pressed', String(state.mode === 'items'));
  el('quickAmountWrap').hidden = state.mode !== 'quick';
  el('itemsWrap').hidden = state.mode !== 'items';

  el('dirExclBtn').setAttribute('aria-pressed', String(state.direction === 'excl'));
  el('dirInclBtn').setAttribute('aria-pressed', String(state.direction === 'incl'));

  for (const btn of document.querySelectorAll('.rate-btn')) {
    btn.setAttribute('aria-pressed', String(!state.exempt && btn.dataset.rate === state.rateId));
    btn.disabled = state.mode === 'items' || state.exempt;
  }

  // Service charge option only applies when service tax is active and not exempt
  const scCheckbox = el('optServiceCharge');
  const hasService = !inv.exempt && inv.lines.some(l => l.category === 'service');
  scCheckbox.disabled = !hasService;

  // Law review due banner (R130)
  el('lawReviewBanner').hidden = !isLawReviewDue(new Date(), LAW_META);

  // Hero card
  const isInclDir = state.direction === 'incl';
  el('heroTitle').textContent = isInclDir ? t.heroTitleExcl : t.heroTitleIncl;
  el('heroOutput').textContent = formatMyr(isInclDir ? inv.baseSen : inv.totalSen);
  el('ratePill').textContent = getRatePillText(inv, t);
  el('dirPill').textContent = isInclDir ? t.dirIncl : t.dirExcl;

  el('bdBaseVal').textContent = formatMyr(inv.baseSen);
  el('bdScCell').hidden = inv.serviceChargeSen === 0;
  el('bdScVal').textContent = formatMyr(inv.serviceChargeSen);
  el('bdSstLabel').textContent = inv.isMixedRates
    ? `${t.bdSst}`
    : `${t.bdSst} (${inv.primaryRatePct}%)`;
  el('bdSstVal').textContent = formatMyr(inv.sstSen);
  el('bdTotalVal').textContent = formatMyr(inv.totalSen);

  // SST Reg No validation hint
  const sstCheck = validateSstNo(state.supplierSstNo);
  const sstStatus = el('sstNoStatus');
  sstStatus.classList.toggle('is-valid', sstCheck.state === 'valid');
  sstStatus.textContent = sstCheck.state === 'valid'
    ? t.sstFormatValid
    : sstCheck.state === 'hint'
      ? t.sstFormatHint
      : t.sstFormatEmpty;

  // Dates (UTC safe)
  const dueDate = addDaysUtc(state.issueDate, state.dueDays);
  el('dueDateDisplay').textContent = dueDate;

  // A4 Invoice Preview
  el('docSupplierName').textContent = state.supplierName.trim() || t.defaultSupplier;
  const sstLine = el('docSupplierSst');
  if (sstCheck.normalized) {
    sstLine.hidden = false;
    sstLine.textContent = `${t.docSstNo}: ${sstCheck.normalized}`;
  } else {
    sstLine.hidden = true;
    sstLine.textContent = '';
  }
  el('docSupplierAddr').textContent = state.supplierAddr.trim();
  el('docSupplierAddr').hidden = !state.supplierAddr.trim();
  el('docInvNo').textContent = state.invoiceNo.trim() || 'INV-2026-001';
  el('docIssueDate').textContent = state.issueDate;
  el('docDueDate').textContent = dueDate;
  el('docCustomerName').textContent = state.customerName.trim() || t.defaultCustomer;
  el('docCustomerAddr').textContent = state.customerAddr.trim();
  el('docCustomerAddr').hidden = !state.customerAddr.trim();

  const tbody = el('docItemsBody');
  tbody.textContent = '';
  for (const line of inv.lines) {
    const tr = document.createElement('tr');
    const tdDesc = document.createElement('td');
    tdDesc.textContent = line.desc.trim() || t.defaultItemDesc;
    const tdQty = document.createElement('td');
    tdQty.className = 'num';
    tdQty.textContent = String(line.qty);
    const tdUnit = document.createElement('td');
    tdUnit.className = 'num';
    const unitExclSen = line.direction === 'incl'
      ? (line.qty > 0 ? Math.round(line.baseSen / line.qty) : line.baseSen)
      : line.unitSen;
    tdUnit.textContent = formatInputMyr(unitExclSen);
    const tdTax = document.createElement('td');
    tdTax.className = 'num';
    tdTax.textContent = `${line.ratePct}%`;
    const tdAmt = document.createElement('td');
    tdAmt.className = 'num';
    tdAmt.textContent = formatInputMyr(line.baseSen);
    tr.append(tdDesc, tdQty, tdUnit, tdTax, tdAmt);
    tbody.append(tr);
  }

  el('docSubtotalVal').textContent = formatMyr(inv.baseSen);
  el('docScRow').hidden = inv.serviceChargeSen === 0;
  el('docScVal').textContent = formatMyr(inv.serviceChargeSen);

  const taxBox = el('docTaxBreakdown');
  taxBox.textContent = '';
  for (const grp of inv.byRate) {
    const row = document.createElement('div');
    row.className = 'inv-tot-row';
    const lbl = document.createElement('span');
    lbl.textContent = grp.category === 'sales'
      ? `${t.rateSls10} (${grp.ratePct}%)`
      : grp.category === 'service'
        ? `${t.rateSvc8} (${grp.ratePct}%)`
        : `${t.bdSst} (0%)`;
    const val = document.createElement('span');
    val.dir = 'ltr';
    val.textContent = formatMyr(grp.sstSen);
    row.append(lbl, val);
    taxBox.append(row);
  }

  el('docGrandTotalVal').textContent = formatMyr(inv.totalSen);
  const notesText = state.invoiceNotes.trim();
  el('docNotesWrap').hidden = !notesText;
  el('docNotesVal').textContent = notesText;
}

function buildSummaryText() {
  const t = messages[currentLang()];
  const inv = calculateInvoice({
    mode: state.mode,
    direction: state.direction,
    rateId: state.rateId,
    quickSen: state.quickSen,
    quickDesc: t.defaultItemDesc,
    items: state.items,
    serviceCharge: state.serviceCharge,
    exempt: state.exempt
  });
  const lines = [
    `${t.appTitle} (${LAW_META.region} · ${LAW_META.taxYear})`,
    `${t.docInvNo}: ${state.invoiceNo || 'INV-2026-001'} (${state.issueDate})`,
    `${t.bdBase}: ${formatMyr(inv.baseSen)}`
  ];
  if (inv.serviceChargeSen > 0) lines.push(`${t.bdServiceCharge}: ${formatMyr(inv.serviceChargeSen)}`);
  if (inv.isMixedRates) {
    for (const grp of inv.byRate) {
      lines.push(`${t.bdSst} (${grp.ratePct}%): ${formatMyr(grp.sstSen)}`);
    }
  } else {
    lines.push(`${t.bdSst} (${inv.primaryRatePct}%): ${formatMyr(inv.sstSen)}`);
  }
  lines.push(`${t.bdTotal}: ${formatMyr(inv.totalSen)}`);
  return lines.join('\n');
}

async function copyTextWithToast(text, successMsg) {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      showToast(successMsg);
      return true;
    } catch {}
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.append(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    showToast(ok ? successMsg : messages[currentLang()].shareFailed);
    return ok;
  } catch {
    showToast(messages[currentLang()].shareFailed);
    return false;
  }
}

function translate() {
  const code = currentLang();
  const t = messages[code];
  document.documentElement.lang = code;
  document.documentElement.dir = code === 'ar' ? 'rtl' : 'ltr';
  language.options[0].textContent = t.auto;
  language.value = choice || 'auto';
  for (const id of ['language', 'help', 'close']) el(id).setAttribute('aria-label', t[id]);
  for (const node of document.querySelectorAll('[data-text]')) node.textContent = t[node.dataset.text];
  const moreApps = el('moreApps');
  if (moreApps) moreApps.setAttribute('aria-label', t.moreAppsAria);
  const fb = el('feedback');
  if (fb) {
    const ver = typeof RELEASE === 'string' ? RELEASE : '';
    const params = new URLSearchParams({ app: 'my-sst-invoice', v: ver, lang: code });
    fb.setAttribute('href', 'https://peterkuo.github.io/webApps/feedback/?' + params.toString());
  }
  if (state.mode === 'items') renderItemRows();
  renderCalculated();
}

language.onchange = () => {
  choice = matchLanguage(language.value);
  try {
    if (choice) localStorage.setItem(langStorageKey, choice);
    else localStorage.removeItem(langStorageKey);
  } catch {}
  if (location.protocol !== 'file:') {
    const url = new URL(location.href);
    url.searchParams.delete('lang');
    history.replaceState(null, '', url);
  }
  translate();
};

window.addEventListener('languagechange', () => { if (!choice) translate(); });
el('help').onclick = () => dialog.showModal();

const shareBtn = el('share');
if (shareBtn) {
  shareBtn.onclick = async () => {
    const t = messages[currentLang()];
    const url = /^https?:$/.test(location.protocol) ? location.origin + location.pathname : '';
    const title = document.title;
    const summary = url ? `${title} — ${url}` : title;
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share(url ? { title, text: title, url } : { title, text: title });
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }
    await copyTextWithToast(summary, t.shareCopied);
  };
}

// Navigation tabs
el('tabCalc').onclick = () => setTab('calc');
el('tabDetails').onclick = () => setTab('details');
el('tabPreview').onclick = () => setTab('preview');

// Mode & direction
el('modeQuickBtn').onclick = () => {
  state.mode = 'quick';
  isDirty = true;
  saveState();
  renderCalculated();
};
el('modeItemsBtn').onclick = () => {
  state.mode = 'items';
  isDirty = true;
  saveState();
  renderItemRows();
  renderCalculated();
};
el('dirExclBtn').onclick = () => {
  state.direction = 'excl';
  isDirty = true;
  saveState();
  renderCalculated();
};
el('dirInclBtn').onclick = () => {
  state.direction = 'incl';
  isDirty = true;
  saveState();
  renderCalculated();
};

// Rate selection
for (const btn of document.querySelectorAll('.rate-btn')) {
  btn.onclick = () => {
    state.rateId = btn.dataset.rate;
    isDirty = true;
    saveState();
    renderCalculated();
  };
}

// Quick amount & presets
el('quickAmount').oninput = () => {
  state.quickSen = myrToSen(el('quickAmount').value, 0);
  isDirty = true;
  saveState();
  renderCalculated();
};
el('amountDown').onclick = () => {
  state.quickSen = Math.max(0, state.quickSen - 5000);
  el('quickAmount').value = formatInputMyr(state.quickSen);
  isDirty = true;
  saveState();
  renderCalculated();
};
el('amountUp').onclick = () => {
  state.quickSen = clampSen(state.quickSen + 5000, state.quickSen);
  el('quickAmount').value = formatInputMyr(state.quickSen);
  isDirty = true;
  saveState();
  renderCalculated();
};
for (const btn of document.querySelectorAll('.preset-btn')) {
  btn.onclick = () => {
    state.quickSen = clampSen(Number(btn.dataset.preset) * 100, 100000);
    el('quickAmount').value = formatInputMyr(state.quickSen);
    isDirty = true;
    saveState();
    renderCalculated();
  };
}

// Add item
el('addItemBtn').onclick = () => {
  if (state.items.length >= 50) return;
  state.items.push({ id: nextItemId++, desc: '', qty: 1, unitSen: 50000, rateId: state.rateId });
  isDirty = true;
  saveState();
  renderItemRows();
  renderCalculated();
};

// Options
el('optServiceCharge').onchange = () => {
  state.serviceCharge = el('optServiceCharge').checked;
  isDirty = true;
  saveState();
  renderCalculated();
};
el('optExempt').onchange = () => {
  state.exempt = el('optExempt').checked;
  isDirty = true;
  saveState();
  renderCalculated();
};

// Invoice details inputs
const detailBindings = [
  ['supplierName', 'supplierName', 120],
  ['supplierSstNo', 'supplierSstNo', 40],
  ['supplierAddr', 'supplierAddr', 200],
  ['customerName', 'customerName', 120],
  ['customerAddr', 'customerAddr', 200],
  ['invoiceNo', 'invoiceNo', 60],
  ['invoiceNotes', 'invoiceNotes', 200]
];
for (const [domId, field, maxLen] of detailBindings) {
  el(domId).oninput = () => {
    state[field] = el(domId).value.slice(0, maxLen);
    isDirty = true;
    saveState();
    renderCalculated();
  };
}
el('issueDate').onchange = () => {
  if (/^\d{4}-\d{2}-\d{2}$/.test(el('issueDate').value)) {
    state.issueDate = el('issueDate').value;
    isDirty = true;
    saveState();
    renderCalculated();
  }
};
el('dueTerms').onchange = () => {
  state.dueDays = Number(el('dueTerms').value) || 0;
  isDirty = true;
  saveState();
  renderCalculated();
};

// Load Sample & Reset with Undo
el('loadSampleBtn').onclick = () => {
  const prev = cloneState(state);
  const t = messages[currentLang()];
  state = {
    ...defaultState(),
    tab: state.tab,
    mode: 'items',
    direction: 'excl',
    rateId: 'svc8',
    quickSen: 285000,
    serviceCharge: false,
    exempt: false,
    items: [
      { id: 1, desc: 'Cloud Architecture & IT Consultancy (8% Service Tax)', qty: 1, unitSen: 250000, rateId: 'svc8' },
      { id: 2, desc: 'Team Working Lunch Catering (6% F&B Service Tax)', qty: 5, unitSen: 7000, rateId: 'svc6' }
    ],
    supplierName: 'Bintang Digital Solutions Sdn Bhd',
    supplierSstNo: 'W10-2408-32000123',
    supplierAddr: 'Suite 18-02, Menara Sentral, 50470 Kuala Lumpur',
    customerName: 'Klang Valley Retail Sdn Bhd',
    customerAddr: 'No. 45, Jalan SS2/64, 47300 Petaling Jaya, Selangor',
    invoiceNo: 'INV-2026-088',
    issueDate: addDaysUtc(null, 0),
    dueDays: 14,
    invoiceNotes: 'Maybank 5140-1234-5678 · Ref: INV-2026-088'
  };
  nextItemId = 3;
  isDirty = true;
  saveState();
  syncInputsFromState();
  renderItemRows();
  renderCalculated();
  showToast(t.sampleLoaded, {
    durationMs: 4000,
    onUndo: () => {
      state = prev;
      saveState();
      syncInputsFromState();
      renderItemRows();
      renderCalculated();
    }
  });
};

el('resetBtn').onclick = () => {
  const prev = cloneState(state);
  const t = messages[currentLang()];
  state = { ...defaultState(), tab: state.tab, quickSen: 0 };
  isDirty = false;
  saveState();
  syncInputsFromState();
  renderItemRows();
  renderCalculated();
  showToast(t.resetDone, {
    durationMs: 4000,
    onUndo: () => {
      state = prev;
      isDirty = true;
      saveState();
      syncInputsFromState();
      renderItemRows();
      renderCalculated();
    }
  });
};

// Print, Copy, Export CSV
el('printBtn').onclick = () => window.print();
el('copyBtn').onclick = () => copyTextWithToast(buildSummaryText(), messages[currentLang()].copiedSummary);
el('copyQuickBtn').onclick = () => copyTextWithToast(buildSummaryText(), messages[currentLang()].copiedSummary);
el('csvBtn').onclick = () => {
  const t = messages[currentLang()];
  const inv = calculateInvoice({
    mode: state.mode,
    direction: state.direction,
    rateId: state.rateId,
    quickSen: state.quickSen,
    quickDesc: t.defaultItemDesc,
    items: state.items,
    serviceCharge: state.serviceCharge,
    exempt: state.exempt
  });
  const csv = buildInvoiceCsv(inv, {
    invoiceNo: state.invoiceNo,
    issueDate: state.issueDate,
    dueDate: addDaysUtc(state.issueDate, state.dueDays),
    supplierName: state.supplierName || t.defaultSupplier,
    supplierSstNo: state.supplierSstNo,
    customerName: state.customerName || t.defaultCustomer
  });
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `${(state.invoiceNo || 'my-sst-invoice').replace(/[^A-Za-z0-9_-]/g, '_')}.csv`);
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast(t.csvExported);
};

// Initialize
syncInputsFromState();
setTab(state.tab);
translate();
