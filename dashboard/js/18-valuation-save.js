// dashboard/js/18-valuation-save.js — Valuation inputs saved for everyone: reads them from /api/valuation-inputs over the file's defaults, keeps open pages up to date, and draws the drawer's Save (PIN) section.
// index.html loads dashboard/js/*.js in name order as classic scripts sharing one global scope.

// ========================
// VALUATION INPUTS SAVED FOR EVERYONE
// ========================
// Three layers, the later on top:
//   1. dashboard/data/valuation_inputs.json, the file's defaults
//   2. the inputs saved for everyone (Supabase, through /api/valuation-inputs), per exchange
//   3. this browser's own edits (js/14-valuation.js, VALUATION_STORAGE_KEY): a what-if only
//      this person sees, until they save it with the PIN
// loadValuationDefaults (js/14-valuation.js) returns 1 + 2, so every tab that reads the
// inputs follows a save. Each edit in 3 remembers the save it was made on
// (VALUATION_BASE_KEY); once someone saves that exchange again, the older edit is dropped
// and the tab says so. If 2 cannot be read, the tabs say the file's defaults are showing.

const VALUATION_API = './api/valuation-inputs';
const VALUATION_BASE_KEY = 'valuation_inputs_base_v1';   // { bse: updated_at of the save the edits sit on, or null }
const VALUATION_READ_MS = 8 * 1000;
const VALUATION_SAVE_MS = 15 * 1000;       // the server's own limit is two 5 s database calls and a 1 s wait
const VALUATION_RECHECK_MS = 60 * 1000;    // at most one look a minute on focus or a tab click
const VALUATION_POLL_MS = 2 * 60 * 1000;   // while the page is on screen

let VALUATION_SHARED = null;       // the last answer: { saved: { bse: { inputs, updated_at, updated_by }, … }, can_save }, or { error, off }
let VALUATION_SHARED_AT = 0;
let VALUATION_SAVES = 0;           // saves made from this page: a look that began before one is out of date
let VALUATION_LATER = null;        // an answer that came while a drawer was open: applied when it closes
let VALUATION_DRAWER = null;       // the open inputs drawer: { ex, onNewer }
const VALUATION_NOTES = {};        // { bse: { kind: 'saved' | 'dropped' | 'failed', by, at, keys, error } }: what just happened, for the tab

// ── Reading ──────────────────────────────────────────────────────────────────

// The saved inputs: { saved, can_save }, or { error, off } (off: not set up on this deployment)
async function fetchValuationShared() {
  try {
    const { status, body } = await fetchWithTimeout(VALUATION_API, VALUATION_READ_MS, async res => ({ status: res.status, body: await res.json().catch(() => null) }));
    if (status === 200 && body && body.saved) return { saved: body.saved, can_save: body.can_save === true };
    if (status === 503 && body && body.configured === false) return { error: 'not set up', off: true };
    return { error: status === 401 ? 'you are signed out' : `HTTP ${status}` };
  } catch (e) {
    return { error: e && e.name === 'AbortError' ? 'no answer in time' : 'no connection' };
  }
}

// The file's defaults with the saved inputs on top, in the same shape, so everything that
// reads the defaults reads the saved values. Adds: file (the file's own, untouched), saved
// (per exchange: inputs, updated_at, updated_by, bad = saved keys the page cannot use),
// can_save, and sharedError / sharedOff when the saved inputs could not be read.
function valuationWithShared(file, shared) {
  const out = { ...file, file, ex: { ...file.ex }, saved: {}, can_save: false, sharedError: null, sharedOff: false };
  if (!shared || shared.error) return { ...out, sharedError: (shared && shared.error) || 'not loaded', sharedOff: !!(shared && shared.off) };
  out.can_save = shared.can_save;
  VALUATION_EXCHANGES.forEach(ex => {
    const s = shared.saved[ex] || {}, inputs = s.inputs || {}, v = { ...file.ex[ex] }, bad = [];
    VALUATION_EDITABLE.forEach(k => {
      if (!(k in inputs)) return;
      if (valuationInputOk(k, inputs[k])) v[k] = inputs[k]; else bad.push(k);
    });
    // The estimate comes with the quarter it was saved for: it is priced at that quarter's fees
    if ('adr' in inputs && !bad.includes('adr')) v.adrQ = parseFYQuarter(inputs.adrQ) ? inputs.adrQ : null;
    out.ex[ex] = v;
    out.saved[ex] = { inputs, updated_at: s.updated_at || null, updated_by: s.updated_by || null, bad };
  });
  return out;
}

const valuationSavedAt = (shared, ex) => (shared && shared.saved && shared.saved[ex] && shared.saved[ex].updated_at) || null;

// ── This browser's edits and the save they sit on ────────────────────────────

function readValuationBase() {
  try {
    const o = JSON.parse(localStorage.getItem(VALUATION_BASE_KEY) || 'null');
    return o && typeof o === 'object' && !Array.isArray(o) ? o : {};
  } catch (e) { return {}; }
}

// The bases once the edits go from `before` to `after`: a new edit sits on the save now in
// use, an edit under way keeps its own, and a dropped edit has none
function valuationBaseAfter(base, before, after, shared) {
  const out = {};
  Object.keys(after).forEach(ex => { out[ex] = before[ex] ? base[ex] ?? null : valuationSavedAt(shared, ex); });
  return out;
}

function writeValuationBase(before, after) {
  try { localStorage.setItem(VALUATION_BASE_KEY, JSON.stringify(valuationBaseAfter(readValuationBase(), before, after, VALUATION_SHARED))); } catch (e) { /* storage blocked: nor are the edits kept */ }
}

// Edits made before the save now in use: { keep: the rest, dropped: [exchange, …] }.
// An exchange nobody has saved drops nothing.
function valuationSplitEdits(overrides, base, shared) {
  const keep = {}, dropped = [];
  Object.keys(overrides).forEach(ex => {
    const at = valuationSavedAt(shared, ex);
    if (at && at !== (base[ex] ?? null)) dropped.push(ex); else keep[ex] = overrides[ex];
  });
  return { keep, dropped };
}

// Drops the superseded edits, noting for the tab any that differed from what was saved
function dropSupersededEdits(defaults) {
  if (defaults.sharedError) return;
  const overrides = readValuationOverrides();
  const { keep, dropped } = valuationSplitEdits(overrides, readValuationBase(), defaults);
  if (!dropped.length) return;
  dropped.forEach(ex => {
    if (!defaults.saved[ex]) return;
    const keys = valuationInputsFor(defaults, overrides, ex).edited;
    if (keys.length) VALUATION_NOTES[ex] = { kind: 'dropped', by: defaults.saved[ex].updated_by, at: defaults.saved[ex].updated_at, keys };
  });
  writeValuationOverrides(keep);
}

// ── Keeping an open page up to date ──────────────────────────────────────────

const valuationSharedSig = s => JSON.stringify(!s || s.error ? [s && s.error] : [s.can_save, ...VALUATION_EXCHANGES.map(ex => valuationSavedAt(s, ex))]);

// Puts a fresh answer in use and redraws the tabs that read it. A failed look at a page that
// already holds saved inputs changes nothing: they are still the last ones known.
async function applyValuationShared(shared) {
  if (shared.error && VALUATION_SHARED && !VALUATION_SHARED.error) return false;
  if (valuationSharedSig(shared) === valuationSharedSig(VALUATION_SHARED)) return false;
  VALUATION_SHARED = shared;
  VALUATION_DEFAULTS_CACHE = null;
  await rebuildValuationTabs();
  return true;
}

// Looks for a newer save. With a drawer open the numbers under it are left alone: the inputs
// drawer says a newer save is there, and it is applied once the drawer closes.
async function refreshValuationShared() {
  if (document.hidden || !VALUATION_SHARED || Date.now() - VALUATION_SHARED_AT < VALUATION_RECHECK_MS) return;
  VALUATION_SHARED_AT = Date.now();
  const saves = VALUATION_SAVES;
  const shared = await fetchValuationShared();
  if (saves !== VALUATION_SAVES) return;
  if (!rxDrawerOpen()) { await applyValuationShared(shared); return; }
  if (shared.error) return;
  VALUATION_LATER = shared;
  const d = VALUATION_DRAWER;
  if (d && valuationSavedAt(shared, d.ex) !== valuationSavedAt(VALUATION_SHARED, d.ex)) d.onNewer(shared.saved[d.ex]);
}

function applyValuationLater() {
  const later = VALUATION_LATER;
  VALUATION_LATER = null;
  if (later) applyValuationShared(later);
}

// Redraws the exchange on show's tabs that read the valuation inputs
async function rebuildValuationTabs() {
  const ex = currentExchange;
  if (!VALUATION_EXCHANGES.includes(ex) || shownExchange !== ex) return;   // still loading, or a view without them
  buildShareAnalysis(ex);
  await Promise.all([buildValuation(ex), buildLogicTree(ex), ex === 'mcx' ? buildMcxCompetition() : null]);
  if (currentExchange !== ex) return;
  const nav = document.querySelector('.nav-item.active[data-tab]');
  if (nav && RX_TAB_REFRESH[nav.dataset.tab]) RX_TAB_REFRESH[nav.dataset.tab]();
}

function initValuationShared() {
  const look = () => { if (VALUATION_LATER && !rxDrawerOpen()) applyValuationLater(); else refreshValuationShared(); };
  document.addEventListener('visibilitychange', look);
  window.addEventListener('focus', look);
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('.nav-item[data-tab]')) look(); });
  setInterval(look, VALUATION_POLL_MS);
}

// ── Words ────────────────────────────────────────────────────────────────────

const valuationWho = by => (by ? escHtml(String(by).split('@')[0]) : 'someone');
function valuationWhen(iso) {
  const d = new Date(iso);
  if (!iso || isNaN(d)) return '';
  return `${d.toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric' })}, ${d.toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' })} IST`;
}

// An input's value in words; the estimate with the quarter it is for
function valuationInputText(k, v, qLabel) {
  const x = v[k];
  if (k === 'adr') {
    const q = v.adrQ || qLabel;
    return x == null ? 'blank (45 DMA only)' : `₹${fmtNum(x, 2)} Cr${q ? ` for ${valuationFYQuarterShort(q)}` : ''}`;
  }
  if (k === 'from') return x == null ? 'all data' : rxDate(x);
  if (k[0] === 'p') return `${fmtNum(x, Number.isInteger(x) ? 0 : 2)}×`;
  return valuationPct(x);
}

// What the tabs that use the inputs must say about them: the saved inputs could not be read
// (so these are the file's defaults), a saved value is unusable, or what just happened
function valuationSharedNotes(defaults, ex) {
  if (!defaults || defaults.error) return '';
  const name = SHARE_EXCHANGE_NAMES[ex] || ex, notes = [];
  if (defaults.sharedOff) notes.push(rxAlert('<strong>Saving for everyone is not set up on this site yet.</strong> These are the file’s default inputs with your own edits; nobody else sees your edits.', 'info'));
  else if (defaults.sharedError) notes.push(rxAlert(`<strong>The saved valuation inputs did not load</strong> (${escHtml(defaults.sharedError)}). These targets use the file’s defaults, <strong>not</strong> the inputs saved for everyone. Reload the page to try again.`));
  const s = defaults.saved && defaults.saved[ex];
  if (s && s.bad.length) notes.push(rxAlert(`<strong>A saved input cannot be used</strong> (${s.bad.map(k => VALUATION_INPUT_LABELS[k]).join(', ')}), so its file default is showing. Save ${name}’s inputs again.`));
  const n = VALUATION_NOTES[ex];
  if (n && n.kind === 'failed') notes.push(rxAlert(`<strong>${name}’s inputs were not saved for everyone:</strong> ${escHtml(n.error)}`));
  else if (n) notes.push(rxAlert(n.kind === 'saved'
    ? `<strong>${name}’s inputs are saved for everyone</strong> (${valuationWhen(n.at)}).`
    : `<strong>${valuationWho(n.by)} saved new ${name} inputs</strong> (${valuationWhen(n.at)}). Your own edits were made before that and have been dropped: ${n.keys.map(k => VALUATION_INPUT_LABELS[k]).join(', ')}.`, 'info'));
  return notes.join('');
}

// ── Saving ───────────────────────────────────────────────────────────────────

// The inputs to save: what is saved now, with this browser's edits over it. An edited ADR
// estimate is for the quarter on screen (qLabel, "Q3 FY 2027").
function valuationSaveInputs(savedInputs, v, edited, qLabel) {
  const out = { ...savedInputs };
  edited.forEach(k => { out[k] = v[k]; });
  if (edited.includes('adr')) { if (v.adr === null) delete out.adrQ; else out.adrQ = qLabel; }
  return out;
}

// Why these inputs cannot be saved for everyone, or null
function valuationSaveBlock(v) {
  if (Math.abs(v.w0 + v.w1 + v.w2 - 100) > 1e-9) return `the weights add to ${valuationPct(v.w0 + v.w1 + v.w2)}, not 100 %`;
  if (!(v.pe0 <= v.pe1 && v.pe1 <= v.pe2)) return 'the P/Es must run bear ≤ base ≤ bull';
  return null;
}

async function postValuationSave(body) {
  try {
    return await fetchWithTimeout(VALUATION_API, VALUATION_SAVE_MS, async res => ({ status: res.status, body: (await res.json().catch(() => null)) || {} }),
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  } catch (e) {
    return { status: 0, body: {} };
  }
}

// Puts one exchange's row, as the server gave it, in use here; its edits in this browser go
function useSavedRow(ex, row) {
  const s = VALUATION_LATER || VALUATION_SHARED;
  VALUATION_LATER = null;
  VALUATION_SAVES++;
  VALUATION_SHARED = { ...s, saved: { ...s.saved, [ex]: row } };
  VALUATION_DEFAULTS_CACHE = null;
  const o = readValuationOverrides();
  delete o[ex];
  writeValuationOverrides(o);
}

// The drawer's last section. box: its element; ctx: { ex, defaults, qLabel, inputs() → { v, edited } now,
// discard() → drops the edits, lock(on) → holds the inputs while a save is on its way }. Returns { draw } for the drawer to call after each edit.
//   idle     → the edits, Save for everyone, Discard my edits, who saved last
//   confirm  → each change, old → new, and the PIN
//   conflict → someone saved meanwhile: theirs beside mine, load theirs or save mine over them
function valuationSavePanel(box, ctx) {
  const { ex, defaults, qLabel } = ctx, name = SHARE_EXCHANGE_NAMES[ex];
  let mode = 'idle', busy = false, error = '', newer = null, theirs = null;
  box.tabIndex = -1;   // takes focus while a save is on its way and every control is off
  const row = () => theirs || defaults.saved[ex];
  // `defaults` with a colleague's newer row in place of the one the page loaded
  const against = () => (theirs ? valuationWithShared(defaults.file, { saved: { ...defaults.saved, [ex]: theirs }, can_save: true }) : defaults);

  function lastSaved() {
    const s = defaults.saved[ex];
    if (!s || !s.updated_at) return `Nobody has saved ${name}’s inputs yet: these are the file’s defaults.`;
    const f = defaults.file.ex[ex], d = defaults.ex[ex];
    const own = VALUATION_EDITABLE.filter(k => k in s.inputs && !s.bad.includes(k));
    return `Last saved by ${valuationWho(s.updated_by)}, ${valuationWhen(s.updated_at)}.`
      + (own.length ? ` Saved over the file’s defaults: ${own.map(k => `${VALUATION_INPUT_LABELS[k]} ${valuationInputText(k, d)} (file ${valuationInputText(k, f)})`).join('; ')}.` : ' Same as the file’s defaults.');
  }

  function changesTable(keys, v) {
    const d = against().ex[ex];
    return `<table class="rx-table rx-save-table"><thead><tr><th scope="col" class="rx-l">Input</th><th scope="col">${theirs ? `${valuationWho(theirs.updated_by)}’s` : 'Saved now'}</th><th scope="col">${theirs ? 'Yours' : 'New'}</th></tr></thead><tbody>${
      keys.map(k => `<tr><td class="rx-l">${VALUATION_INPUT_LABELS[k]}</td><td>${valuationInputText(k, d)}</td><td><strong>${valuationInputText(k, v, qLabel)}</strong></td></tr>`).join('')}</tbody></table>`;
  }

  function draw() {
    const { v, edited } = ctx.inputs(against());
    const labels = edited.map(k => VALUATION_INPUT_LABELS[k]).join(', ');
    const block = valuationSaveBlock(v);
    const off = defaults.sharedOff ? 'saving for everyone is not set up on this site yet'
      : defaults.sharedError ? 'the saved inputs did not load; reload the page first'
        : !defaults.can_save ? 'the save PIN is not set up yet' : null;
    const why = off || block;
    if (mode === 'confirm' && (!edited.length || why)) mode = 'idle';
    const err = error ? `<div class="rx-save-err" role="alert">${escHtml(error)}</div>` : '';
    const pin = `<label class="rx-save-pin">PIN <input class="rx-in" type="password" inputmode="numeric" autocomplete="off" maxlength="100" data-save-pin data-1p-ignore data-lpignore="true"${busy ? ' disabled' : ''}></label>`;
    let html;
    if (mode === 'conflict') {
      html = `<p><strong>${valuationWho(theirs.updated_by)} saved ${name}’s inputs</strong> while you were editing (${valuationWhen(theirs.updated_at)}). Nothing of yours was saved.</p>
        ${changesTable(edited, v)}${why ? `<p class="rx-foot">Yours over theirs cannot be saved: ${escHtml(why)}.</p>` : pin}${err}
        <div class="rx-save-btns"><button type="button" class="rx-btn rx-btn--primary" data-save-theirs${busy ? ' disabled' : ''}>Use theirs</button>
          <button type="button" class="rx-btn" data-save-go${busy || why ? ' disabled' : ''}>${busy ? 'Saving…' : 'Save mine over theirs'}</button></div>`;
    } else if (mode === 'confirm') {
      html = `<p><strong>Save for everyone?</strong> ${name}’s targets change for every user, and their own unsaved ${name} edits are dropped.</p>
        ${changesTable(edited, v)}${pin}${err}
        <div class="rx-save-btns"><button type="button" class="rx-btn rx-btn--primary" data-save-go${busy ? ' disabled' : ''}>${busy ? 'Saving…' : 'Save for everyone'}</button>
          <button type="button" class="rx-btn" data-save-cancel${busy ? ' disabled' : ''}>Cancel</button></div>`;
    } else {
      html = `${edited.length ? `<div>${rxChip(`Not saved, only you see this: ${labels}`, 'edit')}</div>` : ''}${err}
        <div class="rx-save-btns"><button type="button" class="rx-btn rx-btn--primary" data-save-open${!edited.length || why ? ' disabled' : ''}>Save for everyone</button>
          ${edited.length ? '<button type="button" class="rx-btn" data-save-discard>Discard my edits</button>' : ''}</div>
        ${why ? `<p class="rx-foot">Cannot save: ${escHtml(why)}.</p>` : ''}`;
    }
    if (newer && mode !== 'conflict') html = `${rxAlert(`<strong>${valuationWho(newer.updated_by)} saved new ${name} inputs</strong> (${valuationWhen(newer.updated_at)}). They replace your edits when you close this drawer, unless you save yours over them.`, 'info')}${html}`;
    if (!defaults.sharedError) html += `<p class="rx-foot">${lastSaved()}</p>`;
    // A redraw replaces the control in use: focus stays in the drawer, or its Escape and Tab stop working
    const held = box.contains(document.activeElement);
    box.innerHTML = html;
    if (held) (box.querySelector('[data-save-pin]:enabled, button:enabled') || box).focus({ preventScroll: true });
  }

  const focusPin = () => { const p = box.querySelector('[data-save-pin]'); if (p) p.focus(); };

  async function go() {
    if (busy) return;
    const p = box.querySelector('[data-save-pin]'), pin = p ? p.value.trim() : '';
    if (!pin) { error = 'Enter the PIN'; draw(); focusPin(); return; }
    const { v, edited } = ctx.inputs(against());
    const sent = valuationSaveInputs(row().inputs, v, edited, qLabel);
    busy = true; error = ''; draw(); ctx.lock(true);   // nothing typed now could be part of this save
    const { status, body } = await postValuationSave({ exchange: ex, inputs: sent, base_updated_at: row().updated_at, pin });
    busy = false; ctx.lock(false);
    if (status === 200 && body.saved) {
      useSavedRow(ex, body.saved);
      VALUATION_NOTES[ex] = { kind: 'saved', at: body.saved.updated_at };
      await rebuildValuationTabs();
      if (box.isConnected) closeRxDrawer();
      return;
    }
    if (status === 409 && body.current) {
      theirs = body.current;
      mode = 'conflict';
      const s = VALUATION_LATER || VALUATION_SHARED;   // closing the drawer without choosing takes theirs
      VALUATION_LATER = { ...s, saved: { ...s.saved, [ex]: theirs } };
      if (!ctx.inputs(against()).edited.length) { useTheirs(); return; }   // they saved the same values
    } else {
      error = body.error || 'No answer from the server. It may or may not have saved: press Save again, which is safe.';
    }
    if (!box.isConnected) {   // closed while saving: the tab says what came of it
      if (mode !== 'conflict') { VALUATION_NOTES[ex] = { kind: 'failed', error }; await rebuildValuationTabs(); } else if (!rxDrawerOpen()) applyValuationLater();
      return;
    }
    draw(); focusPin();
  }

  async function useTheirs() {
    useSavedRow(ex, theirs);
    await rebuildValuationTabs();
    if (box.isConnected) closeRxDrawer();
  }

  box.addEventListener('click', e => {
    const hit = sel => e.target.closest && e.target.closest(sel);
    if (hit('[data-save-open]')) { mode = 'confirm'; error = ''; draw(); focusPin(); }
    else if (hit('[data-save-cancel]')) { mode = 'idle'; error = ''; draw(); }
    else if (hit('[data-save-discard]')) { error = ''; ctx.discard(); }
    else if (hit('[data-save-theirs]')) useTheirs();
    else if (hit('[data-save-go]')) go();
  });
  box.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches && e.target.matches('[data-save-pin]')) { e.preventDefault(); go(); } });

  return {
    busy: () => busy,
    // After an edit: back to the first step, so what is confirmed is always what is on screen
    draw() { if (busy) return; mode = theirs ? 'conflict' : 'idle'; error = ''; draw(); },
    onNewer(r) { newer = r; if (!busy && mode === 'idle') draw(); },
  };
}
