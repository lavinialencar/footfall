"""Tests for the metric math. Run: python3 -m unittest collector/test_footfall.py"""

import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import footfall as ff  # noqa: E402

DAY = ff.DAY
NOW = 100 * DAY


def call(caller, days_ago, func="Do", height=None, tx=None, msg=0):
    t = NOW - days_ago * DAY
    h = height if height is not None else int(t)
    return {"caller": caller, "func": func, "t": t, "height": h, "tx": tx or f"tx{h}{caller}", "msg": msg}


class Compute(unittest.TestCase):
    def test_counts_and_active(self):
        calls = [call("a", 0.5), call("a", 3), call("b", 10), call("c", 40)]
        m = ff.compute(calls, NOW)
        self.assertEqual((m["calls"], m["users"], m["dau"], m["wau"], m["mau"]), (4, 3, 1, 1, 2))
        self.assertEqual(m["top1_share"], 0.5)

    def test_organic_needs_a_team(self):
        calls = [call("a", 1), call("team", 1), call("bot", 1), call("bot", 2)]
        m = ff.compute(calls, NOW)
        self.assertIsNone(m["organic_share"])  # no team declared: not measured
        self.assertIsNone(m["organic_mau"])
        m = ff.compute(calls, NOW, team={"team"}, funded={"bot"})
        self.assertEqual((m["organic_users"], m["organic_mau"], m["organic_share"]), (1, 1, 0.25))
        self.assertEqual(m["excluded_wallets"], ["bot", "team"])

    def test_no_calls_with_a_team_is_measured_zero(self):
        # the realm refuses organic users without an organic share, so an empty
        # range with a known team must report 0, not NA
        m = ff.compute([], NOW, team={"team"})
        self.assertEqual((m["organic_users"], m["organic_mau"], m["organic_share"]), (0, 0, 0.0))
        m = ff.compute([], NOW)
        self.assertEqual((m["organic_users"], m["organic_share"]), (None, None))

    def test_retention_skips_the_oldest_cohort(self):
        # x is in the oldest cohort (already active), y and z start 2 weeks ago, only y comes back
        calls = [call("x", 20), call("x", 1), call("y", 12), call("y", 5), call("z", 12)]
        m = ff.compute(calls, NOW)
        self.assertEqual(m["retention_w1"], 0.5)

    def test_retention_counts_a_realm_born_inside_the_range(self):
        # range started 35 days ago, realm launched 20 days ago: its first cohort is new users
        calls = [call("y", 20), call("y", 12), call("z", 20)]
        m = ff.compute(calls, NOW, start=NOW - 35 * DAY)
        self.assertEqual(m["retention_w1"], 0.5)

    def test_retention_not_measured_with_one_cohort(self):
        m = ff.compute([call("a", 1), call("b", 2)], NOW)
        self.assertIsNone(m["retention_w1"])
        self.assertEqual(ff.permille(m["retention_w1"]), ff.NA)

    def test_funnel_is_ordered(self):
        calls = [call("a", 5, "Join"), call("a", 4, "Pay"),
                 call("b", 4, "Pay"), call("b", 3, "Join")]  # b paid before joining
        m = ff.compute(calls, NOW, steps=["Join", "Pay"])
        self.assertEqual([s["users"] for s in m["funnel"]], [2, 1])

    def test_functions_sorted_by_calls(self):
        calls = [call("a", 1, "B"), call("a", 2, "B"), call("b", 1, "A")]
        m = ff.compute(calls, NOW)
        self.assertEqual(ff.top_funcs(m["functions"]), "B:2:1,A:1:1")


class Hash(unittest.TestCase):
    def test_hash_is_order_independent_and_sensitive(self):
        a, b = call("a", 1, height=10), call("b", 2, height=11)
        h1 = ff.data_hash("onyx", "gno.land/r/x/y", 1, 20, [a, b], {"t"}, set())
        h2 = ff.data_hash("onyx", "gno.land/r/x/y", 1, 20, [b, a], {"t"}, set())
        h3 = ff.data_hash("onyx", "gno.land/r/x/y", 1, 20, [a], {"t"}, set())
        h4 = ff.data_hash("onyx", "gno.land/r/x/y", 1, 20, [a, b], set(), set())
        self.assertEqual(h1, h2)
        self.assertNotEqual(h1, h3)
        self.assertNotEqual(h1, h4)
        self.assertEqual(len(h1), 64)


class Helpers(unittest.TestCase):
    def test_namespace_owner(self):
        self.assertEqual(ff.namespace_owner("gno.land/r/g1abc/app"), "g1abc")
        self.assertIsNone(ff.namespace_owner("gno.land/r/gnoswap/router"))

    def test_attest_args_use_na(self):
        m = ff.compute([call("a", 1)], NOW)
        m["data_hash"] = "0" * 64
        args = ff.attest_args("onyx", "gno.land/r/x/y", (1, 2, "", "2026-12-14 10:00"), m, "m")
        self.assertEqual(args[:5], ["onyx", "gno.land/r/x/y", "1", "2", "2026-12-14"])
        self.assertEqual(args[9:13], ["-1", "-1", "-1", "-1"])  # organic users, mau, share, retention

    def test_registry_picks_package_and_chain(self):
        saved = ff.FOOTFALL_NET
        try:
            for net, pkg, chain in (("mainnet", "/footfall/v5", "gnoland-1"), ("onyx", "/footfall/v4", "onyx-1")):
                ff.FOOTFALL_NET = net
                cmd = ff.attest_cmd(["x"], "k", ff.REGISTRIES[net])
                self.assertIn(pkg, cmd)
                self.assertIn(f"-chainid {chain}", cmd)
        finally:
            ff.FOOTFALL_NET = saved

    def test_height_at(self):
        class Fake(ff.Indexer):
            def __init__(self):
                pass

            def block_time(self, h):
                return h * 10.0

        self.assertEqual(Fake().height_at(55, 1, 100), 6)


class Network(unittest.TestCase):
    def test_outage_fails_fast(self):
        import urllib.error
        import urllib.request
        calls = []

        def refuse(*a, **k):
            calls.append(1)
            raise urllib.error.URLError(ConnectionRefusedError("Connection refused"))

        old_open, old_sleep = urllib.request.urlopen, ff.time.sleep
        urllib.request.urlopen, ff.time.sleep = refuse, lambda s: None
        try:
            with self.assertRaises(SystemExit) as e:
                list(ff.Indexer("http://127.0.0.1:9/graphql/query").calls("gno.land/r/x/y", 1, 100000))
            self.assertIn("unreachable", str(e.exception))
            self.assertEqual(len(calls), 4)  # retried, then stopped: no splitting
        finally:
            urllib.request.urlopen, ff.time.sleep = old_open, old_sleep

    def test_dropped_connection_splits_the_window(self):
        import http.client
        import urllib.request

        def drop(*a, **k):
            raise http.client.RemoteDisconnected("Remote end closed connection without response")

        old_open, old_sleep = urllib.request.urlopen, ff.time.sleep
        urllib.request.urlopen, ff.time.sleep = drop, lambda s: None
        try:
            res = ff.Indexer("http://x").query("{}")
            self.assertEqual(res["errors"][0]["extensions"]["code"], "MAX_ELEMENTS_REACHED")
        finally:
            urllib.request.urlopen, ff.time.sleep = old_open, old_sleep


if __name__ == "__main__":
    unittest.main()
