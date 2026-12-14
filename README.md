# Footfall

**Product analytics for Gno.land realms, published on-chain.**

Explorers like GnoScan show the whole chain: blocks, transactions, the most called realms. Footfall answers the questions a realm owner asks about *their own* product:

1. How many people use my realm, and how many are active this week and this month?
2. Do they come back? (weekly cohort retention)
3. Which functions do they use, and where do they drop off? (function usage and funnels)
4. How much of my usage is real? (organic share: calls that do not come from my team or from wallets my team funded, plus a warning when one wallet or a bot dominates)

The numbers are computed off-chain from the public tx-indexer and published on-chain, together with the exact block range they cover. Anyone can rerun the open-source collector on that range and check them. Other realms can read the numbers and show them on their own pages.

## How it works

```
 tx-indexer (GraphQL)            Footfall collector              Footfall realm (on-chain)
 every MsgCall to a realm  -->   calls, users, DAU/WAU/MAU, -->  Register(path)
 + bank sends from the team      cohorts, functions, funnel,     Attest(path, block range, numbers)
                                 organic share, warnings         Latest / History / Badge (read API)
                                                                 Render: leaderboard + one page per realm
```

| Part | What it is | Where |
|---|---|---|
| Realm | Registry of realms and their usage snapshots, gnoweb pages, read API for other realms | [`realm/`](realm/) |
| Collector | Python script, standard library only, reads the indexer and computes the metrics | [`collector/footfall.py`](collector/footfall.py) |

### Why the math is done off-chain

A realm cannot read the transaction history of other realms. So the collector does the counting, and the realm stores the result with what it takes to recompute it: `from_height`, `to_height`, a `method` string (collector version, network, team wallets excluded) and the attestor's address. The realm validates every snapshot (consistent counts, ratios in range, block ranges that only move forward) and keeps the last 52 per realm.

This also means Footfall works on **any realm, with no code change and with its full history**, including realms that launched months ago and never planned for analytics.

## Try it

### Collector

Works on any realm, on Onyx testnet or mainnet. No dependencies.

```bash
python3 collector/footfall.py gno.land/r/gnoswap/router --network mainnet --days 35
```

Real output (mainnet, 8 Nov to 14 Dec 2026):

| Metric | Value |
|---|---|
| Calls | 1,163 |
| Unique callers | 194 |
| Monthly active | 139 |
| Weekly active | 61 |
| Daily active | 18 |
| Week-1 retention | 35.8% |
| Busiest wallet | 10.8% of calls |

And on a testnet realm driven by bots (`lastcall/v10` on Onyx, 3 days): 2,108 calls from 4 wallets, two of them funded by the deployer, so the **organic share is 33.3%** and the busiest wallet makes a third of all calls.

Useful flags:

| Flag | What it does |
|---|---|
| `--network onyx\|mainnet` | which chain to read |
| `--days N` or `--from-height / --to-height` | the block range |
| `--team g1a,g1b` | extra team wallets to exclude (the namespace owner is excluded automatically) |
| `--steps Register,Deposit,Swap` | ordered funnel: how many users reach each step |
| `--json file` / `--md file` | save the snapshot and the report |
| `--attest <footfall realm path>` | print the `gnokey maketx call` that publishes the snapshot |

### Realm

Deployed on Onyx testnet: [`gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall`](https://onyx.testnets.gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall).

```bash
# register a realm
gnokey maketx call -pkgpath gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall -func Register \
  -args "gno.land/r/you/app" -gas-fee 100000ugnot -gas-wanted 5000000 \
  -broadcast -chainid onyx-1 -remote https://rpc.onyx.testnets.gno.land:443 yourkey
```

Then open the realm in gnoweb: the home page lists every registered realm by monthly active users, and each realm has its own page with the latest numbers, warnings and history.

### Show your traction in your own realm

```go
import "gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall"

func Render(_ string) string {
    return "# My app\n\n" + footfall.Badge("gno.land/r/you/app")
}
// Footfall: **194** users, **139** monthly active, **1,163** calls (2026-12-14, blocks 1,410,600 to 2,270,648)
```

| Read API | Returns |
|---|---|
| `Latest(path) (Snapshot, bool)` | newest snapshot |
| `History(path, n) []Snapshot` | up to n newest, oldest first |
| `Badge(path) string` | one Markdown line with the latest numbers |
| `IsRegistered(path) bool`, `Count() int` | registry info |

## Metric definitions

| Metric | Definition |
|---|---|
| Calls | successful `MsgCall` messages whose `pkg_path` is the realm (one transaction can hold several) |
| Unique callers | distinct `caller` addresses in the range |
| DAU / WAU / MAU | distinct callers in the last 1 / 7 / 30 days of the range |
| Organic | callers that are not team wallets (the namespace owner plus `--team`) and did not receive coins from a team wallet |
| Week-1 retention | of the users first seen in a week, the share that called again the next week, weighted by cohort size |
| Top-1 share | share of calls made by the single busiest wallet |

Block times are interpolated from block headers sampled every 20,000 blocks, which is accurate to well under an hour.

**Known limits.** The oldest cohort in a range also contains users who were active before the range starts, so read it as "already active" rather than "new". Session keys (`create_session`) can make one person look like several callers; Footfall counts addresses, as the chain does.

## Develop

```bash
cd realm && gno test -v .
```

Built for gno `v1.8.1-rc.1`, the version Onyx runs.

## License

MIT
