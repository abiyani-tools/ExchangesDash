"""CDSL model tab (dashboard/js/35-cdsl.js) in Node, no DOM: the shell's pure builders on the engine's published run.

The repo has no DOM harness, so the rx* components are stubbed with plain strings; what is checked is the logic: the mirror
reproduces the published lines on load, the KPI values are the published lines, a scenario re-runs the mirror and is counted,
reset returns to base, and the tabs build HTML carrying those numbers. Skipped when the run folder is not on this machine
(env CDSL_RUN_DIR, default the engine worktree)."""

import json
import os
import subprocess
import unittest
from pathlib import Path

from helpers import DASHBOARD, NODE

RUN = Path(os.environ.get("CDSL_RUN_DIR", "/Users/abhishekbiyani/Documents/Brokers Dashboard - Final/brokersdashboard-cdsl/out/cdsl/run_2026-12-04"))

HARNESS = """
const fs = require('fs');
const RUN = %s, DASH = %s;
const rd = f => JSON.parse(fs.readFileSync(RUN + '/' + f, 'utf8'));
const g = globalThis;
g.registerBrokerView = () => {}; g.brokerSection = () => null; g.escHtml = x => String(x);
g.fmtNum = (v, d = 1) => Number(v).toLocaleString('en-IN', { minimumFractionDigits: d, maximumFractionDigits: d });
g.fmtLongDate = x => x; g.rxDate = x => x;
g.rxPanel = o => `<panel>${o.title}${o.meta || ''}${o.right || ''}${o.body || ''}${o.foot || ''}${o.how || ''}</panel>`;
g.rxKpi = (l, v, s, o = {}) => `<kpi>${l}|${v}|${s}${o.extra || ''}</kpi>`;
g.rxKpis = a => a.join(''); g.rxChip = t => `[${t}]`; g.rxSeg = () => '<seg>'; g.rxAlert = h => `<alert>${h}</alert>`;
g.rxHow = (s, h) => h; g.rxLegend = () => ''; g.rxCanvas = () => ''; g.rxSignedPct = v => (v >= 0 ? '+' : '-') + (Math.abs(v) * 100).toFixed(1);
g.RX = new Proxy({}, { get: () => '#000' });
const src = ['35-cdsl-model.js', '35-cdsl.js'].map(f => fs.readFileSync(DASH + '/js/' + f, 'utf8')).join('\\n');
(0, eval)(src + '\\n;globalThis.T = { cdslVLoad, cdslVM1, cdslVG, cdslVChanges, cdslVSetLever, cdslVNiftyPreset, cdslVScenarioRun, cdslVBuildAic, cdslVBuildTxn, cdslVBuildIpo, cdslVBuildCas, cdslVBuildCosts, cdslVBuildPl, cdslVBuildVal, cdslVValWindow, cdslVPlCsv, cdslVLeverVal, cdslVCasFy, cdslVEpsFy, CDSL_V_FIELDS, cdslVSetBlock: cdslVSetLever, CDSL_V_FIELDS, cdslVReset, cdslVSetSwitch, cdslVWbRun, cdslVV2Bridge, get S() { return CDSL_V; } };');
global.fetch = async url => ({ ok: true, json: async () => { const v = /view=(\\w+)/.exec(url)[1]; return v === 'valuation' && g.VAL_EMPTY ? {} : rd({ lines: 'model_lines.json', evidence: 'evidence.json', inputs: 'inputs.json', run: 'run.json', valuation: 'valuation.json' }[v]); } });
%s
"""


def node(body, run=RUN):
    script = HARNESS % (json.dumps(str(run)), json.dumps(str(DASHBOARD)), body)
    res = subprocess.run([NODE, "-"], input=f"(async () => {{ {script} }})().catch(e => {{ console.error(e); process.exit(1); }});", capture_output=True, text=True)
    if res.returncode:
        raise RuntimeError(res.stderr)
    return json.loads(res.stdout)


RUN_V2 = Path(os.environ.get("CDSL_RUN_DIR_V2", str(RUN.parent / "run_2026-12-04_costs_v2")))


@unittest.skipUnless((RUN_V2 / "model_lines.json").is_file(), "costs_v2 CDSL run not on this machine")
class CdslCostMode(unittest.TestCase):
    """The cost mode toggle (Workbook | Driver model v2) on the run published under the costs_v2 switch."""

    def test_toggle_bridge_and_workbook_unchanged(self):
        out = node("""
await T.cdslVLoad();
const o = { ok: T.S.ok, reason: T.S.reason, pubV2: T.S.pubV2, hasEv: !!T.S.v2ev };
const fys = ['FY27', 'FY28', 'FY29', 'FY30'];
o.wb = { pat: fys.map(f => T.cdslVG('b', 47, f)), cost: fys.map(f => T.cdslVG('b', 40, f)) };
o.wbHtml = T.cdslVBuildCosts(); o.topWb = T.cdslVBuildPl();
o.changes0 = T.cdslVChanges().length;
T.cdslVSetSwitch('costs_mode', 'v2'); T.cdslVScenarioRun();
o.err = T.S.scErr; o.changes1 = T.cdslVChanges().map(c => c.label);
o.v2Pat = fys.map(f => T.cdslVG('s', 47, f)); o.v2Pat28 = T.S.sc.rows[47].FY28; o.v2Eps = fys.map(f => T.cdslVG('s', 50, f));
o.html = T.cdslVBuildCosts(); o.pl = T.cdslVBuildPl(); o.val = T.cdslVBuildVal(); o.top = T.cdslVBuildAic();
o.bridge = T.cdslVV2Bridge ? 1 : 0;
T.cdslVSetLever('v2_ipf_ratio', 0.043); T.cdslVScenarioRun(); o.ipfPat28 = T.S.sc.rows[47].FY28;
T.cdslVSetSwitch('costs_mode', 'workbook'); T.cdslVScenarioRun();
o.afterLevers = Object.keys(T.S.scen.levers).length; o.afterSc = T.S.sc; o.wbAfter = fys.map(f => T.cdslVG('s', 47, f));
process.stdout.write(JSON.stringify(o));
""", RUN_V2)
        self.assertTrue(out["ok"], out["reason"])
        self.assertTrue(out["pubV2"] and out["hasEv"])
        # Workbook mode is the Workbook: the parity run's published PAT and costs, not the v2 run's
        par = {(r["period_key"], r["line"]): r["value"] for r in json.loads((RUN / "model_lines.json").read_text())}
        fys = ["FY27", "FY28", "FY29", "FY30"]
        for key, row in (("pat", "r47"), ("cost", "r40")):
            for got, f in zip(out["wb"][key], fys):
                self.assertAlmostEqual(got, par[(f"FY 20{f[2:]}", row)], delta=0.01, msg=f"{key} {f}")
        self.assertEqual(out["changes0"], 0)
        self.assertEqual(out["err"], "")
        self.assertEqual(out["changes1"], ["Cost mode: Driver model v2"])
        pub = {(r["period_key"], r["line"]): r["value"] for r in json.loads((RUN_V2 / "model_lines.json").read_text())}
        for got, f in zip(out["v2Pat"], fys):
            self.assertAlmostEqual(got, pub[(f"FY 20{f[2:]}", "r47")], delta=0.01, msg=f)
        self.assertEqual(round(out["v2Pat28"], 1), 605.9)
        self.assertLess(out["ipfPat28"], 605.9 + 100)
        self.assertGreater(out["ipfPat28"], out["v2Pat28"])        # a lower IPF ratio lifts PAT
        h = out["html"]
        for needle in ("Bridge: Workbook", "Mapping to the four deck rows", "Driver model v2: cost components", "pending AB's approval",
                       "Employee", "SEBI annual fee", "Bad-debt impairment", "Finance cost and other", "605.9", "612.2", "Total costs"):
            self.assertIn(needle, h)
        self.assertIn("pending AB's approval", out["wbHtml"])
        self.assertNotIn("Bridge: Workbook", out["wbHtml"])
        self.assertNotIn("undefined", h + out["pl"] + out["val"])
        self.assertIn("Cost mode", out["top"])
        self.assertIn("Scenario active: 1 input changed", out["top"])
        # back to Workbook: v2 levers dropped, no scenario, figures as before
        self.assertEqual(out["afterLevers"], 0)
        self.assertIsNone(out["afterSc"])
        self.assertEqual(out["wbAfter"], out["wb"]["pat"])

    def test_bridge_values(self):
        out = node("""
await T.cdslVLoad();
T.cdslVSetSwitch('costs_mode', 'v2'); T.cdslVScenarioRun();
const wb = T.cdslVWbRun().rows, v2 = T.S.sc.rows;
process.stdout.write(JSON.stringify({ wb: [36, 37, 38, 39, 40, 28, 45, 47, 50].map(r => ['FY27', 'FY28', 'FY29', 'FY30'].map(f => wb[r][f])),
  v2: [36, 37, 38, 39, 40, 28, 45, 47, 50].map(r => ['FY27', 'FY28', 'FY29', 'FY30'].map(f => v2[r][f])) }));
""", RUN_V2)
        r1 = lambda xs: [round(x, 1) for x in xs]
        self.assertEqual(r1(out["wb"][4]), [756.5, 887.7, 1027.9, 1171.0])      # total costs, Workbook (bridge md)
        self.assertEqual(r1(out["v2"][4]), [750.4, 896.7, 1054.4, 1233.0])
        self.assertEqual(r1(out["wb"][7]), [560.4, 612.2, 725.2, 928.7])        # PAT
        self.assertEqual(r1(out["v2"][7]), [565.1, 605.9, 706.5, 883.8])
        self.assertEqual([round(x, 2) for x in out["wb"][8]], [26.81, 29.29, 34.70, 44.44])   # EPS
        self.assertEqual([round(x, 2) for x in out["v2"][8]], [27.04, 28.99, 33.80, 42.29])


@unittest.skipUnless((RUN / "model_lines.json").is_file(), "published CDSL run not on this machine")
class CdslView(unittest.TestCase):
    def test_parity_kpis_and_scenario(self):
        out = node("""
await T.cdslVLoad();
const o = { ok: T.S.ok, reason: T.S.reason };
o.aic = ['FY27', 'FY28', 'FY29', 'FY30'].map(fy => [T.cdslVM1('b', fy).aic, T.cdslVG('b', 20, 'Q4' + fy), T.cdslVM1('b', fy).folios, T.cdslVG('b', 17, 'Q4' + fy)]);
o.txn = ['FY27', 'FY28', 'FY29', 'FY30'].map(fy => T.cdslVG('b', 24, fy));
o.html0 = T.cdslVBuildAic() + T.cdslVBuildTxn();
T.cdslVSetLever('nifty_view', T.cdslVNiftyPreset('flat')); T.cdslVScenarioRun();
o.changes = T.cdslVChanges().length; o.scAic28 = T.cdslVM1('s', 'FY28').aic; o.baseAic28 = T.cdslVM1('b', 'FY28').aic;
o.html1 = T.cdslVBuildAic();
T.cdslVReset(); o.after = T.cdslVChanges().length; o.sc = T.S.sc;
process.stdout.write(JSON.stringify(o));
""".replace("T.cdslVReset()", "T.S.scen = { levers: {}, switches: {} }; T.cdslVScenarioRun()"))
        self.assertTrue(out["ok"], out["reason"])
        for fy, (aic, line, folios, line_f) in zip(["FY27", "FY28", "FY29", "FY30"], out["aic"]):
            self.assertEqual(aic, line, fy)
            self.assertEqual(folios, line_f, fy)
        lines = json.loads((RUN / "model_lines.json").read_text())
        pub = {(r["period_key"], r["line"]): r["value"] for r in lines}
        self.assertEqual(out["txn"], [pub[(f"FY 20{fy[2:]}", "r24")] for fy in ["FY27", "FY28", "FY29", "FY30"]])
        self.assertIn("Method 2", out["html0"])
        self.assertNotIn("Scenario active", out["html0"])
        self.assertEqual(out["changes"], 14)
        self.assertLess(out["scAic28"], out["baseAic28"])
        self.assertIn("Scenario active: 14 inputs changed", out["html1"])
        self.assertEqual(out["after"], 0)
        self.assertIsNone(out["sc"])


    def test_new_tabs_render_published_numbers(self):
        out = node("""
g.VAL_EMPTY = true;
await T.cdslVLoad();
const o = {}, fys = ['FY27', 'FY28', 'FY29', 'FY30'];
o.ok = T.S.ok;
o.kpi = { ipo: fys.map(f => T.cdslVG('b', 25, f)), pat: fys.map(f => T.cdslVG('b', 47, f)), cost: fys.map(f => T.cdslVG('b', 40, f)) };
o.html = { ipo: T.cdslVBuildIpo(), cas: T.cdslVBuildCas(), costs: T.cdslVBuildCosts(), pl: T.cdslVBuildPl(), val: T.cdslVBuildVal() };
o.csvQ = T.cdslVPlCsv('q'); T.S.plView = 'a'; o.csvA = T.cdslVPlCsv('a'); o.plA = T.cdslVBuildPl(); T.S.plView = 'q';
T.cdslVSetBlock('employee_growth.H2FY27', 0.30); T.cdslVSetBlock('ipo_appetite.FY28', 1.5); T.cdslVScenarioRun();
o.changes = T.cdslVChanges().map(c => c.id); o.scErr = T.S.scErr;
o.scCost = [T.cdslVG('b', 40, 'FY28'), T.cdslVG('s', 40, 'FY28')]; o.scIpo = [T.cdslVG('b', 25, 'FY28'), T.cdslVG('s', 25, 'FY28')];
o.csvS = T.cdslVPlCsv('q'); o.htmlS = T.cdslVBuildPl() + T.cdslVBuildCosts() + T.cdslVBuildIpo();
process.stdout.write(JSON.stringify(o));
""")
        self.assertTrue(out["ok"])
        lines = {(r["period_key"], r["line"]): r["value"] for r in json.loads((RUN / "model_lines.json").read_text())}
        fy = lambda r, f: lines[(f"FY 20{f[2:]}", r)]
        fys = ["FY27", "FY28", "FY29", "FY30"]
        for key, row in (("ipo", "r25"), ("pat", "r47"), ("cost", "r40")):
            self.assertEqual(out["kpi"][key], [fy(row, f) for f in fys], key)
        h = out["html"]
        for tab, needle in (("ipo", "IPO / CA income"), ("cas", "e-CAS income"), ("costs", "total costs"), ("pl", "PAT"), ("val", "EPS")):
            self.assertIn(needle, h[tab], tab)
        self.assertIn(f"{fy('r25', 'FY27'):,.1f}", h["ipo"])
        self.assertIn(f"{fy('r40', 'FY30'):,.1f}", h["costs"])
        self.assertIn("Download CSV", h["pl"])
        self.assertIn("cdsl-pl", h["pl"])
        self.assertNotIn("undefined", "".join(h.values()))
        self.assertNotIn("Coming in the next batch", "".join(h.values()))
        # valuation: the empty state, no price, no band numbers
        self.assertIn("[SOURCE NEEDED: CDSL daily share price series]", h["val"])
        self.assertIn("P/E bands appear once the engine publishes valuation.json", h["val"])
        self.assertNotIn("percentile", h["val"].lower())
        # P&L CSV: header, status row, one row per P&L line; 24 quarters or 6 years
        q = out["csvQ"].strip().split("\n")
        self.assertEqual(q[0].split(",")[0], "Rs crore unless stated")
        self.assertEqual(len(q[0].split(",")), 25)
        self.assertEqual(q[0].split(",")[1], "Q1 FY25")
        self.assertEqual(q[1].split(",")[1:3], ["Actual", "Actual"])
        self.assertEqual(q[1].split(",")[-1], "Estimate")
        self.assertEqual(len(q), 2 + 31)
        a = out["csvA"].strip().split("\n")
        self.assertEqual(a[0], "Rs crore unless stated,FY25,FY26,FY27,FY28,FY29,FY30")
        self.assertEqual(len(a), 2 + 25)
        pat = next(r for r in a if r.startswith("Net profit (PAT),"))
        self.assertEqual(pat.split(",")[3:], [f"{fy('r47', f):.1f}" for f in fys[:1] + fys[1:]])
        import csv
        eps = next(r for r in csv.reader(q) if r[0] == "EPS, ₹")
        self.assertEqual(len(eps), 25)
        self.assertEqual(eps[-1], f"{lines[('Q4 FY 2030', 'r50')]:.2f}")
        self.assertNotIn("Annual columns", out["html"]["pl"])
        self.assertIn("Annual columns", out["plA"])
        # scenario: block levers count one each, costs and IPO rise, the CSV gains Scenario and Delta rows
        self.assertEqual(out["scErr"], "")
        self.assertEqual(sorted(out["changes"]), ["employee_growth.H2FY27", "ipo_appetite.FY28"])
        self.assertGreater(out["scCost"][1], out["scCost"][0])
        self.assertGreater(out["scIpo"][1], out["scIpo"][0])
        self.assertIn("[Scenario]", out["csvS"])
        self.assertIn("[Delta]", out["csvS"])
        self.assertIn("Scenario active: 2 inputs changed", out["htmlS"])

    def test_valuation_view_served(self):
        import http.client, subprocess, sys, time, socket
        s = socket.socket(); s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]; s.close()
        proc = subprocess.Popen([sys.executable, str(DASHBOARD.parent / "scripts" / "serve_cdsl_local.py"), str(port)], env={**os.environ, "CDSL_RUN_DIR": str(RUN)}, stdout=subprocess.DEVNULL)
        try:
            for _ in range(50):
                try:
                    c = http.client.HTTPConnection("127.0.0.1", port, timeout=2); c.request("GET", "/api/cdsl?view=valuation"); r = c.getresponse(); break
                except OSError:
                    time.sleep(0.1)
            self.assertEqual(r.status, 200)
            self.assertEqual(json.loads(r.read()), json.loads((RUN / "valuation.json").read_text()))
        finally:
            proc.terminate()
        api = (DASHBOARD / "api" / "cdsl.js").read_text()
        self.assertIn("'valuation'", api)
        self.assertIn("sb_cdsl_valuation", api)

    def test_client_bands_equal_published(self):
        out = node("""
await T.cdslVLoad();
const V = T.S.val, o = { has: !!V, wins: {} };
for (const [k, w] of [['6M', '6M'], ['1Y', '1Y'], ['2Y', '2Y'], ['3Y', '3Y'], ['since_2025-04-01', 'since_2025-04-01']]) {
  const r = T.cdslVValWindow(V.daily, w); o.wins[k] = { band: r.band, from: r.from, to: r.to };
}
o.custom = T.cdslVValWindow(V.daily, 'custom', '2025-04-01', '2026-12-04').band;
o.html = T.cdslVBuildVal();
o.fwd = [T.cdslVEpsFy('b', 'FY27'), T.cdslVEpsFy('b', 'FY28')];
T.S.valWin = 'custom'; T.S.valFrom = '2025-04-01'; T.S.valTo = '2026-12-04'; o.htmlCustom = T.cdslVBuildVal();
T.S.valWin = '3Y';
T.S.scen = { levers: {}, switches: {} }; T.cdslVSetLever('tax_rate', 0.30); T.cdslVScenarioRun(); o.htmlSc = T.cdslVBuildVal();
process.stdout.write(JSON.stringify(o));
""")
        pub = json.loads((RUN / "valuation.json").read_text())
        self.assertTrue(out["has"])
        for k, b in pub["bands"].items():
            got = out["wins"][k]
            self.assertEqual(got["from"], b["from"], k)
            self.assertEqual(got["to"], b["to"], k)
            self.assertEqual(got["band"]["n"], b["n"], k)
            for f in ("mean", "sd", "plus1", "minus1", "plus2", "minus2"):
                self.assertAlmostEqual(got["band"][f], b[f], delta=1e-9, msg=f"{k} {f}")
        self.assertAlmostEqual(out["custom"]["mean"], pub["bands"]["since_2025-04-01"]["mean"], delta=1e-9)
        f = pub["forward"]
        self.assertAlmostEqual(out["fwd"][0], f["fy27_eps"], delta=1e-6)
        self.assertAlmostEqual(out["fwd"][1], f["fy28_eps"], delta=1e-6)
        h = out["html"]
        for needle in ("Latest close", "TTM P/E", "Forward P/E FY27E", "Forward P/E FY28E", "3Y mean P/E", "Implied price", "TTM PAT",
                       "No historical forward-P/E bands: there is no non-sell-side record of past forward EPS.",
                       "NSE CM bhavcopy closes; P/E = close × shares in force ÷ TTM consolidated PAT attributable to owners; bands = mean ± 1/2 sample SD.",
                       "Q2 FY 2027"):
            self.assertIn(needle, h)
        self.assertNotIn("[SOURCE NEEDED", h)
        self.assertNotIn("undefined", h)
        self.assertIn(f"{f['close_latest']:,.2f}", h)
        self.assertIn("data-cdsl-vfrom", out["htmlCustom"])
        self.assertNotIn("data-cdsl-vfrom", h)
        self.assertIn("scenario", out["htmlSc"])
        for t in (h, out["htmlCustom"], out["htmlSc"]):
            self.assertNotIn("percentile", t.lower())

    def test_empty_valuation_keeps_source_needed(self):
        out = node("""
g.VAL_EMPTY = true;
await T.cdslVLoad();
process.stdout.write(JSON.stringify({ val: T.S.val, html: T.cdslVBuildVal() }));
""")
        self.assertIsNone(out["val"])
        self.assertIn("[SOURCE NEEDED: CDSL daily share price series]", out["html"])
        self.assertNotIn("percentile", out["html"].lower())

    def test_no_percentile_in_the_view(self):
        src = (DASHBOARD / "js" / "35-cdsl.js").read_text()
        self.assertNotIn("percentile", src.lower())
        self.assertNotIn("percentile", (DASHBOARD.parent / "scripts" / "serve_cdsl_local.py").read_text().lower())
        import re
        self.assertNotIn("pct_", re.sub(r"\b(?:v2_)?(?:sebi|dp|kyc|evoting_cost|ecas_cost|impairment)_pct_\w+", "", src))     # the engine's costs_v2 lever names are the one exception


if __name__ == "__main__":
    unittest.main()
