// dashboard/js/35-cdsl.js — Brokers → "CDSL model": the engine's published CDSL run (/api/cdsl) as seven tabs. The tabs: AIC, Transaction income, IPO income,
// CAS, Cost drivers, Consolidated P&L and Valuation. Every number shown is a published line (sb_cdsl_model_lines),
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
  { key: 'ipo_growth_fy27', label: 'Main-board IPO count growth, FY27', unit: '%', scale: 100, step: 0.5, dp: 2, group: 'ipo' },
  { key: 'ipo_growth_after', label: 'IPO count growth a year, FY28 to FY30', unit: '%', scale: 100, step: 0.5, dp: 2, group: 'ipo' },
  { key: 'ipo_base', label: 'Base income a quarter', unit: '₹ Cr', scale: 1, step: 0.1, dp: 2, group: 'ipo' },
  { key: 'ipo_slope', label: 'Slope: ₹ Cr per IPO per 1,000 lakh accounts', unit: '₹ Cr', scale: 1, step: 0.01, dp: 4, group: 'ipo' },
  { key: 'ipo_fee_per_record', label: 'Demerger fee per record', unit: '₹', scale: 1, step: 0.5, dp: 2, group: 'ipo' },
  { key: 'ipo_appetite.FY27', label: 'Appetite factor, FY27', unit: '×', scale: 1, step: 0.05, dp: 2, group: 'ipo' },
  { key: 'ipo_appetite.FY28', label: 'Appetite factor, FY28', unit: '×', scale: 1, step: 0.05, dp: 2, group: 'ipo' },
  { key: 'ipo_appetite.FY29', label: 'Appetite factor, FY29', unit: '×', scale: 1, step: 0.05, dp: 2, group: 'ipo' },
  { key: 'ipo_appetite.FY30', label: 'Appetite factor, FY30', unit: '×', scale: 1, step: 0.05, dp: 2, group: 'ipo' },
  { key: 'ecas_growth', label: 'e-CAS growth on the same quarter last year', unit: '%', scale: 100, step: 0.5, dp: 2, group: 'cas' },
  { key: 'evoting_growth', label: 'e-voting growth on the same quarter last year', unit: '%', scale: 100, step: 0.5, dp: 2, group: 'cas' },
  { key: 'other_operating', label: 'Other operating income a quarter', unit: '₹ Cr', scale: 1, step: 0.1, dp: 2, group: 'cas' },
  { key: 'employee_growth.H2FY27', label: 'Employee cost growth YoY, H2 FY27', unit: '%', scale: 100, step: 0.5, dp: 2, group: 'costs' },
  { key: 'it_growth.H2FY27', label: 'IT cost growth YoY, H2 FY27', unit: '%', scale: 100, step: 0.5, dp: 2, group: 'costs' },
  { key: 'admin_growth.H2FY27', label: 'Other admin growth YoY, H2 FY27', unit: '%', scale: 100, step: 0.5, dp: 2, group: 'costs' },
  { key: 'taper_employee_pp', label: 'Employee growth taper a year', unit: 'pp', scale: 100, step: 0.5, dp: 2, group: 'costs' },
  { key: 'taper_it_pp', label: 'IT growth taper a year', unit: 'pp', scale: 100, step: 0.5, dp: 2, group: 'costs' },
  { key: 'sebi_ipf_ratio', label: 'SEBI / IPF, share of operating revenue', unit: '%', scale: 100, step: 0.1, dp: 3, group: 'costs' },
  { key: 'tax_rate', label: 'Tax rate', unit: '%', scale: 100, step: 0.5, dp: 2, group: 'costs' },
  { key: 'shares_cr', label: 'Shares', unit: 'Cr', scale: 1, step: 0.1, dp: 2, group: 'costs' },
  { key: 'online_base', label: 'Online data: base a quarter', unit: '₹ Cr', scale: 1, step: 0.1, dp: 3, group: 'pl' },
  { key: 'online_slope', label: 'Online data: ₹ Cr per lakh net new accounts', unit: '₹ Cr', scale: 1, step: 0.01, dp: 4, group: 'pl' },
  { key: 'treasury_yield', label: 'Treasury yield a year', unit: '%', scale: 100, step: 0.1, dp: 2, group: 'pl' },
  { key: 'payout', label: 'Dividend payout of FY PAT', unit: '%', scale: 100, step: 0.5, dp: 2, group: 'pl' },
  { key: 'capex', label: 'Capex a year', unit: '₹ Cr', scale: 1, step: 0.5, dp: 2, group: 'pl' },
  // Driver model v2 (costs_v2): shown in the drawer only when the cost mode is v2; lever names carry the engine's v2_ prefix
  { key: 'v2_g_employee', label: 'Employee growth a year (D1), constant to FY30', unit: '%', scale: 100, step: 0.25, dp: 2, group: 'v2' },
  { key: 'v2_ipf_ratio', label: 'IPF ratio r (of PBT less investment income, D3)', unit: '%', scale: 100, step: 0.1, dp: 2, group: 'v2' },
  { key: 'v2_capex_cr_year', label: 'Cash capex a year (D4)', unit: '₹ Cr', scale: 1, step: 5, dp: 1, group: 'v2' },
  { key: 'v2_dep_delta', label: 'Depreciation rate delta', unit: '%', scale: 100, step: 0.5, dp: 2, group: 'v2' },
  { key: 'v2_sebi_pct_aic', label: 'SEBI annual fee, share of AIC', unit: '%', scale: 100, step: 0.1, dp: 2, group: 'v2' },
  { key: 'v2_dp_pct_aic', label: 'DP incentive, share of AIC', unit: '%', scale: 100, step: 0.1, dp: 2, group: 'v2' },
  { key: 'v2_kyc_pct_online', label: 'KYC / onboarding, share of online data income', unit: '%', scale: 100, step: 0.5, dp: 2, group: 'v2' },
  { key: 'v2_evoting_cost_pct', label: 'e-voting cost, share of e-voting income', unit: '%', scale: 100, step: 0.5, dp: 2, group: 'v2' },
  { key: 'v2_ecas_cost_pct', label: 'e-CAS cost, share of e-CAS income', unit: '%', scale: 100, step: 0.5, dp: 2, group: 'v2' },
  { key: 'v2_sms_rs_per_account', label: 'SMS and communication, ₹ per average BO account a year', unit: '₹', scale: 1, step: 0.01, dp: 2, group: 'v2' },
  { key: 'v2_esign_cr_year', label: 'e-sign cost a year', unit: '₹ Cr', scale: 1, step: 0.5, dp: 2, group: 'v2' },
  { key: 'v2_csr_pct', label: 'CSR, share of 3-year average PBT', unit: '%', scale: 100, step: 0.1, dp: 2, group: 'v2' },
  { key: 'v2_impairment_pct_oprev', label: 'Bad debt, share of operating revenue', unit: '%', scale: 100, step: 0.1, dp: 2, group: 'v2' },
];
const CDSL_V_COST_MODES = [['v2', 'Driver model v2'], ['workbook', 'Workbook']];
const CDSL_V_AIC_SOURCES = [['m1', 'M1'], ['m2', 'M2'], ['avg', 'Average']];
const CDSL_V_K_CHOICES = [['last', 'Last'], ['mean4', '4-yr mean'], ['trend', 'Trend']];
const CDSL_V_NIFTY_PRESETS = [['ab', 'AB view'], ['flat', 'Flat (0 %)'], ['up5', '+5 % a quarter'], ['dn3', '−3 % ×4, then +3 %']];

// State. base = published lines { row: { period: { value, tag, ... } } }; baseRun = the mirror at the default levers (equal to
// the published lines, checked on load); sc = the mirror run of the open scenario, null when nothing is changed
let CDSL_V = null;
function cdslVFresh() {
  return { lines: [], ev: {}, doc: null, run: null, model: null, base: {}, baseRun: null, baseSwitches: {}, defLevers: {}, ok: false, reason: '',
    val: null, valWin: '3Y', valFrom: '', valTo: '', scen: { levers: {}, switches: {} }, sc: null, scErr: '', m2cache: {}, open: {}, draw: {}, plView: 'q', v2ev: null, pubV2: false, wbCache: {} };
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
async function cdslVFetch(view, runId) {
  const url = `/api/cdsl?view=${view}${runId ? `&run=${runId}` : ''}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  return res.json();
}
function cdslVIndex(lines) {
  const base = {};
  for (const l of lines) {
    if (!/^r\d+$/.test(String(l.line))) continue;   // the v2_* component lines of a costs_v2 run are not P&L rows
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
  // The run first: lines, evidence and inputs are then asked for that run, so they always come from one run
  const [run, val] = await Promise.all([cdslVFetch('run'), cdslVFetch('valuation').catch(() => null)]);
  const [lines, evidence, doc] = await Promise.all(['lines', 'evidence', 'inputs'].map(v => cdslVFetch(v, run && run.run_id)));
  if (owns && !owns()) return;
  const S = cdslVFresh();
  S.lines = lines; S.doc = doc; S.run = run;
  S.val = val && Array.isArray(val.daily) && val.daily.some(r => r.pe != null) ? val : null;
  evidence.forEach(e => { S.ev[e.chart_key] = e.payload; });
  S.base = cdslVIndex(lines);
  try {
    S.model = cdslModelInputs(doc.inputs);
    // The base is the published run. Since AB approved costs_v2 (4 Dec 2026) that is the driver model v2: the mirror runs on the
    // published switches and must give every published line (estimates included). Workbook mode is a scenario switch.
    S.v2ev = doc.costs_v2 && doc.costs_v2.evidence ? doc.costs_v2.evidence : null;
    S.pubV2 = doc.switches.costs_mode === 'v2';
    S.baseSwitches = Object.assign({}, doc.switches);
    S.baseRun = cdslModelRun(S.model, null, S.baseSwitches, S.v2ev);
    S.defLevers = Object.assign({}, S.baseRun.levers);
    const off = cdslVParityOff(S.base, S.baseRun.rows);
    if (S.v2ev) {
      const v2 = (S.baseRun.v2 || cdslModelRun(S.model, null, Object.assign({}, S.baseSwitches, { costs_mode: 'v2' }), S.v2ev).v2).levers;
      Object.keys(v2).forEach(k => { if (typeof v2[k] === 'number') S.defLevers['v2_' + k] = v2[k]; });
    }
    S.ok = off.length === 0;
    S.reason = off.length ? `${off.length} published lines differ, first ${off.slice(0, 3).join(', ')}` : '';
  } catch (err) { S.ok = false; S.reason = err.message; }
  CDSL_V = S;
  if (S.ok) cdslVRestore();
}
function cdslVRestore() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(CDSL_V_STORE) || 'null');
    if (saved && saved.levers && saved.switches && !(saved.switches.costs_mode === 'v2' && !CDSL_V.v2ev)) {
      Object.keys(saved.switches).forEach(k => { if (saved.switches[k] === CDSL_V.baseSwitches[k]) delete saved.switches[k]; });   // a switch equal to the base is no change
      CDSL_V.scen = saved; cdslVScenarioRun();
    }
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
    else if (cdslVBlocks(k)) Object.keys(S.levers[k]).forEach(b => out.push({ id: `${k}.${b}`, label: `${k}.${b}` }));
    else out.push({ id: k, label: k });
  });
  Object.keys(S.switches).forEach(k => out.push({ id: k, label: k === 'costs_mode' ? `Cost mode: ${S.switches[k] === 'v2' ? 'Driver model v2' : 'Workbook'}` : k }));
  return out;
}
function cdslVScenarioRun() {
  const S = CDSL_V;
  S.m2cache = {}; S.scErr = '';
  if (!cdslVChanges().length) { S.sc = null; return; }
  S.wbCache = {};
  try { S.sc = cdslModelRun(S.model, S.scen.levers, Object.assign({}, S.baseSwitches, S.scen.switches), S.v2ev); }
  catch (err) { S.sc = null; S.scErr = err.message; }
}
// levers keyed by block (a year or half-year): a scenario holds only the blocks that are changed, as the mirror takes them
const CDSL_V_BLOCK_LEVERS = ['ipo_appetite', 'employee_growth', 'it_growth', 'admin_growth'];
function cdslVBlocks(k) { return CDSL_V_BLOCK_LEVERS.includes(k); }
function cdslVLeverVal(eff, key) { const [k, b] = key.split('.'); return b ? eff[k][b] : eff[k]; }
function cdslVLeverSet(levers, key) { const [k, b] = key.split('.'); return b ? !!(levers[k] && cdslVHas(levers[k], b)) : cdslVHas(levers, k); }
function cdslVSetLever(key, value) {
  const S = CDSL_V, [bk, blk] = key.split('.');
  if (blk) {
    const cur = Object.assign({}, S.scen.levers[bk]);
    cur[blk] = value;
    if (cdslVSame(value, S.defLevers[bk][blk])) delete cur[blk];
    if (Object.keys(cur).length) S.scen.levers[bk] = cur; else delete S.scen.levers[bk];
    return;
  }
  if (key === 'nifty_view') S.scen.levers.nifty_view = value;
  else S.scen.levers[key] = value;
  if (cdslVSame(S.scen.levers[key], S.defLevers[key])) delete S.scen.levers[key];
}
function cdslVSetSwitch(key, value) {
  const S = CDSL_V;
  S.scen.switches[key] = value;
  if (value === S.baseSwitches[key]) delete S.scen.switches[key];
  if (key === 'costs_mode' && value !== 'v2') Object.keys(S.scen.levers).forEach(k => { if (k.startsWith('v2_')) delete S.scen.levers[k]; });   // v2 levers only exist under v2
}
function cdslVEff() { return CDSL_V.sc || CDSL_V.baseRun; }   // the run behind the 'Scenario' figures: the open scenario, else the published base
function cdslVIsV2() { return !!cdslVEff().v2; }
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
    S.m2cache[key] = cdslModelRun(S.model, lev, sw, S.v2ev).aux.aic_alt.m2;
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
function cdslVTable(cols, rows, { first = 'Rs crore', cls = '' } = {}) {
  const sc = !!CDSL_V.sc;
  const diff = (r, p) => { if (r.sect) return false; const b = r.get(p, 'b'), s = r.get(p, 's'); return sc && b != null && s != null && Math.abs(b - s) > 1e-9 * Math.max(1, Math.abs(b)); };
  const rowDiff = r => sc && cols.some(c => diff(r, c.p));
  const chip = c => c.tag === 'actual' ? rxChip('Actual', 'ok') : rows.some(r => diff(r, c.p)) ? rxChip('Scenario', 'warn') : rxChip('Estimate', 'data');
  const f = (v, r) => r.pct ? cdslVPct(v, r.d == null ? 1 : r.d) : cdslVNum(v, r.d == null ? 1 : r.d);
  const body = rows.map(r => {
    if (r.sect) return `<tr class="cdsl-sec"><td class="rx-l" colspan="${cols.length + 1}">${r.label}</td></tr>`;
    if (!rowDiff(r)) return `<tr class="${r.cls || ''}"><td class="rx-l">${r.label}</td>${cols.map(c => `<td>${f(r.get(c.p, 's'), r)}</td>`).join('')}</tr>`;
    const tr = (c, label, cell) => `<tr class="${c}"><td class="rx-l">${label}</td>${cols.map(c => `<td>${cell(c)}</td>`).join('')}</tr>`;
    return tr(`cdsl-r-b ${r.cls || ''}`, `${r.label} <span class="cdsl-sub">Base</span>`, c => f(r.get(c.p, 'b'), r))
      + tr('cdsl-r-s', '<span class="cdsl-sub">Scenario</span>', c => f(r.get(c.p, 's'), r))
      + tr('cdsl-r-d', '<span class="cdsl-sub">Δ</span>', c => { const b = r.get(c.p, 'b'), s = r.get(c.p, 's'); return b == null || s == null ? '—' : cdslVSigned(s - b, r.d == null ? 1 : r.d, !!r.pct); });
  }).join('');
  return `<div class="rx-scroll"><table class="rx-table cdsl-tbl ${cls}"><thead>
    <tr><th scope="col" class="rx-l">${first}</th>${cols.map(c => `<th scope="col">${c.label}</th>`).join('')}</tr>
    <tr class="cdsl-tags"><td class="rx-l"></td>${cols.map(c => `<td>${chip(c)}</td>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>`;
}
function cdslVFyCols(fys) { return fys.map(fy => ({ p: fy, label: fy, tag: cdslVTag(20, 'Q4' + fy) })); }

function cdslVRunLabel(run) { run = run || CDSL_V.run; return (run.switches_named || []).includes('costs_v2') ? 'Published run: 4 Dec 2026 workbook inputs, driver model v2' : 'Parity run of the 4 Dec 2026 workbook'; }
function cdslVTop(tab) {
  const S = CDSL_V, n = cdslVChanges().length;
  const meta = `<div class="brk-runbar"><span>As of <b>${escHtml(rxDate(S.run.as_of))}</b></span><span>${escHtml(cdslVRunLabel())}</span><span>Engine <code>${escHtml(S.run.engine_version)}</code></span>
    <span>${rxChip('Actual', 'ok')} ${rxChip('Estimate', 'data')} ${rxChip('Scenario', 'warn')}</span></div>`;
  const btn = S.ok ? `<button type="button" class="rx-btn" data-cdsl="inputs">Inputs</button>` : '';
  const mode = S.ok && S.v2ev ? `<div class="cdsl-ctl"><div><div class="rx-lbl">Cost mode</div>${rxSeg('cdslCost', CDSL_V_COST_MODES, cdslVSwitch('costs_mode'), 'Cost mode')}</div></div>` : '';
  const warn = S.ok ? '' : rxAlert(`<b>Scenario unavailable: engine mirror differs.</b> ${escHtml(S.reason)}. The published figures are shown as they are.`);
  const banner = n ? rxAlert(`<b>Scenario active: ${n} input${n === 1 ? '' : 's'} changed.</b> Tables show Base, Scenario and Δ. Nothing is saved to the server. <button type="button" class="rx-btn" data-cdsl="reset">Reset to base</button>`, 'info')
    : S.scErr ? rxAlert(`Scenario could not run: ${escHtml(S.scErr)}`) : '';
  return `<div class="cdsl-top">${meta}${btn}</div>${mode}${warn}${banner}`;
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
function cdslVKpi(label, v, vb, sub, d = 1) {
  const sc = CDSL_V.sc && vb != null && v != null && Math.abs(v - vb) > 1e-9 * Math.max(1, Math.abs(vb));
  // the change between the two figures as shown, so it never disagrees with them by a rounding step
  const extra = sc ? `<div class="rx-kpi-s">Base ${cdslVNum(vb, d)} (${cdslVSigned(+v.toFixed(d) - +vb.toFixed(d), d)})</div>` : '';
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
function cdslVAicRegTime() {   // the same 19 regression quarters over time: holder growth (bars) vs the lagged Nifty 500 return (line)
  const e = CDSL_V.ev.m1_regression;
  if (!e) return;
  const mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const lab = d => `${mon[+d.slice(5, 7) - 1]}-${d.slice(2, 4)}`, pct = v => `${(v * 100).toFixed(0)}%`;
  const ds = [{ type: 'bar', label: 'Holder growth QoQ', data: e.points.map(p => p.y_holder_growth_qoq), backgroundColor: RX.model, borderWidth: 0, yAxisID: 'y', order: 2 },
    cdslVLine('Nifty 500, 12 months to prior quarter-end (right)', e.points.map(p => p.x_nifty500_trailing_return_to_prior_qe), RX.rev, { yAxisID: 'y1', pointRadius: 3, order: 1 })];
  rxChart('brk-cdsl-aic-regts', 'cdsl-cv-aic-regts', 300, { data: { labels: e.points.map(p => lab(p.date)), datasets: ds },
    options: { responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, scales: {
      y: { position: 'left', title: { display: true, text: 'Holder growth QoQ' }, ticks: { callback: pct } },
      y1: { position: 'right', title: { display: true, text: 'Nifty 500 12m return' }, ticks: { callback: pct }, grid: { drawOnChartArea: false } },
      x: { grid: { display: false } } },
    plugins: { tooltip: { callbacks: { label: c => `${c.dataset.label}: ${(c.parsed.y * 100).toFixed(1)}%` } } } } });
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
  if (reg) panels.push(rxPanel({ title: 'Holder growth follows the trailing Nifty 500 return', meta: `same ${reg.n} quarters, over time`,
    body: `${rxCanvas('cdsl-cv-aic-regts')}${rxLegend([{ label: 'Holder growth QoQ', color: RX.model }, { label: 'Nifty 500, 12 months to prior quarter-end', color: RX.rev, kind: 'line' }])}
      <p class="rx-chart-note">The same points as the scatter above, in time order: holder growth follows the 12-month return with a one-quarter lag.</p>`,
    foot: cdslVFoot([], ['m1_regression']) }));
  const ic = ev.m1_index_choice;
  if (ic) panels.push(rxPanel({ title: 'Why the Nifty 500, 12 months to the prior quarter-end', meta: escHtml(ic.y_label), body: `<div class="rx-scroll"><table class="rx-table"><thead><tr><th class="rx-l">Driver of holder growth QoQ</th><th>Correlation</th><th>R²</th><th>Quarters</th><th>Cells</th></tr></thead><tbody>
    ${ic.rows.map(r => `<tr><td class="rx-l cdsl-wrap-cell">${r.used ? '<b>' : ''}${escHtml(r.label)}${r.used ? '</b>' : ''}</td><td>${fmtNum(r.correlation, 2)}</td><td>${fmtNum(r.r2, 2)}</td><td>${r.n}</td><td>${escHtml(r.cells)}</td></tr>`).join('')}
    ${(ic.annual || []).map(r => `<tr><td class="rx-l cdsl-wrap-cell">Annual check (FY organic growth): ${escHtml(r.label)}</td><td>${fmtNum(r.correlation, 2)}</td><td>${fmtNum(r.correlation * r.correlation, 2)}</td><td>9</td><td>${escHtml(r.cells)}</td></tr>`).join('')}</tbody></table></div>
    <p class="rx-foot">${escHtml(ic.note || '')}</p>`, foot: cdslVFoot([], ['m1_index_choice']) }));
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
  return `<div class="cdsl-stack">${panels.concat(cdslVAicEvidenceMore()).join('')}</div>${cdslVMissingNote([['m1_index_choice', 'the Nifty 500 vs other-driver correlations'], ['m1_up_down', 'up vs down quarters'], ['m1_organic_vs_new', 'organic vs new-listing growth'], ['m1_implied_folios_monthly', 'the monthly implied-folios cross-check'], ['m2_bo_monthly', 'the monthly BO-accounts chart'], ['m2_active_accounts', 'the active-accounts note']])}`;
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
  try { cdslVAicRegTime(); } catch (err) { console.error('CDSL model: holder-growth time chart failed', err); }
  try { cdslVDrawAicMore(); } catch (err) { console.error('CDSL model: evidence charts failed', err); }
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
    ${cdslVTxnBacktestPanel()}</div>${cdslVMissingNote([['txn_backtest', 'back-test misses and revenue per trade']])}`;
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

// ── evidence panels beyond the calibrations (spec sections 3.1, 3.3, 3.4, 3.5 and 5): every payload comes from sb_cdsl_evidence ──────────
// A panel is drawn only when its payload is in the run; a payload with status 'source_needed' shows its [SOURCE NEEDED] note, not a number.
function cdslVMissingNote(pairs) {   // pairs [[chart_key, what]]: names only the panels this run does not carry
  const miss = pairs.filter(([k]) => !CDSL_V.ev[k]).map(([, what]) => what);
  return miss.length ? `<p class="rx-foot">Not in this run's published evidence: ${miss.join('; ')}.</p>` : '';
}
function cdslVPageOf(src) { const m = String(src || '').match(/PDF p\.[\d-]+/g); return m ? [...new Set(m.map(x => x.replace('PDF ', '')))].join(', ') : ''; }
function cdslVNeedPanel(title, p, key) { return rxPanel({ title, body: `<div class="rx-empty">${escHtml(p.note)}</div>`, foot: cdslVFoot([], [key]) }); }
function cdslVSmall(rows, head, cls = '') {   // head [[label, left?]]; rows = arrays of cell html
  return `<div class="rx-scroll"><table class="rx-table cdsl-tbl ${cls}"><thead><tr>${head.map(([h, l]) => `<th${l ? ' class="rx-l"' : ''}>${h}</th>`).join('')}</tr></thead><tbody>
    ${rows.map(r => `<tr>${r.map((c, i) => `<td${head[i][1] ? ' class="rx-l"' : ''}>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
const CDSL_V_PCT_AXIS = { callback: v => `${v}%` };
function cdslVXLabels() { return { grid: { display: false }, ticks: { autoSkip: true, maxTicksLimit: 14, maxRotation: 60 } }; }

function cdslVAicEvidenceMore() {
  const ev = CDSL_V.ev, ud = ev.m1_up_down, og = ev.m1_organic_vs_new, im = ev.m1_implied_folios_monthly, bo = ev.m2_bo_monthly, ac = ev.m2_active_accounts, out = [];
  if (ud) out.push(rxPanel({ title: 'Holder growth in up quarters vs down quarters', meta: `${ud.n_quarters} quarters to Sep-26 · organic growth = same companies`,
    body: cdslVSmall(ud.rows.map(r => [escHtml(r.type), r.quarters, cdslVPct(r.avg_organic_qoq, 2), r.quarters_organic_negative, cdslVPct(r.avg_total_qoq, 2)]),
      [['Nifty 500 in the quarter', true], ['Quarters'], ['Avg organic growth QoQ'], ['Quarters with organic growth below 0'], ['Avg total growth QoQ']]) + `<p class="rx-foot">${escHtml(ud.note)}</p>`,
    foot: cdslVFoot([], ['m1_up_down']), how: cdslVHow('Each quarter is put in the up or the down group by the sign of the Nifty 500 return in that same quarter; the average is the mean of the organic holder growth (same companies in both quarters). Equal averages mean holders do not react to the quarter\'s own market move: the link is with the trailing return to the prior quarter-end (the regression above).') }));
  if (og) {
    const last = og.rows.slice(-8), c = og.cumulative_organic, g = og.cleaned_growth;
    out.push(rxPanel({ title: 'Organic vs new-listing holder growth, by quarter', meta: `${og.rows.length} quarters, ${og.rows[0].quarter} to ${og.rows[og.rows.length - 1].quarter}`,
      body: `${rxCanvas('cdsl-cv-aic-org')}${rxLegend([{ label: 'Organic (same companies)', color: RX.model }, { label: 'New listings (new ISINs, % of prior holders)', color: RX.rev }])}
        <div class="rx-table-cap">Last eight quarters</div>${cdslVSmall(last.map(r => [r.quarter, cdslVNum(r.cleaned_holders_cr, 2), cdslVPct(r.organic_qoq, 2), cdslVPct(r.seasoned_organic_qoq, 2), cdslVPct(r.new_isin_contribution, 2), cdslVPct(r.total_qoq, 2)]),
          [['Quarter', true], ['Cleaned holders, Cr'], ['Organic QoQ'], ['Seasoned companies QoQ'], ['New-listing contribution'], ['Total QoQ']])}
        <p class="rx-foot">Organic growth compounded over ${c.quarters} quarters (${c.from} to ${c.to}): <b>${cdslVPct(c.value, 1)}</b>. Cleaned holders ${g.from} to ${g.to}: <b>${cdslVPct(g.value, 1)}</b>, so new listings carry the growth while the existing base is flat to down.</p>`,
      foot: cdslVFoot([], ['m1_organic_vs_new']), how: cdslVHow(`Organic = ${escHtml(og.definitions.organic_qoq)}. New-listing contribution = ${escHtml(og.definitions.new_isin_contribution)}. Seasoned = ${escHtml(og.definitions.seasoned_organic_qoq)}. Total growth is the cleaned market holder series the model grows.`) }));
  }
  if (im) out.push(rxPanel({ title: 'Monthly cross-check: implied folios per CDSL account', meta: 'billed folios ÷ BO accounts at each month-end',
    body: `${rxCanvas('cdsl-cv-aic-implied')}${rxLegend([{ label: 'Implied folios per account, month-end', color: RX.model, kind: 'line' }, { label: 'k on the monthly basis (the model\'s)', color: RX.ink, kind: 'dash' }])}
      ${cdslVSmall(im.fys.map(f => [f.avg_fy, cdslVNum(f.folios_cr, 2), escHtml(f.basis), f.months, fmtNum(f.min, 3), fmtNum(f.mean_of_months, 3), fmtNum(f.max, 3), f.k_monthly_basis == null ? '—' : fmtNum(f.k_monthly_basis, 3)]),
        [['Average of', true], ['Folios, Cr'], ['Folios basis', true], ['Months'], ['Min'], ['Mean of months'], ['Max'], ['k, monthly basis']])}
      <p class="rx-foot">${escHtml(im.note)}</p>`,
    foot: cdslVFoot([], ['m1_implied_folios_monthly']), how: cdslVHow('The folios billed in April after each financial year divided by the CDSL BO accounts at every month-end of that year. The yearly k the model uses is the average over the 12 intervals; a month far from it says how much the bill depends on when accounts are counted.') }));
  if (bo) out.push(rxPanel({ title: 'CDSL BO accounts, monthly (Method 2 base)', meta: `${bo.rows[0].month} to ${bo.rows[bo.rows.length - 1].month}`,
    body: `${rxCanvas('cdsl-cv-aic-bo')}${rxLegend([{ label: 'CDSL BO accounts, lakh', color: RX.model, kind: 'line' }])}
      ${cdslVSmall(Object.keys(bo.fy_average_lakh).map(fy => [fy, cdslVNum(bo.fy_average_lakh[fy], 0)]), [['Average of FY', true], ['Average accounts, lakh']])}<p class="rx-foot">${escHtml(bo.note)}</p>`,
    foot: cdslVFoot([], ['m2_bo_monthly']) }));
  if (ac) out.push(cdslVNeedPanel('Why active accounts were rejected', ac, 'm2_active_accounts'));
  return out;
}
function cdslVDrawAicMore() {
  const ev = CDSL_V.ev, og = ev.m1_organic_vs_new, im = ev.m1_implied_folios_monthly, bo = ev.m2_bo_monthly;
  if (og) rxChart('brk-cdsl-aic-org', 'cdsl-cv-aic-org', 280, { type: 'bar', data: { labels: og.rows.map(r => r.quarter), datasets: [
    { label: 'Organic', data: og.rows.map(r => r.organic_qoq == null ? null : r.organic_qoq * 100), backgroundColor: RX.model, borderWidth: 0, stack: 'g' },
    { label: 'New listings', data: og.rows.map(r => r.new_isin_contribution == null ? null : r.new_isin_contribution * 100), backgroundColor: RX.rev, borderWidth: 0, stack: 'g' }] },
    options: { responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, scales: { x: Object.assign(cdslVXLabels(), { stacked: true }), y: { stacked: true, title: { display: true, text: 'Growth QoQ, %' }, ticks: CDSL_V_PCT_AXIS } } } });
  if (im) {
    const kOf = Object.fromEntries(im.fys.map(f => [f.avg_fy, f.k_monthly_basis]));
    rxChart('brk-cdsl-aic-implied', 'cdsl-cv-aic-implied', 260, { type: 'line', data: { labels: im.rows.map(r => r.month), datasets: [
      cdslVLine('Implied', im.rows.map(r => r.implied_folios_per_account), RX.model, { pointRadius: 2, segment: { borderDash: c => im.rows[c.p0DataIndex].basis.startsWith('actual') ? undefined : [5, 4] } }),
      cdslVLine('k, monthly basis', im.rows.map(r => kOf[r.avg_fy] == null ? null : kOf[r.avg_fy]), RX.ink, { borderDash: [3, 3] })] },
      options: { responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, scales: { x: cdslVXLabels(), y: { title: { display: true, text: 'Folios per CDSL account' } } } } });
  }
  if (bo) rxChart('brk-cdsl-aic-bo', 'cdsl-cv-aic-bo', 260, { type: 'line', data: { labels: bo.rows.map(r => r.month), datasets: [cdslVLine('CDSL BO accounts (lakh)', bo.rows.map(r => r.accounts_lakh), RX.model, { pointRadius: 2 })] },
    options: { responsive: true, maintainAspectRatio: false, scales: { x: cdslVXLabels(), y: { title: { display: true, text: 'Lakh accounts' } } } } });
}

function cdslVTxnBacktestPanel() {
  const bt = CDSL_V.ev.txn_backtest;
  if (!bt) return '';
  return rxPanel({ title: 'Back-test: cash trades × the trailing-two-quarter ratio vs reported charges', meta: `₹ ${fmtNum(bt.rs_per_debit, 2)} per debit`,
    body: cdslVSmall(bt.rows.map(r => [cdslVLabel(r.quarter), cdslVNum(r.charges_cr, 0), cdslVNum(r.cash_trades_mn, 0), fmtNum(r.trades_per_debit, 2), r.predicted_cr == null ? '—' : cdslVNum(r.predicted_cr, 1), r.miss == null ? '—' : rxSignedPct(r.miss), fmtNum(r.revenue_per_trade_rs, 3)]),
      [['Quarter', true], ['Reported charges, ₹ Cr'], ['NSE + BSE cash trades, mn'], ['Trades per debit'], ['Predicted, ₹ Cr'], ['Miss, %'], ['Revenue per trade, ₹']]) +
      `<p class="rx-foot">${escHtml(bt.rule)}.</p><p class="rx-foot">${escHtml(bt.note)}</p><p class="rx-foot">Spec quotes: ${bt.spec_quoted.map(q => `${cdslVLabel(q.quarter)} ${rxSignedPct(q.miss)}`).join(', ')}. Trades: ${escHtml(bt.cash_trades_source)}.</p>`,
    foot: cdslVFoot([24], ['txn_backtest']), how: cdslVHow('Each reported quarter gives trades per debit = cash trades ÷ (charges × 10 ÷ ₹ per debit). The live nowcast prices an open quarter with the average ratio of the last two reported quarters; the same rule applied back in time gives the predicted charges and the miss. Revenue per trade = charges × 10 ÷ trades.') });
}

function cdslVIpoEvidenceMore() {
  const ev = CDSL_V.ev, mo = ev.ipo_counts_monthly, an = ev.ipo_counts_annual, tf = ev.ipo_tariff, ms = ev.ipo_appetite_misses, out = [];
  if (ms) out.push(rxPanel({ title: 'Misses vs the fit, and retail appetite', meta: `typical miss ₹ ${fmtNum(ms.steyx, 1)} Cr a quarter`,
    body: `${rxCanvas('cdsl-cv-ipo-miss')}${rxLegend([{ label: 'Actual less fitted, ₹ Cr', color: RX.ink }])}
      <p class="rx-foot">${escHtml(ms.workbook_note || '')}</p><div class="rx-empty">${escHtml(ms.retail_subscription.note)}</div>`,
    foot: cdslVFoot([], ['ipo_appetite_misses']) }));
  if (mo) out.push(rxPanel({ title: 'Main-board IPOs by month, SEBI bulletin', meta: `${mo.rows[0].month} to ${mo.rows[mo.rows.length - 1].month}`,
    body: `${rxCanvas('cdsl-cv-ipo-month')}${rxLegend([{ label: 'Main-board IPOs', color: RX.model }, { label: 'SME IPOs (not in the model)', color: RX.light, kind: 'line' }])}<p class="rx-foot">${escHtml(mo.note)}</p>`,
    foot: cdslVFoot([], ['ipo_counts_monthly']) }));
  if (an) out.push(rxPanel({ title: 'Main-board IPOs a year, FY14 to FY27 to date', meta: `5-year CAGR FY21 to FY26 ${cdslVPct(an.cagr_reference.five_year_fy21_fy26, 1)} · 10-year FY16 to FY26 ${cdslVPct(an.cagr_reference.ten_year_fy16_fy26, 1)}`,
    body: cdslVSmall(an.rows.map(r => [escHtml(r.fy), fmtNum(r.mainboard_ipos, 0), cdslVNum(r.mainboard_raised_cr, 0), fmtNum(r.sme_ipos, 0), escHtml(r.check)]),
      [['Financial year', true], ['Main-board IPOs'], ['Raised, ₹ Cr'], ['SME IPOs'], ['Check', true]]) + `<p class="rx-foot">${escHtml(an.note)}</p>`,
    foot: cdslVFoot([], ['ipo_counts_annual']) }));
  if (tf) out.push(rxPanel({ title: 'CDSL tariff behind the per-IPO income', body: cdslVSmall(tf.rows.map(r => [escHtml(r.item), fmtNum(r.rs, 0), escHtml(r.unit), `<code>${escHtml(r.cell)}</code>`]), [['Charge', true], ['₹'], ['Unit', true], ['Workbook cell', true]]) +
    `<p class="rx-foot">${escHtml(tf.note)}</p>`, foot: cdslVFoot([], ['ipo_tariff']) }));
  return out;
}
function cdslVDrawIpoMore() {
  const ev = CDSL_V.ev, mo = ev.ipo_counts_monthly, ms = ev.ipo_appetite_misses;
  if (ms) rxChart('brk-cdsl-ipo-miss', 'cdsl-cv-ipo-miss', 240, { type: 'bar', data: { labels: ms.rows.map(r => cdslVLabel(r.quarter)), datasets: [{ label: 'Actual less fitted (₹ Cr)', data: ms.rows.map(r => r.miss), backgroundColor: ms.rows.map(r => r.miss >= 0 ? RX.ink : RX.rev), borderWidth: 0 }] },
    options: { responsive: true, maintainAspectRatio: false, scales: { y: { title: { display: true, text: '₹ Cr' } }, x: { grid: { display: false } } } } });
  if (mo) rxChart('brk-cdsl-ipo-month', 'cdsl-cv-ipo-month', 260, { data: { labels: mo.rows.map(r => r.month), datasets: [
    { type: 'bar', label: 'Main-board IPOs', data: mo.rows.map(r => r.mainboard_ipos), backgroundColor: RX.model, borderWidth: 0 }, cdslVLine('SME IPOs', mo.rows.map(r => r.sme_ipos), RX.light, { pointRadius: 2 })] },
    options: { responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, scales: { y: { beginAtZero: true, title: { display: true, text: 'IPOs in the month' } }, x: cdslVXLabels() } } });
}

function cdslVCasEvidenceMore() {
  const h = CDSL_V.ev.cas_ar_history;
  if (!h) return cdslVNoEvidence('The annual-report revenue history for e-CAS and e-voting was not published with this run.');
  const nd = (v, d) => v == null ? '—' : cdslVNum(v, d), pc = v => v == null ? '—' : cdslVPct(v, 0);
  return rxPanel({ title: 'Annual-report revenue history: e-CAS and e-voting', meta: 'consolidated, FY21 to FY26, ₹ Cr',
    body: `${rxCanvas('cdsl-cv-cas-ar')}${rxLegend([{ label: 'e-CAS income', color: RX.model }, { label: 'e-voting income', color: RX.rev }, { label: 'e-CAS cost ÷ income', color: RX.ink, kind: 'line' }, { label: 'e-voting cost ÷ income', color: RX.grey, kind: 'line' }])}
      ${cdslVSmall(h.rows.map(r => [r.fy, `${nd(r.ecas_income_cr, 1)}<br><span class="cdsl-sub">${escHtml(cdslVPageOf(r.ecas_income_src))}</span>`, `${nd(r.evoting_income_cr, 1)}<br><span class="cdsl-sub">${escHtml(cdslVPageOf(r.evoting_income_src))}</span>`,
        nd(r.avg_cdsl_accounts_lakh, 0), r.ecas_income_per_account_rs == null ? '—' : fmtNum(r.ecas_income_per_account_rs, 2), r.evoting_income_per_account_rs == null ? '—' : fmtNum(r.evoting_income_per_account_rs, 2), pc(r.ecas_cost_ratio), pc(r.evoting_cost_ratio)]),
        [['Financial year', true], ['e-CAS income, ₹ Cr'], ['e-voting income, ₹ Cr'], ['Avg CDSL accounts, lakh'], ['e-CAS income per account, ₹'], ['e-voting income per account, ₹'], ['e-CAS cost ÷ income'], ['e-voting cost ÷ income']], 'cdsl-tbl')}
      <p class="rx-foot">${escHtml(h.per_account_note)}</p><p class="rx-foot">${escHtml(h.ratio_note)}</p>`,
    foot: cdslVFoot([], ['cas_ar_history']), how: cdslVHow('Income and expense lines are the annual report\'s consolidated revenue note 19 and other-expense note 24 (page under each income figure). Income per account = income × 100 ÷ average CDSL BO accounts in lakh (the monthly basis the AIC Method 2 uses). The cost ratio divides the AR\'s e-CAS (or e-voting) expense by its income.') });
}
function cdslVDrawCasMore() {
  const h = CDSL_V.ev.cas_ar_history;
  if (!h) return;
  rxChart('brk-cdsl-cas-ar', 'cdsl-cv-cas-ar', 260, { data: { labels: h.rows.map(r => r.fy), datasets: [
    { type: 'bar', label: 'e-CAS income (₹ Cr)', data: h.rows.map(r => r.ecas_income_cr), backgroundColor: RX.model, borderWidth: 0, yAxisID: 'y' },
    { type: 'bar', label: 'e-voting income (₹ Cr)', data: h.rows.map(r => r.evoting_income_cr), backgroundColor: RX.rev, borderWidth: 0, yAxisID: 'y' },
    cdslVLine('e-CAS cost ÷ income', h.rows.map(r => r.ecas_cost_ratio == null ? null : r.ecas_cost_ratio * 100), RX.ink, { pointRadius: 3, yAxisID: 'y1' }),
    cdslVLine('e-voting cost ÷ income', h.rows.map(r => r.evoting_cost_ratio == null ? null : r.evoting_cost_ratio * 100), RX.grey, { pointRadius: 3, yAxisID: 'y1' })] },
    options: { responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, scales: { y: { beginAtZero: true, title: { display: true, text: '₹ Cr' } },
      y1: { position: 'right', beginAtZero: true, grid: { drawOnChartArea: false }, title: { display: true, text: 'Cost ÷ income, %' }, ticks: CDSL_V_PCT_AXIS }, x: { grid: { display: false } } } } });
}

function cdslVCostsEvidenceMore() {
  const ev = CDSL_V.ev, ar = ev.costs_ar_evidence, hi = ev.costs_history, mp = ev.costs_deck_ar_map, cm = ev.costs_commentary, out = [];
  const pct = v => v == null ? '—' : cdslVPct(v, 1);
  if (ar) {
    const fys = ['FY21', 'FY22', 'FY23', 'FY24', 'FY25', 'FY26'];
    const cell = (l, fy) => { const v = l.by_fy[fy]; return v ? `${cdslVNum(v.value, l.line === 'headcount' ? 0 : 2)}<br><span class="cdsl-sub">p.${escHtml([...new Set(v.parts.map(p => p.page))].join(', '))}</span>` : '—'; };
    out.push(rxPanel({ title: 'Annual-report cost evidence, FY21 to FY26, with PDF pages', meta: '₹ Cr unless stated; the page is the PDF page of the annual report that prints the figure',
      body: cdslVSmall(ar.lines.map(l => [escHtml(l.label)].concat(fys.map(fy => cell(l, fy)))), [['Line', true]].concat(fys.map(fy => [fy])), 'cdsl-tbl') +
        `<div class="rx-table-cap">Employee cost per head (₹ lakh) and the NRC increment</div>${cdslVSmall(ar.cost_per_head.map(p => [p.fy, cdslVNum(p.standalone_employee_cost_cr, 2), `${fmtNum(p.headcount_open, 0)} → ${fmtNum(p.headcount_close, 0)}`, fmtNum(p.cost_per_head_lakh, 2), (ar.nrc_increment.find(n => n.fy === p.fy) || {}).increment == null ? '—' : cdslVPct(ar.nrc_increment.find(n => n.fy === p.fy).increment, 1)]),
          [['FY', true], ['Standalone employee cost, ₹ Cr'], ['Employees, opening → closing'], ['Cost per head, ₹ lakh'], ['NRC increment']])}
        <p class="rx-foot">${escHtml(ar.per_head_note)}.</p><p class="rx-foot">${escHtml(ar.ipf_unexplained)}</p>`,
      foot: cdslVFoot([], ['costs_ar_evidence']) }));
  }
  if (hi) out.push(rxPanel({ title: 'Cost history: annual report FY21 to FY26 and the deck quarters', meta: 'consolidated, ₹ Cr',
    body: `<div class="cdsl-grid2"><div>${rxCanvas('cdsl-cv-cost-ar')}${rxLegend([{ label: 'Employee', color: RX.model }, { label: 'IT', color: RX.rev }, { label: 'Depreciation', color: RX.grey }])}<p class="rx-chart-note">Annual report, by financial year.</p></div>
      <div>${rxCanvas('cdsl-cv-cost-deck')}${rxLegend(CDSL_V_COST_LINES.map(([, n], i) => ({ label: n, color: cdslVCostColor(i), kind: 'line' })))}<p class="rx-chart-note">Investor deck, by quarter.</p></div></div>
      <div class="rx-table-cap">IT cost ÷ total income</div>${cdslVSmall(hi.it_share_of_total_income.map(r => [r.fy, cdslVNum(r.it_cr, 1), cdslVNum(r.total_income_cr, 1), pct(r.it_share_of_income)]), [['FY', true], ['IT cost, ₹ Cr'], ['Total income, ₹ Cr'], ['IT ÷ income']])}
      <p class="rx-foot">${escHtml(hi.note)}</p>`, foot: cdslVFoot([], ['costs_history']) }));
  if (mp) out.push(rxPanel({ title: 'Deck lines ↔ annual-report lines, and the SEBI / IPF reclassification', meta: 'FY23 to FY26',
    body: cdslVSmall(mp.mapping.map(m => [escHtml(m.deck_line), escHtml(m.ar_lines), escHtml(m.basis)]), [['Deck line', true], ['Annual-report lines', true], ['Basis', true]]) +
      `<div class="rx-table-cap">AR mapped to the deck line, ₹ Cr</div>${cdslVSmall(mp.rows.map(r => [r.fy, escHtml(r.deck_line), cdslVNum(r.ar_mapped_cr, 2), cdslVNum(r.deck_cr, 2), cdslVSigned(r.diff_cr, 2) + (r.itemised ? '' : ' (not itemised)')]), [['FY', true], ['Deck line', true], ['AR lines', ], ['Deck'], ['Difference']])}
      <p class="rx-foot">${escHtml(mp.other_admin_note)}</p>
      <div class="rx-table-cap">SEBI / IPF growth, like for like</div>${cdslVSmall(mp.sebi_ipf_growth.map(g => [g.fy, pct(g.deck_sebi_ipf_yoy), pct(g.ar_sebi_ipf_dp_yoy), pct(g.ar_sebi_ipf_ex_dp_yoy)]), [['FY', true], ['Deck SEBI / IPF YoY'], ['AR SEBI + IPF + DP incentive YoY'], ['AR SEBI + IPF YoY (no DP incentive)']])}
      <p class="rx-foot">${escHtml(mp.reclassification_note)}</p>`, foot: cdslVFoot([], ['costs_deck_ar_map']) }));
  if (cm) {
    const cv = cm.claim_vs_data;
    out.push(rxPanel({ title: 'Management commentary on costs, with transcript pages', meta: 'no guidance on costs',
      body: cdslVSmall(cm.items.map(i => [escHtml(i.quarter), `p.${i.page}`, escHtml(i.topic), `“${escHtml(i.excerpt.replace(/^"|"$/g, ''))}”`, escHtml(i.summary)]), [['Call', true], ['Page'], ['Topic', true], ['Excerpt', true], ['What it says', true]]) +
        rxAlert(`<b>Claim vs data.</b> ${escHtml(cv.claim)} (${escHtml(cv.claim_source)}). IT ÷ total income: ${cv.data.map(d => `${d.fy} ${cdslVPct(d.it_share, 1)}`).join(' → ')}. ${escHtml(cv.note)}.`, 'warn') +
        `<p class="rx-foot">${escHtml(cm.method)}.</p>`, foot: cdslVFoot([], ['costs_commentary']) }));
  }
  return out.length ? out.join('') : cdslVNoEvidence('The annual-report cost evidence was not published with this run.');
}
function cdslVDrawCostsMore() {
  const hi = CDSL_V.ev.costs_history;
  if (!hi) return;
  const fys = ['FY21', 'FY22', 'FY23', 'FY24', 'FY25', 'FY26'], A = hi.annual_ar;
  rxChart('brk-cdsl-cost-ar', 'cdsl-cv-cost-ar', 260, { type: 'line', data: { labels: fys, datasets: [cdslVLine('Employee', fys.map(f => A.employee[f]), RX.model, { pointRadius: 3 }), cdslVLine('IT', fys.map(f => A.it[f]), RX.rev, { pointRadius: 3 }), cdslVLine('Depreciation', fys.map(f => A.depreciation[f]), RX.grey, { pointRadius: 3 })] },
    options: { responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, scales: { y: { beginAtZero: true, title: { display: true, text: '₹ Cr' } }, x: { grid: { display: false } } } } });
  const Q = hi.quarterly_deck, names = ['employee', 'it', 'sebi_ipf', 'other_admin'], qs = Q.it.map(r => r.quarter);
  rxChart('brk-cdsl-cost-deck', 'cdsl-cv-cost-deck', 260, { type: 'line', data: { labels: qs.map(cdslVLabel), datasets: names.map((n, i) => cdslVLine(CDSL_V_COST_LINES[i][1], qs.map(q => { const r = Q[n].find(x => x.quarter === q); return r ? r.value : null; }), cdslVCostColor(i), { pointRadius: 2 })) },
    options: { responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, scales: { y: { beginAtZero: true, title: { display: true, text: '₹ Cr' } }, x: cdslVXLabels() } } });
}

// ── tabs 3-7: shared pieces ──────────────────────────────────────────────────
const CDSL_V_BLOCK_OF_FY = { FY27: 'H2FY27', FY28: 'FY28', FY29: 'FY29', FY30: 'FY30' };
function cdslVRes(mode) { return mode === 's' && CDSL_V.sc ? CDSL_V.sc : CDSL_V.baseRun; }
function cdslVQuarters(fy) { return [1, 2, 3, 4].map(n => `Q${n}${fy}`); }
function cdslVQcols(qs, row) { return qs.map(q => ({ p: q, label: cdslVLabel(q), tag: cdslVTag(row, q) })); }
// A published line in either mode; a line the mirror does not rebuild (reported figures) stays the published one
function cdslVGp(mode, row, p) {
  if (mode === 's' && CDSL_V.sc) { const r = CDSL_V.sc.rows[row]; if (r && r[p] != null) return r[p]; }
  const c = CDSL_V.base[row] && CDSL_V.base[row][p];
  return c ? c.value : null;
}
function cdslVSumOf(xs) { return xs.some(x => x == null) ? null : xs.reduce((a, b) => a + b, 0); }
function cdslVYoyKpi(v, prev) { const y = cdslVYoy(v, prev); return y == null ? 'no prior year in the run' : `${rxSignedPct(y)} YoY`; }
function cdslVLegendEs() { return rxLegend([{ label: 'Actual', color: RX.ink }, { label: 'Estimate', color: RX.model }].concat(CDSL_V.sc ? [{ label: 'Scenario', color: RX.rev }] : [])); }
// Quarterly bars of one series, actual vs estimate; get(mode, q) -> value; scenario as a line over the estimate quarters
function cdslVBarQ(key, id, qs, label, get, tagRow) {
  const col = q => cdslVTag(tagRow, q) === 'actual' ? RX.ink : RX.model;
  const ds = [{ type: 'bar', label, data: qs.map(q => get('b', q)), backgroundColor: qs.map(col), borderWidth: 0 }];
  if (CDSL_V.sc) ds.push(cdslVLine('Scenario', qs.map(q => cdslVTag(tagRow, q) === 'actual' ? null : get('s', q)), RX.rev, { pointRadius: 3 }));
  rxChart(key, id, 280, { data: { labels: qs.map(cdslVLabel), datasets: ds },
    options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true, title: { display: true, text: '₹ Cr' } }, x: { grid: { display: false }, ticks: { autoSkip: true, maxTicksLimit: 12, maxRotation: 60 } } } } });
}
function cdslVNoEvidence(what) {
  return rxPanel({ title: 'Evidence not published yet', body: `<div class="rx-empty">${what}</div>`, foot: 'Shown here as soon as the engine publishes it in sb_cdsl_evidence.' });
}

// ── tab 3: IPO income ────────────────────────────────────────────────────────
function cdslVIpoAux(mode, row, q) { const t = cdslVAux(mode).ipo; return t && t[row] ? t[row][q] : null; }
function cdslVIpoFySum(mode, row, fy) { return fy === 'FY27' ? null : cdslVSumOf(cdslVQuarters(fy).map(q => cdslVIpoAux(mode, row, q))); }
function cdslVBuildIpo() {
  const L = CDSL_V.baseRun.levers, ev = CDSL_V.ev.ipo_calibration;
  const lead = rxAlert(`FY27 IPO / corporate action income includes two reported quarters. The main-board count is the year's total (FY26 ${fmtNum(L.ipo_fy26_count, 0)} × ${fmtNum(1 + L.ipo_growth_fy27, 3)}); the ${fmtNum(L.ipo_h1_actual, 0)} IPOs of H1 FY27 are already in the reported quarters. SME IPOs are excluded.`, 'info');
  const kpis = rxKpis(CDSL_V_FYS.map(fy => {
    const v = cdslVG('s', 25, fy), vb = cdslVG('b', 25, fy), pv = cdslVG('s', 25, cdslVPrevFy(fy));
    return cdslVKpi(`${fy} IPO / CA income, ₹ Cr`, v, vb, cdslVYoyKpi(v, pv));
  }), 'IPO and corporate action income');
  const qc = cdslVQcols(CDSL_V_EST_Q, 25), fc = cdslVFyCols(CDSL_V_FYS).map(c => ({ p: c.p, label: c.label, tag: cdslVTag(25, c.p) }));
  const ia = (row, d, label) => ({ label, d, get: (p, m) => cdslVIpoAux(m, row, p) });
  const qrows = [ia(34, 1, 'Main-board IPOs in the quarter'), ia(35, 0, 'CDSL BO accounts, lakh'), ia(36, 4, 'Income per IPO, ₹ Cr (slope × accounts ÷ 1,000)'), ia(37, 2, 'Appetite factor'),
    ia(38, 1, 'IPO-driven income'), ia(39, 1, 'Base income'), ia(40, 1, 'Demerger fees'), { label: '<b>IPO / corporate action income</b>', d: 1, get: (p, m) => cdslVG(m, 25, p) }];
  const counts = m => cdslMAnnualCounts(cdslVRes(m).levers);
  const frows = [{ label: 'Main-board IPOs in the year', d: 1, get: (p, m) => counts(m)[p] },
    { label: 'IPO-driven income', d: 1, get: (p, m) => cdslVIpoFySum(m, 38, p) }, { label: 'Base income', d: 1, get: (p, m) => cdslVIpoFySum(m, 39, p) },
    { label: 'Demerger fees', d: 1, get: (p, m) => cdslVIpoFySum(m, 40, p) },
    { label: '<b>IPO / corporate action income</b>', d: 1, get: (p, m) => cdslVG(m, 25, p) },
    { label: 'YoY', pct: true, d: 1, get: (p, m) => cdslVYoy(cdslVG(m, 25, p), cdslVG(m, 25, cdslVPrevFy(p))) }];
  const proj = `${kpis}
    ${rxPanel({ title: 'Quarterly IPO / corporate action income', body: `${rxCanvas('cdsl-cv-ipo-q')}${cdslVLegendEs()}`, foot: cdslVFoot([25]) })}
    ${rxPanel({ title: 'What builds each quarter', meta: 'IPOs × accounts × slope × appetite + base + demerger fees', body: cdslVTable(qc, qrows, { first: 'Quarter' }),
      foot: cdslVFoot([25, 62], ['ipo_calibration']) + ' IPO count, income per IPO, appetite and the three components come from the engine mirror; the published run carries the total.',
      how: cdslVHow('Income of a quarter = ₹ ' + fmtNum(L.ipo_base, 2) + ' Cr base + main-board IPOs × (₹ ' + fmtNum(L.ipo_slope, 4) + ' Cr × CDSL BO accounts in lakh ÷ 1,000) × appetite + demerger fees. The slope and base are the least-squares fit of the calibration table below.') })}
    ${rxPanel({ title: 'By financial year', body: cdslVTable(fc, frows, { first: 'Financial year' }), foot: cdslVFoot([25]) + ' FY27 has two reported quarters, so its components are not split.' })}`;
  const meth = cdslVIpoMethodology();
  const evid = ev ? cdslVIpoEvidence(ev) : cdslVNoEvidence('The IPO calibration was not published with this run.');
  return cdslVShell('ipo', lead, proj, meth, evid);
}
function cdslVIpoMethodology() {
  const R = CDSL_V.baseRun, L = R.levers, ann = cdslMAnnualCounts(L), q = 'Q2FY28', a = k => cdslVIpoAux('b', k, q), sea = L.ipo_seasonality;
  return `<div class="cdsl-steps"><ol>
    <li><b>IPO count.</b> FY27 = ${fmtNum(L.ipo_fy26_count, 0)} (FY26) × (1 + ${cdslVPct(L.ipo_growth_fy27, 1)}, the FY23 to FY26 growth rate) = ${fmtNum(ann.FY27, 1)}; then +${cdslVPct(L.ipo_growth_after, 1)} a year (the FY22 to FY26 growth rate): FY28 ${fmtNum(ann.FY28, 1)}, FY29 ${fmtNum(ann.FY29, 1)}, FY30 ${fmtNum(ann.FY30, 1)}. SME IPOs are excluded.</li>
    <li><b>Quarter split.</b> Q1 ${cdslVPct(sea[0], 1)}, Q2 ${cdslVPct(sea[1], 1)}, Q3 ${cdslVPct(sea[2], 1)}, Q4 ${cdslVPct(sea[3], 1)} (the FY24 to FY26 pattern). H2 FY27 = the year less the ${fmtNum(L.ipo_h1_actual, 0)} IPOs of H1, split Q3 : Q4.</li>
    <li><b>Income per IPO.</b> ₹ ${fmtNum(L.ipo_slope, 4)} Cr × CDSL BO accounts in lakh ÷ 1,000, times the appetite factor (${Object.keys(L.ipo_appetite).map(k => `${k} ${fmtNum(L.ipo_appetite[k], 2)}`).join(', ')}).</li>
    <li><b>Base and demerger fees.</b> ₹ ${fmtNum(L.ipo_base, 2)} Cr a quarter, plus demerger holders × CDSL share (${cdslVPct(L.share, 2)}) × ₹ ${fmtNum(L.ipo_fee_per_record, 0)} per record.</li>
    <li><b>Worked example, Q2 FY28.</b> ${fmtNum(a(34), 1)} IPOs × ₹ ${fmtNum(a(36), 4)} Cr × ${fmtNum(a(37), 2)} = ${fmtNum(a(38), 1)}; + base ${fmtNum(a(39), 1)} + demergers ${fmtNum(a(40), 1)} = <b>${fmtNum(a(41), 1)}</b> (₹ Cr).</li></ol></div>`;
}
function cdslVIpoEvidence(ev) {
  const rows = ev.rows.map(r => `<tr><td class="rx-l">${cdslVLabel(r.quarter)}</td><td>${fmtNum(r.main_board_ipos, 0)}</td><td>${fmtNum(r.bo_lakh, 0)}</td><td>${fmtNum(r.ipos_x_accounts, 2)}</td><td>${cdslVNum(r.revenue, 1)}</td><td>${cdslVNum(r.demerger, 1)}</td><td>${cdslVNum(r.revenue_ex_demerger, 1)}</td><td>${cdslVNum(r.fitted, 1)}</td><td>${cdslVSigned(r.actual - r.fitted, 1)}</td></tr>`).join('');
  return `<div class="cdsl-stack">${rxPanel({ title: 'Calibration: fitted vs actual', meta: `Q1 FY24 to Q2 FY27 · R² ${fmtNum(ev.rsq, 2)} · typical miss ₹ ${fmtNum(ev.steyx, 1)} Cr a quarter · n ${ev.n}`,
      body: `${rxCanvas('cdsl-cv-ipo-cal')}${rxLegend([{ label: 'Actual, ex demerger fees', color: RX.ink }, { label: 'Fitted', color: RX.model, kind: 'line' }])}
      <div class="rx-scroll"><table class="rx-table"><thead><tr><th class="rx-l">Quarter</th><th>Main-board IPOs</th><th>BO accounts, lakh</th><th>IPOs × accounts ÷ 1,000</th><th>Reported income</th><th>Demerger fees</th><th>Ex demerger</th><th>Fitted</th><th>Miss</th></tr></thead><tbody>${rows}</tbody></table></div>
      <p class="rx-foot">Fit: income ex demerger fees = ₹ ${fmtNum(ev.intercept, 2)} Cr + ₹ ${fmtNum(ev.slope, 4)} Cr × IPOs × accounts ÷ 1,000. These two numbers are the base and the slope above.</p>`,
      foot: cdslVFoot([], ['ipo_calibration']) })}${cdslVIpoEvidenceMore().join('')}</div>${cdslVMissingNote([['ipo_appetite_misses', 'misses vs retail appetite'], ['ipo_counts_monthly', 'the monthly SEBI bulletin counts'], ['ipo_counts_annual', 'the annual IPO counts'], ['ipo_tariff', 'the CDSL tariff table']])}`;
}
function cdslVDrawIpo() {
  cdslVBarQ('brk-cdsl-ipo-q', 'cdsl-cv-ipo-q', CDSL_V_ALL_Q, 'IPO / corporate action income (₹ Cr)', (m, q) => cdslVG(m, 25, q), 25);
  try { cdslVDrawIpoMore(); } catch (err) { console.error('CDSL model: IPO evidence charts failed', err); }
  const ev = CDSL_V.ev.ipo_calibration;
  if (!ev) return;
  rxChart('brk-cdsl-ipo-cal', 'cdsl-cv-ipo-cal', 260, { data: { labels: ev.rows.map(r => cdslVLabel(r.quarter)), datasets: [
    { type: 'bar', label: 'Actual, ex demerger fees', data: ev.rows.map(r => r.actual), backgroundColor: RX.ink, borderWidth: 0 },
    cdslVLine('Fitted', ev.rows.map(r => r.fitted), RX.model, { pointRadius: 3 })] },
    options: { responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, scales: { y: { beginAtZero: true, title: { display: true, text: '₹ Cr' } }, x: { grid: { display: false } } } } });
}

// ── tab 4: CAS ───────────────────────────────────────────────────────────────
// 13_Other_Income: e-CAS (row 26), e-voting (27), other operating (28). Reported quarters Q3 FY26 to Q2 FY27 come from the inputs,
// the estimate quarters from the mirror; the published P&L carries only their sum (9_PL_Model row 29).
function cdslVCasQ(mode, row, q) {
  const S = CDSL_V;
  S.casHist = S.casHist || cdslMCasHistory(S.model);
  const h = S.casHist.find(x => x.quarter === q);
  if (h) return { 26: h.ecas, 27: h.evoting, 28: h.other_operating }[row];
  const t = cdslVAux(mode).cas;
  return t && t[row] && t[row][q] != null ? t[row][q] : null;
}
function cdslVCasFy(mode, row, fy) { return cdslVSumOf(cdslVQuarters(fy).map(q => cdslVCasQ(mode, row, q))); }
function cdslVBuildCas() {
  const L = CDSL_V.baseRun.levers;
  const lead = rxAlert('The published P&L carries one line for these three, "other income ex-investment" (9_PL_Model row 29). The split into e-CAS, e-voting and other operating is the model\'s own: reported quarters Q3 FY26 to Q2 FY27 from the workbook\'s history, estimates from the engine mirror.', 'info');
  const kpis = rxKpis(CDSL_V_FYS.map(fy => {
    const v = cdslVCasFy('s', 26, fy), vb = cdslVCasFy('b', 26, fy), pv = cdslVCasFy('s', 26, cdslVPrevFy(fy)), tot = cdslVG('s', 29, fy);
    return cdslVKpi(`${fy} e-CAS income, ₹ Cr`, v, vb, `${cdslVYoyKpi(v, pv)} · all three lines ${cdslVNum(tot, 1)}`);
  }), 'e-CAS income');
  const qs = CDSL_V_EST_Q, qc = cdslVQcols(qs, 29), fc = CDSL_V_FYS.map(fy => ({ p: fy, label: fy, tag: cdslVTag(29, fy) }));
  const qrows = [{ label: 'e-CAS', d: 1, get: (p, m) => cdslVCasQ(m, 26, p) }, { label: 'e-voting', d: 1, get: (p, m) => cdslVCasQ(m, 27, p) },
    { label: 'Other operating', d: 1, get: (p, m) => cdslVCasQ(m, 28, p) }, { label: '<b>Other income ex-investment</b>', d: 1, get: (p, m) => cdslVG(m, 29, p) }];
  const frows = [{ label: 'e-CAS', d: 1, get: (p, m) => cdslVCasFy(m, 26, p) }, { label: 'e-voting', d: 1, get: (p, m) => cdslVCasFy(m, 27, p) },
    { label: 'Other operating', d: 1, get: (p, m) => cdslVCasFy(m, 28, p) }, { label: '<b>Other income ex-investment</b>', d: 1, get: (p, m) => cdslVG(m, 29, p) },
    { label: 'YoY of the total', pct: true, d: 1, get: (p, m) => cdslVYoy(cdslVG(m, 29, p), cdslVG(m, 29, cdslVPrevFy(p))) }];
  const proj = `${kpis}
    ${rxPanel({ title: 'Quarterly other income ex-investment', meta: 'e-CAS + e-voting + other operating', body: `${rxCanvas('cdsl-cv-cas-q')}${cdslVLegendEs()}<p class="rx-chart-note">Lines: e-CAS and e-voting, from Q3 FY26 (the first quarter of the split history).</p>`, foot: cdslVFoot([29]) })}
    ${rxPanel({ title: 'What builds each quarter', body: cdslVTable(qc, qrows, { first: 'Quarter' }), foot: cdslVFoot([29]) + ' The three components come from the engine mirror and the workbook history; the total is the published line.',
      how: cdslVHow(`e-CAS = same quarter last year × (1 + ${cdslVPct(L.ecas_growth, 1)}); e-voting = same quarter last year × (1 + ${cdslVPct(L.evoting_growth, 1)}); other operating is flat at ₹ ${fmtNum(L.other_operating, 2)} Cr a quarter (the average of the last four reported quarters). Q3 FY27 to Q2 FY28 start from the reported quarters Q3 FY26 to Q2 FY27.`) })}
    ${rxPanel({ title: 'By financial year', body: cdslVTable(fc, frows, { first: 'Financial year' }), foot: cdslVFoot([29]) })}`;
  const h = CDSL_V.casHist || (CDSL_V.casHist = cdslMCasHistory(CDSL_V.model));
  const meth = `<div class="cdsl-steps"><ol>
    <li><b>e-CAS.</b> Each quarter = the same quarter a year earlier × ${fmtNum(1 + L.ecas_growth, 2)}. The four reported quarters Q3 FY26 to Q2 FY27 are the base for the next four.</li>
    <li><b>e-voting.</b> Same rule with × ${fmtNum(1 + L.evoting_growth, 2)}.</li>
    <li><b>Other operating.</b> Flat: ₹ ${fmtNum(L.other_operating, 2)} Cr a quarter, the average of the four reported quarters' remainder (other income ex-investment less e-CAS less e-voting).</li>
    <li><b>Investment income is not here.</b> It has its own line (see the Consolidated P&L, other revenue lines).</li></ol></div>`;
  const evid = `<div class="cdsl-stack">${rxPanel({ title: 'Reported quarters behind the projection', meta: '13_Other_Income rows 50 to 53', body: `<div class="rx-scroll"><table class="rx-table"><thead><tr><th class="rx-l">Quarter</th><th>e-CAS</th><th>e-voting</th><th>Other operating</th><th>Other income ex-investment</th></tr></thead><tbody>
      ${h.map(r => `<tr><td class="rx-l">${cdslVLabel(r.quarter)}</td><td>${cdslVNum(r.ecas, 2)}</td><td>${cdslVNum(r.evoting, 2)}</td><td>${cdslVNum(r.other_operating, 2)}</td><td>${cdslVNum(r.other_ex_inv, 1)}</td></tr>`).join('')}</tbody></table></div>`,
      foot: 'Source: engine inputs (workbook 13_Other_Income rows 50 to 53; the Q2 FY27 e-voting figure of ₹ 22 Cr is typed from the call).' })}
    ${cdslVCasEvidenceMore()}</div>`;
  return cdslVShell('cas', lead, proj, meth, evid);
}
function cdslVDrawCas() {
  try { cdslVDrawCasMore(); } catch (err) { console.error('CDSL model: CAS evidence chart failed', err); }
  const qs = ['Q3FY26', 'Q4FY26', 'Q1FY27', 'Q2FY27'].concat(CDSL_V_EST_Q);
  const ds = [{ type: 'bar', label: 'Other income ex-investment (₹ Cr)', data: qs.map(q => cdslVG('b', 29, q)), backgroundColor: qs.map(q => cdslVTag(29, q) === 'actual' ? RX.ink : RX.model), borderWidth: 0 },
    cdslVLine('e-CAS', qs.map(q => cdslVCasQ('b', 26, q)), RX.rev, { pointRadius: 2 }), cdslVLine('e-voting', qs.map(q => cdslVCasQ('b', 27, q)), RX.grey, { pointRadius: 2 })];
  if (CDSL_V.sc) ds.push(cdslVLine('Scenario, total', qs.map(q => cdslVTag(29, q) === 'actual' ? null : cdslVG('s', 29, q)), RX.rev, { borderDash: [4, 3], pointRadius: 3 }));
  rxChart('brk-cdsl-cas-q', 'cdsl-cv-cas-q', 280, { data: { labels: qs.map(cdslVLabel), datasets: ds },
    options: { responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, scales: { y: { beginAtZero: true, title: { display: true, text: '₹ Cr' } }, x: { grid: { display: false }, ticks: { autoSkip: true, maxTicksLimit: 12, maxRotation: 60 } } } } });
}

// ── tab 5: Cost drivers ──────────────────────────────────────────────────────
const CDSL_V_COST_LINES = [[36, 'Employee cost', 'employee_growth'], [37, 'IT cost', 'it_growth'], [38, 'SEBI / IPF', null], [39, 'Other admin', 'admin_growth']];
const CDSL_V_V2_NOTE = 'Costs: driver model v2, approved by AB on 4 Dec 2026. Workbook mode is kept for comparison.';
function cdslVBuildCosts() {
  const L = CDSL_V.baseRun.levers, v2 = cdslVIsV2();
  const wbScen = CDSL_V.pubV2 && !v2;   // Workbook picked as a scenario on a v2 base
  const lead = rxAlert(v2 ? `<b>Driver model v2${CDSL_V.pubV2 ? ', the published run' : ' (scenario)'}.</b> ${CDSL_V_V2_NOTE} Employee, IT and the rest of the cost lines below are rebuilt from the annual-report drivers.${CDSL_V.pubV2 ? '' : ' Every tab shows Base (Workbook) | Scenario | Δ.'}`
    : wbScen ? `<b>Workbook mode (scenario).</b> ${CDSL_V_V2_NOTE} Employee, IT and other admin grow on the same quarter last year; SEBI / IPF is a share of operating revenue. Every tab shows Base (v2) | Scenario | Δ; choose Driver model v2 in the Cost mode switch above to return.`
    : `<b>Workbook mode, the published run.</b> Employee, IT and other admin grow on the same quarter last year; SEBI / IPF is a share of operating revenue. ${CDSL_V.v2ev ? 'Choose Driver model v2 in the Cost mode switch above to re-run the model on the annual-report drivers.' : 'This run does not carry the annual-report cost evidence, so the Driver model v2 switch is not offered.'}`, 'info');
  const kpis = rxKpis(CDSL_V_FYS.map(fy => {
    const v = cdslVG('s', 40, fy), vb = cdslVG('b', 40, fy), pv = cdslVG('s', 40, cdslVPrevFy(fy));
    return cdslVKpi(`${fy} total costs, ₹ Cr`, v, vb, `${cdslVYoyKpi(v, pv)} · ${cdslVPct(cdslVG('s', 55, fy), 1)} of total income`);
  }), 'Total expenses, excluding tax');
  const qc = cdslVQcols(CDSL_V_EST_Q, 40), fc = CDSL_V_FYS.map(fy => ({ p: fy, label: fy, tag: cdslVTag(40, fy) }));
  const lev = (m, key, fy) => {
    const run = m === 's' ? cdslVEff() : CDSL_V.baseRun;
    if (run.v2) {   // under v2 the employee growth is one constant; other admin has no single growth rate
      if (key === 'employee_growth') return run.v2.levers.g_employee;
      if (key === 'admin_growth') return cdslVYoy(cdslVG(m, 39, fy), cdslVG(m, 39, cdslVPrevFy(fy)));
    }
    const v = cdslVLev(m, key); return v ? v[CDSL_V_BLOCK_OF_FY[fy]] : null;
  };
  const frows = [];
  CDSL_V_COST_LINES.forEach(([row, name, key]) => {
    frows.push({ label: name, d: 1, get: (p, m) => cdslVG(m, row, p) });
    if (key) frows.push({ label: v2 && key === 'employee_growth' ? '&nbsp;&nbsp;growth applied to the same quarter last year (v2: constant)' : v2 && key === 'admin_growth' ? '&nbsp;&nbsp;YoY (v2: sum of its drivers)' : '&nbsp;&nbsp;growth applied to the same quarter last year', pct: true, d: 2, cls: 'cdsl-ind cdsl-drv', get: (p, m) => lev(m, key, p) });
    else frows.push({ label: '&nbsp;&nbsp;share of operating revenue', pct: true, d: 2, cls: 'cdsl-ind cdsl-drv', get: (p, m) => (m === 's' ? cdslVEff() : CDSL_V.baseRun).v2 ? cdslVG(m, 38, p) / cdslVG(m, 31, p) : cdslVLev(m, 'sebi_ipf_ratio') });
  });
  frows.push({ label: '<b>Total expenses (excl. tax)</b>', d: 1, get: (p, m) => cdslVG(m, 40, p) },
    { label: 'YoY', pct: true, d: 1, cls: 'cdsl-ind cdsl-drv', get: (p, m) => cdslVYoy(cdslVG(m, 40, p), cdslVG(m, 40, cdslVPrevFy(p))) },
    { label: 'Operating revenue (the SEBI / IPF base)', d: 1, cls: 'cdsl-ind cdsl-drv', get: (p, m) => cdslVG(m, 31, p) },
    { label: 'Expenses ÷ total income', pct: true, d: 1, cls: 'cdsl-ind cdsl-drv', get: (p, m) => cdslVG(m, 55, p) });
  const qrows = CDSL_V_COST_LINES.map(([row, name]) => ({ label: name, d: 1, get: (p, m) => cdslVG(m, row, p) })).concat([{ label: '<b>Total expenses (excl. tax)</b>', d: 1, get: (p, m) => cdslVG(m, 40, p) }]);
  const proj = `${kpis}${v2 ? cdslVV2Panels() : ''}
    <div class="cdsl-grid2">${rxPanel({ title: 'Quarterly total costs', body: `${rxCanvas('cdsl-cv-cost-q')}${cdslVLegendEs()}`, foot: cdslVFoot([40]) })}
    ${rxPanel({ title: 'The four cost lines', body: `${rxCanvas('cdsl-cv-cost-lines')}${rxLegend(CDSL_V_COST_LINES.map(([, n], i) => ({ label: n, color: cdslVCostColor(i), kind: 'line' })))}<p class="rx-chart-note">Dashed from Q3 FY27 (estimate).</p>`, foot: cdslVFoot([36, 37, 38, 39]) })}</div>
    ${rxPanel({ title: 'Cost drivers by financial year', meta: 'FY27: growth applies to H2 only (H1 is reported)', body: cdslVTable(fc, frows, { first: 'Financial year' }), foot: cdslVFoot([31, 36, 37, 38, 39, 40, 55]),
      how: cdslVHow('Each estimate quarter of employee, IT and other admin = the same quarter last year × (1 + the growth shown). SEBI / IPF = operating revenue (AIC + transaction + IPO / CA + online data) × the share shown. Total = the four lines; tax and PAT follow in the Consolidated P&L.') })}
    ${rxPanel({ title: 'Cost lines by quarter', body: cdslVTable(qc, qrows, { first: 'Quarter' }), foot: cdslVFoot([36, 37, 38, 39, 40]) })}`;
  const emp = L.employee_growth, it = L.it_growth, adm = L.admin_growth;
  const V2L = CDSL_V.baseRun.v2 && CDSL_V.baseRun.v2.levers;
  const meth = V2L ? `<div class="cdsl-steps"><ol>
    <li><b>Employee.</b> Same quarter last year × (1 + ${cdslVPct(V2L.g_employee, 2)}), the year-on-year change of the last two reported quarters combined, held constant to FY30 (D1).</li>
    <li><b>IT.</b> The workbook rule: same quarter last year × (1 + ${cdslVPct(L.it_growth.H2FY27, 2)} for H2 FY27, then ${cdslVPct(L.it_growth.FY28, 2)}, ${cdslVPct(L.it_growth.FY29, 2)}, ${cdslVPct(L.it_growth.FY30, 2)}).</li>
    <li><b>SEBI / IPF.</b> SEBI fee ${cdslVPct(V2L.sebi_pct_aic, 1)} and DP incentive ${cdslVPct(V2L.dp_pct_aic, 1)} of AIC, plus the IPF at ${cdslVPct(V2L.ipf_ratio, 1)} of profit before IPF less investment income (D3).</li>
    <li><b>Other admin.</b> Fixed costs, KYC (${cdslVPct(V2L.kyc_pct_online, 1)} of online data income), e-voting, e-CAS, SMS, e-sign, CSR, depreciation (capex ₹ ${fmtNum(V2L.capex_cr_year, 0)} Cr a year, D4) and bad debt: the component table above.</li>
    <li><b>Tax and shares.</b> Tax ${cdslVPct(L.tax_rate, 2)} of PBT; ${fmtNum(L.shares_cr, 2)} Cr shares.</li></ol></div>` : `<div class="cdsl-steps"><ol>
    <li><b>Employee.</b> Same quarter last year × (1 + growth): ${cdslVPct(emp.H2FY27, 2)} for H2 FY27 (the H1 FY27 year-on-year change), then ${cdslVPct(emp.FY28, 2)}, ${cdslVPct(emp.FY29, 2)}, ${cdslVPct(emp.FY30, 2)} (a ${fmtNum(L.taper_employee_pp * 100, 1)} point taper a year).</li>
    <li><b>IT.</b> Same rule: ${cdslVPct(it.H2FY27, 2)} for H2 FY27, then ${cdslVPct(it.FY28, 2)}, ${cdslVPct(it.FY29, 2)}, ${cdslVPct(it.FY30, 2)} (a ${fmtNum(L.taper_it_pp * 100, 1)} point taper a year).</li>
    <li><b>SEBI / IPF.</b> ${cdslVPct(L.sebi_ipf_ratio, 3)} of operating revenue, the ratio of the last four reported quarters.</li>
    <li><b>Other admin.</b> Same quarter last year × (1 + ${cdslVPct(adm.H2FY27, 2)}); the workbook holds this rate flat.</li>
    <li><b>Tax and shares.</b> Tax ${cdslVPct(L.tax_rate, 2)} of PBT; ${fmtNum(L.shares_cr, 2)} Cr shares.</li></ol></div>`;
  const act = CDSL_V_ALL_Q.slice(0, 10), pa = q => cdslVYoy(cdslVG('b', 37, q), cdslVG('b', 37, CDSL_V_ALL_Q[CDSL_V_ALL_Q.indexOf(q) - 4]));
  const evid = `<div class="cdsl-stack">${rxPanel({ title: 'Reported cost lines, deck', meta: 'Q1 FY25 to Q2 FY27', body: `<div class="rx-scroll"><table class="rx-table"><thead><tr><th class="rx-l">₹ Cr</th>${act.map(q => `<th>${cdslVLabel(q)}</th>`).join('')}</tr></thead><tbody>
      ${CDSL_V_COST_LINES.concat([[40, 'Total expenses']]).map(([row, name]) => `<tr><td class="rx-l">${name}</td>${act.map(q => `<td>${cdslVNum(cdslVG('b', row, q), 0)}</td>`).join('')}</tr>`).join('')}
      <tr><td class="rx-l">IT cost ÷ total income</td>${act.map(q => `<td>${cdslVPct(cdslVG('b', 37, q) / cdslVG('b', 30, q), 1)}</td>`).join('')}</tr>
      <tr><td class="rx-l">IT cost YoY</td>${act.map(q => `<td>${pa(q) == null ? '—' : cdslVPct(pa(q), 0)}</td>`).join('')}</tr></tbody></table></div>`,
      foot: cdslVFoot([30, 36, 37, 38, 39, 40]) })}
    ${cdslVCostsEvidenceMore()}</div>`;
  return cdslVShell('costs', lead, proj, meth, evid);
}
// ── Cost drivers under v2: component table, the four-row mapping, the bridge from the Workbook ──
function cdslVWbRun() {   // the Workbook run on the same non-v2 levers and switches as the open scenario
  const S = CDSL_V, lev = {};
  Object.keys(S.scen.levers).forEach(k => { if (!k.startsWith('v2_')) lev[k] = S.scen.levers[k]; });
  const sw = Object.assign({}, S.baseSwitches, S.scen.switches, { costs_mode: 'workbook' }), key = JSON.stringify([lev, sw]);
  if (!S.wbCache[key]) S.wbCache[key] = Object.keys(lev).length || JSON.stringify(sw) !== JSON.stringify(S.baseSwitches) ? cdslModelRun(S.model, lev, sw, S.v2ev) : S.baseRun;
  return S.wbCache[key];
}
// 'AR FY26 consolidated note 24, PDF p.323 [csv row 186] + ...' -> first reference and the number of further ones
function cdslVSrcShort(name, fy) {
  const raw = CDSL_V.v2ev.src[name] && CDSL_V.v2ev.src[name][fy];
  if (!raw) return null;
  const parts = raw.split(' + ');
  return escHtml(parts[0].replace(' consolidated', '')) + (parts.length > 1 ? ` and ${parts.length - 1} more row${parts.length > 2 ? 's' : ''}` : '');
}
// [component, evidence series for the source, driver text from the live v2 levers]
function cdslVV2Drivers(V, L) {
  const pc = (x, d = 2) => cdslVPct(x, d), as = (...a) => a.filter(Boolean).join('; ');
  return [
    ['employee', 'emp', `prior-year quarter × (1 + ${pc(V.g_employee)}), constant to FY30 (D1: Q1+Q2 FY27 over Q1+Q2 FY26)`],
    ['it', 'it', `Workbook rule: prior-year quarter × (1 + ${pc(V.it_growth.H2FY27)} for H2 FY27, ${pc(V.it_growth.FY28)}, ${pc(V.it_growth.FY29)}, ${pc(V.it_growth.FY30)})`],
    ['sebi_fee', 'sebi', `${pc(V.sebi_pct_aic)} of AIC`],
    ['dp_incentive', 'dp', `${pc(V.dp_pct_aic)} of AIC`],
    ['ipf', 'ipf', `${pc(V.ipf_ratio)} × (PBT after IPF − investment income), closed form (D3)`],
    ['kyc', 'kyc', `${pc(V.kyc_pct_online, 1)} of online data income (row 26)`],
    ['evoting_cost', 'evoting_cost', `${pc(V.evoting_cost_pct, 1)} of e-voting income`],
    ['ecas_cost', 'ecas_cost', `${pc(V.ecas_cost_pct, 1)} of e-CAS income`],
    ['sms', 'sms', `₹ ${fmtNum(V.sms_rs_per_account, 2)} per average BO account a year`],
    ['esign', 'esign_cost', `flat ₹ ${fmtNum(V.esign_cr_year, 1)} Cr a year`],
    ['csr', 'csr', `${pc(V.csr_pct, 1)} × average PBT of the 3 preceding FYs`],
    ['fixed', 'other_exp_total', `FY26 base ₹ ${fmtNum(V.fixed_fy26, 1)} Cr × (1 + ${pc(V.admin_growth.FY28)}) a year (D2), phased by the FY26 quarterly pattern`],
    ['depreciation', 'dep', `rate ${pc(V.dep_delta, 1)} on net block, capex ₹ ${fmtNum(V.capex_cr_year, 0)} Cr a year (D4)`],
    ['impairment', 'impairment', `${pc(V.impairment_pct_oprev, 1)} of operating revenue (row 31)`],
    ['residual', null, `FY26 residual ₹ ${fmtNum(V.residual_year, 2)} Cr a year (finance cost and other)`],
  ];
}
function cdslVV2ComponentTable() {
  const sc = cdslVEff(), V = sc.v2.levers, lines = sc.v2.lines, cols = ['FY27', 'FY28', 'FY29', 'FY30'];
  const h2 = k => cdslVSumOf(['Q3FY27', 'Q4FY27'].map(q => lines['v2_' + k].values[q]));
  const val = (k, fy) => fy === 'FY27' ? h2(k) : lines['v2_' + k].values[fy];
  const body = cdslVV2Drivers(V, sc.levers).map(([k, ev, drv]) => `<tr><td class="rx-l">${CDSLM_V2_LABELS[k]}</td>${cols.map(fy => `<td>${cdslVNum(val(k, fy), 1)}</td>`).join('')}
    <td class="rx-l">${drv}</td><td class="rx-l">${ev ? cdslVSrcShort(ev, 'FY26') || '—' : 'derived: P&L history other admin less the named components, FY26'}</td></tr>`).join('');
  const tot = fy => cdslVSumOf(CDSLM_V2_COMPONENTS.filter(k => k !== 'associate').map(k => val(k, fy)));
  return `<div class="rx-scroll"><table class="rx-table cdsl-tbl"><thead><tr><th scope="col" class="rx-l">₹ Cr</th><th>FY27 (H2 only)</th><th>FY28</th><th>FY29</th><th>FY30</th><th scope="col" class="rx-l">Driver</th><th scope="col" class="rx-l">Source (FY26 annual report)</th></tr></thead><tbody>${body}
    <tr><td class="rx-l"><b>Total of the components</b></td>${cols.map(fy => `<td><b>${cdslVNum(tot(fy), 1)}</b></td>`).join('')}<td class="rx-l" colspan="2">Share of associate profit is forecast at ${cdslVNum(V.associate_profit_year, 1)} and is not in the total</td></tr></tbody></table></div>`;
}
function cdslVV2Mapping() {
  const fys = CDSL_V_FYS, row = (n, name, parts, r) => `<tr><td class="rx-l">${n}. ${name}</td><td class="rx-l">${parts}</td>${fys.map(fy => `<td>${cdslVNum(cdslVG('s', r, fy), 1)}</td>`).join('')}</tr>`;
  return `<div class="rx-scroll"><table class="rx-table cdsl-tbl"><thead><tr><th scope="col" class="rx-l">Deck row</th><th scope="col" class="rx-l">Built from</th>${fys.map(fy => `<th>${fy}</th>`).join('')}</tr></thead><tbody>
    ${row(36, 'Employee', 'employee cost', 36)}${row(37, 'IT', 'IT cost', 37)}
    ${row(38, 'SEBI / IPF', 'SEBI annual fee + IPF contribution + DP incentive', 38)}
    ${row(39, 'Other admin', 'fixed / other + KYC + e-voting + e-CAS + SMS + e-sign + CSR + depreciation + bad debt + finance cost − share of associate profit', 39)}
    <tr><td class="rx-l"><b>Total costs</b></td><td class="rx-l">the four rows; PBT = total income − total costs</td>${fys.map(fy => `<td><b>${cdslVNum(cdslVG('s', 40, fy), 1)}</b></td>`).join('')}</tr></tbody></table></div>`;
}
const CDSL_V_BRIDGE_LINES = [['Employee', 36, 1], ['IT', 37, 1], ['SEBI / IPF', 38, 1], ['Other admin', 39, 1], ['Total costs', 40, 1], ['Investment income', 28, 1],
  ['PBT', 45, 1], ['PAT', 47, 1], ['EPS (₹)', 50, 2]];
function cdslVV2Bridge() {
  const wb = cdslVWbRun().rows, v2 = cdslVEff().rows, fys = CDSL_V_FYS;
  const body = CDSL_V_BRIDGE_LINES.map(([name, r, d]) => `<tr${r === 40 || r === 47 ? ' class="cdsl-tot"' : ''}><td class="rx-l">${name}</td>${fys.map(fy => {
    const a = wb[r][fy], b = v2[r][fy];
    return `<td>${cdslVNum(a, d)} → ${cdslVNum(b, d)} <span class="cdsl-sub">(${cdslVSigned(b - a, d) === '—' ? '0.0' : cdslVSigned(b - a, d)})</span></td>`;
  }).join('')}</tr>`).join('');
  return `<div class="rx-scroll"><table class="rx-table cdsl-tbl"><thead><tr><th scope="col" class="rx-l">Workbook → v2 (Δ)</th>${fys.map(fy => `<th>${fy}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>`;
}
function cdslVV2Panels() {
  const note = 'FY27 is Q1 and Q2 reported plus two v2 quarters, so its gap is small. v2 replaces only the estimate quarters; the ten reported quarters stay the deck figures.';
  return `${rxPanel({ title: 'Driver model v2: cost components', meta: 'FY27 shows H2 only: the H1 split is not disclosed', body: cdslVV2ComponentTable(), foot: 'Source: engine costs_v2 run in your browser on the annual-report evidence (consolidated, ₹ Cr); drivers are AB\'s decisions D1 to D4 or the named defaults.',
      how: cdslVHow('Each driver is a share, a growth rate or a flat amount applied to a line the model already projects (AIC, online data, e-CAS, e-voting, operating revenue, accounts) or to the prior year. IPF is solved in closed form because it is a share of profit after itself. Depreciation rolls the capex through a net-block rate; treasury under v2 adds back depreciation and deducts cash capex.') })}
    ${rxPanel({ title: 'Mapping to the four deck rows', body: cdslVV2Mapping(), foot: 'Source: scenario run; the components above add to these rows.' })}
    ${rxPanel({ title: 'Bridge: Workbook → v2', meta: '₹ Cr unless stated, financial years', body: cdslVV2Bridge(), foot: `${note} Both runs use the same revenue, treasury start and tax rate; investment income differs only through the treasury.` })}`;
}
function cdslVCostColor(i) { return [RX.model, RX.rev, RX.grey, RX.ink][i]; }
function cdslVDrawCosts() {
  try { cdslVDrawCostsMore(); } catch (err) { console.error('CDSL model: cost evidence charts failed', err); }
  cdslVBarQ('brk-cdsl-cost-q', 'cdsl-cv-cost-q', CDSL_V_ALL_Q, 'Total expenses, excl. tax (₹ Cr)', (m, q) => cdslVG(m, 40, q), 40);
  const ds = CDSL_V_COST_LINES.map(([row, name], i) => cdslVLine(name, CDSL_V_ALL_Q.map(q => cdslVG('b', row, q)), cdslVCostColor(i), cdslVDash(CDSL_V_EST_FROM)));
  rxChart('brk-cdsl-cost-lines', 'cdsl-cv-cost-lines', 280, { type: 'line', data: { labels: CDSL_V_ALL_Q.map(cdslVLabel), datasets: ds },
    options: { responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, scales: { y: { beginAtZero: true, title: { display: true, text: '₹ Cr' } }, x: { grid: { display: false }, ticks: { autoSkip: true, maxTicksLimit: 12, maxRotation: 60 } } } } });
}

// ── tab 6: Consolidated P&L ──────────────────────────────────────────────────
// Rows in the workbook's order (9_PL_Model rows 23 to 62). t = label, r = row, d = decimals, pct, cls (indent / muted / bold),
// pt = point in time (an FY column shows its Q4), q = quarterly view only (reported figures and checks)
const CDSL_V_PL_ROWS = [
  { sect: 'Revenue' },
  { t: 'AIC', r: 23 }, { t: 'Transaction charges', r: 24 }, { t: 'IPO / corporate action income', r: 25 }, { t: 'Online data charges', r: 26 },
  { t: 'Other income, incl. investment income', r: 27 },
  { t: 'of which investment income', r: 28, cls: 'cdsl-ind cdsl-drv' }, { t: 'of which other income ex-investment', r: 29, cls: 'cdsl-ind cdsl-drv' },
  { t: 'Total income', r: 30, cls: 'cdsl-tot' },
  { t: 'Operating revenue (AIC + transaction + IPO / CA + online data)', r: 31, cls: 'cdsl-ind cdsl-drv' },
  { t: 'Reported total income (deck)', r: 32, cls: 'cdsl-ind cdsl-drv', q: true }, { t: 'Check: total less reported', r: 33, cls: 'cdsl-ind cdsl-chk', q: true },
  { sect: 'Expenses' },
  { t: 'Employee cost', r: 36 }, { t: 'IT cost', r: 37 }, { t: 'SEBI / IPF', r: 38 }, { t: 'Other admin', r: 39 },
  { t: 'Total expenses (excl. tax)', r: 40, cls: 'cdsl-tot' },
  { t: 'Reported total expenses (deck)', r: 41, cls: 'cdsl-ind cdsl-drv', q: true }, { t: 'Check: total less reported', r: 42, cls: 'cdsl-ind cdsl-chk', q: true },
  { sect: 'Profit' },
  { t: 'Profit before tax', r: 45, cls: 'cdsl-tot' }, { t: 'Tax', r: 46 }, { t: 'Net profit (PAT)', r: 47, cls: 'cdsl-tot' },
  { t: 'Reported net profit (deck)', r: 48, cls: 'cdsl-ind cdsl-drv', q: true }, { t: 'Check: PAT less reported', r: 49, cls: 'cdsl-ind cdsl-chk', q: true },
  { t: 'EPS, ₹', r: 50, d: 2, cls: 'cdsl-tot' },
  { sect: 'Margins and growth' },
  { t: 'PBT margin', r: 53, pct: true }, { t: 'PAT margin', r: 54, pct: true }, { t: 'Expenses ÷ total income', r: 55, pct: true },
  { t: 'Total income growth YoY', r: 56, pct: true }, { t: 'AIC growth YoY', r: 57, pct: true }, { t: 'PAT growth YoY', r: 58, pct: true },
  { sect: 'Driver' },
  { t: 'CDSL BO accounts, period-end, lakh', r: 62, d: 0, pt: true, cls: 'cdsl-ind cdsl-drv' },
];
function cdslVPlCols(view) {
  return view === 'a' ? ['FY25', 'FY26', 'FY27', 'FY28', 'FY29', 'FY30'].map(fy => ({ p: fy, label: fy, tag: cdslVTag(47, fy) }))
    : CDSL_V_ALL_Q.map(q => ({ p: q, label: cdslVLabel(q), tag: cdslVTag(47, q) }));
}
function cdslVPlRowsFor(view) {
  return CDSL_V_PL_ROWS.filter(r => !(r.q && view === 'a')).map(r => r.sect ? { sect: true, label: r.sect }
    : Object.assign({}, r, { label: r.t, d: r.d == null ? 1 : r.d, get: (p, m) => cdslVGp(m, r.r, r.pt && view === 'a' ? 'Q4' + p : p) }));
}
function cdslVDiffers(b, s) { return b != null && s != null && Math.abs(b - s) > 1e-9 * Math.max(1, Math.abs(b)); }
// CSV of the table as shown (values rounded as on screen, percentages in per cent); with a scenario, a changed row adds Scenario and Delta rows
function cdslVPlCsv(view) {
  const cols = cdslVPlCols(view), rows = cdslVPlRowsFor(view).filter(r => !r.sect), sc = !!CDSL_V.sc;
  const esc = v => /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
  const cell = (v, r) => v == null || !isFinite(v) ? '' : (r.pct ? v * 100 : v).toFixed(r.d);
  const status = c => c.tag === 'actual' ? 'Actual' : sc && rows.some(r => cdslVDiffers(r.get(c.p, 'b'), r.get(c.p, 's'))) ? 'Scenario' : 'Estimate';
  const out = [['Rs crore unless stated'].concat(cols.map(c => c.label)), ['Status'].concat(cols.map(status))];
  rows.forEach(r => {
    const name = r.label + (r.pct ? ' (%)' : '');
    out.push([name].concat(cols.map(c => cell(r.get(c.p, 'b'), r))));
    if (sc && cols.some(c => cdslVDiffers(r.get(c.p, 'b'), r.get(c.p, 's')))) {
      out.push([`${name} [Scenario]`].concat(cols.map(c => cell(r.get(c.p, 's'), r))));
      out.push([`${name} [Delta]`].concat(cols.map(c => { const b = r.get(c.p, 'b'), s = r.get(c.p, 's'); return b == null || s == null ? '' : cell(s - b, r); })));
    }
  });
  return out.map(line => line.map(esc).join(',')).join('\n') + '\n';
}
function cdslVDownloadPl() {
  const view = CDSL_V.plView, blob = new Blob(['﻿', cdslVPlCsv(view)], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `cdsl_pl_${view === 'a' ? 'annual' : 'quarterly'}_${CDSL_V.run.as_of}.csv`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function cdslVBuildPl() {
  const S = CDSL_V, view = S.plView, L = S.baseRun.levers;
  const kpis = rxKpis(CDSL_V_FYS.map(fy => {
    const v = cdslVG('s', 47, fy), vb = cdslVG('b', 47, fy), pv = cdslVG('s', 47, cdslVPrevFy(fy));
    return cdslVKpi(`${fy} PAT, ₹ Cr`, v, vb, `${cdslVYoyKpi(v, pv)} · EPS ₹ ${cdslVNum(cdslVG('s', 50, fy), 2)}`);
  }), 'Net profit');
  const seg = rxSeg('cdslPlView', [['q', 'Quarterly'], ['a', 'Annual']], view, 'P&L periods') + `<button type="button" class="rx-btn" data-cdsl="csv">Download CSV</button>`;
  const rows = cdslVPlRowsFor(view);
  const used = CDSL_V_PL_ROWS.filter(r => !r.sect && !(r.q && view === 'a')).map(r => r.r);
  const note = view === 'a' ? 'Annual columns are the published FY columns (FY24 is not in the run); EPS is the sum of the four quarterly EPS.' : 'All 24 quarters of the run: 10 reported (Q1 FY25 to Q2 FY27) and 14 estimates.';
  const table = rxPanel({ title: 'Consolidated P&L', meta: note, right: seg, body: cdslVTable(cdslVPlCols(view), rows, { first: '₹ Cr unless stated', cls: 'cdsl-pl' }),
    foot: cdslVFoot(used) + ' Investment income and other income ex-investment are disclosed only for the last five reported quarters and the estimates; elsewhere only the total is shown. Check rows are zero for every reported quarter.',
    how: cdslVHow('Total income = AIC + transaction + IPO / CA + online data + other income. Total expenses = employee + IT + SEBI / IPF + other admin. PBT = total income less expenses; PAT = PBT less tax (' + cdslVPct(L.tax_rate, 1) + ' in estimates); EPS = PAT ÷ ' + fmtNum(L.shares_cr, 1) + ' Cr shares, and a FY EPS is the sum of its four quarters. Rows in grey are drivers and reported figures. CSV: the table as shown, in the period view you picked.') });
  const fc = CDSL_V_FYS.map(fy => ({ p: fy, label: fy, tag: cdslVTag(26, fy) }));
  const orows = [{ label: 'Online data charges', d: 1, get: (p, m) => cdslVG(m, 26, p) }, { label: 'YoY', pct: true, d: 1, cls: 'cdsl-ind cdsl-drv', get: (p, m) => cdslVYoy(cdslVG(m, 26, p), cdslVG(m, 26, cdslVPrevFy(p))) },
    { label: 'Investment income', d: 1, get: (p, m) => cdslVG(m, 28, p) }, { label: 'YoY', pct: true, d: 1, cls: 'cdsl-ind cdsl-drv', get: (p, m) => cdslVYoy(cdslVG(m, 28, p), cdslVG(m, 28, cdslVPrevFy(p))) },
    { label: 'CDSL BO accounts at year-end, lakh', d: 0, cls: 'cdsl-ind cdsl-drv', get: (p, m) => cdslVG(m, 62, 'Q4' + p) }];
  const on = CDSL_V.ev.online_calibration;
  const other = `<div class="cdsl-grid2">${rxPanel({ title: 'Online data and investment income', meta: 'their own lines in the P&L', body: cdslVTable(fc, orows, { first: 'Financial year' }),
      foot: cdslVFoot([26, 28, 62], ['online_calibration']) + ' Investment income FY25 and FY26 are not split in the run.',
      how: cdslVHow(`<b>Online data (KYC)</b> = ₹ ${fmtNum(L.online_base, 2)} Cr + ₹ ${fmtNum(L.online_slope, 3)} Cr × industry net new demat accounts in the quarter, in lakh; industry accounts grow ${cdslVPct(L.online_growth_h2fy27, 1)} a year. <b>Investment income</b> = treasury × ${cdslVPct(L.treasury_yield, 2)} ÷ 4, the treasury rolling forward from ₹ ${fmtNum(L.treasury_start, 1)} Cr at Sep-26 with PAT added and dividends (${cdslVPct(L.payout, 1)} payout, paid in Q2) and capex (₹ ${fmtNum(L.capex, 2)} Cr a year) taken out.`) })}
    ${on ? rxPanel({ title: 'Online data: fitted vs actual', meta: `Q2 FY25 to Q2 FY27 · R² ${fmtNum(on.rsq, 2)} · typical miss ₹ ${fmtNum(on.steyx, 1)} Cr`, body: `${rxCanvas('cdsl-cv-pl-online')}${rxLegend([{ label: 'Actual', color: RX.ink }, { label: 'Fitted', color: RX.model, kind: 'line' }])}`, foot: cdslVFoot([], ['online_calibration']) }) : cdslVNoEvidence('The online data calibration was not published with this run.')}</div>`;
  return `<div class="rx cdsl-wrap">${cdslVTop('pl')}${kpis}${table}<section class="cdsl-block cdsl-proj"><h2 class="cdsl-bh">Other revenue lines</h2>${other}</section></div>`;
}
function cdslVDrawPl() {
  const on = CDSL_V.ev.online_calibration;
  if (!on) return;
  rxChart('brk-cdsl-pl-online', 'cdsl-cv-pl-online', 260, { data: { labels: on.rows.map(r => cdslVLabel(r.quarter)), datasets: [
    { type: 'bar', label: 'Online data charges (₹ Cr)', data: on.rows.map(r => r.online_income), backgroundColor: RX.ink, borderWidth: 0 }, cdslVLine('Fitted', on.rows.map(r => r.fitted), RX.model, { pointRadius: 3 })] },
    options: { responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, scales: { y: { beginAtZero: true, title: { display: true, text: '₹ Cr' } }, x: { grid: { display: false } } } } });
}

// ── tab 7: Valuation ─────────────────────────────────────────────────────────
// Daily TTM P/E from the engine's valuation.json (NSE CM bhavcopy close × shares in force ÷ TTM PAT). The bands are the brokers' P/E bands:
// mean ± 1 and ± 2 sample SD (STDEV.S; cdslMBands in 35-cdsl-model.js), recomputed here for the window picked over the daily P/E values,
// the window ending at the latest date. Forward P/E and implied prices use the EPS of the JS engine (base, or the open scenario).
const CDSL_V_WINS = [['6M', '6M'], ['1Y', '1Y'], ['2Y', '2Y'], ['3Y', '3Y'], ['since_2025-04-01', 'Since 1 Apr 2025'], ['custom', 'Custom']];
const CDSL_V_WIN_MONTHS = { '6M': 6, '1Y': 12, '2Y': 24, '3Y': 36 };
const CDSL_V_LEVELS = [['minus2', '−2 SD'], ['minus1', '−1 SD'], ['mean', 'Mean'], ['plus1', '+1 SD'], ['plus2', '+2 SD']];
function cdslVEpsFy(mode, fy) { return cdslVSumOf(cdslVQuarters(fy).map(q => cdslVG(mode, 50, q))); }
function cdslVAddMonths(iso, n) {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 10);
}
// Daily rows of the window and its bands. win = a preset key or 'custom' (from, to as ISO dates; to defaults to the latest date).
// Presets end at the latest date. Returns { from, to, rows, band } where band is null when fewer than two days fall in the window.
function cdslVValWindow(daily, win, from, to) {
  const pe = daily.filter(r => r.pe != null), last = pe.length ? pe[pe.length - 1].date : '';
  let f = from, t = to || last;
  if (win !== 'custom') {
    t = last;
    f = win === 'since_2025-04-01' ? '2025-04-01' : last ? cdslVAddMonths(last, -CDSL_V_WIN_MONTHS[win]) : '';
  }
  const rows = pe.filter(r => (!f || r.date >= f) && (!t || r.date <= t));
  return { from: f, to: t, rows, band: rows.length > 1 ? Object.assign(cdslMBands(rows.map(r => r.pe)), { n: rows.length }) : null };
}
function cdslVValCurrent() {
  const S = CDSL_V;
  return cdslVValWindow(S.val.daily, S.valWin, S.valFrom, S.valTo);
}
function cdslVValKpis(w) {
  const S = CDSL_V, V = S.val, last = V.daily[V.daily.length - 1], close = last.close;
  const b3 = cdslVValWindow(V.daily, '3Y').band;
  const fwd = fy => cdslVKpi(`Forward P/E ${fy}E, ×`, close / cdslVEpsFy('s', fy), close / cdslVEpsFy('b', fy), `close ÷ EPS ₹ ${cdslVNum(cdslVEpsFy('s', fy), 2)}${S.sc ? ' (scenario)' : ' (base)'}`, 1);
  return rxKpis([
    rxKpi('Latest close, ₹', cdslVNum(close, 2), escHtml(rxDate(last.date)), { accent: true }),
    rxKpi('TTM P/E, ×', cdslVNum(last.pe, 1), last.ttm_pat_cr != null ? `TTM PAT ₹ ${cdslVNum(last.ttm_pat_cr, 1)} Cr · ${fmtNum(last.shares_cr, 1)} Cr shares` : 'close ÷ TTM EPS'),
    fwd('FY27'), fwd('FY28'),
    rxKpi('3Y mean P/E, ×', b3 ? cdslVNum(b3.mean, 1) : '—', b3 ? `± 1 SD ${cdslVNum(b3.minus1, 1)}–${cdslVNum(b3.plus1, 1)} · ${fmtNum(b3.n, 0)} days` : ''),
  ], 'Valuation');
}
function cdslVValControls() {
  const S = CDSL_V, w = cdslVValCurrent(), custom = S.valWin === 'custom';
  const lo = S.val.daily[0].date, hi = S.val.daily[S.val.daily.length - 1].date;
  const inputs = custom ? `<span class="cdsl-inwrap"><label class="rx-lbl">From <input class="rx-in" type="date" data-cdsl-vfrom min="${lo}" max="${hi}" value="${escHtml(w.from || '')}" aria-label="Window start"></label>
    <label class="rx-lbl">To <input class="rx-in" type="date" data-cdsl-vto min="${lo}" max="${hi}" value="${escHtml(w.to || '')}" aria-label="Window end"></label></span>` : '';
  return `<div class="brk-price-controls"><div><div class="rx-lbl">Window</div>${rxSeg('cdslValWin', CDSL_V_WINS, S.valWin, 'P/E window')}</div>${inputs}</div>`;
}
function cdslVValChartPanel(w) {
  const lbl = (CDSL_V_WINS.find(x => x[0] === CDSL_V.valWin) || [0, ''])[1];
  const b = w.band;
  const meta = b ? `${escHtml(rxDate(w.rows[0].date))} – ${escHtml(rxDate(w.rows[w.rows.length - 1].date))} · ${fmtNum(b.n, 0)} days · mean ${fmtNum(b.mean, 1)}× ± 1 SD ${fmtNum(b.sd, 1)}` : escHtml(lbl);
  const body = `${cdslVValControls()}${b ? `<div class="rx-pb">${rxCanvas('cdsl-cv-val-pe')}<div data-cdsl-leg="pe"></div></div>` : '<div class="rx-empty">Fewer than two trading days in this window: pick a longer one.</div>'}`;
  return rxPanel({ title: `TTM P/E · ${escHtml(lbl)}`, meta, body,
    foot: 'NSE CM bhavcopy closes; P/E = close × shares in force ÷ TTM consolidated PAT attributable to owners; bands = mean ± 1/2 sample SD.',
    how: cdslVHow('The bands are over the daily P/E values of the window picked, ending at the latest date, so they move with it. The mean and the sample SD (n − 1) are computed in the page; for 6M, 1Y, 2Y, 3Y and Since 1 Apr 2025 they equal the bands the engine publishes. The diamond marks the bonus ex-date (1:1, 23 Aug 2024). Closes are raw, not bonus-adjusted; P/E stays comparable across it because each day uses the shares in force that day. Hover a day for its P/E and its distance from the mean.') });
}
function cdslVValPrices(w) {
  const S = CDSL_V, close = S.val.daily[S.val.daily.length - 1].close, b = w.band, sc = !!S.sc;
  if (!b) return '';
  const e = { b27: cdslVEpsFy('b', 'FY27'), b28: cdslVEpsFy('b', 'FY28'), s27: cdslVEpsFy('s', 'FY27'), s28: cdslVEpsFy('s', 'FY28') };
  const cell = (pe, eps) => `<td>${cdslVNum(pe * eps, 0)}</td><td>${cdslVSigned(pe * eps / close - 1, 1, true).replace(' pp', ' %')}</td>`;
  const head2 = (t, k) => `<th scope="col" colspan="2">${t}</th>`;
  const rows = CDSL_V_LEVELS.map(([k, label]) => `<tr><td class="rx-l">${label}</td><td>${cdslVNum(b[k], 1)}</td>${cell(b[k], e.b27)}${cell(b[k], e.b28)}${sc ? cell(b[k], e.s27) + cell(b[k], e.s28) : ''}</tr>`).join('');
  const sub = `<th scope="col"></th><th scope="col"></th>${'<th scope="col">₹</th><th scope="col">vs close</th>'.repeat(sc ? 4 : 2)}`;
  return rxPanel({ title: 'Implied price', meta: `band P/E × EPS · ${escHtml((CDSL_V_WINS.find(x => x[0] === S.valWin) || [0, ''])[1])} window · close ₹ ${cdslVNum(close, 2)}`,
    body: `<div class="rx-scroll"><table class="rx-table cdsl-tbl"><thead><tr><th scope="col" class="rx-l">Band</th><th scope="col">P/E, ×</th>${head2('FY27E base (EPS ₹ ' + cdslVNum(e.b27, 2) + ')')}${head2('FY28E base (EPS ₹ ' + cdslVNum(e.b28, 2) + ')')}${sc ? head2('FY27E scenario (EPS ₹ ' + cdslVNum(e.s27, 2) + ')') + head2('FY28E scenario (EPS ₹ ' + cdslVNum(e.s28, 2) + ')') : ''}</tr><tr>${sub}</tr></thead><tbody>${rows}</tbody></table></div>`,
    foot: 'Implied price = the band\'s TTM P/E × EPS (the sum of the four quarterly EPS of the financial year, from the model); vs close = implied price ÷ latest close − 1.',
    how: cdslVHow('Each row applies one level of the selected window\'s trailing P/E band to the FY27 and FY28 EPS of the model. With a scenario open the scenario EPS columns appear beside the base ones.') });
}
function cdslVValQuarters() {
  const V = CDSL_V.val, qs = V.quarters || [];
  if (!qs.length) return '';
  const last = V.daily[V.daily.length - 1], ttm = new Set(last.ttm_quarters || []);
  const rows = qs.map(q => `<tr${ttm.has(q.quarter) ? ' class="cdsl-tot"' : ''}><td class="rx-l">${escHtml(q.quarter)}</td><td>${cdslVNum(q.pat_cr, 2)}</td><td>${escHtml(rxDate(q.results_date))}</td>
    <td class="rx-l" title="${escHtml(q.source || '')}"><small style="display:inline-block;max-width:34em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;vertical-align:bottom">${escHtml(q.source || '')}</small></td></tr>`).join('');
  return rxPanel({ title: 'TTM PAT', meta: `latest TTM ₹ ${cdslVNum(last.ttm_pat_cr, 2)} Cr = ${(last.ttm_quarters || []).map(escHtml).join(' + ')}`,
    body: `<div class="rx-scroll"><table class="rx-table cdsl-tbl"><thead><tr><th scope="col" class="rx-l">Quarter</th><th scope="col">PAT, ₹ Cr</th><th scope="col">Results date</th><th scope="col" class="rx-l">Source (hover for the full line)</th></tr></thead><tbody>${rows}</tbody></table></div>`,
    foot: 'Consolidated PAT attributable to owners, from CDSL\'s filed results. Rows in bold are the four quarters in the latest TTM; a quarter enters the TTM from its results date.' });
}
function cdslVBuildVal() {
  const S = CDSL_V, V = S.val;
  const eps = rxPanel({ title: 'EPS the bands are read against', meta: 'quarterly and financial year', body: cdslVTable(
      ['FY25', 'FY26', 'FY27', 'FY28', 'FY29', 'FY30'].map(fy => ({ p: fy, label: fy, tag: cdslVTag(50, fy) })),
      [1, 2, 3, 4].map(k => ({ label: `Q${k} EPS`, d: 2, cls: 'cdsl-ind cdsl-drv', get: (p, m) => cdslVG(m, 50, `Q${k}${p}`) })).concat([{ label: '<b>FY EPS (sum of the four quarters)</b>', d: 2, get: (p, m) => cdslVEpsFy(m, p) }]), { first: '₹ per share' }),
    foot: cdslVFoot([50]) + ' A financial year\'s EPS is the sum of its four quarterly EPS (not the year\'s PAT ÷ shares); this equals the published FY column of row 50.',
    how: cdslVHow('EPS = PAT ÷ shares in each quarter (9_PL_Model row 50). With a scenario open, the Scenario and Δ lines show the EPS the scenario implies.') });
  if (!V) {
    const nv = ((S.run.counts || {}).sb_cdsl_valuation) || 0;
    const kpis = rxKpis(CDSL_V_FYS.map(fy => {
      const v = cdslVEpsFy('s', fy), vb = cdslVEpsFy('b', fy), pv = cdslVEpsFy('s', cdslVPrevFy(fy));
      return cdslVKpi(`${fy} EPS, ₹`, v, vb, `${cdslVYoyKpi(v, pv)} · sum of four quarters`, 2);
    }), 'EPS, sum of the four quarters');
    const empty = rxPanel({ title: 'P/E bands', body: `<div class="rx-empty"><b>[SOURCE NEEDED: CDSL daily share price series] — P/E bands appear once the engine publishes valuation.json</b>
      <br>${nv ? `The run reports ${nv} valuation rows, but no daily P/E series was served.` : 'The published run has no valuation rows (sb_cdsl_valuation is empty) and the dashboard holds no CDSL price series, so no P/E, band or implied price is shown.'}</div>`,
      foot: cdslVFoot([]) + (S.run.valuation_note ? ` ${escHtml(S.run.valuation_note)}.` : '') });
    return `<div class="rx cdsl-wrap">${cdslVTop('val')}${kpis}${empty}${eps}</div>`;
  }
  const w = cdslVValCurrent();
  return `<div class="rx cdsl-wrap">${cdslVTop('val')}${cdslVValKpis(w)}${cdslVValChartPanel(w)}
    <p class="rx-foot">No historical forward-P/E bands: there is no non-sell-side record of past forward EPS.</p>
    ${cdslVValPrices(w)}${cdslVValQuarters()}${eps}</div>`;
}
function cdslVDrawVal() {
  const S = CDSL_V;
  if (!S.val) return;
  const w = cdslVValCurrent(), b = w.band, el = cdslVSection('val');
  if (!b || !el) return;
  const leg = el.querySelector('[data-cdsl-leg="pe"]'), dates = w.rows.map(r => r.date);
  const html = brkValBandChart('brk-cdsl-val-pe', 'cdsl-cv-val-pe', dates, w.rows.map(r => r.pe), b.mean, b.sd, x => fmtNum(x, 1) + '×', 'TTM P/E', { legendDigits: 1, tickDigits: 0 });
  const ex = (S.val.ex_dates || []).filter(x => dates.includes(x.ex_date));
  let extra = '';
  if (ex.length && charts['brk-cdsl-val-pe']) {
    const data = dates.map(() => null);
    ex.forEach(x => { data[dates.indexOf(x.ex_date)] = w.rows[dates.indexOf(x.ex_date)].pe; });
    const ch = charts['brk-cdsl-val-pe'];
    ch.data.datasets.push({ label: 'Bonus ex-date', data, showLine: false, borderColor: RX.rev, backgroundColor: RX.rev, pointStyle: 'rectRot', pointRadius: 6, pointHoverRadius: 7 });
    ch.update();
    extra = rxLegend([{ label: `Bonus ex-date ${ex.map(x => rxDate(x.ex_date)).join(', ')}`, color: RX.rev, kind: 'tick' }]);
  }
  if (leg) leg.innerHTML = html + extra;
}
function cdslVWireVal(el) {
  const redraw = () => { cdslVRenderTab('val'); cdslVDraw('val'); };
  rxOnSeg(el, 'cdslValWin', v => {
    if (v === 'custom' && !CDSL_V.valFrom) { const w = cdslVValWindow(CDSL_V.val.daily, CDSL_V.valWin, '', ''); CDSL_V.valFrom = w.from; CDSL_V.valTo = w.to; }
    CDSL_V.valWin = v; redraw();
  });
  const f = el.querySelector('[data-cdsl-vfrom]'), t = el.querySelector('[data-cdsl-vto]');
  [f, t].forEach(inp => inp && inp.addEventListener('change', () => {
    if (f.value) CDSL_V.valFrom = f.value;
    if (t.value) CDSL_V.valTo = t.value;
    redraw();
  }));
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
    <div class="rx-drawer-sec"><h3 class="cdsl-h3">Transaction income</h3>${grp('txn')}</div>
    <div class="rx-drawer-sec"><h3 class="cdsl-h3">IPO income</h3>${grp('ipo')}<p class="rx-drawer-note">The quarterly seasonality of IPO counts is not editable here.</p></div>
    <div class="rx-drawer-sec"><h3 class="cdsl-h3">CAS</h3>${grp('cas')}</div>
    <div class="rx-drawer-sec"><h3 class="cdsl-h3">Cost drivers</h3>${grp('costs')}</div>
    <div class="rx-drawer-sec" data-cdsl-v2sec${cdslVSwitch('costs_mode') === 'v2' ? '' : ' hidden'}><h3 class="cdsl-h3">Driver model v2</h3>${grp('v2')}
      <p class="rx-drawer-note">Pending AB's approval. Under v2 the employee growth, taper and SEBI / IPF ratio above do not apply; IT and other-admin growth still do. Reset returns to Workbook.</p></div>
    <div class="rx-drawer-sec"><h3 class="cdsl-h3">Online data and investment income</h3>${grp('pl')}</div>`;
}
function cdslVNiftyPreset(kind) {
  const def = CDSL_V.defLevers.nifty_view, out = {};
  CDSL_V_EST_Q.forEach((q, i) => { out[q] = kind === 'ab' ? def[q] : kind === 'flat' ? 0 : kind === 'up5' ? 0.05 : (i < 4 ? -0.03 : 0.03); });
  return out;
}
function cdslVSyncDrawer() {
  if (typeof rxDrawerOpen !== 'function' || !rxDrawerOpen()) return;
  const body = rxDrawerBody(), S = CDSL_V, eff = Object.assign({}, S.defLevers, S.scen.levers), act = document.activeElement;
  CDSL_V_BLOCK_LEVERS.forEach(k => { eff[k] = Object.assign({}, S.defLevers[k], S.scen.levers[k]); });
  body.querySelectorAll('[data-cdsl-lever]').forEach(el => {
    const f = CDSL_V_FIELDS.find(x => x.key === el.dataset.cdslLever);
    if (el !== act) el.value = (cdslVLeverVal(eff, f.key) * f.scale).toFixed(f.dp);
    el.closest('.cdsl-fld').classList.toggle('cdsl-changed', cdslVLeverSet(S.scen.levers, f.key));
  });
  const nv = eff.nifty_view, dv = S.defLevers.nifty_view;
  body.querySelectorAll('[data-cdsl-nifty]').forEach(el => {
    const q = el.dataset.cdslNifty;
    if (el !== act) el.value = (nv[q] * 100).toFixed(2);
    el.closest('.cdsl-nq').classList.toggle('cdsl-changed', !cdslVSame(nv[q], dv[q]));
  });
  const v2sec = body.querySelector('[data-cdsl-v2sec]');
  if (v2sec) v2sec.hidden = cdslVSwitch('costs_mode') !== 'v2';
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
    else if (b.dataset.cdsl === 'csv') cdslVDownloadPl();
  });
  el.addEventListener('toggle', e => { const d = e.target; if (d.dataset && d.dataset.cdslDet) CDSL_V.open[d.dataset.cdslDet] = d.open; }, true);
}
function cdslVRenderTab(tab) {
  const el = cdslVSection(tab);
  if (!el) return;
  const build = { aic: cdslVBuildAic, txn: cdslVBuildTxn, ipo: cdslVBuildIpo, cas: cdslVBuildCas, costs: cdslVBuildCosts, pl: cdslVBuildPl, val: cdslVBuildVal }[tab];
  el.innerHTML = build();
  cdslVWire(el);
  rxOnSeg(el, 'cdslCost', v => { cdslVSetSwitch('costs_mode', v); cdslVApply(); });
  if (tab === 'aic') rxOnSeg(el, 'cdslSrc', v => { cdslVSetSwitch('aic_source', v); cdslVApply(); });
  if (tab === 'val' && CDSL_V.val) cdslVWireVal(el);
  if (tab === 'pl') rxOnSeg(el, 'cdslPlView', v => { CDSL_V.plView = v; cdslVRenderTab('pl'); cdslVDraw('pl'); });
}
function cdslVDraw(tab) {
  try { ({ aic: cdslVDrawAic, txn: cdslVDrawTxn, ipo: cdslVDrawIpo, cas: cdslVDrawCas, costs: cdslVDrawCosts, pl: cdslVDrawPl, val: cdslVDrawVal }[tab] || (() => {}))(); } catch (err) { console.error(`CDSL model: ${tab} charts failed`, err); }
}
function cdslVRender() { CDSL_V_TABS.forEach(t => { cdslVRenderTab(t.id); cdslVDraw(t.id); }); }
function cdslVMeta() {
  const r = CDSL_V && CDSL_V.run;
  if (!r) return { quarter: '—', updated: 'no run yet' };
  const first = CDSL_V_EST_Q.find(q => cdslVTag(24, q) === 'estimate') || CDSL_V_EST_Q[0];
  return { quarter: cdslVLabel(first), updated: fmtLongDate(r.as_of), updatedTitle: `${cdslVRunLabel(r)}, engine ${r.engine_version}` };
}

registerBrokerView({
  id: CDSL_V_ID,
  label: 'CDSL model',
  tabs: CDSL_V_TABS,
  titles: { aic: 'CDSL model: annual issuer charges (AIC)', txn: 'CDSL model: transaction income', ipo: 'CDSL model: IPO and corporate action income', cas: 'CDSL model: CAS and other income', costs: 'CDSL model: cost drivers', pl: 'CDSL model: consolidated P&L', val: 'CDSL model: valuation' },
  load: owns => cdslVLoad(owns),
  build: cdslVRender,
  onShow: tab => cdslVDraw(tab),
  meta: cdslVMeta,
});
