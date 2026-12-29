"""dashboard/js/18-valuation-save.js: the inputs saved for everyone over the file's defaults,
which of this browser's edits a newer save drops, what a save sends, and what the tabs say
when the saved inputs cannot be read."""

import unittest

from helpers import NODE, js_eval
from test_dashboard_models import VALUATION_JS, _valuation_inputs_file, js_eval_async

SAVE_JS = VALUATION_JS + ["VALUATION_INPUT_LABELS", "VALUATION_BASE_KEY", "valuationWithShared", "valuationSavedAt", "readValuationBase", "valuationBaseAfter",
                          "writeValuationBase", "writeValuationOverrides", "valuationSplitEdits", "dropSupersededEdits", "valuationSaveInputs", "valuationSaveBlock"]
T1, T2 = "2026-12-20T10:00:00+00:00", "2026-12-21T10:00:00+00:00"


def shared(**rows):
    none = {"inputs": {}, "updated_at": None, "updated_by": None}
    return {"can_save": True, "saved": {ex: {**none, **rows.get(ex, {})} for ex in ("bse", "mcx", "nse")}}


def ev(expr, **data):
    return js_eval(SAVE_JS, expr, {"file": _valuation_inputs_file(), **data})


# localStorage and the page's own state, for the functions that use them
PAGE = """
  const store = {}; globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; } };
  globalThis.VALUATION_SHARED = null; globalThis.VALUATION_NOTES = {};
"""


@unittest.skipUnless(NODE, "node not installed")
class SavedOverTheFile(unittest.TestCase):
    def test_nothing_saved_leaves_the_defaults_as_they_were(self):
        got = ev("(() => { const d = valuationDefaultsFrom(DATA.file); return [d.ex, valuationWithShared(d, DATA.s).ex, valuationWithShared(d, { error: 'x' }).ex]; })()", s=shared())
        self.assertEqual(got[0], got[1])
        self.assertEqual(got[0], got[2])

    def test_saved_values_are_the_new_defaults(self):
        s = shared(bse={"inputs": {"pe1": 48, "adr": 25, "adrQ": "Q4 FY 2027"}, "updated_at": T1, "updated_by": "a@tuskinvest.com"}, nse={"inputs": {"adr": None}, "updated_at": T1})
        got = ev("(() => { const d = valuationWithShared(valuationDefaultsFrom(DATA.file), DATA.s); return { d, use: valuationInputsFor(d, {}, 'bse') }; })()", s=s)
        d = got["d"]
        self.assertEqual((d["ex"]["bse"]["pe1"], d["ex"]["bse"]["adr"], d["ex"]["bse"]["adrQ"]), (48, 25, "Q4 FY 2027"))
        self.assertEqual((d["ex"]["nse"]["adr"], d["ex"]["nse"]["adrQ"]), (None, None))
        self.assertEqual((d["file"]["ex"]["bse"]["pe1"], d["file"]["ex"]["bse"]["adr"]), (45, 23))   # the file's own, kept
        self.assertEqual(got["use"]["edited"], [])   # saved, so nobody's private edit
        self.assertIsNone(d["sharedError"])

    def test_an_unusable_saved_value_is_named_not_used(self):
        got = ev("valuationWithShared(valuationDefaultsFrom(DATA.file), DATA.s)", s=shared(bse={"inputs": {"pe1": "48", "adr": -1, "adrQ": "Q4 FY 2027"}, "updated_at": T1}))
        self.assertEqual((got["ex"]["bse"]["pe1"], got["ex"]["bse"]["adr"], got["ex"]["bse"]["adrQ"]), (45, 23, "Q3 FY 2027"))
        self.assertEqual(got["saved"]["bse"]["bad"], ["adr", "pe1"])

    def test_a_saved_estimate_keeps_the_fees_of_its_quarter(self):
        # Saved in Q3 at the old fees, read in January: still a Q3 number, restated from Q4 and
        # flagged. The same number typed in January is Q4's and is used as entered.
        rows = [{"date": f"2027-01-{d:02d}", "fy_quarter": "Q4 FY 2027"} for d in range(1, 3)]
        self.assertTrue(rows)
        c = {"start": {"q": 4, "fy": 2027}, "qLabel": "Q4 FY 2027", "adr45": 20, "qAdr": 20, "cmp": 4000, "fit": None, "ratio": None,
             "fwd": {"factor": 1.0, "from": "2027-01-01", "estFactor": 1.08, "changeFrom": "2027-01-01"}}
        expr = """(() => {
          const f = valuationDefaultsFrom(DATA.file), at = q => valuationInputsFor(valuationWithShared(f, { can_save: true, saved: { bse: { inputs: { adr: 25, adrQ: q }, updated_at: 'x' } } }), {}, 'bse').v;
          return ['Q3 FY 2027', 'Q4 FY 2027'].map(q => { const m = valuationModel(DATA.c, at(q), 40); return { stale: m.estStale, fee: m.estFee, adr: m.pathEst.adr }; });
        })()"""
        q3, q4 = ev(expr, c=c)
        self.assertEqual((q3["stale"], q3["fee"], q4["stale"], q4["fee"]), (True, True, False, False))
        self.assertAlmostEqual(q3["adr"] / q4["adr"], 1.08, places=6)


@unittest.skipUnless(NODE, "node not installed")
class BrowserEdits(unittest.TestCase):
    def test_a_newer_save_drops_the_edits_made_before_it(self):
        s = shared(bse={"inputs": {"pe1": 48}, "updated_at": T2, "updated_by": "ravi@tuskinvest.com"}, mcx={"inputs": {}, "updated_at": T1})
        body = PAGE + """
          store.valuation_inputs_v1 = JSON.stringify({ bse: { pe1: 50 }, mcx: { pe1: 47 }, nse: { g: 9 } });
          store.valuation_inputs_base_v1 = JSON.stringify({ bse: DATA.t1, mcx: DATA.t1 });
          dropSupersededEdits(valuationWithShared(valuationDefaultsFrom(DATA.file), DATA.s));
          return { left: readValuationOverrides(), base: readValuationBase(), notes: VALUATION_NOTES };"""
        got = js_eval_async(SAVE_JS, body, {"file": _valuation_inputs_file(), "s": s, "t1": T1})
        self.assertEqual(got["left"], {"mcx": {"pe1": 47}, "nse": {"g": 9}})   # on the save in use, and never saved
        self.assertEqual(got["base"], {"mcx": T1, "nse": None})
        self.assertEqual(got["notes"], {"bse": {"kind": "dropped", "by": "ravi@tuskinvest.com", "at": T2, "keys": ["pe1"]}})

    def test_edits_from_before_this_feature_last_until_the_first_save(self):
        split = "valuationSplitEdits({ bse: { pe1: 50 } }, {}, DATA.s)"
        self.assertEqual(ev(split, s=shared()), {"keep": {"bse": {"pe1": 50}}, "dropped": []})
        self.assertEqual(ev(split, s=shared(bse={"updated_at": T1})), {"keep": {}, "dropped": ["bse"]})

    def test_no_note_when_the_save_is_what_they_had(self):
        body = PAGE + """
          store.valuation_inputs_v1 = JSON.stringify({ bse: { pe1: 48 } });
          dropSupersededEdits(valuationWithShared(valuationDefaultsFrom(DATA.file), DATA.s));
          return [readValuationOverrides(), VALUATION_NOTES];"""
        self.assertEqual(js_eval_async(SAVE_JS, body, {"file": _valuation_inputs_file(), "s": shared(bse={"inputs": {"pe1": 48}, "updated_at": T1})}), [{}, {}])

    def test_an_unread_save_drops_nothing(self):
        body = PAGE + """
          store.valuation_inputs_v1 = JSON.stringify({ bse: { pe1: 50 } });
          dropSupersededEdits(valuationWithShared(valuationDefaultsFrom(DATA.file), { error: 'HTTP 502' }));
          return readValuationOverrides();"""
        self.assertEqual(js_eval_async(SAVE_JS, body, {"file": _valuation_inputs_file()}), {"bse": {"pe1": 50}})

    def test_an_edit_remembers_the_save_it_was_first_made_on(self):
        body = PAGE + """
          VALUATION_SHARED = DATA.s1; writeValuationOverrides({ bse: { pe1: 50 } });
          VALUATION_SHARED = DATA.s2; writeValuationOverrides({ bse: { pe1: 51 }, mcx: { g: 9 } });
          const both = readValuationBase();
          writeValuationOverrides({ mcx: { g: 9 } }); const less = readValuationBase();
          writeValuationOverrides({ bse: { pe1: 52 }, mcx: { g: 9 } });
          return [both, less, readValuationBase()];"""
        got = js_eval_async(SAVE_JS, body, {"s1": shared(bse={"updated_at": T1}), "s2": shared(bse={"updated_at": T2})})
        self.assertEqual(got, [{"bse": T1, "mcx": None}, {"mcx": None}, {"bse": T2, "mcx": None}])


@unittest.skipUnless(NODE, "node not installed")
class WhatASaveSends(unittest.TestCase):
    def test_edits_go_over_what_is_saved(self):
        send = "valuationSaveInputs(DATA.saved, DATA.v, DATA.edited, 'Q4 FY 2027')"
        saved = {"pe1": 48, "adr": 25, "adrQ": "Q3 FY 2027"}
        self.assertEqual(ev(send, saved=saved, v={"g": 7, "pe1": 48, "adr": 25}, edited=["g"]), {**saved, "g": 7})   # the estimate keeps its quarter
        self.assertEqual(ev(send, saved=saved, v={"adr": 27}, edited=["adr"]), {"pe1": 48, "adr": 27, "adrQ": "Q4 FY 2027"})
        self.assertEqual(ev(send, saved=saved, v={"adr": None}, edited=["adr"]), {"pe1": 48, "adr": None})

    def test_what_blocks_a_save(self):
        v = {"w0": 25, "w1": 25, "w2": 50, "pe0": 40, "pe1": 45, "pe2": 50}
        ok = "valuationSaveBlock(DATA.v)"
        self.assertIsNone(ev(ok, v=v))
        self.assertIsNone(ev(ok, v={**v, "w0": 33.3, "w1": 33.3, "w2": 33.4}))
        self.assertIn("P/E", ev(ok, v={**v, "pe0": 46}))


NOTES_JS = SAVE_JS + ["RX_ICONS", "escHtml", "valuationPct", "fmtNum", "rxAlert", "valuationWho", "valuationWhen", "valuationSharedNotes"]


@unittest.skipUnless(NODE, "node not installed")
class WhatTheTabsSay(unittest.TestCase):
    def notes(self, s, notes=None):
        return js_eval_async(NOTES_JS, """
          globalThis.SHARE_EXCHANGE_NAMES = { bse: 'BSE' }; globalThis.VALUATION_NOTES = DATA.notes;
          return valuationSharedNotes(valuationWithShared(valuationDefaultsFrom(DATA.file), DATA.s), 'bse');""",
                             {"file": _valuation_inputs_file(), "s": s, "notes": notes or {}})

    def test_quiet_when_all_is_well(self):
        self.assertEqual(self.notes(shared()), "")

    def test_a_failed_read_is_never_silent(self):
        self.assertIn("did not load", self.notes({"error": "HTTP 502"}))
        self.assertIn("file’s defaults", self.notes({"error": "HTTP 502"}))
        self.assertIn("not set up", self.notes({"error": "x", "off": True}))

    def test_names_are_escaped_and_times_are_indian(self):
        got = self.notes(shared(), {"bse": {"kind": "dropped", "by": "<b>x</b>@tuskinvest.com", "at": "2026-12-20T20:00:00Z", "keys": ["pe1"]}})
        self.assertIn("&lt;b&gt;x", got)
        self.assertIn("21 Dec 2026, 01:30 IST", got)
        self.assertIn("P/E base", got)


@unittest.skipUnless(NODE, "node not installed")
class Loading(unittest.TestCase):
    BODY = """
      globalThis.VALUATION_DEFAULTS_CACHE = null; globalThis.VALUATION_DEFAULTS_LOADING = null; globalThis.VALUATION_SHARED = null; globalThis.VALUATION_SHARED_AT = 0;
      globalThis.dropSupersededEdits = () => {};
      let files = 0, reads = 0, answer = { error: 'HTTP 502' };
      globalThis.fetchDataFile = async () => { files++; return { json: DATA.file }; };
      globalThis.fetchValuationShared = async () => { reads++; return answer; };
      const [a, b] = await Promise.all([loadValuationDefaults(), loadValuationDefaults()]);
      const first = { same: a === b, reads, error: a.sharedError };
      answer = DATA.s;
      const c = await loadValuationDefaults(), d = await loadValuationDefaults();
      return { first, reads, pe1: c.ex.bse.pe1, cached: c === d };"""

    def test_tabs_share_one_read_and_a_failed_one_is_retried(self):
        got = js_eval_async(VALUATION_JS + ["valuationWithShared", "loadValuationDefaults", "loadValuationDefaultsNow"], self.BODY,
                            {"file": _valuation_inputs_file(), "s": shared(bse={"inputs": {"pe1": 48}, "updated_at": T1})})
        self.assertEqual(got, {"first": {"same": True, "reads": 1, "error": "HTTP 502"}, "reads": 2, "pe1": 48, "cached": True})


if __name__ == "__main__":
    unittest.main()
