"""Edge cases of the collector: the numbers an attestor signs and the tree it
commits to. Run: python3 -m unittest discover -s collector -p 'test_*.py'"""

import hashlib
import os
import random
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import footfall as ff  # noqa: E402

DAY = ff.DAY
NOW = 100 * DAY


def call(caller, days_ago, func="Do"):
    t = NOW - days_ago * DAY
    return {"caller": caller, "func": func, "t": t, "height": int(t), "tx": f"tx{t}{caller}", "msg": 0}


def verify(root, wallet, proof):
    """Verifier written from the spec in realm/walletset.gno (same as walletset/walletset.gno), not from footfall.py."""
    h = hashlib.sha256(b"\x00" + wallet.encode()).digest()
    for st in filter(None, proof.split(",")):
        if len(st) != 65 or st[0] not in "lr":
            return False
        sib = bytes.fromhex(st[1:])
        h = hashlib.sha256(b"\x01" + (sib + h if st[0] == "l" else h + sib)).digest()
    return h.hex() == root


def random_wallets(rng, n):
    return ["g1" + "".join(rng.choice("023456789acdefghjklmnpqrstuvwxyz") for _ in range(38)) for _ in range(n)]


class TreeProperties(unittest.TestCase):
    def test_random_sets_every_leaf_provable(self):
        rng = random.Random(7)
        for n in range(1, 65):
            ws = random_wallets(rng, n)
            root = ff.wallets_root(ws)
            for w in ws:
                self.assertTrue(verify(root, w, ff.wallets_proof(ws, w)), (n, w))

    def test_forged_and_swapped_proofs_refused(self):
        rng = random.Random(11)
        for n in (2, 3, 5, 8, 13, 21, 34, 64):
            ws = random_wallets(rng, n)
            root = ff.wallets_root(ws)
            for w in ws:
                steps = ff.wallets_proof(ws, w).split(",")
                for i, st in enumerate(steps):
                    forged = steps[:i] + [st[:-1] + ("0" if st[-1] != "0" else "1")] + steps[i + 1:]
                    self.assertFalse(verify(root, w, ",".join(forged)), (n, w, i, "forged"))
                    swapped = steps[:i] + [("r" if st[0] == "l" else "l") + st[1:]] + steps[i + 1:]
                    self.assertFalse(verify(root, w, ",".join(swapped)), (n, w, i, "swapped"))

    def test_proof_length_is_logarithmic(self):
        for n in (1, 2, 3, 4, 5, 31, 32, 33, 64):
            ws = [f"g1w{i:03d}" for i in range(n)]
            longest = max(len(list(filter(None, ff.wallets_proof(ws, w).split(",")))) for w in ws)
            self.assertEqual(longest, (n - 1).bit_length(), n)

    def test_odd_last_node_is_not_duplicated(self):
        ws = ["g1a", "g1b", "g1c"]
        leaf = lambda w: hashlib.sha256(b"\x00" + w.encode()).digest()
        node = lambda a, b: hashlib.sha256(b"\x01" + a + b).digest()
        self.assertEqual(ff.wallets_root(ws), node(node(leaf("g1a"), leaf("g1b")), leaf("g1c")).hex())
        self.assertEqual(ff.wallets_proof(ws, "g1c"), "l" + node(leaf("g1a"), leaf("g1b")).hex())


class Organic(unittest.TestCase):
    def test_team_and_funded_wallets_are_never_committed(self):
        calls = [call("g1team", 1), call("g1bot", 2), call("g1real", 3), call("g1real", 4)]
        m = ff.compute(calls, NOW, team={"g1team"}, funded={"g1bot"})
        self.assertEqual(m["organic_mau_wallets"], ["g1real"])
        self.assertEqual(m["organic_mau"], 1)
        self.assertEqual(m["organic_calls"], 2)
        self.assertIsNone(ff.wallets_proof(m["organic_mau_wallets"], "g1team"))

    def test_thirty_day_window_boundary(self):
        # a call exactly 30 days before the end counts; a second earlier does not
        edge = {"caller": "g1edge", "func": "Do", "t": NOW - 30 * DAY, "height": 1, "tx": "e", "msg": 0}
        old = {"caller": "g1old", "func": "Do", "t": NOW - 30 * DAY - 1, "height": 2, "tx": "o", "msg": 0}
        m = ff.compute([edge, old], NOW, team={"g1team"})
        self.assertEqual((m["mau"], m["organic_mau"], m["users"]), (1, 1, 2))
        self.assertEqual(m["organic_mau_wallets"], ["g1edge"])

    def test_empty_range(self):
        m = ff.compute([], NOW, team={"g1team"})
        self.assertEqual((m["calls"], m["users"], m["top1_share"], m["organic_mau_wallets"]), (0, 0, 0.0, []))
        self.assertEqual(ff.wallets_root(m["organic_mau_wallets"]), ff.EMPTY_WALLETS_ROOT)

    def test_funnel_needs_the_first_step(self):
        calls = [call("a", 3, "Pay"), call("b", 4, "Join"), call("b", 2, "Pay")]
        m = ff.compute(calls, NOW, steps=["Join", "Pay"])
        self.assertEqual([s["users"] for s in m["funnel"]], [1, 1])


class SignedFields(unittest.TestCase):
    def test_attest_args_match_the_realm_signature(self):
        m = ff.compute([call("a", 1), call("b", 2)], NOW)
        m["data_hash"] = "ab" * 32
        args = ff.attest_args("mainnet", "gno.land/r/x/y", (1, 99, "2026-12-01 00:00", "2026-12-15 13:45"), m, "method")
        # Attest(network, path, from, to, date, calls, users, wau, mau,
        #        organicUsers, organicMAU, organicShare, retentionW1, top1Share,
        #        topFuncs, method, dataHash)
        self.assertEqual(len(args), 17)
        self.assertEqual(args[:5], ["mainnet", "gno.land/r/x/y", "1", "99", "2026-12-15"])
        self.assertEqual(args[9:12], [str(ff.NA)] * 3)  # no team: organic numbers are NA
        self.assertEqual(args[16], "ab" * 32)

    def test_permille_rounding_and_na(self):
        self.assertEqual([ff.permille(x) for x in (0, 0.0004, 0.0006, 0.25, 0.9996, 1)], [0, 0, 1, 250, 1000, 1000])
        self.assertEqual(ff.permille(None), ff.NA)
        self.assertEqual(ff.count_or_na(0), 0)
        self.assertEqual(ff.count_or_na(None), ff.NA)

    def test_top_funcs_is_capped(self):
        fs = [{"func": "F" * 120 + str(i), "calls": 10 - i, "users": 1} for i in range(8)]
        out = ff.top_funcs(fs)
        self.assertLessEqual(len(out), 300)
        self.assertEqual(out.count(","), 1)  # only two 125-character items fit
        fs = [{"func": f"F{i}", "calls": 10 - i, "users": 1} for i in range(8)]
        self.assertEqual(ff.top_funcs(fs).count(","), 4)  # at most five functions

    def test_method_names_the_options(self):
        a = ff.method_string("mainnet", 35, False, {"g1b", "g1a"})
        self.assertEqual(a, ff.method_string("mainnet", 35, False, ["g1a", "g1b"]))
        self.assertIn("funded=1hop", a)
        self.assertIn("team=2:", a)
        self.assertIn("funded=off", ff.method_string("mainnet", 35, True, {"g1a"}))
        self.assertNotEqual(a, ff.method_string("mainnet", 35, False, {"g1a", "g1c"}))

    def test_data_hash_covers_team_funded_and_range(self):
        calls = [call("a", 1), call("b", 2)]
        base = ff.data_hash("mainnet", "r", 1, 9, calls, {"t"}, set())
        self.assertNotEqual(base, ff.data_hash("mainnet", "r", 1, 9, calls, {"t2"}, set()))
        self.assertNotEqual(base, ff.data_hash("mainnet", "r", 1, 9, calls, {"t"}, {"f"}))
        self.assertNotEqual(base, ff.data_hash("mainnet", "r", 1, 10, calls, {"t"}, set()))
        self.assertNotEqual(base, ff.data_hash("onyx", "r", 1, 9, calls, {"t"}, set()))

    def test_namespace_owner_edges(self):
        self.assertIsNone(ff.namespace_owner("gno.land/r/g1abc"))
        self.assertIsNone(ff.namespace_owner("gno.land/p/g1abc/lib"))
        self.assertIsNone(ff.namespace_owner("gno.land/r/gnoland/wugnot"))
        self.assertEqual(ff.namespace_owner("gno.land/r/g1abc/app/v2"), "g1abc")


if __name__ == "__main__":
    unittest.main()
