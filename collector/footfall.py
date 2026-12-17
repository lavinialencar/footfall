#!/usr/bin/env python3
"""Footfall collector: product analytics for a Gno.land realm.

Reads every successful MsgCall to one realm from the public tx-indexer,
then computes the numbers a realm owner actually needs:

  * calls, unique callers, DAU / WAU / MAU
  * weekly cohort retention (who came back)
  * per-function usage and an ordered funnel
  * concentration (how much of the usage is one wallet)
  * organic share: usage that is not the team and not wallets the team funded

The team is read from the Footfall realm, where the realm owner declares it
on-chain (SetTeam), plus the owner of an address namespace (gno.land/r/g1.../x).

Every snapshot carries a SHA-256 hash of its canonical input (each call, the
team and the funded wallets), so `footfall.py verify` can recompute it from
the public indexer and compare it with what is stored on-chain.

Standard library only. Python 3.9+.

    footfall.py report  gno.land/r/gnoswap/router --network mainnet
    footfall.py attest  gno.land/r/ns/app --registry onyx
    footfall.py verify  gno.land/r/ns/app --to-height 1860065 --registry onyx
"""

import argparse
import base64
import datetime as dt
import hashlib
import http.client
import json
import re
import shlex
import socket
import sys
import time
import urllib.error
import urllib.request
from collections import Counter, defaultdict

VERSION = "0.2.0"

NETWORKS = {
    "onyx": {
        "indexer": "https://indexer.onyx.testnets.gno.land/graphql/query",
        "chain_id": "onyx-1",
        "rpc": "https://rpc.onyx.testnets.gno.land:443",
    },
    "mainnet": {
        "indexer": "https://indexer.gno.land/graphql/query",
        "chain_id": "gnoland-1",
        "rpc": "https://rpc.gno.land:443",
    },
}

# where the Footfall realm lives on each network
REGISTRIES = {
    "onyx": "gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/v4",
    "mainnet": "gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/v5",
}
FOOTFALL_NET = "onyx"
FOOTFALL_PKG = REGISTRIES[FOOTFALL_NET]

DAY = 86400
WINDOW = 100_000  # blocks per indexer page, split automatically when too large
NA = -1


# --------------------------------------------------------------------------
# Indexer and RPC access
# --------------------------------------------------------------------------

class Indexer:
    def __init__(self, url):
        self.url = url

    def query(self, q):
        body = json.dumps({"query": q}).encode()
        req = urllib.request.Request(
            self.url, data=body, headers={"content-type": "application/json"}
        )
        for attempt in range(4):
            try:
                with urllib.request.urlopen(req, timeout=60) as r:
                    return json.loads(r.read())
            except http.client.IncompleteRead:
                # response too large for the connection: ask the caller to split
                return {"errors": [{"extensions": {"code": "MAX_ELEMENTS_REACHED"}}]}
            except (urllib.error.URLError, OSError) as e:
                reason = getattr(e, "reason", e)
                down = isinstance(reason, (ConnectionRefusedError, socket.gaierror))
                if attempt == 3 and down:
                    # refused or no DNS: the indexer is down, splitting would not help
                    raise SystemExit(f"indexer unreachable: {e}")
                if attempt == 3:
                    # timeouts and dropped connections come from heavy queries: split the window
                    return {"errors": [{"extensions": {"code": "MAX_ELEMENTS_REACHED"}},
                                       {"message": f"indexer unreachable: {e}"}]}
                time.sleep(2 * (attempt + 1))

    def data(self, q):
        res = self.query(q)
        if res.get("data") is None:
            msg = "; ".join(e.get("message", "") for e in res.get("errors") or []) or "no data"
            raise SystemExit(f"indexer error: {msg}")
        return res["data"]

    def latest_height(self):
        return self.data("{ latestBlockHeight }")["latestBlockHeight"]

    def block_time(self, height):
        rows = self.data("{ getBlocks(where:{height:{eq:%d}}){ height time } }" % height)["getBlocks"]
        if not rows:
            return None
        return parse_time(rows[0]["time"])

    def height_at(self, t, lo, hi):
        """Lowest height in [lo, hi] whose block time is >= t (binary search)."""
        while lo < hi:
            mid = (lo + hi) // 2
            tm = self.block_time(mid)
            if tm is None or tm < t:
                lo = mid + 1
            else:
                hi = mid
        return lo

    def calls(self, realm, start, end, log=None):
        """All successful MsgCall messages to `realm` with start <= height <= end.

        Counts direct calls only: MsgRun scripts and realm-to-realm calls are
        not visible as MsgCall to the realm.
        """
        out = []
        msg_filter = 'MsgCall:{pkg_path:{eq:"%s"}}' % realm
        fields = "hash block_height messages{ typeUrl value{ ...on MsgCall{ caller pkg_path func } } }"
        for tx in self.walk(msg_filter, fields, start, end, WINDOW, log, "transactions"):
            for i, m in enumerate(tx["messages"]):
                v = m.get("value") or {}
                if m.get("typeUrl") != "exec" or v.get("pkg_path") != realm:
                    continue
                out.append({
                    "height": tx["block_height"],
                    "tx": tx["hash"],
                    "msg": i,
                    "caller": v["caller"],
                    "func": v["func"],
                })
        # one row per message; the same tx can carry several calls
        seen, uniq = set(), []
        for c in sorted(out, key=lambda c: (c["height"], c["tx"], c["msg"])):
            k = (c["tx"], c["msg"])
            if k not in seen:
                seen.add(k)
                uniq.append(c)
        return uniq

    def walk(self, msg_filter, fields, start, end, window, log=None, label="rows"):
        """Yield successful transactions matching `msg_filter`, start <= height <= end.

        Walks the chain in block windows because the indexer caps one query
        at 10,000 elements (MAX_ELEMENTS_REACHED) and drops very large
        responses. A window that hits either limit is split in two. Any other
        error stops the run: a silent gap would make the numbers wrong.
        """
        stack = [(lo, min(lo + window - 1, end)) for lo in range(start, end + 1, window)][::-1]
        n = 0
        while stack:
            lo, hi = stack.pop()
            q = (
                "{ getTransactions(where:{success:{eq:true}, "
                "block_height:{gt:%d, lt:%d}, messages:{value:{%s}}}){ %s } }"
            ) % (lo - 1, hi + 1, msg_filter, fields)
            res = self.query(q)
            errs = res.get("errors") or []
            if any(e.get("extensions", {}).get("code") == "MAX_ELEMENTS_REACHED" for e in errs):
                if hi <= lo:
                    down = [e["message"] for e in errs if "unreachable" in e.get("message", "")]
                    raise SystemExit(down[0] if down else f"block {lo} exceeds the indexer limits")
                mid = (lo + hi) // 2
                stack.append((mid + 1, hi))
                stack.append((lo, mid))
                continue
            if errs or res.get("data") is None:
                msg = errs[0].get("message") if errs else "no data"
                raise SystemExit(f"indexer error on blocks {lo} to {hi}: {msg}")
            rows = res["data"]["getTransactions"] or []
            n += len(rows)
            for tx in rows:
                yield tx
            if log:
                log(f"  blocks {lo:>9,} to {hi:>9,}: {n:,} {label}")

    def funded_by(self, senders, start, end, log=None, hops=1):
        """Addresses that received coins from any of `senders` through bank sends, with the
        first height they were funded at. hops=1 follows the team's own sends; each extra hop
        also follows the sends of the wallets found in the previous hop."""
        known = set(senders)
        funded = {}
        frontier = sorted(known)
        for _ in range(max(1, hops)):
            found = self._sends_from(frontier, known, start, end, log)
            for to, h in found.items():
                funded[to] = min(funded.get(to, h), h)
            known |= set(found)
            frontier = sorted(found)
            if not frontier:
                break
        return funded

    def _sends_from(self, sources, exclude, start, end, log=None):
        out = {}
        fields = "block_height messages{ typeUrl value{ ...on BankMsgSend{ from_address to_address } } }"
        for s in sources:
            msg_filter = 'BankMsgSend:{from_address:{eq:"%s"}}' % s
            for tx in self.walk(msg_filter, fields, start, end, 250_000, log, f"txs from {s[:10]}"):
                for m in tx["messages"]:
                    v = m.get("value") or {}
                    # the indexer filter also returns other message types: keep real sends from s
                    to = v.get("to_address")
                    if m.get("typeUrl") == "send" and v.get("from_address") == s and to not in exclude:
                        out[to] = min(out.get(to, tx["block_height"]), tx["block_height"])
        return out


def qeval(rpc, expr):
    """Evaluate a read-only Gno expression on a node (vm/qeval) and return the raw result."""
    body = json.dumps({
        "jsonrpc": "2.0", "id": 1, "method": "abci_query",
        "params": {"path": "vm/qeval", "data": base64.b64encode(expr.encode()).decode()},
    }).encode()
    req = urllib.request.Request(rpc, data=body, headers={"content-type": "application/json"})
    with urllib.request.urlopen(req, timeout=60) as r:
        res = json.loads(r.read())["result"]["response"]
    base_ = res.get("ResponseBase") or res
    if base_.get("Error"):
        detail = (base_.get("Log") or str(base_["Error"])).splitlines()
        hit = next((l for l in detail if "package not found" in l or "panic" in l), detail[0] if detail else "")
        raise SystemExit(f"qeval {expr}: {hit.strip()}")
    return base64.b64decode(base_.get("Data") or b"").decode()


def qeval_string(rpc, expr):
    out = qeval(rpc, expr).strip()
    if out == "( string)":  # gno 1.9 prints an empty string without quotes
        return ""
    m = re.match(r'^\((".*") string\)$', out, re.S)
    if not m:
        raise SystemExit(f"unexpected qeval result: {out[:200]}")
    return json.loads(m.group(1))


def gno_str(s):
    return json.dumps(s)


def parse_time(s):
    # 2026-11-09T01:22:52.793219727Z -> seconds; trim nanoseconds for fromisoformat
    s = s.rstrip("Z")
    if "." in s:
        head, frac = s.split(".", 1)
        s = head + "." + frac[:6]
    return dt.datetime.fromisoformat(s).replace(tzinfo=dt.timezone.utc).timestamp()


class Clock:
    """Maps block height to time by sampling block times and interpolating."""

    def __init__(self, idx, start, end, step=20_000):
        heights = list(range(start, end, step)) + [end]
        self.points = []
        for h in heights:
            t = idx.block_time(h)
            if t is not None:
                self.points.append((h, t))
        if not self.points:
            raise SystemExit("could not read block times")

    def at(self, h):
        p = self.points
        if h <= p[0][0]:
            return p[0][1]
        for (h0, t0), (h1, t1) in zip(p, p[1:]):
            if h0 <= h <= h1:
                return t0 + (t1 - t0) * (h - h0) / max(1, h1 - h0)
        return p[-1][1]


# --------------------------------------------------------------------------
# Metrics
# --------------------------------------------------------------------------

def namespace_owner(realm):
    """gno.land/r/g1abc.../x -> g1abc... (the deployer of an address namespace)."""
    parts = realm.split("/")
    if len(parts) > 3 and parts[1] == "r" and parts[2].startswith("g1"):
        return parts[2]
    return None


def compute(calls, now, team=frozenset(), funded=frozenset(), steps=(), start=None):
    """Metrics for a list of calls ({caller, func, t, ...}) that end at time `now`.

    With no team, organic numbers are None (not measured): every caller would
    count as organic by construction, which says nothing.
    """
    excluded = set(team) | set(funded)
    users = {c["caller"] for c in calls}
    organic_calls = [c for c in calls if c["caller"] not in excluded]

    def active(days, rows):
        return len({c["caller"] for c in rows if c["t"] >= now - days * DAY})

    per_user = Counter(c["caller"] for c in calls)
    top = per_user.most_common()
    total = len(calls) or 1

    # weekly cohorts: week of first call, then share of the cohort active in week k
    first = {}
    weeks_active = defaultdict(set)
    for c in calls:
        w = int((now - c["t"]) // (7 * DAY))  # 0 = this week
        weeks_active[c["caller"]].add(w)
        first[c["caller"]] = max(first.get(c["caller"], -1), w)
    cohorts = defaultdict(list)
    for u, w in first.items():
        cohorts[w].append(u)
    retention = []
    for w in sorted(cohorts, reverse=True)[-8:]:  # the 8 most recent, oldest first
        members = cohorts[w]
        row = {"cohort_weeks_ago": w, "size": len(members), "returned": []}
        for k in range(1, 5):
            target = w - k
            if target < 0:
                break
            back = sum(1 for u in members if target in weeks_active[u])
            row["returned"].append(round(back / len(members), 3))
        retention.append(row)

    # the cohort of the range's first week also holds users active before the
    # range began, so it is not a cohort of new users: mark it and leave it out
    # of the average. Without a start time, assume the oldest cohort is that one.
    first_week = int((now - start) // (7 * DAY)) if start is not None else (
        retention[0]["cohort_weeks_ago"] if retention else None)
    for r in retention:
        if r["cohort_weeks_ago"] >= first_week:
            r["already_active"] = True
    fresh = [r for r in retention if r["returned"] and not r.get("already_active")]
    w1 = [r["returned"][0] for r in fresh]
    sizes = [r["size"] for r in fresh]
    w1_avg = round(sum(a * b for a, b in zip(w1, sizes)) / sum(sizes), 3) if sizes else None

    funcs = defaultdict(lambda: {"calls": 0, "users": set()})
    for c in calls:
        funcs[c["func"]]["calls"] += 1
        funcs[c["func"]]["users"].add(c["caller"])
    functions = sorted(
        ({"func": f, "calls": v["calls"], "users": len(v["users"])} for f, v in funcs.items()),
        key=lambda r: (-r["calls"], r["func"]),
    )

    funnel = []
    if steps:
        # a user reaches step i if they called steps[0..i] in that order
        reached_at = {}
        by_user = defaultdict(list)
        for c in calls:
            by_user[c["caller"]].append(c)
        for i, f in enumerate(steps):
            n = 0
            for u, rows in by_user.items():
                prev_t = reached_at.get((u, i - 1), None) if i else -1
                if i and prev_t is None:
                    continue
                hit = next((r["t"] for r in rows if r["func"] == f and r["t"] >= prev_t), None)
                if hit is not None:
                    reached_at[(u, i)] = hit
                    n += 1
            funnel.append({"step": f, "users": n})

    measured = bool(team)
    return {
        "calls": len(calls),
        "users": len(users),
        "dau": active(1, calls),
        "wau": active(7, calls),
        "mau": active(30, calls),
        "organic_calls": len(organic_calls) if measured else None,
        "organic_users": len({c["caller"] for c in organic_calls}) if measured else None,
        "organic_mau": active(30, organic_calls) if measured else None,
        "organic_share": (round(len(organic_calls) / total, 3) if calls else 0.0) if measured else None,
        "top1_share": round(top[0][1] / total, 3) if top else 0.0,
        "top10_share": round(sum(n for _, n in top[:10]) / total, 3) if top else 0.0,
        "retention_w1": w1_avg,
        "retention": retention,
        "functions": functions,
        "funnel": funnel,
        "excluded_wallets": sorted(excluded & users),
        # the wallets behind organic_mau, committed on-chain as a Merkle root
        "organic_mau_wallets": sorted({c["caller"] for c in organic_calls if c["t"] >= now - 30 * DAY})
        if measured else None,
    }


def data_hash(net, realm, start, end, calls, team, funded):
    """SHA-256 of the canonical input of a snapshot. Same input, same hash."""
    h = hashlib.sha256()
    h.update(f"footfall-input-v1\n{net} {realm} {start} {end}\n".encode())
    for c in sorted(calls, key=lambda c: (c["height"], c["tx"], c["msg"])):
        h.update(f"{c['height']} {c['tx']} {c['msg']} {c['caller']} {c['func']}\n".encode())
    h.update(("team " + ",".join(sorted(team)) + "\n").encode())
    h.update(("funded " + ",".join(sorted(funded)) + "\n").encode())
    return h.hexdigest()


# --------------------------------------------------------------------------
# Wallet proofs. The specification is the Gno code in realm/walletset.gno,
# identical to the standalone package in walletset/walletset.gno; this is the
# same tree in Python
#   leaf = SHA-256(0x00 || address), node = SHA-256(0x01 || left || right),
#   leaves deduplicated and sorted, an odd last node moves up unchanged,
#   proof = siblings from the leaf up, "l"/"r" + 64 hex, comma-separated.
# --------------------------------------------------------------------------

EMPTY_WALLETS_ROOT = hashlib.sha256(b"footfall-wallets-v1:empty").hexdigest()


def _leaf(wallet):
    return hashlib.sha256(b"\x00" + wallet.encode()).digest()


def _node(left, right):
    return hashlib.sha256(b"\x01" + left + right).digest()


def _up(level):
    nxt = [_node(level[i], level[i + 1]) for i in range(0, len(level) - 1, 2)]
    if len(level) % 2:
        nxt.append(level[-1])
    return nxt


def wallets_root(wallets):
    """Merkle root of a wallet set, as Root in realm/walletset.gno computes it."""
    level = [_leaf(w) for w in sorted(set(wallets))]
    if not level:
        return EMPTY_WALLETS_ROOT
    while len(level) > 1:
        level = _up(level)
    return level[0].hex()


def wallets_proof(wallets, wallet):
    """Proof that wallet is in the set, for ProveCounted; None if it is not."""
    leaves = sorted(set(wallets))
    if wallet not in leaves:
        return None
    i, level, steps = leaves.index(wallet), [_leaf(w) for w in leaves], []
    while len(level) > 1:
        if i % 2:
            steps.append("l" + level[i - 1].hex())
        elif i + 1 < len(level):
            steps.append("r" + level[i + 1].hex())
        level, i = _up(level), i // 2
    return ",".join(steps)


# --------------------------------------------------------------------------
# Output
# --------------------------------------------------------------------------

def pct(x):
    return "n/a" if x is None else f"{x * 100:.1f}%"


def num(x):
    return "n/a" if x is None else f"{x:,}"


def report_md(realm, net, m, rng, team_note):
    lines = [
        f"# Footfall report: `{realm}`",
        "",
        f"Network **{net}**, blocks **{rng[0]:,} to {rng[1]:,}** "
        f"({rng[2]} to {rng[3]} UTC). Collector v{VERSION}. {team_note}",
        "",
        "| Metric | All callers | Organic |",
        "|---|---|---|",
        f"| Calls | {m['calls']:,} | {num(m['organic_calls'])} |",
        f"| Unique callers | {m['users']:,} | {num(m['organic_users'])} |",
        f"| Monthly active (30d) | {m['mau']:,} | {num(m['organic_mau'])} |",
        f"| Weekly active (7d) | {m['wau']:,} | |",
        f"| Daily active (24h) | {m['dau']:,} | |",
        "",
        f"**Organic share of calls:** {pct(m['organic_share'])}. "
        f"**Top wallet:** {pct(m['top1_share'])} of calls, **top 10:** {pct(m['top10_share'])}. "
        f"**Week-1 retention:** {pct(m['retention_w1'])}.",
        "",
        f"Input hash: `{m['data_hash']}`",
        "",
    ]
    if m["excluded_wallets"]:
        lines += [f"Excluded as team or team-funded: {len(m['excluded_wallets'])} wallet(s).", ""]
    lines += ["## Weekly cohorts", "", "| Cohort | Size | +1 wk | +2 wk | +3 wk | +4 wk |", "|---|---|---|---|---|---|"]
    for r in m["retention"]:
        cells = [pct(x) for x in r["returned"]] + [""] * (4 - len(r["returned"]))
        name = f"{r['cohort_weeks_ago']} wk ago"
        if r.get("already_active"):
            name += " (incl. users active before the range)"
        lines.append(f"| {name} | {r['size']} | " + " | ".join(cells) + " |")
    lines += ["", "## Functions", "", "| Function | Calls | Callers |", "|---|---|---|"]
    for f in m["functions"][:15]:
        lines.append(f"| `{f['func']}` | {f['calls']:,} | {f['users']:,} |")
    if m["funnel"]:
        lines += ["", "## Funnel", "", "| Step | Users | From previous |", "|---|---|---|"]
        prev = None
        for s in m["funnel"]:
            conv = pct(s["users"] / prev) if prev else ""
            lines.append(f"| `{s['step']}` | {s['users']:,} | {conv} |")
            prev = s["users"] or None
    return "\n".join(lines) + "\n"


def permille(x):
    return NA if x is None else int(round(x * 1000))


def count_or_na(x):
    return NA if x is None else x


def top_funcs(functions):
    out = ""
    for f in functions[:5]:
        item = f"{f['func']}:{f['calls']}:{f['users']}"
        if len(out) + len(item) + 1 > 300:
            break
        out = item if not out else out + "," + item
    return out


def method_string(net, days, no_funded, team, hops=1):
    """How to recompute: collector version, network, window, funding rule, team size."""
    th = hashlib.sha256(",".join(sorted(team)).encode()).hexdigest()[:12]
    return (f"footfall/{VERSION} net={net} days={days} funded={'off' if no_funded else f'{hops}hop'} "
            f"team={len(team)}:{th}")


def attest_args(net, realm, rng, m, method):
    """Arguments of the realm's Attest call, in order."""
    return [
        net, realm, str(rng[0]), str(rng[1]), rng[3][:10],
        str(m["calls"]), str(m["users"]), str(m["wau"]), str(m["mau"]),
        str(count_or_na(m["organic_users"])), str(count_or_na(m["organic_mau"])),
        str(permille(m["organic_share"])), str(permille(m["retention_w1"])),
        str(permille(m["top1_share"])), top_funcs(m["functions"]), method, m["data_hash"],
    ]


def attest_cmd(args, key, footfall_pkg=FOOTFALL_PKG):
    n = NETWORKS[FOOTFALL_NET]
    parts = ["gnokey maketx call", f"-pkgpath {footfall_pkg}", "-func Attest"]
    parts += [f"-args {shlex.quote(a)}" for a in args]
    parts += ["-gas-fee 100000ugnot -gas-wanted 30000000", "-broadcast",
              f"-chainid {n['chain_id']}", f"-remote {n['rpc']}", key]
    return " \\\n  ".join(parts)


def root_cmd(net, realm, to_height, root, key, footfall_pkg=FOOTFALL_PKG):
    n = NETWORKS[FOOTFALL_NET]
    return " \\\n  ".join([
        "gnokey maketx call", f"-pkgpath {footfall_pkg}", "-func AttachRoot",
        f"-args {net}", f"-args {realm}", f"-args {to_height}", f"-args {root}",
        "-gas-fee 100000ugnot -gas-wanted 10000000", "-broadcast",
        f"-chainid {n['chain_id']}", f"-remote {n['rpc']}", key])


# --------------------------------------------------------------------------
# Commands
# --------------------------------------------------------------------------

def collect(realm, net, start=None, end=None, days=35, extra_team=(), no_funded=False,
            steps=(), footfall_pkg=FOOTFALL_PKG, use_chain_team=True, log=None, strict=False, hops=1):
    """Everything a snapshot needs: range, calls, team, metrics and the input hash."""
    idx = Indexer(NETWORKS[net]["indexer"])
    end = end or idx.latest_height() - 300  # leave room for the indexer to catch up
    t_end = idx.block_time(end)
    if t_end is None:
        raise SystemExit(f"block {end} not found on the indexer")
    if not start:
        start = idx.height_at(t_end - days * DAY, 1, end)
    if log:
        log(f"Footfall v{VERSION}: {realm} on {net}, blocks {start:,} to {end:,}")

    clock = Clock(idx, start, end)
    calls = idx.calls(realm, start, end, log=log)
    for c in calls:
        c["t"] = clock.at(c["height"])

    team = set(extra_team)
    owner = namespace_owner(realm)
    if owner:
        team.add(owner)
    declared = ""
    if use_chain_team:
        try:
            declared = qeval_string(NETWORKS[FOOTFALL_NET]["rpc"],
                                    f"{footfall_pkg}.Team({gno_str(net)}, {gno_str(realm)})")
        except (SystemExit, OSError, urllib.error.URLError) as e:
            if strict:
                raise SystemExit(f"could not read the team declared on-chain, so organic numbers "
                                 f"would be wrong: {e}")
            if log:
                log(f"  could not read the declared team: {e}")
        team |= {w for w in declared.split(",") if w}
    funded = set() if no_funded or not team else set(idx.funded_by(sorted(team), 1, end, log, hops=hops))
    if log:
        log(f"  team wallets: {len(team)} (declared on-chain: {len([w for w in declared.split(',') if w])}), "
            f"wallets they funded: {len(funded)}")

    now = clock.at(end)
    m = compute(calls, now, team=team, funded=funded, steps=list(steps), start=clock.at(start))
    m["data_hash"] = data_hash(net, realm, start, end, calls, team, funded)
    fmt = lambda t: dt.datetime.fromtimestamp(t, dt.timezone.utc).strftime("%Y-%m-%d %H:%M")
    rng = (start, end, fmt(clock.at(start)), fmt(now))
    if not team:
        note = "Team not declared: organic numbers not measured."
    else:
        note = f"Team: {len(team)} wallet(s), {len(funded)} funded by them."
    return {"network": net, "realm": realm, "range": rng, "team": sorted(team),
            "funded": sorted(funded), "metrics": m, "note": note,
            "method": method_string(net, days, no_funded, team, hops)}


def cmd_report(a, log):
    r = collect(a.realm, a.network, a.from_height, a.to_height, a.days,
                [t.strip() for t in a.team.split(",") if t.strip()], a.no_funded,
                [s for s in a.steps.split(",") if s], a.footfall, not a.no_chain_team, log,
                strict=a.cmd == "attest" and not a.no_chain_team, hops=a.funded_hops)
    m, rng = r["metrics"], r["range"]
    if a.json:
        with open(a.json, "w") as f:
            json.dump({"collector": VERSION, **{k: v for k, v in r.items() if k != "metrics"},
                       "from_height": rng[0], "to_height": rng[1], "from_time": rng[2],
                       "to_time": rng[3], **m}, f, indent=2)
    md = report_md(a.realm, a.network, m, rng, r["note"])
    if a.md:
        with open(a.md, "w") as f:
            f.write(md)
    else:
        print(md)
    if a.cmd == "attest":
        print(attest_cmd(attest_args(a.network, a.realm, rng, m, r["method"]), a.key, a.footfall))
        if m["organic_mau_wallets"] is not None:
            print("\n# then commit to the wallets it counted, so anyone can prove one on-chain:\n")
            print(root_cmd(a.network, a.realm, rng[1], wallets_root(m["organic_mau_wallets"]), a.key, a.footfall))


def cmd_verify(a, log):
    rpc = NETWORKS[FOOTFALL_NET]["rpc"]
    line = qeval_string(rpc, f"{a.footfall}.SnapshotLine({gno_str(a.network)}, {gno_str(a.realm)}, {a.to_height})")
    f = line.split()
    names = ["from", "to", "calls", "users", "wau", "mau", "organic_users", "organic_mau",
             "organic_share", "retention_w1", "top1_share"]
    onchain = dict(zip(names, map(int, f[:11])))
    onchain["data_hash"], revoked = f[11], f[12] == "true"
    print(f"On-chain snapshot {a.realm} ({a.network}), blocks {onchain['from']:,} to {onchain['to']:,}"
          + (" [revoked]" if revoked else ""))
    # recompute with the options the snapshot was made with
    try:
        method = qeval_string(rpc, f"{a.footfall}.SnapshotMethod({gno_str(a.network)}, {gno_str(a.realm)}, {a.to_height})")
    except SystemExit:
        method = ""
    if method:
        print(f"  method: {method}")
    no_funded = a.no_funded or "funded=off" in method
    hm = re.search(r"funded=(\d)hop", method)
    hops = int(hm.group(1)) if hm else 1
    vm = re.search(r"footfall/(\S+)", method)
    if vm and vm.group(1) != VERSION:
        print(f"  note: this snapshot was made by collector {vm.group(1)} and you are running {VERSION}; "
              "a difference can come from the collector itself, so rerun with that release before disputing")

    # v4 stores the team each snapshot was computed with; older realms only know today's team
    try:
        stored = qeval_string(rpc, f"{a.footfall}.SnapshotTeam({gno_str(a.network)}, {gno_str(a.realm)}, {a.to_height})")
        team_then = [w for w in stored.split(",") if w]
        print(f"  team stored with the snapshot: {len(team_then)} declared wallet(s)")
    except SystemExit:
        team_then = None
    r = collect(a.realm, a.network, onchain["from"], onchain["to"], a.days, team_then or [], no_funded,
                (), a.footfall, team_then is None, log, strict=True, hops=hops)
    then = re.search(r"team=(\S+)", method)
    now = re.search(r"team=(\S+)", r["method"])
    if team_then is None and then and now and then.group(1) != now.group(1):
        print(f"  note: the team changed since this snapshot (then {then.group(1)}, now {now.group(1)}), "
              "so organic numbers and the hash are expected to differ")
    m = r["metrics"]
    mine = {"calls": m["calls"], "users": m["users"], "wau": m["wau"], "mau": m["mau"],
            "organic_users": count_or_na(m["organic_users"]), "organic_mau": count_or_na(m["organic_mau"]),
            "organic_share": permille(m["organic_share"]), "retention_w1": permille(m["retention_w1"]),
            "top1_share": permille(m["top1_share"]), "data_hash": m["data_hash"]}
    ok = True
    for k, v in mine.items():
        same = onchain[k] == v
        ok &= same
        print(f"  {'ok ' if same else 'DIFF'} {k:<14} on-chain {onchain[k]!s:<20} recomputed {v}")
    # the wallets root, on registries that have it and snapshots that carry one
    try:
        root = qeval_string(rpc, f"{a.footfall}.SnapshotRoot({gno_str(a.network)}, {gno_str(a.realm)}, {a.to_height})")
    except SystemExit:
        root = ""
    wallets = m["organic_mau_wallets"]
    if root:
        mine_root = wallets_root(wallets or [])
        same = wallets is not None and root == mine_root
        ok &= same
        print(f"  {'ok ' if same else 'DIFF'} {'wallets_root':<14} on-chain {root[:16]}...    recomputed {mine_root[:16]}...")
    print("MATCH" if ok else "MISMATCH: file it with Dispute(network, path, toHeight, reason)")
    if getattr(a, "wallet", None):
        n = NETWORKS[FOOTFALL_NET]
        proof = wallets_proof(wallets or [], a.wallet)
        if proof is None:
            print(f"\n{a.wallet} is not among the organic monthly actives this snapshot counted.")
        else:
            print(f"\n{a.wallet} is counted. Proof: {proof or '(empty: the set has one wallet)'}")
            print(f"Check it on-chain: {a.footfall}.ProveCounted({gno_str(a.network)}, {gno_str(a.realm)}, "
                  f"{a.to_height}, {gno_str(a.wallet)}, {gno_str(proof)})")
            print("If this wallet is the team's, this call disputes the snapshot on-chain:\n")
            print(f"gnokey maketx call -pkgpath {a.footfall} -func ChallengeTeamWallet "
                  f"-args {a.network} -args {a.realm} -args {a.to_height} -args {a.wallet} "
                  f"-args {shlex.quote(proof)} -gas-fee 100000ugnot -gas-wanted 10000000 -broadcast "
                  f"-chainid {n['chain_id']} -remote {n['rpc']} <your key>")
    if ok and not revoked:
        n = NETWORKS[FOOTFALL_NET]
        print("\nTo put your confirmation on the realm's page, sign:\n")
        print(f"gnokey maketx call -pkgpath {a.footfall} -func Confirm "
              f"-args {a.network} -args {a.realm} -args {a.to_height} -args {mine['data_hash']} "
              f"-gas-fee 100000ugnot -gas-wanted 5000000 -broadcast -chainid {n['chain_id']} "
              f"-remote {n['rpc']} <your key>")
    return 0 if ok else 1


def cmd_verify_all(a, log):
    """Recompute the latest on-chain snapshot of every realm in docs/data and
    print one table. Run daily by CI, so the check is public."""
    import glob
    import io
    import contextlib
    import os
    here = os.path.dirname(os.path.abspath(__file__))
    rows, bad = [], 0
    for f in sorted(glob.glob(os.path.join(here, "..", "docs", "data", "*.json"))):
        d = json.load(open(f))
        args = d["snapshots"][-1]["args"]
        net, realm, to = args[0], args[1], int(args[3])
        ns = argparse.Namespace(network=net, realm=realm, to_height=to, days=35, no_funded=False,
                                footfall=a.footfall, quiet=True)
        out = io.StringIO()
        try:
            with contextlib.redirect_stdout(out):
                code = cmd_verify(ns, None)
            result = "MATCH" if code == 0 else "MISMATCH"
        except SystemExit as e:
            msg = str(e)
            if "not registered" in msg or "no snapshot ends" in msg:
                result = "not on-chain yet"
            else:
                result = "error: " + msg.split(" - ")[-1][:120]
        bad += result not in ("MATCH", "not on-chain yet")
        rows.append(f"| {net} | `{realm}` | {to:,} | {result} |")
        if log:
            log(f"{result:<9} {net} {realm}")
    md = ("| Network | Realm | Snapshot ends at | Result |\n|---|---|---|---|\n" + "\n".join(rows) +
          f"\n\n**{sum('| MATCH |' in r for r in rows)} of {len(rows)}** latest snapshots recomputed to the same numbers "
          f"and hash; {bad} failed.\n")
    print(md)
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a") as f:
            f.write("# Footfall: daily public verification\n\n" + md)
    return 1 if bad else 0


def main(argv=None):
    global FOOTFALL_NET
    argv = list(sys.argv[1:] if argv is None else argv)
    if argv and argv[0] not in ("report", "attest", "verify", "prove", "verify-all", "-h", "--help"):
        argv.insert(0, "report")  # v0.1 style: footfall.py <realm> ...
    p = argparse.ArgumentParser(description="Product analytics for one Gno.land realm.")
    sub = p.add_subparsers(dest="cmd", required=True)
    for name, help_ in (("report", "print the report"),
                        ("attest", "report, plus the gnokey call that publishes the snapshot"),
                        ("verify", "recompute an on-chain snapshot and compare"),
                        ("prove", "recompute a snapshot and print the proof that a wallet was counted"),
                        ("verify-all", "verify the latest snapshot of every realm in docs/data")):
        s = sub.add_parser(name, help=help_)
        if name == "verify-all":
            s.add_argument("--footfall", help="Footfall realm path (default: the registry of --registry)")
            s.add_argument("--registry", choices=NETWORKS, default=FOOTFALL_NET)
            s.add_argument("-q", "--quiet", action="store_true")
            continue
        s.add_argument("realm", help="realm path, e.g. gno.land/r/gnoswap/router")
        s.add_argument("--network", choices=NETWORKS, default="onyx")
        s.add_argument("--days", type=int, default=35, help="look-back window in days (default 35)")
        s.add_argument("--to-height", type=int, help="end block (default: latest)", required=name in ("verify", "prove"))
        if name == "prove":
            s.add_argument("--wallet", required=True, help="the wallet to prove")
        s.add_argument("--no-funded", action="store_true", help="do not exclude wallets the team funded")
        s.add_argument("--footfall", help="Footfall realm path (default: the registry of --registry)")
        s.add_argument("-q", "--quiet", action="store_true")
        if name not in ("verify", "prove"):
            s.add_argument("--from-height", type=int, help="start block (overrides --days)")
            s.add_argument("--team", default="", help="extra team wallets, comma-separated")
            s.add_argument("--funded-hops", type=int, choices=(1, 2, 3), default=1,
                           help="how far to follow coins sent by the team: 1 = wallets the team paid (default), "
                                "2 = also the wallets those paid; recorded in the snapshot method")
            s.add_argument("--no-chain-team", action="store_true", help="ignore the team declared on-chain")
            s.add_argument("--steps", default="", help="ordered funnel, e.g. Register,Deposit,Swap")
            s.add_argument("--json", help="write the JSON snapshot here")
            s.add_argument("--md", help="write the Markdown report here (default: stdout)")
            s.add_argument("--key", default="mykey", help="gnokey key name for the attest command")
        s.add_argument("--registry", choices=NETWORKS, default=FOOTFALL_NET,
                       help="network of the Footfall realm to read from and publish to (default onyx)")
    a = p.parse_args(argv)
    FOOTFALL_NET = a.registry
    a.footfall = a.footfall or REGISTRIES[a.registry]
    if a.cmd == "verify-all":
        sys.exit(cmd_verify_all(a, None if a.quiet else (lambda s: print(s, file=sys.stderr))))
    if a.cmd == "attest" and (a.team or a.no_chain_team):
        # the realm stores only the team declared on-chain, so verify could not reproduce it
        p.error("attest uses the team declared on-chain; declare extra wallets with SetTeam first")
    log = None if a.quiet else (lambda s: print(s, file=sys.stderr))
    if a.cmd in ("verify", "prove"):
        sys.exit(cmd_verify(a, log))
    cmd_report(a, log)


if __name__ == "__main__":
    main()
