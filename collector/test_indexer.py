"""The collector against a fake indexer: window splitting, funding, block
times and a whole snapshot, with no network."""
import os
import re
import sys
import unittest
import datetime as dt

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import footfall as ff  # noqa: E402

T0 = 1_760_000_000  # a fixed start time
REALM = "gno.land/r/g1owner0000000000000000000000000000000000/app"
OWNER = "g1owner0000000000000000000000000000000000"


def iso(t):
    return dt.datetime.fromtimestamp(t, dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000000000Z")


class FakeIndexer(ff.Indexer):
    """Serves blocks every 5 s and a fixed list of txs; caps answers at `cap` rows."""

    def __init__(self, txs, tip=200_000, cap=3):
        super().__init__("fake")
        self.txs, self.tip, self.cap, self.splits = txs, tip, cap, 0

    def query(self, q):
        if "latestBlockHeight" in q:
            return {"data": {"latestBlockHeight": self.tip}}
        m = re.search(r"getBlocks\(where:\{height:\{eq:(\d+)\}\}\)", q)
        if m:
            h = int(m.group(1))
            return {"data": {"getBlocks": [{"height": h, "time": iso(T0 + 5 * h)}] if h <= self.tip else []}}
        lo, hi = map(int, re.search(r"block_height:\{gt:(-?\d+), lt:(-?\d+)\}", q).groups())
        pkg = re.search(r'pkg_path:\{eq:"([^"]+)"\}', q)
        frm = re.search(r'from_address:\{eq:"([^"]+)"\}', q)
        rows = [t for t in self.txs if lo < t["block_height"] < hi and any(
            (pkg and (m.get("value") or {}).get("pkg_path") == pkg.group(1)) or
            (frm and (m.get("value") or {}).get("from_address") == frm.group(1))
            for m in t["messages"])]
        if len(rows) > self.cap:
            self.splits += 1
            return {"errors": [{"extensions": {"code": "MAX_ELEMENTS_REACHED"}}]}
        return {"data": {"getTransactions": rows}}


def call(h, caller, func="Play"):
    return {"hash": f"tx{h}{caller[-3:]}", "block_height": h,
            "messages": [{"typeUrl": "exec", "value": {"caller": caller, "pkg_path": REALM, "func": func}}]}


def send(h, frm, to):
    return {"hash": f"send{h}", "block_height": h,
            "messages": [{"typeUrl": "send", "value": {"from_address": frm, "to_address": to}}]}


def wallet(i):
    return "g1user" + str(i).zfill(34)


class Walk(unittest.TestCase):
    def test_splits_windows_and_loses_nothing(self):
        txs = [call(100 + 37 * i, wallet(i % 4)) for i in range(20)]
        idx = FakeIndexer(txs, cap=3)
        got = idx.calls(REALM, 1, 2000)
        self.assertEqual(len(got), 20)
        self.assertGreater(idx.splits, 0)
        self.assertEqual([c["height"] for c in got], sorted(c["height"] for c in got))

    def test_range_is_inclusive(self):
        idx = FakeIndexer([call(10, wallet(1)), call(20, wallet(2)), call(21, wallet(3))])
        self.assertEqual([c["height"] for c in idx.calls(REALM, 10, 20)], [10, 20])


class Funding(unittest.TestCase):
    def test_first_funding_height_and_no_team_to_team(self):
        team2 = wallet(99)
        txs = [send(50, OWNER, wallet(1)), send(30, OWNER, wallet(1)), send(40, OWNER, team2)]
        got = FakeIndexer(txs).funded_by([OWNER, team2], 1, 1000)
        self.assertEqual(got, {wallet(1): 30})


    def test_two_hops_follow_the_funded_wallets_own_sends(self):
        # owner pays w1, w1 pays w2 and sends back to the owner; w3 is unrelated
        txs = [send(10, OWNER, wallet(1)), send(20, wallet(1), wallet(2)),
               send(25, wallet(1), OWNER), send(30, wallet(3), wallet(4))]
        idx = FakeIndexer(txs)
        self.assertEqual(idx.funded_by([OWNER], 1, 1000), {wallet(1): 10})
        self.assertEqual(idx.funded_by([OWNER], 1, 1000, hops=2), {wallet(1): 10, wallet(2): 20})

    def test_method_records_the_hops(self):
        self.assertIn("funded=1hop", ff.method_string("mainnet", 35, False, {OWNER}))
        self.assertIn("funded=2hop", ff.method_string("mainnet", 35, False, {OWNER}, 2))
        self.assertIn("funded=off", ff.method_string("mainnet", 35, True, {OWNER}, 2))


class Clock(unittest.TestCase):
    def test_interpolates_between_samples(self):
        c = ff.Clock(FakeIndexer([]), 1, 100_000, step=20_000)
        self.assertAlmostEqual(c.at(54_321), T0 + 5 * 54_321, delta=1)


class Snapshot(unittest.TestCase):
    def test_collect_end_to_end(self):
        # owner plays, funds wallet 1; wallets 2 and 3 are organic
        txs = [call(1000, OWNER), send(1100, OWNER, wallet(1)), call(1200, wallet(1)),
               call(1300, wallet(2)), call(1400, wallet(3)), call(1500, wallet(3), "Claim")]
        fake = FakeIndexer(txs, tip=2000, cap=100)
        old = ff.Indexer
        ff.Indexer = lambda url: fake
        try:
            r = ff.collect(REALM, "onyx", 1, 2000, use_chain_team=False)
        finally:
            ff.Indexer = old
        m = r["metrics"]
        self.assertEqual((m["calls"], m["users"], m["organic_users"]), (5, 4, 2))
        self.assertEqual(r["funded"], [wallet(1)])
        self.assertRegex(m["data_hash"], r"^[0-9a-f]{64}$")


if __name__ == "__main__":
    unittest.main()
