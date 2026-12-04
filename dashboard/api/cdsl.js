/**
 * Vercel Serverless Function: /api/cdsl
 *
 * Read-only proxy for the CDSL model the brokers-dashboard engine publishes (sb_cdsl_* tables of its Supabase
 * project; publishable key BROKERS_SUPABASE_KEY, anon SELECT under RLS). It never writes, and the page shows the
 * published figures: only scenarios are re-computed in the browser (js/35-cdsl-model.js).
 *
 * Query params:
 *   view = run | lines | evidence | inputs | valuation     (400 otherwise)
 *   run  = <uuid>                              a specific run instead of the latest successful CDSL run
 *
 * run      -> the sb_runs row (run_id, as_of_date, code_version, parity_pass, notes ...)
 * lines    -> sb_cdsl_model_lines: [{ freq, period_key, line, label, value, unit, tag, method_key, row_ref, sort_order }]
 * evidence -> sb_cdsl_evidence:    [{ panel, chart_key, payload }]
 * inputs   -> { series, assumptions }: sb_cdsl_series and sb_cdsl_assumptions rows. TODO (engine side): the page's
 *             scenario engine wants the engine's assembled { inputs, levers, switches } document; until the engine
 *             publishes it (or a sb_cdsl_inputs table exists) the page shows "scenario unavailable" on this source.
 *             scripts/serve_cdsl_local.py serves the assembled document from the run folder.
 * valuation -> { daily: [{ date, close, eps_ttm, pe }], bands: { <window key>: { mean, sd, n } } } from sb_cdsl_valuation.
 *             TODO (engine side): the table's columns cannot carry valuation.json's quarters (PAT, results date, source),
 *             ex_dates, forward block, per-window from/to or the TTM PAT and shares behind each day, so on this source the
 *             page shows the P/E chart and bands but no TTM PAT table or ex-date marker. Needs a column (e.g. payload jsonb)
 *             or a sb_cdsl_evidence panel; the migration is not changed here.
 * Same shapes as the local server, so the page does not care which one answers.
 *
 * Example: GET /api/cdsl?view=lines
 */

const DEFAULT_URL = 'https://everjfpbnlbcpuarnhob.supabase.co';
const PAGE = 1000;
// Edge cache for every 200; dashboard/vercel.json sets the same for /api/cdsl. A run is published once a day.
const CACHE_CONTROL = 'public, max-age=60, s-maxage=300, stale-while-revalidate=3600';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const VIEWS = ['run', 'lines', 'evidence', 'inputs', 'valuation'];

async function sb(path, all = false) {
  const base = process.env.BROKERS_SUPABASE_URL || DEFAULT_URL;
  const key = process.env.BROKERS_SUPABASE_KEY;
  if (!key) throw Object.assign(new Error('BROKERS_SUPABASE_KEY is not set'), { status: 500 });
  const out = [];
  for (let from = 0; ; from += PAGE) {
    const res = await fetch(`${base}/rest/v1/${path}`, {
      headers: { apikey: key, Accept: 'application/json', Range: `${from}-${from + PAGE - 1}` },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw Object.assign(new Error(`Supabase returned ${res.status} for ${path.split('?')[0]}`), { status: 502 });
    const rows = await res.json();
    out.push(...rows);
    if (!all || rows.length < PAGE) return out;
  }
}

async function latestRun(runId) {
  const cols = 'run_id,broker_id,mode,as_of_date,started_at,finished_at,status,parity_pass,code_version,notes';
  const filter = runId ? `run_id=eq.${runId}` : 'status=eq.success&order=started_at.desc&limit=1';
  const rows = await sb(`sb_runs?select=${cols}&broker_id=eq.CDSL&${filter}`);
  return rows[0] || null;
}

async function viewData(view, runId) {
  if (view === 'inputs') {
    const [series, assumptions] = await Promise.all([
      sb('sb_cdsl_series?select=series_key,period_date,value,unit,is_actual,source_ref&order=series_key,period_date', true),
      sb('sb_cdsl_assumptions?select=key,effective_from,value,unit,rationale,set_by,set_on&order=key,effective_from', true),
    ]);
    return { series, assumptions };
  }
  const run = await latestRun(runId);
  if (view === 'run') return run;
  if (!run) return view === 'valuation' ? {} : [];
  if (view === 'valuation') {
    const rows = await sb(`sb_cdsl_valuation?select=kind,key,close,eps_ttm,pe,mean,sd,n&run_id=eq.${run.run_id}&order=key`, true);
    const bands = {};
    rows.filter(r => r.kind === 'window').forEach(r => { bands[r.key] = { mean: r.mean, sd: r.sd, n: r.n }; });
    return { daily: rows.filter(r => r.kind === 'day').map(r => ({ date: r.key, close: r.close, eps_ttm: r.eps_ttm, pe: r.pe })), bands };
  }
  const t = view === 'lines' ? 'sb_cdsl_model_lines?select=freq,period_key,line,label,value,unit,tag,method_key,row_ref,sort_order&order=sort_order'
    : 'sb_cdsl_evidence?select=panel,chart_key,payload&order=panel,chart_key';
  return sb(`${t}&run_id=eq.${run.run_id}`, true);
}

module.exports = async function handler(req, res) {
  const view = String(req.query.view || 'lines').toLowerCase();
  const runId = req.query.run ? String(req.query.run).toLowerCase() : null;
  if (!VIEWS.includes(view) || (runId && !UUID.test(runId))) return res.status(400).json({ error: 'Invalid view or run param' });
  try {
    const body = await viewData(view, runId);
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', CACHE_CONTROL);
    return res.status(200).json(body);
  } catch (err) {
    return res.status(err.status || 502).json({ error: err.message });
  }
};
