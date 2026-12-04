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
g.rxPanel = o => `<panel>${o.title}${o.body || ''}${o.foot || ''}${o.how || ''}</panel>`;
g.rxKpi = (l, v, s, o = {}) => `<kpi>${l}|${v}|${s}${o.extra || ''}</kpi>`;
g.rxKpis = a => a.join(''); g.rxChip = t => `[${t}]`; g.rxSeg = () => '<seg>'; g.rxAlert = h => `<alert>${h}</alert>`;
g.rxHow = (s, h) => h; g.rxLegend = () => ''; g.rxCanvas = () => ''; g.rxSignedPct = v => (v >= 0 ? '+' : '-') + (Math.abs(v) * 100).toFixed(1);
g.RX = new Proxy({}, { get: () => '#000' });
const src = ['35-cdsl-model.js', '35-cdsl.js'].map(f => fs.readFileSync(DASH + '/js/' + f, 'utf8')).join('\\n');
(0, eval)(src + '\\n;globalThis.T = { cdslVLoad, cdslVM1, cdslVG, cdslVChanges, cdslVSetLever, cdslVNiftyPreset, cdslVScenarioRun, cdslVBuildAic, cdslVBuildTxn, cdslVReset, get S() { return CDSL_V; } };');
global.fetch = async url => ({ ok: true, json: async () => rd({ lines: 'model_lines.json', evidence: 'evidence.json', inputs: 'inputs.json', run: 'run.json' }[/view=(\\w+)/.exec(url)[1]]) });
%s
"""


def node(body):
    script = HARNESS % (json.dumps(str(RUN)), json.dumps(str(DASHBOARD)), body)
    res = subprocess.run([NODE, "-"], input=f"(async () => {{ {script} }})().catch(e => {{ console.error(e); process.exit(1); }});", capture_output=True, text=True)
    if res.returncode:
        raise RuntimeError(res.stderr)
    return json.loads(res.stdout)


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


if __name__ == "__main__":
    unittest.main()
