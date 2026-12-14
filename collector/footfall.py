#!/usr/bin/env python3
"""Footfall collector: product analytics for a Gno.land realm.

Reads every successful MsgCall to one realm from the public tx-indexer,
then computes the numbers a realm owner actually needs:

  * calls, unique callers, DAU / WAU / MAU
  * weekly cohort retention (who came back)
  * per-function usage and an ordered funnel
  * concentration (how much of the usage is one wallet)
  * organic share: usage that is not the team and not wallets the team funded

The output is a Markdown report, a JSON snapshot, and the exact
`gnokey maketx call` that publishes the snapshot to the Footfall realm, so
the numbers live on-chain with the block range they were computed from.
Anyone can rerun this script on the same range and check them.

Standard library only. Python 3.9+.
"""

import argparse
import http.client
import datetime as dt
import json
import sys
import time
import urllib.error
import urllib.request
from collections import Counter, defaultdict

VERSION = "0.1.0"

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

DAY = 86400
WINDOW = 20_000  # blocks per indexer page, split automatically when too large


# --------------------------------------------------------------------------
# Indexer access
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
                if attempt == 3:
                    # the indexer drops heavy queries: let the caller split the window
                    return {"errors": [{"extensions": {"code": "MAX_ELEMENTS_REACHED"}},
                                       {"message": f"indexer unreachable: {e}"}]}
                time.sleep(2 * (attempt + 1))

    def latest_height(self):
        return self.query("{ latestBlockHeight }")["data"]["latestBlockHeight"]

    def block_time(self, height):
        q = "{ getBlocks(where:{height:{eq:%d}}){ height time } }" % height
        rows = self.query(q)["data"]["getBlocks"]
        if not rows:
            return None
        return parse_time(rows[0]["time"])

    def calls(self, realm, start, end, log=None):
        """All successful MsgCall messages to `realm` with start <= height <= end.

        Walks the chain in block windows because the indexer caps one query
        at 10,000 elements. A window that hits the cap is split in two.
        """
        out = []
        msg_filter = 'MsgCall:{pkg_path:{eq:"%s"}}' % realm
        fields = "hash block_height messages{ typeUrl value{ ...on MsgCall{ caller pkg_path func } } }"
        for tx in self.walk(msg_filter, fields, start, end, WINDOW, log, "calls"):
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
        at 10,000 elements and drops very large responses. A window that hits
        either limit is split in two. Any other error stops the run: a silent
        gap would make the numbers wrong.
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
                    raise SystemExit(f"block {lo} exceeds the indexer limits")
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

    def funded_by(self, senders, start, end, log=None):
        """Addresses that received coins from any of `senders` in the range."""
        funded = set()
        fields = "messages{ typeUrl value{ ...on BankMsgSend{ from_address to_address } } }"
        for s in senders:
            msg_filter = 'BankMsgSend:{from_address:{eq:"%s"}}' % s
            for tx in self.walk(msg_filter, fields, start, end, 250_000, log, f"txs from {s[:10]}"):
                for m in tx["messages"]:
                    v = m.get("value") or {}
                    # the indexer filter also returns other message types: keep real sends from s
                    if m.get("typeUrl") == "send" and v.get("from_address") == s:
                        funded.add(v["to_address"])
        return funded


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
    if len(parts) > 2 and parts[1] == "r" and parts[2].startswith("g1"):
        return parts[2]
    return None


def compute(calls, now, team=frozenset(), funded=frozenset(), steps=()):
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
    for w in sorted(cohorts, reverse=True)[:8]:
        members = cohorts[w]
        row = {"cohort_weeks_ago": w, "size": len(members), "returned": []}
        for k in range(1, 5):
            target = w - k
            if target < 0:
                break
            back = sum(1 for u in members if target in weeks_active[u])
            row["returned"].append(round(back / len(members), 3))
        retention.append(row)

    # the oldest cohort also holds users active before the range began, so it
    # is not a cohort of new users: mark it and leave it out of the average
    if retention:
        retention[0]["already_active"] = True
    fresh = [r for r in retention[1:] if r["returned"]]
    w1 = [r["returned"][0] for r in fresh]
    sizes = [r["size"] for r in fresh]
    w1_avg = round(sum(a * b for a, b in zip(w1, sizes)) / sum(sizes), 3) if sizes else None

    funcs = defaultdict(lambda: {"calls": 0, "users": set()})
    for c in calls:
        funcs[c["func"]]["calls"] += 1
        funcs[c["func"]]["users"].add(c["caller"])
    functions = sorted(
        ({"func": f, "calls": v["calls"], "users": len(v["users"])} for f, v in funcs.items()),
        key=lambda r: -r["calls"],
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

    return {
        "calls": len(calls),
        "users": len(users),
        "dau": active(1, calls),
        "wau": active(7, calls),
        "mau": active(30, calls),
        "organic_calls": len(organic_calls),
        "organic_users": len({c["caller"] for c in organic_calls}),
        "organic_mau": active(30, organic_calls),
        "organic_share": round(len(organic_calls) / total, 3) if calls else None,
        "top1_share": round(top[0][1] / total, 3) if top else None,
        "top10_share": round(sum(n for _, n in top[:10]) / total, 3) if top else None,
        "retention_w1": w1_avg,
        "retention": retention,
        "functions": functions,
        "funnel": funnel,
        "excluded_wallets": sorted(excluded & users),
    }


# --------------------------------------------------------------------------
# Output
# --------------------------------------------------------------------------

def pct(x):
    return "n/a" if x is None else f"{x * 100:.1f}%"


def report_md(realm, net, m, rng):
    lines = [
        f"# Footfall report: `{realm}`",
        "",
        f"Network **{net}**, blocks **{rng[0]:,} to {rng[1]:,}** "
        f"({rng[2]} to {rng[3]} UTC). Collector v{VERSION}.",
        "",
        "| Metric | All callers | Organic |",
        "|---|---|---|",
        f"| Calls | {m['calls']:,} | {m['organic_calls']:,} |",
        f"| Unique callers | {m['users']:,} | {m['organic_users']:,} |",
        f"| Monthly active (30d) | {m['mau']:,} | {m['organic_mau']:,} |",
        f"| Weekly active (7d) | {m['wau']:,} | |",
        f"| Daily active (24h) | {m['dau']:,} | |",
        "",
        f"**Organic share of calls:** {pct(m['organic_share'])}. "
        f"**Top wallet:** {pct(m['top1_share'])} of calls, **top 10:** {pct(m['top10_share'])}. "
        f"**Week-1 retention:** {pct(m['retention_w1'])}.",
        "",
    ]
    if m["excluded_wallets"]:
        lines += [
            f"Excluded as team or team-funded: {len(m['excluded_wallets'])} wallet(s).",
            "",
        ]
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
    return 0 if x is None else int(round(x * 1000))


def method_string(net, team):
    """What it takes to recompute a snapshot: collector version, network, team list."""
    s = f"footfall/{VERSION} net={net}"
    if team:
        s += " team=" + ",".join(sorted(team))
    return s[:300]


def attest_cmd(realm, net, footfall_pkg, m, rng, key, team):
    n = NETWORKS[net]
    top = ",".join(f"{f['func']}:{f['users']}" for f in m["functions"][:5])[:300]
    args = [
        realm, str(rng[0]), str(rng[1]), rng[3][:10],
        str(m["calls"]), str(m["users"]), str(m["wau"]), str(m["mau"]),
        str(m["organic_users"]), str(permille(m["organic_share"])),
        str(permille(m["retention_w1"])), str(permille(m["top1_share"])), top,
        method_string(net, team),
    ]
    parts = [
        "gnokey maketx call",
        f"-pkgpath {footfall_pkg}",
        "-func Attest",
    ] + [f"-args {json.dumps(a)}" for a in args] + [
        "-gas-fee 1000000ugnot -gas-wanted 30000000",
        "-broadcast",
        f"-chainid {n['chain_id']}",
        f"-remote {n['rpc']}",
        key,
    ]
    return " \\\n  ".join(parts)


def main(argv=None):
    p = argparse.ArgumentParser(description="Product analytics for one Gno.land realm.")
    p.add_argument("realm", help="realm path, e.g. gno.land/r/gnoswap/router")
    p.add_argument("--network", choices=NETWORKS, default="onyx")
    p.add_argument("--days", type=int, default=35, help="look-back window (default 35)")
    p.add_argument("--from-height", type=int, help="start block (overrides --days)")
    p.add_argument("--to-height", type=int, help="end block (default: latest)")
    p.add_argument("--team", default="", help="comma-separated team wallets to exclude")
    p.add_argument("--no-funded", action="store_true", help="do not exclude wallets the team funded")
    p.add_argument("--steps", default="", help="ordered funnel, e.g. Register,Deposit,Swap")
    p.add_argument("--json", help="write the JSON snapshot here")
    p.add_argument("--md", help="write the Markdown report here (default: stdout)")
    p.add_argument("--attest", metavar="FOOTFALL_PKG", help="print the gnokey call that publishes this snapshot")
    p.add_argument("--key", default="mykey", help="gnokey key name for --attest")
    p.add_argument("-q", "--quiet", action="store_true")
    a = p.parse_args(argv)

    log = None if a.quiet else (lambda s: print(s, file=sys.stderr))
    idx = Indexer(NETWORKS[a.network]["indexer"])
    end = a.to_height or idx.latest_height()
    if a.from_height:
        start = a.from_height
    else:
        # estimate blocks per day from the last ~day of chain, then go back
        t_end = idx.block_time(end)
        back = min(end - 1, 200_000)
        t_back = idx.block_time(end - back)
        per_day = back / max(1.0, (t_end - t_back) / DAY)
        start = max(1, int(end - per_day * a.days))

    if log:
        log(f"Footfall v{VERSION}: {a.realm} on {a.network}, blocks {start:,} to {end:,}")
    clock = Clock(idx, start, end)
    calls = idx.calls(a.realm, start, end, log=log)
    for c in calls:
        c["t"] = clock.at(c["height"])

    team = {t.strip() for t in a.team.split(",") if t.strip()}
    owner = namespace_owner(a.realm)
    if owner:
        team.add(owner)
    funded = set() if a.no_funded or not team else idx.funded_by(sorted(team), 1, end, log)
    if log:
        log(f"  team wallets: {len(team)}, wallets they funded: {len(funded)}")

    now = clock.at(end)
    m = compute(calls, now, team=team, funded=funded, steps=[s for s in a.steps.split(",") if s])
    fmt = lambda t: dt.datetime.fromtimestamp(t, dt.timezone.utc).strftime("%Y-%m-%d %H:%M")
    rng = (start, end, fmt(clock.at(start)), fmt(now))

    snap = {"collector": VERSION, "network": a.network, "realm": a.realm,
            "from_height": start, "to_height": end, "from_time": rng[2], "to_time": rng[3],
            "team": sorted(team), **m}
    if a.json:
        with open(a.json, "w") as f:
            json.dump(snap, f, indent=2)
    md = report_md(a.realm, a.network, m, rng)
    if a.md:
        with open(a.md, "w") as f:
            f.write(md)
    else:
        print(md)
    if a.attest:
        print("\n" + attest_cmd(a.realm, a.network, a.attest, m, rng, a.key, team))


if __name__ == "__main__":
    main()
