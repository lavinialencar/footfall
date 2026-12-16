#!/usr/bin/env python3
"""Build web/data/realms.json from the Footfall registries on chain.

Reads each registry through a node's public RPC (vm/qrender for the list of
realms, vm/qeval for every realm's snapshot history, declared team and, where
the registry has it, IsEligible). Standard library only.

Every source is read, and a realm found in several sources gets one history:
its snapshots are merged by block range (the end height, plus the start
height), and where two sources hold the same range the earlier source wins.
Sources are listed in order of preference, mainnet v5 first, so once v5 holds
a realm its older history from the Onyx v4 registry still shows next to it.
A source that fails (node down, registry not deployed yet) is reported in the
output and skipped. If every source fails, the existing realms.json is left
untouched and the script exits 1.

    python3 web/build-data.py
    python3 web/build-data.py --source onyx=https://rpc.onyx.testnets.gno.land:443,gno.land/r/.../footfall/v4,https://onyx.testnets.gno.land

FOOTFALL_SOURCES (same format, separated by ';') overrides the defaults.
"""
import argparse
import base64
import datetime
import glob
import json
import os
import re
import sys
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "data", "realms.json")
OWNER = "g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt"

# name=rpc,registry realm path,gnoweb host,chain id
DEFAULT_SOURCES = [
    f"mainnet=https://rpc.gno.land:443,gno.land/r/{OWNER}/footfall/v5,https://gno.land,gnoland-1",
    f"onyx=https://rpc.onyx.testnets.gno.land:443,gno.land/r/{OWNER}/footfall/v4,"
    "https://onyx.testnets.gno.land,onyx-1",
]

# Field order of the registry's structs. Older registries have a prefix of
# these fields, so values are read by position and missing ones stay absent.
SNAPSHOT_FIELDS = ["from", "to", "date", "calls", "users", "wau", "mau", "organic_users",
                   "organic_mau", "organic_share", "retention_w1", "top1_share", "top_funcs",
                   "method", "data_hash", "team", "attestor", "self_reported", "revoked",
                   "disputes", "confirmed", "co_attestors", "wallets_root"]
OBJECTION_FIELDS = ["by", "height", "reason", "dismissed", "dismiss_reason", "proven", "by_attestor"]

# Gnodev's chain id is not needed here, but gnokey commands shown on the site
# use it, so it travels with each source.


def parse_source(spec):
    name, rest = spec.split("=", 1)
    parts = rest.split(",")
    rpc, realm, web = parts[0], parts[1], parts[2]
    chain = parts[3] if len(parts) > 3 else ""
    return {"name": name.strip(), "rpc": rpc.strip(), "registry": realm.strip(),
            "gnoweb": web.strip().rstrip("/"), "chain_id": chain.strip()}


def abci(rpc, path, data):
    body = json.dumps({"jsonrpc": "2.0", "id": 1, "method": "abci_query",
                       "params": {"path": path, "data": base64.b64encode(data.encode()).decode()}}).encode()
    req = urllib.request.Request(rpc, data=body, headers={"content-type": "application/json",
                                                         "user-agent": "footfall-web"})
    with urllib.request.urlopen(req, timeout=40) as r:
        resp = json.load(r)["result"]["response"]
    base = resp.get("ResponseBase", resp)
    err = base.get("Error")
    if err:
        raise RuntimeError(f"{path}: {base.get('Log') or err}"[:300])
    return base64.b64decode(base.get("Data") or "").decode("utf-8", "replace")


# --- a small reader for the values vm/qeval prints -------------------------
# Values look like (123 int64), ("text" string), (true bool), (nil T),
# (struct{v1,v2} T) and (slice[v1,v2] T). Several results are separated by
# newlines.

class Reader:
    def __init__(self, s):
        self.s, self.i = s, 0

    def ws(self):
        while self.i < len(self.s) and self.s[self.i] in " \n\r\t,":
            self.i += 1

    def value(self):
        self.ws()
        if self.s[self.i] != "(":
            raise ValueError(f"expected ( at {self.i}: {self.s[self.i:self.i + 40]!r}")
        self.i += 1
        if self.s.startswith("struct{", self.i):
            self.i += 7
            items = self.items("}")
            v = items
        elif self.s.startswith("slice[", self.i):
            self.i += 6
            v = self.items("]")
        elif self.s.startswith("nil ", self.i):
            self.i += 4
            v = None
        elif self.s[self.i] == '"':
            v = self.string()
        else:
            j = self.i
            while self.s[j] != " ":
                j += 1
            raw, self.i = self.s[self.i:j], j
            v = raw
        self.skip_type()
        return v

    def items(self, close):
        out = []
        while True:
            self.ws()
            if self.s[self.i] == close:
                self.i += 1
                return out
            out.append(self.value())

    def string(self):
        j = self.i + 1
        while True:
            if self.s[j] == "\\":
                j += 2
                continue
            if self.s[j] == '"':
                break
            j += 1
        raw = self.s[self.i:j + 1]
        self.i = j + 1
        return json.loads(raw)

    def skip_type(self):
        # skip " type)" allowing nested brackets in the type name
        depth = 0
        while True:
            c = self.s[self.i]
            if c in "[{(":
                depth += 1
            elif c in "]})":
                if depth == 0 and c == ")":
                    self.i += 1
                    return
                depth -= 1
            self.i += 1

    def all(self):
        out = []
        self.ws()
        while self.i < len(self.s):
            out.append(self.value())
            self.ws()
        return out


def scalar(v):
    if v is None or isinstance(v, (list, dict)):
        return v
    if v in ("true", "false"):
        return v == "true"
    if re.fullmatch(r"-?\d+", v or ""):
        return int(v)
    return v


def named(values, fields):
    out = {}
    for k, v in zip(fields, values):
        out[k] = v
    return out


def snapshot(values):
    s = named([scalar(v) if not isinstance(v, list) else v for v in values], SNAPSHOT_FIELDS)
    s["disputes"] = [named([scalar(x) for x in o], OBJECTION_FIELDS) for o in (s.get("disputes") or [])]
    for k in ("confirmed", "co_attestors"):
        if k in s:
            s[k] = [scalar(x) for x in (s[k] or [])]
    for k in ("team", "wallets_root", "top_funcs", "method", "data_hash"):
        if s.get(k) == "":
            s[k] = ""
    return s


def gstr(s):
    return json.dumps(s)


def realm_keys(src):
    """Realms listed on the registry's home page, plus the ones the collector tracks."""
    keys = []
    home = abci(src["rpc"], "vm/qrender", src["registry"] + ":")
    for m in re.finditer(re.escape(src["registry"].removeprefix("gno.land")) + r":([a-z0-9-]+):([^)\s]+)\)", home):
        keys.append((m.group(1), m.group(2)))
    seen, out = set(), []
    for k in keys:
        if k not in seen:
            seen.add(k)
            out.append(k)
    # realms the collector tracks: docs/data file names lose the slashes, so
    # read the realm path from inside each file
    for f in sorted(glob.glob(os.path.join(HERE, "..", "docs", "data", "*.json"))):
        try:
            d = json.load(open(f))
            args = d["snapshots"][-1]["args"]
            k = (args[0], args[1])
        except Exception:
            continue
        if k not in seen:
            seen.add(k)
            out.append(k)
    return out


def read_realm(src, net, path):
    reg = src["registry"]
    hist = Reader(abci(src["rpc"], "vm/qeval", f"{reg}.History({gstr(net)}, {gstr(path)}, 52)")).all()
    snaps = [snapshot(v) for v in (hist[0] or [])] if hist else []
    if not snaps:
        return None
    team = Reader(abci(src["rpc"], "vm/qeval", f"{reg}.Team({gstr(net)}, {gstr(path)})")).all()
    r = {"network": net, "path": path, "team": team[0] if team else "", "snapshots": snaps}
    try:
        # Builder Retention Prize floor: 20 organic monthly active wallets.
        ok, why = Reader(abci(src["rpc"], "vm/qeval",
                              f"{reg}.IsEligible({gstr(net)}, {gstr(path)}, 20, 0)")).all()[:2]
        r["eligible"] = {"ok": scalar(ok), "reason": why, "checked_by": "IsEligible"}
    except Exception:
        pass  # older registries have no IsEligible
    return r


def merge(per_source):
    """Merge the realms read from each source into one entry per realm.

    per_source is a list of (source name, [realm dicts as read_realm returns])
    in order of preference. A snapshot is identified by its block range; when
    several sources hold the same range, only the most preferred source's
    snapshots of that range are kept (a revoked one and its replacement from
    the same source both stay).
    Snapshots end up ordered by end height and carry the source they came
    from. The realm's source, team and eligibility come from the most
    preferred source that has the realm (the team falls back to a later
    source if that one has none)."""
    order, merged = [], {}
    for name, realms in per_source:
        for r in realms:
            key = (r["network"], r["path"])
            if key not in merged:
                order.append(key)
                merged[key] = {"network": r["network"], "path": r["path"], "team": r.get("team") or "",
                               "source": name, "sources": [], "snapshots": [], "_ranges": {}}
                if "eligible" in r:
                    merged[key]["eligible"] = r["eligible"]
            m = merged[key]
            if name not in m["sources"]:
                m["sources"].append(name)
            if not m["team"] and r.get("team"):
                m["team"] = r["team"]
            for snap in r["snapshots"]:
                # a revoked snapshot and its replacement can share a range in
                # one registry: both stay; across registries the first wins
                rng = (snap.get("from"), snap.get("to"))
                if m["_ranges"].setdefault(rng, name) != name:
                    continue
                m["snapshots"].append(dict(snap, source=name))
    out = []
    for key in order:
        m = merged[key]
        del m["_ranges"]
        m["snapshots"].sort(key=lambda x: (x.get("to") or 0, x.get("from") or 0))
        out.append(m)
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--source", action="append", help="name=rpc,registry,gnoweb[,chain id]")
    ap.add_argument("--out", default=OUT)
    a = ap.parse_args()
    specs = a.source or [s for s in os.environ.get("FOOTFALL_SOURCES", "").split(";") if s] or DEFAULT_SOURCES
    sources = [parse_source(s) for s in specs]

    per_source, report = [], []
    for src in sources:
        entry = {k: src[k] for k in ("name", "registry", "gnoweb", "chain_id", "rpc")}
        try:
            keys = realm_keys(src)
        except Exception as e:
            entry.update(ok=False, error=str(e)[:200])
            report.append(entry)
            print(f"{src['name']}: skipped ({str(e)[:120]})", file=sys.stderr)
            continue
        n, got = 0, []
        for net, path in keys:
            try:
                r = read_realm(src, net, path)
            except Exception as e:
                print(f"{src['name']} {net}:{path}: {str(e)[:120]}", file=sys.stderr)
                continue
            if not r:
                continue
            got.append(r)
            n += 1
        per_source.append((src["name"], got))
        entry.update(ok=n > 0, realms=n)
        report.append(entry)
        print(f"{src['name']}: {n} realms", file=sys.stderr)

    realms = merge(per_source)
    if not realms:
        print("no source answered; keeping the previous data", file=sys.stderr)
        return 1
    out = {"generated_at": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%MZ"),
           "na": -1, "sources": report, "realms": realms}
    os.makedirs(os.path.dirname(a.out), exist_ok=True)
    tmp = a.out + ".tmp"
    with open(tmp, "w") as f:
        json.dump(out, f, indent=1, sort_keys=True)
    os.replace(tmp, a.out)
    print(f"wrote {len(realms)} realms to {a.out}", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
