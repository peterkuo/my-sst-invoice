'use strict';

const el = id => document.getElementById(id);
const langStorageKey = 'my-sst-invoice.language';
const legacyStateKey = 'my-sst-invoice.state';
const language = el('language');
const dialog = document.querySelector('dialog');
const toast = el('toast');
const toastText = el('toastText');
const toastUndo = el('toastUndo');
const undoStepBtn = el('undoStepBtn');
const redoStepBtn = el('redoStepBtn');
const storageBanner = el('storageBanner');
const recoverStorageBtn = el('recoverStorageBtn');
const copyFallbackBox = el('copyFallbackBox');
const copyFallbackArea = el('copyFallbackArea');
const closeCopyFallbackBtn = el('closeCopyFallbackBtn');

let toastTimer = 0;
let undoHandler = null;
let isDirty = false;
let nextItemId = 3;
let lastEval = null;
let inspectedOrphanLockRaw = null;
let persistSeq = 0;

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
    schemaVersion: 2,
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

function isValidItem(item) {
  if (!item || typeof item !== 'object') return false;
  const qty = Number(item.qty);
  const unitSen = Number(item.unitSen);
  if (!Number.isFinite(qty) || qty <= 0 || qty > 99999) return false;
  if (!Number.isSafeInteger(unitSen) || unitSen < 0 || unitSen > MAX_SEN) return false;
  if (!Object.hasOwn(SST_RATES, item.rateId)) return false;
  return true;
}

function isValidV2State(s) {
  if (!s || typeof s !== 'object' || s.schemaVersion !== 2) return false;
  if (!['calc', 'details', 'preview'].includes(s.tab)) return false;
  if (s.mode !== 'quick' && s.mode !== 'items') return false;
  if (s.direction !== 'excl' && s.direction !== 'incl') return false;
  if (!Object.hasOwn(SST_RATES, s.rateId) || s.rateId === 'exempt0') return false;
  if (!Number.isSafeInteger(s.quickSen) || s.quickSen < 0 || s.quickSen > MAX_SEN) return false;
  if (typeof s.serviceCharge !== 'boolean' || typeof s.exempt !== 'boolean') return false;
  if (!Array.isArray(s.items) || s.items.length < 1 || s.items.length > 50) return false;
  if (!s.items.every(isValidItem)) return false;
  if (![0, 7, 14, 30].includes(Number(s.dueDays))) return false;
  if (CalculatorKit.parseStrictIsoDate(String(s.issueDate || '')).status !== 'ok') return false;
  return true;
}

function sanitizeV1ToV2(v1) {
  if (!v1 || typeof v1 !== 'object' || Array.isArray(v1)) return null;
  const base = defaultState();
  const rawQuick = Number(v1.quickSen);
  if (v1.quickSen !== undefined && (!Number.isFinite(rawQuick) || rawQuick < 0 || rawQuick > MAX_SEN)) {
    return null;
  }
  const rateId = Object.hasOwn(SST_RATES, v1.rateId) && v1.rateId !== 'exempt0' ? v1.rateId : base.rateId;
  const items = Array.isArray(v1.items) && v1.items.length
    ? v1.items.slice(0, 50).map((it, idx) => {
      const q = Number(it?.qty);
      const u = Number(it?.unitSen);
      if (!Number.isFinite(q) || q <= 0 || q > 99999) return null;
      if (!Number.isFinite(u) || u < 0 || u > MAX_SEN) return null;
      return {
        id: Number(it?.id) || idx + 1,
        desc: String(it?.desc || '').slice(0, 140),
        qty: Math.round(q * 1000) / 1000,
        unitSen: Math.round(u),
        rateId: Object.hasOwn(SST_RATES, it?.rateId) ? it.rateId : rateId
      };
    })
    : base.items;
  if (items.some(x => x === null)) return null;

  const candidate = {
    schemaVersion: 2,
    tab: ['calc', 'details', 'preview'].includes(v1.tab) ? v1.tab : 'calc',
    mode: v1.mode === 'items' ? 'items' : 'quick',
    direction: v1.direction === 'incl' ? 'incl' : 'excl',
    rateId,
    quickSen: v1.quickSen === undefined ? base.quickSen : Math.round(rawQuick),
    serviceCharge: Boolean(v1.serviceCharge),
    exempt: Boolean(v1.exempt),
    items,
    supplierName: String(v1.supplierName || '').slice(0, 120),
    supplierSstNo: String(v1.supplierSstNo || '').slice(0, 40),
    supplierAddr: String(v1.supplierAddr || '').slice(0, 200),
    customerName: String(v1.customerName || '').slice(0, 120),
    customerAddr: String(v1.customerAddr || '').slice(0, 200),
    invoiceNo: String(v1.invoiceNo || base.invoiceNo).slice(0, 60),
    issueDate: CalculatorKit.parseStrictIsoDate(String(v1.issueDate || '')).status === 'ok' ? v1.issueDate : base.issueDate,
    dueDays: [0, 7, 14, 30].includes(Number(v1.dueDays)) ? Number(v1.dueDays) : 14,
    invoiceNotes: String(v1.invoiceNotes || '').slice(0, 200)
  };
  return isValidV2State(candidate) ? candidate : null;
}

function projectV2ToV1(v2) {
  if (!isValidV2State(v2)) return { lossless: false, v1State: null };
  return {
    lossless: true,
    v1State: {
      tab: v2.tab,
      mode: v2.mode,
      direction: v2.direction,
      rateId: v2.rateId,
      quickSen: v2.quickSen,
      serviceCharge: v2.serviceCharge,
      exempt: v2.exempt,
      items: v2.items.map(it => ({ ...it })),
      supplierName: v2.supplierName,
      supplierSstNo: v2.supplierSstNo,
      supplierAddr: v2.supplierAddr,
      customerName: v2.customerName,
      customerAddr: v2.customerAddr,
      invoiceNo: v2.invoiceNo,
      issueDate: v2.issueDate,
      dueDays: v2.dueDays,
      invoiceNotes: v2.invoiceNotes
    }
  };
}

const storageCtrl = CalculatorKit.createRevisionSafeStorage({
  appId: 'my-sst-invoice',
  legacyKey: legacyStateKey,
  v2Key: 'my-sst-invoice.state.v2',
  defaultState: defaultState(),
  validateV2: isValidV2State,
  transformV1ToV2: sanitizeV1ToV2,
  projectV2ToV1
});

const initialLoad = storageCtrl.load();
let state = cloneState(initialLoad.state);
let storageBannerMode = initialLoad.needsRecovery ? initialLoad.status : null;
// Keep unvalidated raw input strings strictly separate from persisted valid state!
let rawQuickAmount = formatInputMyr(state.quickSen);
let itemDrafts = new Map();

function resetItemDraftsFromState() {
  itemDrafts = new Map(
    state.items.map(it => [it.id, { qtyRaw: String(it.qty), unitRaw: formatInputMyr(it.unitSen) }])
  );
}
resetItemDraftsFromState();
nextItemId = Math.max(2, ...state.items.map(it => Number(it.id) || 0)) + 1;

function cloneState(src) {
  return JSON.parse(JSON.stringify(src));
}

function captureHistorySnapshot() {
  return {
    state: cloneState(state),
    rawQuickAmount,
    itemDrafts: Object.fromEntries(itemDrafts.entries())
  };
}

const historyStack = CalculatorKit.createHistoryStack({
  limit: 50,
  initial: captureHistorySnapshot()
});

function syncHistoryButtons() {
  if (undoStepBtn) undoStepBtn.disabled = !historyStack.canUndo();
  if (redoStepBtn) redoStepBtn.disabled = !historyStack.canRedo();
}

function syncStorageBannerUi() {
  if (!storageBanner) return;
  const t = messages[currentLang()];
  if (!storageBannerMode) {
    storageBanner.hidden = true;
    return;
  }
  storageBanner.hidden = false;
  const msgSpan = storageBanner.querySelector('span');
  if (storageBannerMode === 'orphan-lock-confirm') {
    if (msgSpan) msgSpan.textContent = t.orphanLockConfirmMsg;
    if (recoverStorageBtn) {
      recoverStorageBtn.hidden = false;
      recoverStorageBtn.textContent = t.orphanLockConfirmBtn;
    }
    return;
  }
  const isConflict =
    storageBannerMode === 'external-tab-conflict' ||
    storageBannerMode === 'external-tab-cleared' ||
    storageBannerMode === 'concurrent-write-locked';
  if (isConflict) {
    if (msgSpan) msgSpan.textContent = t.storageConflictMsg;
    if (recoverStorageBtn) {
      recoverStorageBtn.hidden = false;
      recoverStorageBtn.textContent = t.storageReloadBtn;
    }
  } else if (storageBannerMode === 'unsupported-future-schema-preserved') {
    if (msgSpan) msgSpan.textContent = t.storageRecoveryMsg;
    if (recoverStorageBtn) recoverStorageBtn.hidden = true;
  } else {
    if (msgSpan) msgSpan.textContent = t.storageRecoveryMsg;
    if (recoverStorageBtn) {
      recoverStorageBtn.hidden = false;
      recoverStorageBtn.textContent = t.storageRecoverBtn;
    }
  }
}

if (recoverStorageBtn) {
  recoverStorageBtn.onclick = async () => {
    if (storageBannerMode === 'concurrent-write-locked') {
      if (storageCtrl.hasWebLocks()) {
        const unlocked = await storageCtrl.unlockOrphanLockAsync();
        storageBannerMode = unlocked.needsRecovery ? unlocked.status : null;
        state = cloneState(unlocked.state);
      } else {
        const reloaded = storageCtrl.reloadFromExternal();
        state = cloneState(reloaded.state);
        const remainingLock = storageCtrl.inspectLockRaw();
        if (remainingLock !== null) {
          inspectedOrphanLockRaw = remainingLock;
          storageBannerMode = 'orphan-lock-confirm';
        } else {
          inspectedOrphanLockRaw = null;
          storageBannerMode = reloaded.needsRecovery ? reloaded.status : null;
        }
      }
      applyLoadedStateCleanly();
      return;
    }
    if (storageBannerMode === 'orphan-lock-confirm') {
      const unlocked = await storageCtrl.unlockOrphanLockAsync({
        inspectedLockRaw: inspectedOrphanLockRaw,
        confirmedOtherTabsClosed: true
      });
      inspectedOrphanLockRaw = null;
      if (!unlocked.unlocked) {
        storageBannerMode = 'concurrent-write-locked';
        syncStorageBannerUi();
        return;
      }
      storageBannerMode = unlocked.needsRecovery ? unlocked.status : null;
      state = cloneState(unlocked.state);
      applyLoadedStateCleanly();
      return;
    }
    if (storageBannerMode === 'external-tab-conflict' || storageBannerMode === 'external-tab-cleared') {
      const reloaded = storageCtrl.reloadFromExternal();
      storageBannerMode = reloaded.needsRecovery ? reloaded.status : null;
      state = cloneState(reloaded.state);
      applyLoadedStateCleanly();
      return;
    }
    const rec = await storageCtrl.recoverToDefaultsAsync({ allowOverwriteFutureSchema: false });
    if (rec.reason === 'external-tab-recovered' && rec.externalState) {
      storageBannerMode = null;
      state = cloneState(rec.externalState);
      applyLoadedStateCleanly();
      return;
    }
    if (!rec.recovered) {
      storageBannerMode = rec.reason;
      syncStorageBannerUi();
      return;
    }
    storageBannerMode = null;
    state = cloneState(rec.state);
    applyLoadedStateCleanly();
    if (rec.mirrorSaved === false) {
      showToast(messages[currentLang()].mirrorSyncWarn, { durationMs: 3200 });
    }
  };
}

function applyLoadedStateCleanly() {
  rawQuickAmount = formatInputMyr(state.quickSen);
  resetItemDraftsFromState();
  nextItemId = Math.max(2, ...state.items.map(it => Number(it.id) || 0)) + 1;
  CalculatorKit.clearCopyFallback(copyFallbackBox, copyFallbackArea);
  historyStack.clear(captureHistorySnapshot());
  syncInputsFromState();
  renderItemRows();
  syncStorageBannerUi();
  setTab(state.tab);
  renderCalculated();
}

function saveState() {
  if (!isValidV2State(state)) return;
  const seq = ++persistSeq;
  storageCtrl.saveAsync(state).then(saveRes => {
    if (seq !== persistSeq) return;
    if (!saveRes.saved && saveRes.conflict) {
      storageBannerMode = saveRes.reason;
      syncStorageBannerUi();
    } else if (saveRes.saved) {
      if (
        storageBannerMode === 'external-tab-conflict' ||
        storageBannerMode === 'external-tab-cleared' ||
        storageBannerMode === 'concurrent-write-locked'
      ) {
        storageBannerMode = null;
        syncStorageBannerUi();
      }
      if (saveRes.mirrorSaved === false) {
        showToast(messages[currentLang()].mirrorSyncWarn, { durationMs: 3200 });
      }
    }
  });
}

function pushEditHistory(mergeKey = null) {
  historyStack.push(captureHistorySnapshot(), 'edit', { mergeKey });
  syncHistoryButtons();
}

function restoreHistorySnapshot(snap) {
  if (!snap || !snap.state) return;
  CalculatorKit.clearCopyFallback(copyFallbackBox, copyFallbackArea);
  state = cloneState(snap.state);
  rawQuickAmount = String(snap.rawQuickAmount ?? formatInputMyr(state.quickSen));
  itemDrafts = new Map(Object.entries(snap.itemDrafts || {}).map(([k, v]) => [Number(k), { ...v }]));
  for (const it of state.items) {
    if (!itemDrafts.has(it.id)) {
      itemDrafts.set(it.id, { qtyRaw: String(it.qty), unitRaw: formatInputMyr(it.unitSen) });
    }
  }
  nextItemId = Math.max(2, ...state.items.map(it => Number(it.id) || 0)) + 1;
  syncInputsFromState();
  renderItemRows();
  if (isCurrentInputValid()) saveState();
  renderCalculated();
}

if (undoStepBtn) {
  undoStepBtn.onclick = () => restoreHistorySnapshot(historyStack.undo());
}
if (redoStepBtn) {
  redoStepBtn.onclick = () => restoreHistorySnapshot(historyStack.redo());
}

function evaluateCurrentRaw(t) {
  const itemsWithDrafts = state.items.map(it => {
    const draft = itemDrafts.get(it.id);
    return {
      ...it,
      qtyRaw: draft ? draft.qtyRaw : String(it.qty),
      unitRaw: draft ? draft.unitRaw : formatInputMyr(it.unitSen)
    };
  });
  return evaluateStrictInvoice({
    mode: state.mode,
    direction: state.direction,
    rateId: state.rateId,
    quickRaw: rawQuickAmount,
    quickDesc: t.defaultItemDesc,
    items: itemsWithDrafts,
    serviceCharge: state.serviceCharge,
    exempt: state.exempt
  });
}

function isCurrentInputValid() {
  return evaluateCurrentRaw(messages[currentLang()]).actionsAllowed;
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
  el('quickAmount').value = rawQuickAmount;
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
    const draft = itemDrafts.get(item.id) || { qtyRaw: String(item.qty), unitRaw: formatInputMyr(item.unitSen) };
    itemDrafts.set(item.id, draft);

    const row = document.createElement('div');
    row.className = 'item-row';
    row.dataset.itemId = String(item.id);

    const descInput = document.createElement('input');
    descInput.type = 'text';
    descInput.size = 1;
    descInput.placeholder = t.itemDescPlaceholder;
    descInput.value = item.desc || '';
    descInput.setAttribute('aria-label', t.itemDescPlaceholder);
    descInput.oninput = () => {
      item.desc = descInput.value.slice(0, 140);
      isDirty = true;
      pushEditHistory(`item-desc-${item.id}`);
      if (isCurrentInputValid()) saveState();
      renderCalculated();
    };

    const sub = document.createElement('div');
    sub.className = 'item-sub';

    const qtyLabel = document.createElement('label');
    qtyLabel.className = 'field';
    const qtySpan = document.createElement('span');
    qtySpan.textContent = t.itemQtyLabel;
    const qtyInput = document.createElement('input');
    qtyInput.type = 'text';
    qtyInput.size = 1;
    qtyInput.inputMode = 'decimal';
    qtyInput.autocomplete = 'off';
    qtyInput.dir = 'ltr';
    qtyInput.dataset.itemField = 'qty';
    qtyInput.dataset.itemId = String(item.id);
    qtyInput.value = draft.qtyRaw;
    qtyInput.oninput = () => {
      draft.qtyRaw = qtyInput.value;
      const check = parseQtyMilliStrict(qtyInput.value);
      qtyInput.setAttribute('aria-invalid', String(!check.ok));
      if (check.ok) {
        item.qty = Number(check.value) / 1000;
      }
      isDirty = true;
      CalculatorKit.clearCopyFallback(copyFallbackBox, copyFallbackArea);
      pushEditHistory(`item-qty-${item.id}`);
      if (isCurrentInputValid()) saveState();
      renderCalculated();
    };
    qtyLabel.append(qtySpan, qtyInput);

    const unitLabel = document.createElement('label');
    unitLabel.className = 'field';
    const unitSpan = document.createElement('span');
    unitSpan.textContent = t.itemUnitLabel;
    const unitInput = document.createElement('input');
    unitInput.type = 'text';
    unitInput.size = 1;
    unitInput.inputMode = 'decimal';
    unitInput.autocomplete = 'off';
    unitInput.dir = 'ltr';
    unitInput.dataset.itemField = 'unit';
    unitInput.dataset.itemId = String(item.id);
    unitInput.value = draft.unitRaw;
    unitInput.oninput = () => {
      draft.unitRaw = unitInput.value;
      const check = parseMyrSenStrict(unitInput.value);
      unitInput.setAttribute('aria-invalid', String(!check.ok));
      if (check.ok) {
        item.unitSen = check.value;
      }
      isDirty = true;
      CalculatorKit.clearCopyFallback(copyFallbackBox, copyFallbackArea);
      pushEditHistory(`item-unit-${item.id}`);
      if (isCurrentInputValid()) saveState();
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
      CalculatorKit.clearCopyFallback(copyFallbackBox, copyFallbackArea);
      pushEditHistory();
      if (isCurrentInputValid()) saveState();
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
      const prevSnap = captureHistorySnapshot();
      const removed = state.items[index];
      state.items.splice(index, 1);
      itemDrafts.delete(removed.id);
      isDirty = true;
      CalculatorKit.clearCopyFallback(copyFallbackBox, copyFallbackArea);
      pushEditHistory();
      if (isCurrentInputValid()) saveState();
      renderItemRows();
      renderCalculated();
      showToast(t.itemRemoved, {
        durationMs: 4000,
        onUndo: () => {
          pushEditHistory();
          restoreHistorySnapshot(prevSnap);
        }
      });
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

function syncItemValidationMarks() {
  for (const input of document.querySelectorAll('#itemsList input[data-item-field]')) {
    const field = input.dataset.itemField;
    const ok = field === 'qty'
      ? parseQtyMilliStrict(input.value).ok
      : parseMyrSenStrict(input.value).ok;
    input.setAttribute('aria-invalid', String(!ok));
  }
}

function setOutputActionButtons(canIssue, quickInputValid) {
  el('printBtn').disabled = !canIssue;
  el('copyBtn').disabled = !canIssue;
  el('copyQuickBtn').disabled = !canIssue;
  el('csvBtn').disabled = !canIssue;
  el('amountDown').disabled = !quickInputValid;
  el('amountUp').disabled = !quickInputValid;
}

function renderCalculated() {
  const t = messages[currentLang()];
  const evalRes = evaluateCurrentRaw(t);
  const quickCheck = parseMyrSenStrict(rawQuickAmount);

  // Mode, direction & visibility
  el('modeQuickBtn').setAttribute('aria-pressed', String(state.mode === 'quick'));
  el('modeItemsBtn').setAttribute('aria-pressed', String(state.mode === 'items'));
  el('quickAmountWrap').hidden = state.mode !== 'quick';
  el('globalRateWrap').hidden = state.mode === 'items';
  el('itemsWrap').hidden = state.mode !== 'items';

  el('dirExclBtn').setAttribute('aria-pressed', String(state.direction === 'excl'));
  el('dirInclBtn').setAttribute('aria-pressed', String(state.direction === 'incl'));

  const isInclDir = state.direction === 'incl';
  el('quickAmountLabel').textContent = isInclDir ? t.amountLabelIncl : t.amountLabelExcl;

  for (const btn of document.querySelectorAll('.rate-btn')) {
    btn.setAttribute('aria-pressed', String(!state.exempt && btn.dataset.rate === state.rateId));
    btn.disabled = state.mode === 'items' || state.exempt;
  }

  // Preset active highlight
  for (const btn of document.querySelectorAll('.preset-btn')) {
    const pSen = Number(btn.dataset.preset) * 100;
    btn.setAttribute('aria-pressed', String(quickCheck.ok && quickCheck.value === pSen));
  }

  // Law review due banner (R130)
  el('lawReviewBanner').hidden = !isLawReviewDue(new Date(), LAW_META);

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

  // Input validity marks
  el('quickAmount').setAttribute('aria-invalid', String(state.mode === 'quick' && !quickCheck.ok));
  el('quickAmountError').hidden = !(state.mode === 'quick' && !quickCheck.ok);

  if (state.mode === 'items') {
    syncItemValidationMarks();
  }
  const itemsInvalid = state.mode === 'items' && !evalRes.actionsAllowed;
  el('itemsError').hidden = !itemsInvalid;
  if (itemsInvalid) {
    el('itemsError').textContent = evalRes.reason === 'line-total-overflow'
      ? t.lineOverflowHint
      : t.itemInvalidHint;
  }

  // Strict retraction on invalid inputs (MY-SST-INVOICE-P1-001)
  if (!evalRes.actionsAllowed || !evalRes.invoice || !evalRes.snapshot) {
    lastEval = null;
    el('heroCard').hidden = true;
    el('invoiceSheet').hidden = true;
    el('invalidDraftCard').hidden = false;
    el('printBlockedNote').hidden = false;
    el('draftBlockedReason').textContent = evalRes.reason === 'line-total-overflow'
      ? t.lineOverflowHint
      : t.draftBlockedSummary;
    setOutputActionButtons(false, quickCheck.ok);
    CalculatorKit.clearCopyFallback(copyFallbackBox, copyFallbackArea);
    syncHistoryButtons();
    return;
  }

  const inv = evalRes.invoice;
  lastEval = evalRes;
  const canIssue = Boolean(evalRes.canIssueInvoice);

  // Service charge option applies only when service tax is active and not exempt
  const scCheckbox = el('optServiceCharge');
  const hasService = !inv.exempt && inv.lines.some(l => l.category === 'service');
  scCheckbox.disabled = !hasService;

  // Show hero KPI; block A4 invoice sheet / print / copy / CSV on zero-value invoice
  el('invalidDraftCard').hidden = true;
  el('heroCard').hidden = false;
  el('zeroInvoiceHint').hidden = canIssue;
  el('invoiceSheet').hidden = !canIssue;
  el('printBlockedNote').hidden = canIssue;
  setOutputActionButtons(canIssue, quickCheck.ok);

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

  // Formula & statutory trace
  el('traceRuleVal').textContent = `${evalRes.snapshot.ruleSetId} · ${evalRes.snapshot.evaluationDate}`;
  if (inv.isMixedRates) {
    el('traceFormulaVal').textContent = isInclDir
      ? 'Per-line: taxable = round(total / (1+r)); SST = total − taxable'
      : 'Per-line: SST = round((base + SC) × r); sum in sen';
  } else if (inv.serviceChargeSen > 0) {
    el('traceFormulaVal').textContent = isInclDir
      ? `taxable = round(total / (1+${inv.primaryRatePct}%)); base = round(taxable / 1.10)`
      : `SC = round(base × 10%); SST = round((base + SC) × ${inv.primaryRatePct}%)`;
  } else {
    el('traceFormulaVal').textContent = isInclDir
      ? `base = round(total × 100 / ${100 + inv.primaryRatePct}); SST = total − base`
      : `SST = round(base × ${inv.primaryRatePct} / 100)`;
  }

  // A4 Invoice Preview
  const hasRealSupplier = Boolean(state.supplierName.trim());
  const hasRealCustomer = Boolean(state.customerName.trim());
  el('docDraftBadge').hidden = hasRealSupplier && hasRealCustomer;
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
  const formatGroupedNum = sen => formatMyr(sen).replace(/^(-?)RM /, '$1');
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
    tdUnit.textContent = formatGroupedNum(unitExclSen);
    const tdTax = document.createElement('td');
    tdTax.className = 'num';
    tdTax.textContent = `${line.ratePct}%`;
    const tdAmt = document.createElement('td');
    tdAmt.className = 'num';
    tdAmt.textContent = formatGroupedNum(line.baseSen);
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
  syncHistoryButtons();
}

function buildSummaryText() {
  if (!lastEval || !lastEval.canIssueInvoice || !lastEval.invoice) return '';
  const t = messages[currentLang()];
  const inv = lastEval.invoice;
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

async function copySummaryGuarded() {
  if (!lastEval || !lastEval.canIssueInvoice || !lastEval.snapshot) return;
  const expectedRevision = lastEval.snapshot.revision;
  const t = messages[currentLang()];
  const text = buildSummaryText();
  const res = await CalculatorKit.copyTextWithFallback(text, {
    fallbackContainer: copyFallbackBox,
    fallbackTextarea: copyFallbackArea,
    isCurrentRevision: () => Boolean(lastEval?.canIssueInvoice && lastEval?.snapshot?.revision === expectedRevision)
  });
  if (res.method === 'stale-revision-aborted') return;
  showToast(res.ok ? t.copiedSummary : t.copyFallback);
}

if (closeCopyFallbackBtn) {
  closeCopyFallbackBtn.onclick = () => CalculatorKit.clearCopyFallback(copyFallbackBox, copyFallbackArea);
}

function translate() {
  const code = currentLang();
  const t = messages[code];
  document.documentElement.lang = code;
  document.documentElement.dir = code === 'ar' ? 'rtl' : 'ltr';
  language.options[0].textContent = t.auto;
  language.value = choice || 'auto';
  for (const id of ['language', 'help', 'close']) el(id).setAttribute('aria-label', t[id]);
  if (undoStepBtn) undoStepBtn.setAttribute('aria-label', t.undoAction);
  if (redoStepBtn) redoStepBtn.setAttribute('aria-label', t.redoAction);
  for (const node of document.querySelectorAll('[data-text]')) {
    const key = node.dataset.text;
    if (Object.hasOwn(t, key)) node.textContent = t[key];
  }
  const moreApps = el('moreApps');
  if (moreApps) moreApps.setAttribute('aria-label', t.moreAppsAria);
  const fb = el('feedback');
  if (fb) {
    const ver = typeof RELEASE === 'string' ? RELEASE : '';
    const params = new URLSearchParams({ app: 'my-sst-invoice', v: ver, lang: code });
    fb.setAttribute('href', 'https://peterkuo.github.io/webApps/feedback/?' + params.toString());
  }
  syncStorageBannerUi();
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
el('help').onclick = () => {
  hideToast();
  dialog.showModal();
};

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
    const copyRes = await CalculatorKit.copyTextWithFallback(summary);
    showToast(copyRes.ok ? t.shareCopied : t.shareFailed);
  };
}

// Navigation tabs
el('tabCalc').onclick = () => setTab('calc');
el('tabDetails').onclick = () => setTab('details');
el('tabPreview').onclick = () => setTab('preview');

// Mode & direction (never clears invalid raw input!)
el('modeQuickBtn').onclick = () => {
  state.mode = 'quick';
  isDirty = true;
  CalculatorKit.clearCopyFallback(copyFallbackBox, copyFallbackArea);
  pushEditHistory();
  if (isCurrentInputValid()) saveState();
  renderCalculated();
};
el('modeItemsBtn').onclick = () => {
  state.mode = 'items';
  isDirty = true;
  CalculatorKit.clearCopyFallback(copyFallbackBox, copyFallbackArea);
  pushEditHistory();
  if (isCurrentInputValid()) saveState();
  renderItemRows();
  renderCalculated();
};
el('dirExclBtn').onclick = () => {
  state.direction = 'excl';
  isDirty = true;
  CalculatorKit.clearCopyFallback(copyFallbackBox, copyFallbackArea);
  pushEditHistory();
  if (isCurrentInputValid()) saveState();
  renderCalculated();
};
el('dirInclBtn').onclick = () => {
  state.direction = 'incl';
  isDirty = true;
  CalculatorKit.clearCopyFallback(copyFallbackBox, copyFallbackArea);
  pushEditHistory();
  if (isCurrentInputValid()) saveState();
  renderCalculated();
};

// Rate selection
for (const btn of document.querySelectorAll('.rate-btn')) {
  btn.onclick = () => {
    state.rateId = btn.dataset.rate;
    isDirty = true;
    CalculatorKit.clearCopyFallback(copyFallbackBox, copyFallbackArea);
    pushEditHistory();
    if (isCurrentInputValid()) saveState();
    renderCalculated();
  };
}

// Quick amount & presets (strict raw preservation)
el('quickAmount').oninput = () => {
  rawQuickAmount = el('quickAmount').value;
  const check = parseMyrSenStrict(rawQuickAmount);
  if (check.ok) {
    state.quickSen = check.value;
    saveState();
  }
  isDirty = true;
  CalculatorKit.clearCopyFallback(copyFallbackBox, copyFallbackArea);
  pushEditHistory('quick-amount');
  renderCalculated();
};
el('amountDown').onclick = () => {
  const check = parseMyrSenStrict(rawQuickAmount);
  if (!check.ok) return;
  const next = Math.max(0, check.value - 5000);
  state.quickSen = next;
  rawQuickAmount = formatInputMyr(next);
  el('quickAmount').value = rawQuickAmount;
  isDirty = true;
  CalculatorKit.clearCopyFallback(copyFallbackBox, copyFallbackArea);
  pushEditHistory();
  saveState();
  renderCalculated();
};
el('amountUp').onclick = () => {
  const check = parseMyrSenStrict(rawQuickAmount);
  if (!check.ok) return;
  const next = clampSen(check.value + 5000, check.value);
  state.quickSen = next;
  rawQuickAmount = formatInputMyr(next);
  el('quickAmount').value = rawQuickAmount;
  isDirty = true;
  CalculatorKit.clearCopyFallback(copyFallbackBox, copyFallbackArea);
  pushEditHistory();
  saveState();
  renderCalculated();
};
for (const btn of document.querySelectorAll('.preset-btn')) {
  btn.onclick = () => {
    const next = clampSen(Number(btn.dataset.preset) * 100, 100000);
    state.quickSen = next;
    rawQuickAmount = formatInputMyr(next);
    el('quickAmount').value = rawQuickAmount;
    isDirty = true;
    CalculatorKit.clearCopyFallback(copyFallbackBox, copyFallbackArea);
    pushEditHistory();
    saveState();
    renderCalculated();
  };
}

// Add item
el('addItemBtn').onclick = () => {
  if (state.items.length >= 50) return;
  const newId = nextItemId++;
  state.items.push({ id: newId, desc: '', qty: 1, unitSen: 50000, rateId: state.rateId });
  itemDrafts.set(newId, { qtyRaw: '1', unitRaw: '500.00' });
  isDirty = true;
  CalculatorKit.clearCopyFallback(copyFallbackBox, copyFallbackArea);
  pushEditHistory();
  if (isCurrentInputValid()) saveState();
  renderItemRows();
  renderCalculated();
};

// Options
el('optServiceCharge').onchange = () => {
  state.serviceCharge = el('optServiceCharge').checked;
  isDirty = true;
  CalculatorKit.clearCopyFallback(copyFallbackBox, copyFallbackArea);
  pushEditHistory();
  if (isCurrentInputValid()) saveState();
  renderCalculated();
};
el('optExempt').onchange = () => {
  state.exempt = el('optExempt').checked;
  isDirty = true;
  CalculatorKit.clearCopyFallback(copyFallbackBox, copyFallbackArea);
  pushEditHistory();
  if (isCurrentInputValid()) saveState();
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
    pushEditHistory(`detail-${field}`);
    if (isCurrentInputValid()) saveState();
    renderCalculated();
  };
}
el('issueDate').onchange = () => {
  if (CalculatorKit.parseStrictIsoDate(el('issueDate').value).status === 'ok') {
    state.issueDate = el('issueDate').value;
    isDirty = true;
    pushEditHistory();
    if (isCurrentInputValid()) saveState();
    renderCalculated();
  }
};
el('dueTerms').onchange = () => {
  state.dueDays = Number(el('dueTerms').value) || 0;
  isDirty = true;
  pushEditHistory();
  if (isCurrentInputValid()) saveState();
  renderCalculated();
};

// Load Sample & Reset with Undo
el('loadSampleBtn').onclick = () => {
  const prevSnap = captureHistorySnapshot();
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
  rawQuickAmount = formatInputMyr(state.quickSen);
  resetItemDraftsFromState();
  isDirty = true;
  CalculatorKit.clearCopyFallback(copyFallbackBox, copyFallbackArea);
  pushEditHistory();
  saveState();
  syncInputsFromState();
  renderItemRows();
  renderCalculated();
  showToast(t.sampleLoaded, {
    durationMs: 4000,
    onUndo: () => {
      pushEditHistory();
      restoreHistorySnapshot(prevSnap);
    }
  });
};

el('resetBtn').onclick = () => {
  const prevSnap = captureHistorySnapshot();
  const t = messages[currentLang()];
  state = { ...defaultState(), tab: state.tab, quickSen: 0 };
  rawQuickAmount = '0.00';
  resetItemDraftsFromState();
  isDirty = false;
  CalculatorKit.clearCopyFallback(copyFallbackBox, copyFallbackArea);
  pushEditHistory();
  saveState();
  syncInputsFromState();
  renderItemRows();
  renderCalculated();
  showToast(t.resetDone, {
    durationMs: 4000,
    onUndo: () => {
      isDirty = true;
      pushEditHistory();
      restoreHistorySnapshot(prevSnap);
    }
  });
};

// Guarded Print, Copy, Export CSV
window.addEventListener('beforeprint', () => {
  const canIssue = Boolean(lastEval && lastEval.canIssueInvoice && lastEval.snapshot);
  el('invoiceSheet').hidden = !canIssue;
  el('printBlockedNote').hidden = canIssue;
});

el('printBtn').onclick = () => {
  if (!lastEval || !lastEval.canIssueInvoice || !lastEval.snapshot) return;
  CalculatorKit.triggerGuardedPrint(
    { actionsAllowed: true, snapshot: lastEval.snapshot },
    () => {
      el('invoiceSheet').hidden = false;
      el('printBlockedNote').hidden = true;
    }
  );
};
el('copyBtn').onclick = copySummaryGuarded;
el('copyQuickBtn').onclick = copySummaryGuarded;
el('csvBtn').onclick = () => {
  if (!lastEval || !lastEval.canIssueInvoice || !lastEval.invoice) return;
  const t = messages[currentLang()];
  const csv = buildInvoiceCsv(lastEval.invoice, {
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

// Keyboard shortcuts (? Help, Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y Undo/Redo)
document.addEventListener('keydown', event => {
  const tag = document.activeElement?.tagName;
  const inEditable = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  if (event.key === '?' && !event.ctrlKey && !event.metaKey && !event.altKey) {
    if (inEditable || dialog.open) return;
    event.preventDefault();
    hideToast();
    dialog.showModal();
    return;
  }
  if (!inEditable && !dialog.open && (event.ctrlKey || event.metaKey) && !event.altKey) {
    const k = event.key.toLowerCase();
    if (k === 'z' && !event.shiftKey && historyStack.canUndo()) {
      event.preventDefault();
      restoreHistorySnapshot(historyStack.undo());
    } else if (((k === 'z' && event.shiftKey) || k === 'y') && historyStack.canRedo()) {
      event.preventDefault();
      restoreHistorySnapshot(historyStack.redo());
    }
  }
});

window.addEventListener('error', () => {
  showToast('Unexpected error. Use Reset if display looks wrong.', { durationMs: 3000 });
});
window.addEventListener('unhandledrejection', () => {
  showToast('Unexpected error. Use Reset if display looks wrong.', { durationMs: 3000 });
});

// Initialize
syncInputsFromState();
setTab(state.tab);
translate();

/* taione-share-result-v1 */
;(function () {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  function getFields() {
    var form = document.querySelector('main form') || document.querySelector('form') || document.querySelector('main') || document.body;
    if (!form) return [];
    var out = [];
    var nodes = form.querySelectorAll('input, select');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (!el.id || el.id === 'langSelect' || el.id === 'manualCopyArea' || el.id === 'manualCopyInput') continue;
      if (el.type === 'hidden' || el.type === 'file' || el.type === 'button' || el.type === 'submit' || el.type === 'reset') continue;
      out.push(el);
    }
    return out;
  }
  function encodeState() {
    var fields = getFields();
    var obj = {};
    for (var i = 0; i < fields.length; i++) {
      var el = fields[i];
      if (el.type === 'checkbox') obj[el.id] = el.checked ? 1 : 0;
      else if (el.type === 'radio') { if (el.checked) obj[el.id] = 1; }
      else if (el.value !== '') obj[el.id] = el.value;
    }
    try { return encodeURIComponent(JSON.stringify(obj)); } catch (_) { return ''; }
  }
  function applyHashState() {
    var h = location.hash || '';
    if (h.indexOf('#s=') !== 0) return;
    var raw = h.slice(3);
    if (!raw || raw.length > 4096) return;
    var data;
    try { data = JSON.parse(decodeURIComponent(raw)); } catch (_) { return; }
    if (!data || typeof data !== 'object' || Array.isArray(data)) return;
    var fields = getFields();
    var changed = false;
    for (var i = 0; i < fields.length; i++) {
      var el = fields[i];
      if (!Object.prototype.hasOwnProperty.call(data, el.id)) continue;
      var val = data[el.id];
      if (el.type === 'checkbox') {
        el.checked = Boolean(val);
        el.dispatchEvent(new Event('change', { bubbles: true }));
        changed = true;
      } else if (el.type === 'radio') {
        if (val) { el.checked = true; el.dispatchEvent(new Event('change', { bubbles: true })); changed = true; }
      } else if (typeof val === 'string' || typeof val === 'number') {
        el.value = String(val);
        el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
        changed = true;
      }
    }
    if (changed && typeof window.recalc === 'function') { try { window.recalc(); } catch (_) {} }
  }
  function buildSummary() {
    var lines = [document.title || 'TaiOne'];
    for (var i = 0; i < 4; i++) {
      var v = document.getElementById('kpi' + i + 'Val');
      if (!v) continue;
      var txt = (v.textContent || '').trim();
      if (!txt || txt === '—' || txt === '-') continue;
      var card = v.closest('.kpi, .kpi-card, .metric, div');
      var lblEl = card ? card.querySelector('.kpi-label, .label, dt, small, span') : null;
      var lbl = lblEl && lblEl !== v ? (lblEl.textContent || '').trim() : '';
      lines.push(lbl ? (lbl + ': ' + txt) : txt);
    }
    if (lines.length === 1) {
      var dts = document.querySelectorAll('main dt');
      for (var j = 0; j < Math.min(4, dts.length); j++) {
        var dd = dts[j].nextElementSibling;
        if (dd && dd.tagName === 'DD' && (dd.textContent || '').trim() && (dd.textContent || '').trim() !== '—') {
          lines.push((dts[j].textContent || '').trim() + ': ' + (dd.textContent || '').trim());
        }
      }
    }
    var isHttp = /^https?:$/.test(location.protocol);
    var url = '';
    if (isHttp) {
      var enc = encodeState();
      url = location.origin + location.pathname + (location.search || '') + (enc ? '#s=' + enc : '');
      lines.push(url);
    }
    return { title: document.title || 'TaiOne', text: lines.join('\n'), url: url };
  }
  function getMsg(key, fallback) {
    var lang = document.documentElement.lang || 'en';
    var M = (typeof messages === 'object' && messages) ? messages : (window.messages || null);
    if (M) {
      var d = M[lang] || M[lang.split('-')[0]] || M.en;
      if (d && d[key]) return d[key];
    }
    return fallback;
  }
  function initShareResult() {
    applyHashState();
    var btn = document.getElementById('shareResultBtn');
    if (!btn) return;
    var copyBtn = document.getElementById('copyBtn');
    if (copyBtn && typeof MutationObserver !== 'undefined') {
      btn.disabled = !!copyBtn.disabled;
      new MutationObserver(function () { btn.disabled = !!copyBtn.disabled; })
        .observe(copyBtn, { attributes: true, attributeFilter: ['disabled'] });
    }
    btn.addEventListener('click', function () {
      var payload = buildSummary();
      if (navigator.share) {
        var shareData = payload.url ? { title: payload.title, text: payload.text, url: payload.url } : { title: payload.title, text: payload.text };
        navigator.share(shareData).catch(function (err) {
          if (err && err.name === 'AbortError') return;
          fallbackCopy(payload.text, btn);
        });
        return;
      }
      fallbackCopy(payload.text, btn);
    });
  }
  function fallbackCopy(text, btn) {
    var orig = btn.textContent;
    var okMsg = getMsg('shareCopied', 'Copied');
    var showOk = function () {
      btn.textContent = okMsg;
      setTimeout(function () { btn.textContent = getMsg('shareResult', orig); }, 1800);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(showOk).catch(function () { showManual(text); });
    } else {
      showManual(text);
    }
  }
  function showManual(text) {
    var box = document.getElementById('manualCopyBox');
    var area = document.getElementById('manualCopyArea') || document.getElementById('manualCopyInput');
    if (box && area) {
      area.value = text;
      box.hidden = false;
      area.focus();
      area.select();
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(initShareResult, 0); });
  else setTimeout(initShareResult, 0);
})();
