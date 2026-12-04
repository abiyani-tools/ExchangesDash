// dashboard/js/35-cdsl.js — Brokers → "CDSL model": the engine's published CDSL run (/api/cdsl) as seven tabs. This batch builds
// AIC and Transaction income; the other five are placeholders. Every number shown is a published line (sb_cdsl_model_lines),
// a published evidence panel (sb_cdsl_evidence), or, for a scenario and for the Method 2 AIC (not published), a result of
// cdslModelRun in 35-cdsl-model.js, the tested mirror of the engine. Nothing is computed here beyond display arithmetic
// (a YoY of two shown numbers, a Δ, a unit change). Scenarios live in memory (sessionStorage) and are never saved.
// Loads after 35-cdsl-model.js (needs cdslModelRun and friends) and the rx* components of 00-core.js. Names: CDSL_V_*, cdslV*.

const CDSL_V_ID = 'cdsl-model';
const CDSL_V_TABS = [
  { id: 'aic', label: 'AIC', icon: 'revenue' },
  { id: 'txn', label: 'Transaction income', icon: 'calendar' },
  { id: 'ipo', label: 'IPO income', icon: 'prediction' },
  { id: 'cas', label: 'CAS', icon: 'share' },
  { id: 'costs', label: 'Cost drivers', icon: 'inputs' },
  { id: 'pl', label: 'Consolidated P&L', icon: 'temporal' },
  { id: 'val', label: 'Valuation', icon: 'advanced' },
];
const CDSL_V_RATIO_ROWS = new Set([10, 12, 14, 21, 37, 53, 54, 55, 56, 57, 58]);   // checked to 1e-6, the rest to 0.01
const CDSL_V_FYS = ['FY27', 'FY28', 'FY29', 'FY30'];
const CDSL_V_EST_Q = ['Q3FY27', 'Q4FY27', 'Q1FY28', 'Q2FY28', 'Q3FY28', 'Q4FY28', 'Q1FY29', 'Q2FY29', 'Q3FY29', 'Q4FY29', 'Q1FY30', 'Q2FY30', 'Q3FY30', 'Q4FY30'];
const CDSL_V_ALL_Q = ['Q1FY25', 'Q2FY25', 'Q3FY25', 'Q4FY25', 'Q1FY26', 'Q2FY26', 'Q3FY26', 'Q4FY26', 'Q1FY27', 'Q2FY27'].concat(CDSL_V_EST_Q);
const CDSL_V_STORE = 'cdslScenario';
// Drawer fields: lever name, label, unit, display scale (a % lever is stored as a fraction), step, decimals, group
const CDSL_V_FIELDS = [
  { key: 'a', label: 'a: holder growth, intercept', unit: '% a quarter', scale: 100, step: 0.01, dp: 3, group: 'm1' },
  { key: 'b', label: 'b: slope on the Nifty 500 return', unit: '×', scale: 1, step: 0.005, dp: 4, group: 'm1' },
  { key: 'share', label: 'CDSL share of market holders', unit: '%', scale: 100, step: 0.1, dp: 2, group: 'm1' },
  { key: 'k_growth', label: 'k growth a year', unit: '%', scale: 100, step: 0.1, dp: 2, group: 'm1' },
  { key: 'residual', label: 'Residual (AIC beyond folios)', unit: '₹ Cr', scale: 1, step: 0.5, dp: 2, group: 'm1' },
  { key: 'tariff', label: '₹ per folio', unit: '₹', scale: 1, step: 0.5, dp: 2, group: 'm1' },
  { key: 'online_growth_h2fy27', label: 'CDSL account growth a year', unit: '%', scale: 100, step: 0.1, dp: 2, group: 'm2' },
  { key: 'txn_drift', label: 'Debits per account vs same quarter last year', unit: '%', scale: 100, step: 0.1, dp: 2, group: 'txn' },
  { key: 'txn_rs_per_debit', label: 'Tariff, ₹ per debit', unit: '₹', scale: 1, step: 0.05, dp: 2, group: 'txn' },
  { key: 'txn_q3fy27_nowcast', label: 'Q3 FY27 nowcast (typed in the workbook)', unit: '₹ Cr', scale: 1, step: 0.5, dp: 2, group: 'txn' },
  { key: 'online_growth_h2fy27', label: 'CDSL account growth a year', unit: '%', scale: 100, step: 0.1, dp: 2, group: 'txn' },
];
const CDSL_V_AIC_SOURCES = [['m1', 'M1'], ['m2', 'M2'], ['avg', 'Average']];
const CDSL_V_K_CHOICES = [['last', 'Last'], ['mean4', '4-yr mean'], ['trend', 'Trend']];
const CDSL_V_NIFTY_PRESETS = [['ab', 'AB view'], ['flat', 'Flat (0 %)'], ['up5', '+5 % a quarter'], ['dn3', '−3 % ×4, then +3 %']];

// State. base = published lines { row: { period: { value, tag, ... } } }; baseRun = the mirror at the default levers (equal to
// the published lines, checked on load); sc = the mirror run of the open scenario, null when nothing is changed
let CDSL_V = null;
function cdslVFresh() {
  return { lines: [], ev: {}, doc: null, run: null, model: null, base: {}, baseRun: null, baseSwitches: {}, defLevers: {}, ok: false, reason: '',
    scen: { levers: {}, switches: {} }, sc: null, scErr: '', m2cache: {}, open: {}, draw: {} };
}

// ── data ─────────────────────────────────────────────────────────────────────
// 'Q3 FY 2027' → 'Q3FY27', 'FY 2028' → 'FY28'
function cdslVPeriod(key) {
  let m = /^Q(\d) FY (\d{4})$/.exec(key);
  if (m) return `Q${m[1]}FY${m[2].slice(2)}`;
  m = /^FY (\d{4})$/.exec(key);
  return m ? `FY${m[1].slice(2)}` : key;
}
function cdslVLabel(p) { return p.replace(/^(Q\d)(FY\d+)$/, '$1 $2'); }
async function cdslVFetch(view) {
  const res = await fetch(`/api/cdsl?view=${view}`);
  if (!res.ok) throw new Error(`/api/cdsl?view=${view} answered ${res.status}`);
  return res.json();
}
function cdslVIndex(lines) {
  const base = {};
  for (const l of lines) {
    const row = parseInt(String(l.line).slice(1), 10);
    (base[row] = base[row] || {})[cdslVPeriod(l.period_key)] = { value: l.value, tag: l.tag, unit: l.unit, label: l.label, row_ref: l.row_ref };
  }
  return base;
}
// The mirror at the default levers must give every published line (0.01 for ₹ Cr, 1e-6 for ratios); returns the offenders
function cdslVParityOff(base, rows) {
  const off = [];
  for (const row of Object.keys(base)) for (const p of Object.keys(base[row])) {
    const want = base[row][p].value, got = rows[row] && rows[row][p];
    if (want == null) continue;
    const tol = CDSL_V_RATIO_ROWS.has(+row) ? 1e-6 : 0.01;
    if (got == null || !(Math.abs(got - want) <= tol)) off.push(`r${row} ${p}`);
  }
  return off;
}
async function cdslVLoad(owns) {
  const [lines, evidence, doc, run] = await Promise.all(['lines', 'evidence', 'inputs', 'run'].map(cdslVFetch));
  if (owns && !owns()) return;
  const S = cdslVFresh();
  S.lines = lines; S.doc = doc; S.run = run;
  evidence.forEach(e => { S.ev[e.chart_key] = e.payload; });
  S.base = cdslVIndex(lines);
  try {
    S.model = cdslModelInputs(doc.inputs);
    S.baseSwitches = Object.assign({}, doc.switches);
    S.baseRun = cdslModelRun(S.model, null, S.baseSwitches);
    S.defLevers = S.baseRun.levers;
    const off = cdslVParityOff(S.base, S.baseRun.rows);
    S.ok = off.length === 0;
    S.reason = off.length ? `${off.length} published lines differ, first ${off.slice(0, 3).join(', ')}` : '';
  } catch (err) { S.ok = false; S.reason = err.message; }
  CDSL_V = S;
  if (S.ok) cdslVRestore();
}
function cdslVRestore() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(CDSL_V_STORE) || 'null');
    if (saved && saved.levers && saved.switches) { CDSL_V.scen = saved; cdslVScenarioRun(); }
  } catch (err) { CDSL_V.scen = { levers: {}, switches: {} }; CDSL_V.sc = null; }
}

// ── scenario ─────────────────────────────────────────────────────────────────
function cdslVSame(x, y) {
  if (x && typeof x === 'object') return JSON.stringify(x) === JSON.stringify(y);
  return Math.abs(x - y) <= 1e-12 * Math.max(1, Math.abs(x));
}
// What is changed from the workbook defaults: [{ id, label }], one per Nifty quarter, lever and switch
function cdslVChanges() {
  const out = [], S = CDSL_V.scen, def = CDSL_V.defLevers;
  Object.keys(S.levers).forEach(k => {
    if (k === 'nifty_view') CDSL_V_EST_Q.forEach(q => { if (!cdslVSame(S.levers[k][q], def[k][q])) out.push({ id: `nifty ${q}`, label: `Nifty 500 ${cdslVLabel(q)}` }); });
    else out.push({ id: k, label: k });
  });
  Object.keys(S.switches).forEach(k => out.push({ id: k, label: k }));
  return out;
}
function cdslVScenarioRun() {
  const S = CDSL_V;
  S.m2cache = {}; S.scErr = '';
  if (!cdslVChanges().length) { S.sc = null; return; }
  try { S.sc = cdslModelRun(S.model, S.scen.levers, Object.assign({}, S.baseSwitches, S.scen.switches)); }
  catch (err) { S.sc = null; S.scErr = err.message; }
}
function cdslVSetLever(key, value) {
  const S = CDSL_V;
  if (key === 'nifty_view') S.scen.levers.nifty_view = value;
  else S.scen.levers[key] = value;
  if (cdslVSame(S.scen.levers[key], S.defLevers[key])) delete S.scen.levers[key];
}
function cdslVSetSwitch(key, value) {
  const S = CDSL_V;
  S.scen.switches[key] = value;
  if (value === S.baseSwitches[key]) delete S.scen.switches[key];
}
function cdslVApply() {
  cdslVScenarioRun();
  try { sessionStorage.setItem(CDSL_V_STORE, JSON.stringify(CDSL_V.scen)); } catch (err) { /* private mode: keep it in memory */ }
  cdslVRender();
  cdslVSyncDrawer();
}
function cdslVReset() {
  CDSL_V.scen = { levers: {}, switches: {} };
  cdslVApply();
}

// ── value access: mode 'b' = published, 's' = scenario (falls back to the published figure when nothing is changed) ──
function cdslVG(mode, row, p) {
  if (mode === 's' && CDSL_V.sc) { const r = CDSL_V.sc.rows[row]; return r && r[p] != null ? r[p] : null; }
  const c = CDSL_V.base[row] && CDSL_V.base[row][p];
  return c ? c.value : null;
}
function cdslVTag(row, p) { const c = CDSL_V.base[row] && CDSL_V.base[row][p]; return c ? c.tag : 'estimate'; }
function cdslVLev(mode, key) { return mode === 's' && CDSL_V.sc ? CDSL_V.sc.levers[key] : CDSL_V.defLevers[key]; }
function cdslVAux(mode) { return mode === 's' && CDSL_V.sc ? CDSL_V.sc.aux : CDSL_V.baseRun.aux; }
function cdslVSwitch(key) { return Object.assign({}, CDSL_V.baseSwitches, CDSL_V.scen.switches)[key]; }
// Method 1 bill of a FY (folios, AIC) whatever the P&L source is: the mirror keeps the Method 1 numbers in aic_alt
function cdslVM1(mode, fy) {
  const res = mode === 's' && CDSL_V.sc ? CDSL_V.sc : null, q4 = 'Q4' + fy;
  if (!res) return { folios: cdslVG('b', 17, q4), aic: cdslVG('b', 20, q4) };
  if (res.switches.aic_source === 'm1' || !res.aux.aic_alt || !res.aux.aic_alt.m1[fy]) return { folios: res.rows[17][q4], aic: res.rows[20][q4] };
  return res.aux.aic_alt.m1[fy];
}
// Method 2 bills FY28..FY30 (avg_accounts lakh, k, folios, aic): not in the published run, so the mirror with aic_source m2
function cdslVM2(mode) {
  const S = CDSL_V, key = mode === 's' && S.sc ? 's' : 'b';
  if (!S.m2cache[key]) {
    const lev = key === 's' ? S.scen.levers : null, sw = Object.assign({}, S.baseSwitches, key === 's' ? S.scen.switches : {}, { aic_source: 'm2' });
    S.m2cache[key] = cdslModelRun(S.model, lev, sw).aux.aic_alt.m2;
  }
  return S.m2cache[key];
}

// ── formatting and shared pieces ─────────────────────────────────────────────
function cdslVNum(v, d = 1) { return v == null || !isFinite(v) ? '—' : fmtNum(v, d); }
function cdslVPct(v, d = 1) { return v == null || !isFinite(v) ? '—' : `${(v * 100).toFixed(d)} %`; }
function cdslVSigned(v, d = 1, pct = false) {
  if (v == null || !isFinite(v)) return '—';
  const x = pct ? v * 100 : v, r = +x.toFixed(d);
  return r === 0 ? '—' : `${r > 0 ? '+' : '−'}${fmtNum(Math.abs(r), d)}${pct ? ' pp' : ''}`;
}
function cdslVYoy(v, prev) { return v == null || prev == null || !prev ? null : v / prev - 1; }
function cdslVYearNum(fy) { return parseInt(String(fy).slice(2), 10); }
function cdslVPrevFy(fy) { return 'FY' + (cdslVYearNum(fy) - 1); }
function cdslVSources(panels) {
  const out = [];
  panels.forEach(k => ((CDSL_V.ev[k] && CDSL_V.ev[k].source_refs) || []).forEach(r => { r = String(r).replace(/\s*\(saved[^)]*\)/, ''); if (!out.includes(r)) out.push(r); }));
  return out;
}
// "Source" footer: published rows (9_PL_Model row numbers) and evidence panels' own references
function cdslVFoot(rows, panels = []) {
  const refs = rows.map(r => `<code>${r}</code>`).join(', ');
  const ev = cdslVSources(panels);
  return `Source: published CDSL run ${escHtml(CDSL_V.run.as_of)} (engine ${escHtml(CDSL_V.run.engine_version)})${rows.length ? `, 9_PL_Model rows ${refs}` : ''}${ev.length ? `; ${ev.map(escHtml).join('; ')}` : ''}.`;
}
function cdslVHow(html) { return rxHow('How this is calculated', `<p class="rx-val-p">${html}</p>`); }

// A period table: columns [{ p, label, tag }], rows [{ label, d, pct, get(p, mode) }]. With a scenario open, a row that differs in
// any period shows Base | Scenario | Δ as three lines and the header chip of an estimate period turns to Scenario.
function cdslVTable(cols, rows, { first = 'Rs crore' } = {}) {
  const sc = !!CDSL_V.sc;
  const diff = (r, p) => { const b = r.get(p, 'b'), s = r.get(p, 's'); return sc && b != null && s != null && Math.abs(b - s) > 1e-9 * Math.max(1, Math.abs(b)); };
  const rowDiff = r => sc && cols.some(c => diff(r, c.p));
  const chip = c => c.tag === 'actual' ? rxChip('Actual', 'ok') : rows.some(r => diff(r, c.p)) ? rxChip('Scenario', 'warn') : rxChip('Estimate', 'data');
  const f = (v, r) => r.pct ? cdslVPct(v, r.d == null ? 1 : r.d) : cdslVNum(v, r.d == null ? 1 : r.d);
  const body = rows.map(r => {
    if (!rowDiff(r)) return `<tr><td class="rx-l">${r.label}</td>${cols.map(c => `<td>${f(r.get(c.p, 's'), r)}</td>`).join('')}</tr>`;
    const tr = (cls, label, cell) => `<tr class="${cls}"><td class="rx-l">${label}</td>${cols.map(c => `<td>${cell(c)}</td>`).join('')}</tr>`;
    return tr('cdsl-r-b', `${r.label} <span class="cdsl-sub">Base</span>`, c => f(r.get(c.p, 'b'), r))
      + tr('cdsl-r-s', '<span class="cdsl-sub">Scenario</span>', c => f(r.get(c.p, 's'), r))
      + tr('cdsl-r-d', '<span class="cdsl-sub">Δ</span>', c => { const b = r.get(c.p, 'b'), s = r.get(c.p, 's'); return b == null || s == null ? '—' : cdslVSigned(s - b, r.d == null ? 1 : r.d, !!r.pct); });
  }).join('');
  return `<div class="rx-scroll"><table class="rx-table cdsl-tbl"><thead>
    <tr><th scope="col" class="rx-l">${first}</th>${cols.map(c => `<th scope="col">${c.label}</th>`).join('')}</tr>
    <tr class="cdsl-tags"><td class="rx-l"></td>${cols.map(c => `<td>${chip(c)}</td>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>`;
}
function cdslVFyCols(fys) { return fys.map(fy => ({ p: fy, label: fy, tag: cdslVTag(20, 'Q4' + fy) })); }

function cdslVTop(tab) {
  const S = CDSL_V, n = cdslVChanges().length;
  const meta = `<div class="brk-runbar"><span>As of <b>${escHtml(rxDate(S.run.as_of))}</b></span><span>Parity run of the 4 Dec 2026 workbook</span><span>Engine <code>${escHtml(S.run.engine_version)}</code></span>
    <span>${rxChip('Actual', 'ok')} ${rxChip('Estimate', 'data')} ${rxChip('Scenario', 'warn')}</span></div>`;
  const btn = S.ok ? `<button type="button" class="rx-btn" data-cdsl="inputs">Inputs</button>` : '';
  const warn = S.ok ? '' : rxAlert(`<b>Scenario unavailable: engine mirror differs.</b> ${escHtml(S.reason)}. The published figures are shown as they are.`);
  const banner = n ? rxAlert(`<b>Scenario active: ${n} input${n === 1 ? '' : 's'} changed.</b> Tables show Base, Scenario and Δ. Nothing is saved to the server. <button type="button" class="rx-btn" data-cdsl="reset">Reset to base</button>`, 'info')
    : S.scErr ? rxAlert(`Scenario could not run: ${escHtml(S.scErr)}`) : '';
  return `<div class="cdsl-top">${meta}${btn}</div>${warn}${banner}`;
}
function cdslVBlock(tab, key, title, body) {
  const open = CDSL_V.open[`${tab}-${key}`] !== false;
  return `<details class="cdsl-block" data-cdsl-det="${tab}-${key}"${open ? ' open' : ''}><summary><h2 class="cdsl-bh">${title}</h2></summary>${body}</details>`;
}
function cdslVShell(tab, lead, proj, meth, evid) {
  return `<div class="rx cdsl-wrap">${cdslVTop(tab)}${lead}
    <section class="cdsl-block cdsl-proj"><h2 class="cdsl-bh">Projections</h2>${proj}</section>
    ${cdslVBlock(tab, 'meth', 'Methodology', meth)}${cdslVBlock(tab, 'evid', 'Evidence', evid)}</div>`;
}
function cdslVPlaceholder(label) {
  return `<div class="rx cdsl-wrap">${CDSL_V.run ? cdslVTop('x') : ''}<div class="rx-empty"><b>${escHtml(label)}</b><br>Coming in the next batch.</div></div>`;
}
function cdslVKpi(label, v, vb, sub, d = 1) {
  const sc = CDSL_V.sc && vb != null && v != null && Math.abs(v - vb) > 1e-9 * Math.max(1, Math.abs(vb));
  const extra = sc ? `<div class="rx-kpi-s">Base ${cdslVNum(vb, d)} (${cdslVSigned(v - vb, d)})</div>` : '';
  return rxKpi(label, cdslVNum(v, d), sub, { accent: !!sc, extra });
}

// ── charts ───────────────────────────────────────────────────────────────────
const CDSL_V_EST_FROM = 9;   // dashed from the last reported quarter
function cdslVLine(label, data, color, extra = {}) {
  return Object.assign({ type: 'line', label, data, borderColor: color, backgroundColor: color, borderWidth: 2, pointRadius: 0, pointHoverRadius: 4, tension: 0, spanGaps: false }, extra);
}
function cdslVDash(from) { return { segment: { borderDash: c => c.p0DataIndex >= from ? [5, 4] : undefined } }; }

// ── tab 1: AIC ───────────────────────────────────────────────────────────────
function cdslVAicKpis() {
  const cards = CDSL_V_FYS.map(fy => {
    // headline = AIC income in the P&L (9_PL_Model row 23, FY sum; AB 4 Dec 2026: FY27 = 515.0, not the 514.0 bill)
    const v = cdslVG('s', 23, fy), vb = cdslVG('b', 23, fy), prev = cdslVG('s', 23, cdslVPrevFy(fy)), m1 = cdslVM1('s', fy);
    const bill = Math.abs(m1.aic - v) > 0.05 ? ` · bill ${cdslVNum(m1.aic, 1)} (H1 × 2)` : '';
    return cdslVKpi(`${fy} AIC, ₹ Cr`, v, vb, `${rxSignedPct(cdslVYoy(v, prev))} YoY · ${cdslVNum(m1.folios, 2)} Cr billed folios${bill}`);
  });
  return rxKpis(cards, 'Annual issuer charges in the P&L');
}
function cdslVAicRows() {
  const m1 = (mode, fy) => cdslVM1(mode, fy);
  return [
    { label: 'Average holders of the previous FY, Cr', d: 2, get: (p, m) => cdslVG(m, 15, 'Q4' + cdslVPrevFy(p)) },
    { label: 'CDSL share of holders', pct: true, d: 2, get: (p, m) => cdslVLev(m, 'share') },
    { label: 'k (folios per holder held by CDSL)', d: 4, get: (p, m) => cdslVG(m, 21, 'Q4' + p) },
    { label: 'Billed folios, Cr', d: 2, get: (p, m) => m1(m, p).folios },
    { label: 'Folios × ₹ per folio', d: 1, get: (p, m) => m1(m, p).folios * cdslVLev(m, 'tariff') },
    { label: 'Residual', d: 1, get: (p, m) => cdslVLev(m, 'residual') },
    { label: '<b>AIC</b>', d: 1, get: (p, m) => m1(m, p).aic },
  ];
}
function cdslVAicChainQ() {
  const act = CDSL_V_ALL_Q.map(q => cdslVG('b', 11, q));
  const holders = CDSL_V_ALL_Q.map(q => cdslVG('b', 13, q));
  const ds = [cdslVLine('Nifty 500', act, RX.grey, Object.assign({ yAxisID: 'y' }, cdslVDash(CDSL_V_EST_FROM))),
    cdslVLine('Market holders, Cr', holders, RX.model, Object.assign({ yAxisID: 'y1' }, cdslVDash(CDSL_V_EST_FROM)))];
  if (CDSL_V.sc) {
    const cut = (row, q, i) => i >= CDSL_V_EST_FROM ? cdslVG('s', row, q) : null;
    ds.push(cdslVLine('Nifty 500, scenario', CDSL_V_ALL_Q.map((q, i) => cut(11, q, i)), RX.rev, { yAxisID: 'y', borderDash: [2, 3] }));
    ds.push(cdslVLine('Holders, scenario', CDSL_V_ALL_Q.map((q, i) => cut(13, q, i)), RX.rev, { yAxisID: 'y1' }));
  }
  rxChart('brk-cdsl-aic-chainq', 'cdsl-cv-aic-chainq', 300, { type: 'line', data: { labels: CDSL_V_ALL_Q.map(cdslVLabel), datasets: ds },
    options: { responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, scales: {
      y: { position: 'left', title: { display: true, text: 'Nifty 500' }, ticks: { callback: v => fmtNum(v, 0), maxTicksLimit: 6 } },
      y1: { position: 'right', title: { display: true, text: 'Holders, Cr' }, grid: { drawOnChartArea: false }, ticks: { maxTicksLimit: 6 } },
      x: { ticks: { maxRotation: 60, autoSkip: true, maxTicksLimit: 12 }, grid: { display: false } } } } });
}
function cdslVAicBillYears() { return ['FY25', 'FY26', 'FY27', 'FY28', 'FY29', 'FY30']; }
function cdslVAvgHoldersFor(mode, fy) {   // bill FY → average holders of the previous FY (Cr)
  const rows = (CDSL_V.ev.m1_k_by_year || {}).rows || [], hit = rows.find(r => r.avg_fy === cdslVPrevFy(fy));
  return cdslVYearNum(fy) <= 26 ? (hit ? hit.avg_holders_cr : null) : cdslVG(mode, 15, 'Q4' + cdslVPrevFy(fy));
}
function cdslVAicChainFy() {
  const yrs = cdslVAicBillYears(), sc = CDSL_V.sc;
  const actual = fy => cdslVYearNum(fy) <= 27;
  const bar = (label, vals, color) => ({ type: 'bar', label, data: vals, backgroundColor: color, borderWidth: 0, yAxisID: 'y', order: 2 });
  const ds = [bar('Average holders, previous FY (Cr)', yrs.map(fy => cdslVAvgHoldersFor('b', fy)), RX.light),
    bar('Billed folios (Cr)', yrs.map(fy => cdslVM1('b', fy).folios), RX.model),
    cdslVLine('AIC (₹ Cr, right)', yrs.map(fy => cdslVM1('b', fy).aic), RX.rev, { yAxisID: 'y1', pointRadius: 3, order: 1 })];
  if (sc) {
    ds.push(cdslVLine('Billed folios, scenario', yrs.map(fy => actual(fy) ? null : cdslVM1('s', fy).folios), RX.ink, { yAxisID: 'y', borderDash: [4, 3], pointRadius: 4 }));
    ds.push(cdslVLine('AIC, scenario', yrs.map(fy => actual(fy) ? null : cdslVM1('s', fy).aic), RX.rev, { yAxisID: 'y1', borderDash: [4, 3], pointRadius: 4 }));
  }
  rxChart('brk-cdsl-aic-chainfy', 'cdsl-cv-aic-chainfy', 300, { data: { labels: yrs.map(fy => `${fy} bill`), datasets: ds },
    options: { responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, scales: {
      y: { position: 'left', title: { display: true, text: 'Cr' }, beginAtZero: true },
      y1: { position: 'right', title: { display: true, text: '₹ Cr' }, grid: { drawOnChartArea: false }, beginAtZero: true },
      x: { grid: { display: false } } } } });
}
function cdslVAicRegression() {
  const e = CDSL_V.ev.m1_regression;
  if (!e) return;
  const pts = e.points.map(p => ({ x: p.x_nifty500_trailing_return_to_prior_qe, y: p.y_holder_growth_qoq }));
  const xs = pts.map(p => p.x), lo = Math.min(...xs), hi = Math.max(...xs);
  const line = (a, b) => [{ x: lo, y: a + b * lo }, { x: hi, y: a + b * hi }];
  const ds = [{ type: 'scatter', label: 'Quarters', data: pts, backgroundColor: RX.model, pointRadius: 4 },
    { type: 'line', label: 'Fit', data: line(e.a, e.b), borderColor: RX.ink, borderWidth: 2, pointRadius: 0, parsing: false }];
  if (CDSL_V.sc && (cdslVLev('s', 'a') !== cdslVLev('b', 'a') || cdslVLev('s', 'b') !== cdslVLev('b', 'b'))) {
    ds.push({ type: 'line', label: 'Fit, scenario', data: line(cdslVLev('s', 'a'), cdslVLev('s', 'b')), borderColor: RX.rev, borderDash: [5, 4], borderWidth: 2, pointRadius: 0, parsing: false });
  }
  const pct = v => `${(v * 100).toFixed(0)}%`;
  rxChart('brk-cdsl-aic-reg', 'cdsl-cv-aic-reg', 300, { data: { datasets: ds }, options: { responsive: true, maintainAspectRatio: false, parsing: false,
    scales: { x: { type: 'linear', title: { display: true, text: e.x_label }, ticks: { callback: pct } }, y: { title: { display: true, text: 'Holder growth QoQ' }, ticks: { callback: pct } } },
    plugins: { tooltip: { callbacks: { label: c => `${c.dataset.label}: x ${(c.parsed.x * 100).toFixed(1)}%, y ${(c.parsed.y * 100).toFixed(2)}%` } } } } });
}
function cdslVAicCompare() {
  const yrs = cdslVAicBillYears(), ev = CDSL_V.ev, sc = CDSL_V.sc;
  const m1bt = {}, m2bt = {};
  ((ev.m1_backtest || {}).rows || []).forEach(r => { m1bt[r.bill_fy] = r.pred_folios; });
  (((ev.m2_backtest || {}).bases || {}).monthly || { backtest: [] }).backtest.filter(r => r.rule === 'a_last').forEach(r => { m2bt[r.bill_fy] = r.folios; });
  const proj = (mode, fy, which) => cdslVYearNum(fy) <= 27 ? null : which === 1 ? cdslVM1(mode, fy).folios : cdslVM2(mode)[fy].folios;
  const m1 = yrs.map(fy => cdslVYearNum(fy) <= 27 ? (m1bt[fy] != null ? m1bt[fy] : null) : proj('b', fy, 1));
  const m2 = yrs.map(fy => cdslVYearNum(fy) <= 27 ? (m2bt[fy] != null ? m2bt[fy] : null) : (CDSL_V.ok ? proj('b', fy, 2) : null));
  const ds = [{ type: 'bar', label: 'Billed folios, actual (Cr)', data: yrs.map(fy => cdslVYearNum(fy) <= 27 ? cdslVG('b', 17, 'Q4' + fy) : null), backgroundColor: RX.light, borderWidth: 0 },
    cdslVLine('Method 1 (market holders)', m1, RX.model, { pointRadius: 4 }), cdslVLine('Method 2 (BO accounts)', m2, RX.rev, { pointRadius: 4 })];
  if (sc) {
    ds.push(cdslVLine('M1, scenario', yrs.map(fy => proj('s', fy, 1)), RX.model, { borderDash: [4, 3], pointRadius: 4, pointStyle: 'rectRot' }));
    ds.push(cdslVLine('M2, scenario', yrs.map(fy => (CDSL_V.ok && cdslVYearNum(fy) > 27) ? cdslVM2('s')[fy].folios : null), RX.rev, { borderDash: [4, 3], pointRadius: 4, pointStyle: 'rectRot' }));
  }
  rxChart('brk-cdsl-aic-cmp', 'cdsl-cv-aic-cmp', 300, { data: { labels: yrs.map(fy => `${fy} bill`), datasets: ds },
    options: { responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, scales: { y: { title: { display: true, text: 'Billed folios, Cr' }, beginAtZero: true }, x: { grid: { display: false } } } } });
}

function cdslVBacktestRows(rows) {
  return rows.map(r => `<tr><td class="rx-l">${r.bill_fy}</td><td>${cdslVNum(r.pred_folios, 2)}</td><td>${cdslVNum(r.actual_folios, 2)}</td><td>${cdslVPct(r.folio_error)}</td>
    <td>${cdslVNum(r.pred_aic, 1)}</td><td>${cdslVNum(r.reported_aic, 1)}</td><td>${cdslVPct(r.aic_error)}</td></tr>`).join('');
}
function cdslVAicEvidence() {
  const ev = CDSL_V.ev, reg = ev.m1_regression, cor = ev.m1_correlations, kby = ev.m1_k_by_year, bt = ev.m1_backtest, tk = ev.m1_trended_k, m2b = ev.m2_backtest, m2k = ev.m2_k_by_year;
  const panels = [];
  if (reg) panels.push(rxPanel({ title: 'Nifty 500 return vs next-quarter holder growth', meta: `a ${cdslVPct(reg.a, 2)} · b ${fmtNum(reg.b, 3)} · R² ${fmtNum(reg.r2, 2)} · n ${reg.n}`,
    body: `${rxCanvas('cdsl-cv-aic-reg')}${rxLegend([{ label: 'Quarter', color: RX.model, kind: 'dot' }, { label: 'Fit: a + b × return', color: RX.ink, kind: 'line' }])}`,
    foot: cdslVFoot([], ['m1_regression']), how: cdslVHow('Each dot is a quarter: the Nifty 500 return over the four quarters to the <b>prior</b> quarter-end (x) and market-wide holder growth in the quarter (y). The line is the least-squares fit the engine publishes; the projection grows holders by a + b × that return.') }));
  if (cor) panels.push(rxPanel({ title: 'Correlations', meta: 'cached workbook values, evidence only', body: `<div class="rx-scroll"><table class="rx-table"><thead><tr><th class="rx-l">Pair</th><th>Correlation</th><th>Cell</th></tr></thead><tbody>
    ${cor.rows.map(r => `<tr><td class="rx-l cdsl-wrap-cell">${escHtml(r.label)}</td><td>${fmtNum(r.value, 2)}</td><td>${escHtml(r.cell)}</td></tr>`).join('')}</tbody></table></div>`, foot: cdslVFoot([], ['m1_correlations']) }));
  if (kby) panels.push(rxPanel({ title: 'm and k by year', meta: `k grew ${cdslVPct(kby.k_growth_last, 2)} in the last year`, body: `<div class="rx-scroll"><table class="rx-table"><thead><tr><th class="rx-l">Average of</th><th>Avg holders, Cr</th><th>Billed folios, Cr</th><th>m (folios ÷ holders)</th><th>CDSL share</th><th>k (m ÷ share)</th></tr></thead><tbody>
    ${kby.rows.map(r => `<tr><td class="rx-l">${r.avg_fy}</td><td>${cdslVNum(r.avg_holders_cr, 2)}</td><td>${cdslVNum(r.billed_folios_cr, 2)}</td><td>${r.m == null ? '—' : fmtNum(r.m, 4)}</td><td>${cdslVPct(r.share, 2)}</td><td>${r.k == null ? '—' : fmtNum(r.k, 4)}</td></tr>`).join('')}</tbody></table></div>
    <p class="rx-foot">${escHtml(kby.note || '')}</p>`, foot: cdslVFoot([], ['m1_k_by_year']) }));
  if (bt) panels.push(rxPanel({ title: 'Walk-forward back-test, Method 1', meta: `mean absolute error ${cdslVPct(bt.mae_folios)} on folios, ${cdslVPct(bt.mae_aic)} on AIC`, body: `<div class="rx-scroll"><table class="rx-table"><thead><tr><th class="rx-l">Bill</th><th>Predicted folios, Cr</th><th>Actual, Cr</th><th>Error</th><th>Predicted AIC</th><th>Reported AIC</th><th>Error</th></tr></thead><tbody>${cdslVBacktestRows(bt.rows)}</tbody></table></div>
    <p class="rx-foot">${escHtml(bt.note || '')}</p>
    ${tk ? `<div class="rx-table-cap">Trended k: <code>${escHtml(tk.rule)}</code></div><div class="rx-scroll"><table class="rx-table"><thead><tr><th class="rx-l">Bill</th><th>Predicted folios, Cr</th><th>Actual, Cr</th><th>Error</th></tr></thead><tbody>
    ${tk.rows.map(r => `<tr><td class="rx-l">${r.bill_fy}</td><td>${cdslVNum(r.pred_folios, 2)}</td><td>${cdslVNum(r.actual_folios, 2)}</td><td>${cdslVPct(r.error)}</td></tr>`).join('')}</tbody></table></div>` : ''}`,
    foot: cdslVFoot([], ['m1_backtest', 'm1_trended_k']) }));
  const m2t = base => { const b = ((m2b || {}).bases || {})[base]; return !b ? '' : `<div class="rx-scroll"><table class="rx-table"><thead><tr><th class="rx-l">Rule</th><th class="rx-l">Bill</th><th>k (folios per account)</th><th>Avg accounts, lakh</th><th>Folios, Cr</th><th>Actual, Cr</th><th>Error</th><th>AIC</th><th>Reported</th><th>Error</th></tr></thead><tbody>
    ${b.backtest.map(r => `<tr><td class="rx-l">${r.rule}</td><td class="rx-l">${r.bill_fy}</td><td>${fmtNum(r.k, 3)}</td><td>${cdslVNum(r.avg, 0)}</td><td>${cdslVNum(r.folios, 2)}</td><td>${cdslVNum(r.actual_folios, 2)}</td><td>${cdslVPct(r.folio_error)}</td><td>${cdslVNum(r.aic, 1)}</td><td>${cdslVNum(r.reported_aic, 1)}</td><td>${cdslVPct(r.aic_error)}</td></tr>`).join('')}</tbody></table></div>`; };
  if (m2b) panels.push(rxPanel({ title: 'Back-test, Method 2 (BO accounts)', meta: 'monthly basis, then quarter-end basis', body: `<div class="rx-table-cap">Monthly basis (default): average of the 12 monthly intervals</div>${m2t('monthly')}<div class="rx-table-cap">Quarter-end basis: mean of Jun, Sep, Dec, Mar</div>${m2t('quarter_end')}<p class="rx-foot">${escHtml(m2b.note || '')} Rules: a = last k, b = 4-year mean, c = trend.</p>`, foot: cdslVFoot([], ['m2_backtest']) }));
  if (m2k) panels.push(rxPanel({ title: 'Folios per BO account by year', body: `<div class="rx-scroll"><table class="rx-table"><thead><tr><th class="rx-l">Average of</th><th>Monthly basis</th><th>Quarter-end basis</th></tr></thead><tbody>
    ${m2k.rows.map(r => `<tr><td class="rx-l">${r.avg_fy}</td><td>${fmtNum(r.k_monthly, 3)}</td><td>${fmtNum(r.k_quarter_end, 3)}</td></tr>`).join('')}</tbody></table></div>`, foot: cdslVFoot([], ['m2_k_by_year']) }));
  return `<div class="cdsl-stack">${panels.join('')}</div>
    <p class="rx-foot">Not built yet, no published payload: up-quarter vs down-quarter holder growth, organic vs new-listing growth, the monthly implied-folios cross-check, the monthly BO-accounts chart and why active accounts were rejected.</p>`;
}
function cdslVAicMethodology() {
  const L = CDSL_V.defLevers, v = CDSL_V.doc.levers.nifty_view, q = Object.keys(v);
  return `<div class="cdsl-steps"><ol>
    <li><b>Tariff.</b> ₹ ${fmtNum(L.tariff, 0)} a year per folio, billed in April on the previous FY's average folios and booked evenly over the four quarters.</li>
    <li><b>Market holders.</b> Quarter-end holders across all listed companies (shareholder database, cleaned of spikes, half-yearly filers filled): ${cdslVNum(cdslVG('b', 13, 'Q2FY27'), 2)} Cr at Sep-26.</li>
    <li><b>Growth.</b> Holder growth in a quarter = a + b × Nifty 500 return over the 12 months to the prior quarter-end: a ${cdslVPct(L.a, 2)}, b ${fmtNum(L.b, 3)} (R² ${fmtNum(L.r2, 2)}, ${L.n_regression_points} quarters).</li>
    <li><b>Nifty view.</b> The main toggle: ${cdslVPct(v[q[0]])} a quarter to Q4 FY28, ${cdslVPct(v[q[q.length - 1]])} after (the workbook).</li>
    <li><b>FY average.</b> (½ × opening March + June + September + December + ½ × closing March) ÷ 4.</li>
    <li><b>Billed folios.</b> Previous FY average holders × CDSL share (${cdslVPct(L.share, 2)}) × k (${fmtNum(L.k, 4)} for FY26, growing ${cdslVPct(L.k_growth, 2)} a year from the FY28 bill).</li>
    <li><b>AIC.</b> Billed folios × ₹ ${fmtNum(L.tariff, 0)} + residual (₹ ${fmtNum(L.residual, 2)} Cr); each quarter is a quarter of the year. FY27 AIC is H1 × 2 because the FY27 bill is already raised.</li></ol>
    <p><b>Method 2</b> (BO accounts): bill of FY t+1 = average CDSL BO accounts over FY t × folios per account (last / 4-year mean / trend), × ₹ ${fmtNum(L.tariff, 0)} + the same residual. Projected month-ends are a Tusk assumption (industry accounts growing at the online-data rate, CDSL at its share), pending AB.</p></div>`;
}
function cdslVM2Table() {
  if (!CDSL_V.ok) return '<div class="rx-empty">Method 2 projections need the engine mirror, which differs from the published run.</div>';
  const fy = ['FY28', 'FY29', 'FY30'], tar = m => cdslVLev(m, 'tariff'), res = m => cdslVLev(m, 'residual');
  const rows = [
    { label: 'Average CDSL BO accounts, lakh', d: 0, get: (p, m) => cdslVM2(m)[p].avg_accounts },
    { label: 'Folios per account (k)', d: 3, get: (p, m) => cdslVM2(m)[p].k },
    { label: 'Billed folios, Cr', d: 2, get: (p, m) => cdslVM2(m)[p].folios },
    { label: 'Folios × ₹ per folio', d: 1, get: (p, m) => cdslVM2(m)[p].folios * tar(m) },
    { label: 'Residual', d: 1, get: (p, m) => res(m) },
    { label: '<b>AIC</b>', d: 1, get: (p, m) => cdslVM2(m)[p].aic }];
  return cdslVTable(fy.map(f => ({ p: f, label: f, tag: 'estimate' })), rows, { first: 'Bill year' });
}
function cdslVPlRow() {
  const cols = cdslVFyCols(CDSL_V_FYS);
  return cdslVTable(cols, [{ label: `AIC in the P&L (${{ m1: 'Method 1', m2: 'Method 2', avg: 'average' }[cdslVSwitch('aic_source')] || 'Method 1'})`, d: 1, get: (p, m) => cdslVG(m, 23, p) }]);
}
function cdslVBuildAic() {
  const src = cdslVSwitch('aic_source'), srcSeg = CDSL_V.ok ? `<div class="cdsl-ctl"><div><div class="rx-lbl">AIC used in the P&L</div>${rxSeg('cdslSrc', CDSL_V_AIC_SOURCES, src, 'AIC used in the P&L')}</div></div>` : '';
  const lead = rxAlert('Method names: the dashboard\'s <b>Method 1</b> is the market-holders method (the workbook calls it "Method 2"); <b>Method 2</b> is the BO-accounts method (the workbook\'s "method 1"). Method 1 feeds the P&L unless you pick otherwise.', 'info');
  const fy = cdslVFyCols(CDSL_V_FYS);
  const proj = `<h3 class="cdsl-h3">Method 1: market holders</h3>${cdslVAicKpis()}
    ${rxPanel({ title: 'Which AIC the P&L uses', right: srcSeg, body: cdslVPlRow(), foot: cdslVFoot([23]), how: cdslVHow('The P&L line is the published row 23: a quarter of the year\'s AIC. Method 2 and the average replace Method 1 from the FY28 bill (the FY27 bill is already raised).') })}
    <div class="cdsl-grid2">${rxPanel({ title: 'Quarterly chain: Nifty 500 → market holders', body: `${rxCanvas('cdsl-cv-aic-chainq')}${rxLegend([{ label: 'Nifty 500', color: RX.grey, kind: 'line' }, { label: 'Market holders, Cr', color: RX.model, kind: 'line' }].concat(CDSL_V.sc ? [{ label: 'Scenario', color: RX.rev, kind: 'line' }] : []))}<p class="rx-chart-note">Dashed from Q3 FY27 (view, not reported).</p>`, foot: cdslVFoot([11, 13]) })}
    ${rxPanel({ title: 'Yearly chain: average holders → billed folios → AIC', body: `${rxCanvas('cdsl-cv-aic-chainfy')}${rxLegend([{ label: 'Average holders, previous FY', color: RX.light }, { label: 'Billed folios', color: RX.model }, { label: 'AIC', color: RX.rev, kind: 'line' }])}
      <p class="rx-chart-note"><b>Lag:</b> a 12-month Nifty 500 return moves holders the next quarter; the average holders of FY t set the folios billed in April of FY t+1; that bill is booked evenly over FY t+1. Each bar group is the bill year.</p>`, foot: cdslVFoot([15, 17, 20]) })}</div>
    ${rxPanel({ title: 'Method 1 by bill year', meta: 'FY27 bill is the actual bill; FY27 AIC = H1 × 2', body: cdslVTable(fy, cdslVAicRows(), { first: 'Bill year' }), foot: cdslVFoot([15, 17, 18, 19, 20, 21]), how: cdslVHow('Billed folios = average holders of the previous FY × CDSL share × k; AIC = billed folios × ₹ per folio + residual. Edit the Nifty view, a, b, share, k growth, residual or ₹ per folio in Inputs.') })}
    <h3 class="cdsl-h3">Method 2: BO accounts</h3>
    ${rxPanel({ title: 'Method 2 by bill year', meta: 'not in the published run: computed by the engine mirror', body: cdslVM2Table(), foot: 'Source: engine mirror (js/35-cdsl-model.js, tested against the engine) on the published inputs; projected month-ends are a Tusk assumption pending AB.', how: cdslVHow('Average CDSL BO accounts over the FY (monthly basis) × folios per account (last, 4-year mean or trend: Inputs) gives the folios billed the next April; AIC = folios × ₹ per folio + residual.') })}
    ${rxPanel({ title: 'Method 1 vs Method 2 vs billed folios', body: `${rxCanvas('cdsl-cv-aic-cmp')}${rxLegend([{ label: 'Billed folios, actual', color: RX.light }, { label: 'Method 1', color: RX.model, kind: 'line' }, { label: 'Method 2', color: RX.rev, kind: 'line' }])}<p class="rx-chart-note">Up to the FY27 bill: back-test predictions (monthly basis, last k); from the FY28 bill: projections.</p>`, foot: cdslVFoot([17], ['m1_backtest', 'm2_backtest']) })}`;
  return cdslVShell('aic', lead, proj, cdslVAicMethodology(), cdslVAicEvidence());
}
function cdslVDrawAic() {
  cdslVAicChainQ(); cdslVAicChainFy(); cdslVAicRegression();
  try { cdslVAicCompare(); } catch (err) { console.error('CDSL model: comparison chart failed', err); }
}

// ── tab 2: Transaction income ────────────────────────────────────────────────
function cdslVTxnAux(mode, row, q) { const t = cdslVAux(mode).txn; return t && t[row] ? t[row][q] : null; }
function cdslVBuildTxn() {
  const lead = rxAlert('The Q3 FY27 figure is the workbook\'s typed nowcast, ₹ ' + fmtNum(cdslVLev('b', 'txn_q3fy27_nowcast'), 2) + ' Cr, until the live-nowcast switch. The day-by-day tracker is the existing CDSL view (button on the chart).', 'info');
  const kpis = rxKpis(CDSL_V_FYS.map(fy => {
    const v = cdslVG('s', 24, fy), vb = cdslVG('b', 24, fy), pv = cdslVG('s', 24, cdslVPrevFy(fy));
    return cdslVKpi(`${fy} transaction charges, ₹ Cr`, v, vb, `${rxSignedPct(cdslVYoy(v, pv))} YoY`);
  }), 'Transaction charges');
  const qc = CDSL_V_EST_Q.map(q => ({ p: q, label: cdslVLabel(q), tag: cdslVTag(24, q) }));
  const aux = (row, d, label) => ({ label, d, get: (p, m) => cdslVTxnAux(m, row, p) });
  const qrows = [aux(16, 1, 'CDSL BO accounts, mn'), aux(17, 3, 'Debits per account in the quarter'), aux(18, 1, 'Debits, mn'),
    { label: '<b>Transaction charges</b>', d: 1, get: (p, m) => cdslVG(m, 24, p) }];
  const frows = [{ label: '<b>Transaction charges</b>', d: 1, get: (p, m) => cdslVG(m, 24, p) },
    { label: 'YoY', pct: true, d: 1, get: (p, m) => cdslVYoy(cdslVG(m, 24, p), cdslVG(m, 24, cdslVPrevFy(p))) },
    { label: 'BO accounts at year-end, mn', d: 1, get: (p, m) => cdslVG(m, 62, 'Q4' + p) / 10 }];
  const tracker = `<button type="button" class="rx-btn" data-cdsl="tracker">Open the daily transaction tracker</button>`;
  const proj = `${kpis}
    ${rxPanel({ title: 'Quarterly transaction charges', right: tracker, body: `${rxCanvas('cdsl-cv-txn-q')}${rxLegend([{ label: 'Actual', color: RX.ink }, { label: 'Estimate', color: RX.model }].concat(CDSL_V.sc ? [{ label: 'Scenario', color: RX.rev }] : []))}`, foot: cdslVFoot([24]) })}
    ${rxPanel({ title: 'Forecast by quarter', meta: 'accounts × debits per account × ₹ per debit', body: cdslVTable(qc, qrows, { first: 'Quarter' }), foot: cdslVFoot([24, 62], ['txn_calibration']) + ' Accounts, debits per account and debits come from the engine mirror (the published run carries charges and BO accounts).',
      how: cdslVHow('Charges = CDSL BO accounts × debits per account × ₹ per debit. Debits per account = the same quarter last year × (1 + drift); the drift is half the average year-on-year change of the last four reported quarters. Q3 FY27 is the typed nowcast, back-solved to debits.') })}
    ${rxPanel({ title: 'Forecast by financial year', body: cdslVTable(cdslVFyCols(CDSL_V_FYS), frows, { first: 'Financial year' }), foot: cdslVFoot([24, 62]) })}`;
  const L = CDSL_V.doc.levers, T = CDSL_V.model, nc = T.txn_nowcast, cal = (CDSL_V.ev.txn_calibration || { rows: [] }).rows;
  const meth = `<div class="cdsl-steps"><ol>
    <li><b>Reported quarters:</b> debits = charges × 10 ÷ ₹ per debit; debits per account = debits ÷ accounts.</li>
    <li><b>Drift.</b> The average year-on-year change in debits per account over the last four reported quarters is ${cdslVPct(L.txn_drift_raw, 2)}; the workbook applies ${cdslVPct(L.txn_drift, 2)} a year (÷ ${T.typed_in_formula.txn_drift_divisor}, typed).</li>
    <li><b>Forward quarters.</b> Debits per account = same quarter last year × (1 + drift); × accounts × ₹ ${fmtNum(L.txn_rs_per_debit, 2)} per debit.</li>
    <li><b>Q3 FY27 nowcast.</b> ₹ ${fmtNum(nc.qtd_txn_cr, 2)} Cr to date over ${nc.regular_sessions_done} regular sessions (plus ₹ ${fmtNum(nc.muhurat_cr, 2)} Cr of Muhurat), ${nc.regular_sessions_left} sessions to go: quarter estimate ₹ ${fmtNum(L.txn_q3fy27_nowcast, 2)} Cr.</li></ol></div>`;
  const evid = `<div class="cdsl-stack">${rxPanel({ title: 'Debits per account by quarter', body: `${rxCanvas('cdsl-cv-txn-dpa')}${rxLegend([{ label: 'Reported', color: RX.ink, kind: 'line' }, { label: 'Projected', color: RX.model, kind: 'dash' }].concat(CDSL_V.sc ? [{ label: 'Scenario', color: RX.rev, kind: 'dash' }] : []))}`, foot: cdslVFoot([], ['txn_calibration']) })}
    ${rxPanel({ title: 'Calibration: reported quarters', meta: `₹ ${fmtNum((CDSL_V.ev.txn_calibration || {}).rs_per_debit || 0, 2)} per debit`, body: `<div class="rx-scroll"><table class="rx-table"><thead><tr><th class="rx-l">Quarter</th><th>Charges, ₹ Cr</th><th>Debits, mn</th><th>Accounts, mn</th><th>Debits per account</th><th>YoY</th></tr></thead><tbody>
      ${cal.map(r => `<tr><td class="rx-l">${cdslVLabel(r.quarter)}</td><td>${cdslVNum(r.charges, 1)}</td><td>${cdslVNum(r.debits, 1)}</td><td>${cdslVNum(r.accounts_mn, 1)}</td><td>${fmtNum(r.debits_per_account, 3)}</td><td>${r.yoy == null ? '—' : rxSignedPct(r.yoy)}</td></tr>`).join('')}</tbody></table></div>`, foot: cdslVFoot([24, 62], ['txn_calibration']) })}
    </div><p class="rx-foot">Not built yet, no published payload: back-test misses for Q1 and Q2 FY27 and revenue per trade by exchange.</p>`;
  return cdslVShell('txn', lead, proj, meth, evid);
}
function cdslVDrawTxn() {
  const qs = CDSL_V_ALL_Q, col = (q, i) => cdslVTag(24, q) === 'actual' ? RX.ink : RX.model;
  const ds = [{ type: 'bar', label: 'Transaction charges (₹ Cr)', data: qs.map(q => cdslVG('b', 24, q)), backgroundColor: qs.map(col), borderWidth: 0 }];
  if (CDSL_V.sc) ds.push(cdslVLine('Scenario', qs.map(q => cdslVTag(24, q) === 'actual' ? null : cdslVG('s', 24, q)), RX.rev, { pointRadius: 3 }));
  rxChart('brk-cdsl-txn-q', 'cdsl-cv-txn-q', 280, { data: { labels: qs.map(cdslVLabel), datasets: ds },
    options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true, title: { display: true, text: '₹ Cr' } }, x: { grid: { display: false }, ticks: { autoSkip: true, maxTicksLimit: 12, maxRotation: 60 } } } } });
  const cal = (CDSL_V.ev.txn_calibration || { rows: [] }).rows, last = cal.length - 1;
  const labels = cal.map(r => r.quarter).concat(CDSL_V_EST_Q), rep = cal.map(r => r.debits_per_account).concat(CDSL_V_EST_Q.map(() => null));
  const proj = mode => cal.map((r, i) => i === last ? r.debits_per_account : null).concat(CDSL_V_EST_Q.map(q => cdslVTxnAux(mode, 17, q)));
  const dl = [cdslVLine('Reported', rep, RX.ink, { pointRadius: 3 }), cdslVLine('Projected', proj('b'), RX.model, { borderDash: [5, 4], pointRadius: 2 })];
  if (CDSL_V.sc) dl.push(cdslVLine('Scenario', proj('s'), RX.rev, { borderDash: [5, 4], pointRadius: 2 }));
  rxChart('brk-cdsl-txn-dpa', 'cdsl-cv-txn-dpa', 260, { type: 'line', data: { labels: labels.map(cdslVLabel), datasets: dl },
    options: { responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, scales: { y: { title: { display: true, text: 'Debits per account' } }, x: { grid: { display: false }, ticks: { autoSkip: true, maxTicksLimit: 12, maxRotation: 60 } } } } });
}

// ── drawer ───────────────────────────────────────────────────────────────────
function cdslVField(f) {
  return `<div class="rx-field cdsl-fld" data-cdsl-fld="${f.key}"><label>${f.label}</label>
    <span class="cdsl-inwrap"><input class="rx-in rx-num-in" type="number" inputmode="decimal" step="${f.step}" data-cdsl-lever="${f.key}" aria-label="${escHtml(f.label)}"><span class="brk-val-unit">${f.unit}</span></span></div>`;
}
function cdslVDrawerHtml() {
  const grp = g => CDSL_V_FIELDS.filter(f => f.group === g).map(cdslVField).join('');
  const nifty = CDSL_V_EST_Q.map(q => `<label class="cdsl-nq">${cdslVLabel(q).replace(' ', '&nbsp;')}<input class="rx-in rx-num-in" type="number" step="0.1" inputmode="decimal" data-cdsl-nifty="${q}" aria-label="Nifty 500 QoQ, ${cdslVLabel(q)}"></label>`).join('');
  return `<p class="rx-drawer-note">Changes re-run the model in your browser and show as Scenario on every tab. Nothing is saved to the server.</p>
    <div class="cdsl-dacts"><button type="button" class="rx-btn" data-cdsl="reset">Reset to base</button></div>
    <div class="rx-drawer-sec"><h3 class="cdsl-h3">AIC · Method 1</h3>
      <div class="rx-lbl">Nifty 500 QoQ per quarter, %</div><div class="cdsl-nifty">${nifty}</div>
      <div class="cdsl-presets">${CDSL_V_NIFTY_PRESETS.map(([k, l]) => `<button type="button" class="rx-btn" data-cdsl-preset="${k}">${l}</button>`).join('')}</div>${grp('m1')}</div>
    <div class="rx-drawer-sec"><h3 class="cdsl-h3">AIC · Method 2 and the P&L</h3>
      <div class="rx-lbl">AIC used in the P&L</div>${rxSeg('cdslDrSrc', CDSL_V_AIC_SOURCES, 'm1', 'AIC used in the P&L')}
      <div class="rx-lbl">Folios per account</div>${rxSeg('cdslDrK', CDSL_V_K_CHOICES, 'last', 'Folios per account choice')}${grp('m2')}</div>
    <div class="rx-drawer-sec"><h3 class="cdsl-h3">Transaction income</h3>${grp('txn')}</div>`;
}
function cdslVNiftyPreset(kind) {
  const def = CDSL_V.defLevers.nifty_view, out = {};
  CDSL_V_EST_Q.forEach((q, i) => { out[q] = kind === 'ab' ? def[q] : kind === 'flat' ? 0 : kind === 'up5' ? 0.05 : (i < 4 ? -0.03 : 0.03); });
  return out;
}
function cdslVSyncDrawer() {
  if (typeof rxDrawerOpen !== 'function' || !rxDrawerOpen()) return;
  const body = rxDrawerBody(), S = CDSL_V, eff = Object.assign({}, S.defLevers, S.scen.levers), act = document.activeElement;
  body.querySelectorAll('[data-cdsl-lever]').forEach(el => {
    const f = CDSL_V_FIELDS.find(x => x.key === el.dataset.cdslLever);
    if (el !== act) el.value = (eff[f.key] * f.scale).toFixed(f.dp);
    el.closest('.cdsl-fld').classList.toggle('cdsl-changed', cdslVHas(S.scen.levers, f.key));
  });
  const nv = eff.nifty_view, dv = S.defLevers.nifty_view;
  body.querySelectorAll('[data-cdsl-nifty]').forEach(el => {
    const q = el.dataset.cdslNifty;
    if (el !== act) el.value = (nv[q] * 100).toFixed(2);
    el.closest('.cdsl-nq').classList.toggle('cdsl-changed', !cdslVSame(nv[q], dv[q]));
  });
  const press = (group, val) => { const seg = body.querySelector(`[data-rx-seg="${group}"]`); if (seg) seg.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.value === val))); };
  press('cdslDrSrc', cdslVSwitch('aic_source')); press('cdslDrK', cdslVSwitch('m2_k_choice'));
}
function cdslVHas(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
function cdslVOpenDrawer() {
  if (!CDSL_V.ok) return;
  const body = openRxDrawer({ title: 'Inputs · scenario', body: cdslVDrawerHtml() });
  body.addEventListener('change', e => {
    const el = e.target;
    if (el.dataset.cdslLever) {
      const f = CDSL_V_FIELDS.find(x => x.key === el.dataset.cdslLever), v = parseFloat(el.value);
      if (!isFinite(v)) { cdslVSyncDrawer(); return; }
      cdslVSetLever(f.key, v / f.scale);
    } else if (el.dataset.cdslNifty) {
      const v = parseFloat(el.value);
      if (!isFinite(v)) { cdslVSyncDrawer(); return; }
      const cur = Object.assign({}, CDSL_V.scen.levers.nifty_view || CDSL_V.defLevers.nifty_view);
      cur[el.dataset.cdslNifty] = v / 100;
      cdslVSetLever('nifty_view', cur);
    } else return;
    cdslVApply();
  });
  body.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.cdsl === 'reset') cdslVReset();
    else if (b.dataset.cdslPreset) { cdslVSetLever('nifty_view', cdslVNiftyPreset(b.dataset.cdslPreset)); cdslVApply(); }
  });
  rxOnSeg(body, 'cdslDrSrc', v => { cdslVSetSwitch('aic_source', v); cdslVApply(); });
  rxOnSeg(body, 'cdslDrK', v => { cdslVSetSwitch('m2_k_choice', v); cdslVApply(); });
  cdslVSyncDrawer();
}

// ── render and shell ─────────────────────────────────────────────────────────
function cdslVSection(tab) { return brokerSection(CDSL_V_ID, tab); }
function cdslVWire(el) {
  if (!el || el.dataset.cdslWired) return;
  el.dataset.cdslWired = '1';
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-cdsl]');
    if (!b) return;
    if (b.dataset.cdsl === 'inputs') cdslVOpenDrawer();
    else if (b.dataset.cdsl === 'reset') cdslVReset();
    else if (b.dataset.cdsl === 'tracker') switchExchange('broker:cdsl');
  });
  el.addEventListener('toggle', e => { const d = e.target; if (d.dataset && d.dataset.cdslDet) CDSL_V.open[d.dataset.cdslDet] = d.open; }, true);
}
function cdslVRenderTab(tab) {
  const el = cdslVSection(tab);
  if (!el) return;
  const build = { aic: cdslVBuildAic, txn: cdslVBuildTxn }[tab];
  el.innerHTML = build ? build() : cdslVPlaceholder((CDSL_V_TABS.find(t => t.id === tab) || {}).label || tab);
  cdslVWire(el);
  if (tab === 'aic') rxOnSeg(el, 'cdslSrc', v => { cdslVSetSwitch('aic_source', v); cdslVApply(); });
}
function cdslVDraw(tab) {
  try { ({ aic: cdslVDrawAic, txn: cdslVDrawTxn }[tab] || (() => {}))(); } catch (err) { console.error(`CDSL model: ${tab} charts failed`, err); }
}
function cdslVRender() { CDSL_V_TABS.forEach(t => { cdslVRenderTab(t.id); cdslVDraw(t.id); }); }
function cdslVMeta() {
  const r = CDSL_V && CDSL_V.run;
  if (!r) return { quarter: '—', updated: 'no run yet' };
  const first = CDSL_V_EST_Q.find(q => cdslVTag(24, q) === 'estimate') || CDSL_V_EST_Q[0];
  return { quarter: cdslVLabel(first), updated: fmtLongDate(r.as_of), updatedTitle: `Parity run of the 4 Dec 2026 workbook, engine ${r.engine_version}` };
}

registerBrokerView({
  id: CDSL_V_ID,
  label: 'CDSL model',
  tabs: CDSL_V_TABS,
  titles: { aic: 'CDSL model: annual issuer charges (AIC)', txn: 'CDSL model: transaction income', pl: 'CDSL model: consolidated P&L' },
  load: owns => cdslVLoad(owns),
  build: cdslVRender,
  onShow: tab => cdslVDraw(tab),
  meta: cdslVMeta,
});
