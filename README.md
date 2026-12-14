# Footfall

**Product analytics for Gno.land realms, published on-chain and verifiable.**

An explorer tells you how busy a realm is. Footfall tells you whether its users are real.

| | GnoScan (explorer) | Footfall |
|---|---|---|
| Calls per realm | yes | yes |
| Unique callers, weekly and monthly active | | yes |
| Do users come back? (weekly cohort retention) | | yes |
| Which functions, in which order? (functions, funnels) | | yes |
| How much is the team's own wallets, or wallets it funded? | | yes, team declared on-chain by the owner |
| Is one wallet or a bot carrying the numbers? | | yes, flagged |
| Can another realm show it? | | yes, one import: `footfall.Badge(path)` |
| Can anyone check the numbers? | | yes: input hash on-chain, `verify` recomputes it, `Dispute` if not |

Works on **any realm, on testnet or mainnet, with no change to its code and with its full history**, including realms that launched months ago.

**Live on Onyx:** [Footfall registry](https://onyx.testnets.gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/v2) · [Showcase realm that embeds it](https://onyx.testnets.gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/showcase)

## What it found

REAL_NUMBERS

## How it works

```
 public tx-indexer (GraphQL)        collector (Python, stdlib)              Footfall realm (Onyx)
 every MsgCall to the realm   -->   calls, users, DAU/WAU/MAU,         -->  Register(network, path)
 bank sends from team wallets       cohorts, functions, funnel,             SetTeam(network, path, wallets)   <- the realm owner
 team declared on-chain  <------    organic share, warnings,                Attest(..., method, dataHash)     <- the attestor
                                    SHA-256 of the exact input              Dispute(..., toHeight, reason)    <- anyone
                                                                            Latest / History / MAUs / Badge   <- other realms
                                                                            Render: leaderboard + one page per realm
```

| Part | What it is | Where |
|---|---|---|
| Realm | Registry, snapshots, disputes, read API for other realms, gnoweb pages | [`realm/`](realm/) |
| Showcase | A second realm that imports Footfall and renders live badges and trend lines | [`showcase/`](showcase/) |
| Collector | `report`, `attest` and `verify`, standard library only | [`collector/footfall.py`](collector/footfall.py) |

### Trust model, stated plainly

A realm cannot read the transaction history of other realms, so the counting happens off-chain and the result is attested on-chain. Footfall makes that attestation checkable instead of asking you to trust it:

1. **Every snapshot commits to its input.** `dataHash` is the SHA-256 of the exact list of calls (height, tx, message, caller, function), the team and the funded wallets. Same chain data, same hash.
2. **Anyone can recompute.** `footfall.py verify <realm> --to-height N` reads the snapshot from the realm, rebuilds it from the public indexer, and compares every number and the hash. It prints `MATCH` or the fields that differ.
3. **Anyone can object, on-chain.** `Dispute(network, path, toHeight, reason)` puts the objection on the realm's page, next to the snapshot. The admin can `Revoke` a bad snapshot; it stays visible, struck out.
4. **The team list is not the attestor's opinion.** The realm owner declares it with `SetTeam`, signed from the namespace address, and the collector reads it from the chain. For `gno.land/r/<address>/...` realms the namespace owner is always counted as team. When no team is known, organic numbers show **n/a** instead of a misleading 100%.
5. **Registering is not spam-able.** Only attestors and namespace owners can register, and the registry is capped.

## Try it

### Collector

```bash
python3 collector/footfall.py report gno.land/r/gnoswap/router --network mainnet
python3 collector/footfall.py verify gno.land/r/gnoland/wugnot --network onyx --to-height <block>
python3 collector/footfall.py attest gno.land/r/you/app --key yourkey   # prints the gnokey call
```

| Flag | What it does |
|---|---|
| `--network onyx\|mainnet` | which chain to read |
| `--days N` or `--from-height / --to-height` | the block range (found by binary search on block time) |
| `--team g1a,g1b` | extra team wallets, on top of the ones declared on-chain |
| `--steps Register,Deposit,Swap` | ordered funnel: how many users reach each step |
| `--json file` / `--md file` | save the snapshot and the report |

### Realm

```bash
# register your realm (from the address that owns the namespace)
gnokey maketx call -pkgpath gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/v2 -func Register \
  -args onyx -args "gno.land/r/<your address>/app" -gas-fee 100000ugnot -gas-wanted 10000000 \
  -broadcast -chainid onyx-1 -remote https://rpc.onyx.testnets.gno.land:443 yourkey

# declare your team wallets
gnokey maketx call -pkgpath gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/v2 -func SetTeam \
  -args onyx -args "gno.land/r/<your address>/app" -args "g1team1...,g1team2..." \
  -gas-fee 100000ugnot -gas-wanted 10000000 -broadcast -chainid onyx-1 \
  -remote https://rpc.onyx.testnets.gno.land:443 yourkey
```

### Show your traction in your own realm

```go
import "gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/v2"

func Render(_ string) string {
    return "# My app\n\n" + footfall.Badge("gno.land/r/you/app")
}
```

| Read API | Returns |
|---|---|
| `Badge(path)`, `BadgeOn(network, path)` | one Markdown line with the latest numbers |
| `Latest(network, path) (Snapshot, bool)` | newest snapshot that is not revoked |
| `History(network, path, n)`, `MAUs(network, path, n)` | up to n newest snapshots, or just their monthly active users |
| `Team(network, path)`, `IsRegistered(network, path)`, `Count()` | registry info |
| `SnapshotLine(network, path, toHeight)` | a snapshot as one line, for `verify` |

## Metric definitions

| Metric | Definition |
|---|---|
| Calls | successful `MsgCall` messages whose `pkg_path` is the realm (one transaction can hold several) |
| Unique callers | distinct `caller` addresses in the range (35 days by default) |
| DAU / WAU / MAU | distinct callers in the last 1 / 7 / 30 days of the range |
| Organic | callers that are not team wallets and did not receive coins from one (bank sends, one hop). **n/a** when no team is known |
| Week-1 retention | of users first seen in a week, the share that called again the next week, weighted by cohort size. The oldest cohort is left out because it also holds users active before the range. **n/a** until there are two full cohorts |
| Busiest wallet | share of calls made by the single busiest wallet |

**Known limits.**
1. Direct calls only: `MsgRun` scripts and realm-to-realm calls do not show up as `MsgCall` to the realm, so realms used mostly through other realms are undercounted.
2. Funding detection is one hop of bank sends; coins moved through a realm or a second wallet are not traced.
3. Footfall counts addresses, as the chain does: session keys can make one person look like several callers.
4. Block times are interpolated from headers sampled every 20,000 blocks.
5. `verify` uses the team declared today. If the owner changes it with `SetTeam`, older snapshots can show a different organic count; the team size and a hash of the list are kept in each snapshot's method string, so the change is visible.

## Develop

```bash
scripts/test.sh   # realm (11 tests), showcase (3), collector (11), plus gno lint
```

The realms import each other and `gno.land/p` packages, so the script tests them inside a temporary copy of gno's `examples` tree, where those imports resolve offline.

Built and tested with gno `v1.8.1` (the `v1.8.1-rc.1` tag that Onyx runs).

## License

MIT
