"""CDSL model → Sell Side tab (AB, 17 Dec 2026): the hand-kept register dashboard/data/cdsl_sellside.json and its builder in
dashboard/js/35-cdsl.js, run in Node with a stub published run (no engine run folder needed)."""

import json
import re
import subprocess
import unittest

from helpers import DASHBOARD, NODE

REG = DASHBOARD / "data" / "cdsl_sellside.json"

HARNESS = r"""
const fs = require('fs'), g = globalThis, DASH = %s;
g.registerBrokerView = () => {}; g.brokerSection = () => null; g.escHtml = x => String(x);
g.fmtNum = (v, d = 1) => Number(v).toLocaleString('en-IN', { minimumFractionDigits: d, maximumFractionDigits: d });
g.rxDate = x => x; g.rxKpi = (l, v, s) => `<kpi>${l}|${v}|${s}</kpi>`; g.rxKpis = a => a.join(''); g.RX = new Proxy({}, { get: () => '#000' });
const src = ['35-cdsl-model.js', '35-cdsl.js'].map(f => fs.readFileSync(DASH + '/js/' + f, 'utf8')).join('\n');
(0, eval)(src + '\n;globalThis.T = { cdslVBuildSs, set: v => { CDSL_V = v; } };');
const base = {}, put = (r, fy, v) => { (base[r] = base[r] || {})[fy] = { value: v }; };
const ours = %s;
Object.entries(ours).forEach(([r, v]) => ['FY27', 'FY28', 'FY29'].forEach((f, i) => put(+r, f, v[i])));
Object.entries(%s).forEach(([r, v]) => { (base[r] = base[r] || {}).FY26 = { value: v, tag: 'actual' }; });   // FY26 actual: the growth base
const ss = JSON.parse(fs.readFileSync(DASH + '/data/cdsl_sellside.json', 'utf8'));
const o = {}, run = { as_of: '2026-12-04' };
const ev = { costs_ar_evidence: { lines: [{ line: 'other_income', by_fy: { FY26: { value: 93.6, parts: [{ source_ref: 'AR FY26 consolidated P&L, PDF p.288' }] } } }] } };
T.set({ base, ss, run, ev, val: { daily: [{ date: '2026-12-16', close: 1400 }] } }); o.h = T.cdslVBuildSs();
T.set({ base, ss, run, val: null }); o.nopx = T.cdslVBuildSs();
T.set({ base, ss: null, run }); o.none = T.cdslVBuildSs();
// an open scenario (Inputs changed): the scenario rows replace the estimates, as on the Consolidated P&L
const rows = {}; Object.entries(%s).forEach(([r, v]) => { rows[r] = { FY27: v[0], FY28: v[1], FY29: v[2] }; });
T.set({ base, ss, run, val: null, sc: { rows }, scen: { levers: { tax_rate: 0.25 }, switches: {} }, defLevers: { tax_rate: 0.252 } }); o.sc = T.cdslVBuildSs();
process.stdout.write(JSON.stringify(o));
"""

SCEN = {23: [520, 560, 640], 24: [280, 320, 360], 25: [250, 300, 370], 26: [210, 250, 290],
        31: [1242.1, 1406.2, 1639.4], 29: [128.9, 134.8, 141.6], 47: [553.0, 595.4, 691.2], 50: [26.48, 28.47, 33.08]}
FY26 = {23: 456, 24: 240, 25: 159, 26: 180, 31: 1035, 30: 1238, 47: 455, 50: 21.77}   # revenue = 1,238 − 93.6 = 1,144.4 (no r29 FY26)
OURS = {23: [515, 547.6, 605], 24: [273.7, 310.4, 352], 25: [274.9, 361.1, 492.4], 26: [209.3, 246.2, 284.9],
        31: [1272.9, 1465.3, 1734.3], 29: [129.2, 135, 142.3], 47: [560.4, 605.3, 701.6], 50: [26.8, 29.0, 33.6]}


def run():
    res = subprocess.run([NODE, "-"], input=HARNESS % (json.dumps(str(DASHBOARD)), json.dumps(OURS), json.dumps(FY26), json.dumps(SCEN)), capture_output=True, text=True)
    if res.returncode:
        raise RuntimeError(res.stderr)
    return json.loads(res.stdout)


class CdslSellSideRegister(unittest.TestCase):
    def test_every_figure_has_a_page(self):
        d = json.loads(REG.read_text())
        ids = [r["id"] for r in d["reports"]]
        self.assertEqual(len(ids), len(set(ids)))
        for r in d["reports"]:
            for k in ("broker", "date", "file", "rating", "title", "method", "methodLoc", "summary"):
                self.assertIn(k, r, r["id"])
            self.assertRegex(r["date"], r"^\d{4}-\d{2}-\d{2}$")
            cells = [r[k] for k in ("tp", "prevTp", "price") if k in r]
            cells += [c for k in ("revenue", "ebitda", "pat", "eps") for c in r.get(k, {}).values()]
            cells += [s["tp"] for s in r.get("scenarios", [])]
            for c in cells:
                self.assertIsInstance(c["v"], (int, float), r["id"])
                self.assertRegex(c["loc"], r"^PDF p\.", r["id"])
            if r.get("segments"):
                self.assertRegex(r["segments"]["loc"], r"^PDF p\.", r["id"])


class CdslSellSideTab(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.out = run()
        cls.d = json.loads(REG.read_text())

    def test_builds_without_gaps(self):
        for k in ("h", "nopx"):
            self.assertNotIn("undefined", self.out[k]); self.assertNotIn("NaN", self.out[k])
        self.assertIn("did not load", self.out["none"])

    def test_street_mean_is_each_brokers_latest_target(self):
        latest = {}
        for r in self.d["reports"]:
            if "tp" in r and (r["broker"] not in latest or latest[r["broker"]]["date"] < r["date"]):
                latest[r["broker"]] = r
        mean = sum(r["tp"]["v"] for r in latest.values()) / len(latest)
        kpi = re.search(r"<kpi>Street mean target\|₹([\d,]+)\|", self.out["h"]).group(1)
        self.assertEqual(int(kpi.replace(",", "")), round(mean))
        # the table lists each broker's latest report only: no superseded rows (AB, 17 Dec 2026)
        self.assertNotIn("superseded", self.out["h"])
        table = self.out["h"].split("Ratings and targets", 1)[1].split("</tbody>", 1)[0]
        self.assertEqual(table.count("<tr><td"), len(latest))
        for r in latest.values():
            self.assertIn(r["broker"], table)

    def test_ours_is_the_published_run(self):
        h = self.out["h"]
        self.assertIn("Ours (published run)", h)
        self.assertIn(">1,402<", h)   # FY27 revenue = r31 + r29 = 1,272.9 + 129.2
        self.assertIn(">29.0<", h)    # FY28 EPS, r50
        self.assertIn("upside today: no price loaded", self.out["nopx"])
        self.assertNotIn("your inputs", h)

    def test_ours_follows_the_open_scenario(self):
        # AB, 18 Dec 2026: the sell side shows ours exactly as the Consolidated P&L does, Inputs included
        h = self.out["sc"]
        self.assertIn("Ours (your inputs)", h)
        self.assertNotIn("Ours (published run)", h)
        est = h.split("Estimates against ours", 1)[1].split("</tbody>", 1)[0]
        for v in (">553<", ">595<", ">691<", ">1,371<", ">1,541<", ">1,781<", ">26.5<", ">28.5<", ">33.1<"):
            self.assertIn(v, est)
        for v in (">560<", ">605<", ">702<"):   # the published PAT is gone
            self.assertNotIn(v, est)
        self.assertIn("Reset to base", h)
        self.assertIn("<kpi>FY28E EPS, ours vs street|₹28.5 vs", h)
        lines = h.split("Revenue lines against ours", 1)[1]
        self.assertIn("Ours (your inputs)", lines)
        self.assertIn(">250<", lines)   # IPO / CA FY27 from the scenario, not 275

    def test_growth_rows_and_cagr(self):
        # AB, 18 Dec 2026: a YoY row under the street mean and under ours; each line's FY26–29 CAGR from our FY26 actual
        h = self.out["h"]
        est = h.split("Estimates against ours", 1)[1].split("</tbody>", 1)[0]
        self.assertEqual(est.count("YoY growth"), 2)
        for w in ("Revenue", "PAT", "EPS"):
            self.assertIn(f"{w} CAGR<br>FY26–29E", est)
        pct = lambda v: f"{'+' if v > 0 else '−'}{abs(v) * 100:.1f}%"
        ours_yoy = est.split("Ours (published run)", 1)[1]
        self.assertIn(pct(560.4 / 455 - 1), ours_yoy)                       # PAT FY27 on the FY26 actual
        self.assertIn(pct(33.6 / 29.0 - 1), ours_yoy)                       # EPS FY29
        self.assertIn(pct((1272.9 + 129.2) / 1144.4 - 1), ours_yoy)   # revenue FY27
        self.assertIn("filed other income", est)
        ours_row = ours_yoy.split("</tr>", 1)[0]
        self.assertIn(pct((701.6 / 455) ** (1 / 3) - 1), ours_row)          # PAT CAGR
        self.assertIn(pct(((1734.3 + 142.3) / 1144.4) ** (1 / 3) - 1), ours_row)
        # street YoY: like-for-like brokers in both years
        latest = {}
        for r in self.d["reports"]:
            if "tp" in r and (r["broker"] not in latest or latest[r["broker"]]["date"] < r["date"]):
                latest[r["broker"]] = r
        both = [r for r in latest.values() if r.get("pat", {}).get("FY28") and r.get("pat", {}).get("FY29")]
        g29 = sum(r["pat"]["FY29"]["v"] for r in both) / sum(r["pat"]["FY28"]["v"] for r in both) - 1
        street_yoy = est.split("Street mean", 1)[1].split("YoY growth", 1)[1].split("</tr>", 1)[0]
        self.assertIn(pct(g29), street_yoy)
        f29 = [r["pat"]["FY29"]["v"] / 10 for r in latest.values() if r.get("pat", {}).get("FY29")]
        street_row = est.split("Street mean", 1)[1].split("</tr>", 1)[0]
        self.assertIn(pct((sum(f29) / len(f29) / 455) ** (1 / 3) - 1), street_row)

    def test_one_card_per_report(self):
        self.assertEqual(self.out["h"].count("cdsl-ss-card"), len(self.d["reports"]))


if __name__ == "__main__":
    unittest.main()
