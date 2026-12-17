"""Tests for the merge in web/build-data.py: no RPC, plain data."""
import importlib.util
import os
import unittest

_spec = importlib.util.spec_from_file_location(
    "build_data", os.path.join(os.path.dirname(os.path.abspath(__file__)), "build-data.py"))
bd = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(bd)


def snap(frm, to, mau, revoked=False):
    return {"from": frm, "to": to, "mau": mau, "revoked": revoked, "disputes": []}


def realm(path, snaps, team="", net="onyx", eligible=None):
    r = {"network": net, "path": path, "team": team, "snapshots": snaps}
    if eligible is not None:
        r["eligible"] = eligible
    return r


class MergeTest(unittest.TestCase):
    def test_v5_does_not_hide_older_history(self):
        v5 = [realm("gno.land/r/a", [snap(31, 40, 9)], team="g1t", eligible={"ok": True})]
        v4 = [realm("gno.land/r/a", [snap(1, 10, 5), snap(11, 20, 6), snap(21, 30, 7)])]
        [r] = bd.merge([("mainnet", v5), ("onyx", v4)])
        self.assertEqual([s["to"] for s in r["snapshots"]], [10, 20, 30, 40])
        self.assertEqual([s["source"] for s in r["snapshots"]], ["onyx", "onyx", "onyx", "mainnet"])
        self.assertEqual(r["source"], "mainnet")
        self.assertEqual(r["sources"], ["mainnet", "onyx"])
        self.assertEqual(r["team"], "g1t")
        self.assertEqual(r["eligible"], {"ok": True})

    def test_same_range_prefers_the_first_source(self):
        v5 = [realm("gno.land/r/a", [snap(11, 20, 60)])]
        v4 = [realm("gno.land/r/a", [snap(1, 10, 5), snap(11, 20, 6)])]
        [r] = bd.merge([("mainnet", v5), ("onyx", v4)])
        self.assertEqual([(s["to"], s["mau"], s["source"]) for s in r["snapshots"]],
                         [(10, 5, "onyx"), (20, 60, "mainnet")])

    def test_revoked_and_replacement_from_one_source_both_stay(self):
        v4 = [realm("gno.land/r/a", [snap(1, 10, 5, revoked=True), snap(1, 10, 4)])]
        [r] = bd.merge([("onyx", v4)])
        self.assertEqual([s["revoked"] for s in r["snapshots"]], [True, False])

    def test_realms_only_in_a_later_source_are_kept(self):
        v5 = [realm("gno.land/r/a", [snap(1, 10, 5)], net="mainnet")]
        v4 = [realm("gno.land/r/b", [snap(1, 10, 3)])]
        out = bd.merge([("mainnet", v5), ("onyx", v4)])
        self.assertEqual([(r["network"], r["path"], r["source"]) for r in out],
                         [("mainnet", "gno.land/r/a", "mainnet"), ("onyx", "gno.land/r/b", "onyx")])

    def test_team_falls_back_to_a_later_source(self):
        v5 = [realm("gno.land/r/a", [snap(21, 30, 5)])]
        v4 = [realm("gno.land/r/a", [snap(1, 10, 5)], team="g1old")]
        [r] = bd.merge([("mainnet", v5), ("onyx", v4)])
        self.assertEqual(r["team"], "g1old")
        self.assertNotIn("eligible", r)

    def test_shape_app_js_reads(self):
        [r] = bd.merge([("onyx", [realm("gno.land/r/a", [snap(1, 10, 5)])])])
        for k in ("network", "path", "team", "source", "snapshots"):
            self.assertIn(k, r)
        self.assertNotIn("_ranges", r)



class BadgeTest(unittest.TestCase):
    def test_organic_when_measured_else_says_team_not_declared(self):
        s = snap(1, 10, 40)
        s["organic_mau"] = 36
        self.assertEqual(bd.badge_value(realm("gno.land/r/a", [s]))[0], "36 organic monthly active")
        s2 = snap(1, 10, 40)
        s2["organic_mau"] = -1
        self.assertIn("team not declared", bd.badge_value(realm("gno.land/r/a", [s2]))[0])
        self.assertEqual(bd.badge_value(realm("gno.land/r/a", [snap(1, 10, 5, revoked=True)]))[0], "not measured")

    def test_svg_escapes_and_sizes(self):
        svg = bd.badge_svg("footfall", "a<b", "#FF5A1F")
        self.assertIn("a&lt;b", svg)
        self.assertTrue(svg.startswith("<svg") and 'height="20"' in svg)

if __name__ == "__main__":
    unittest.main()
