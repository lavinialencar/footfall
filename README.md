<a href="https://gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/v5"><img src="docs/assets/hero.svg" alt="Footfall. Explorers count calls, Footfall counts wallets. On gnoswap/gov/staker, calls grew 58% in three weeks while monthly active wallets fell 21%." width="100%"></a>

<p>
<a href="https://gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/v5"><img src="docs/assets/btn-registry.svg" alt="Live registry" height="44"></a>&nbsp;
<a href="https://gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/example"><img src="docs/assets/btn-showcase.svg" alt="Badge in a realm" height="44"></a>&nbsp;
<a href="docs/verify.md"><img src="docs/assets/btn-verify.svg" alt="Verify a number" height="44"></a>&nbsp;
<a href="docs/method.md"><img src="docs/assets/btn-docs.svg" alt="Method" height="44"></a>
</p>

**Live site:** [lavinialencar.github.io/footfall](https://lavinialencar.github.io/footfall/) shows every tracked realm, its weekly history and its prize check, rebuilt from the registries on chain every six hours. A realm's owner can [add it in two wallet signatures](https://lavinialencar.github.io/footfall/#/add) (`Register`, then `SetTeam`) from Adena, with prefilled gnoweb links and `gnokey` commands as fallbacks. Every realm page also gives a README badge (`badge/<network>/<path>.svg`) with its organic monthly actives, refreshed with the site, and warns when one wallet makes half the calls or more.

**For judges:** [JUDGE.md](JUDGE.md) maps each judging criterion to code, tests and live links.

**[Watch the 2:37 demo video](https://youtu.be/0aFmv5Hbl_0)**: the problem, the leaderboard, a snapshot recomputed to `MATCH`, a badge in another realm, and `IsEligible` answering live on mainnet.

**Try it in 10 seconds, no wallet.** Ask the mainnet registry whether `wbubble` would pass a prize bar of 1 organic monthly active:

```bash
curl -s "https://rpc.gno.land/abci_query?path=%22vm/qeval%22&data=%22$(printf '%s' 'gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/v5.IsEligible("mainnet","gno.land/r/g1leu8d2vsplhehcfkjg50mwgdpxdkt8tztu95wr/wbubble",1,0)' | base64 | tr -d '\n')%22" | grep -o '"Data": *"[^"]*"' | cut -d'"' -f4 | base64 -d
```

It prints `(true bool)` and `("organic monthly active 36, snapshot ending at block 2286092" string)`. Change `1` to `50` and it prints `(false bool)` and `("organic monthly active 36 is below 50" string)`.

**Footfall is product analytics for Gno.land realms.** It reads the calls a realm received from the public indexer, counts the wallets behind them, checks whether they come back, and separates outside users from the team's own wallets. The result is published on-chain, where any realm can display it and anyone can recompute it.

It works on **any realm, on testnet or mainnet, with no change to its code**, over any block range back to the realm's first call. Published snapshots use a 35-day window.

**Limits, up front:** the counting runs off chain, in an open collector anyone can rerun; snapshots cover 35 days of direct `MsgCall` messages; funding is traced one hop by default (`--funded-hops 2` follows a second); one attestor publishes on mainnet today; and a realm whose owner has not declared a team with `SetTeam` leaves out only the owner and the wallets it funded, so its organic count is an upper bound. The site labels those realms **Team: owner only**. [All limits](#known-limits).

| Live now | |
|---|---|
| Realms tracked | **28** (12 on Gno.land mainnet, 16 on the Onyx testnet) |
| Weekly snapshots | **77**, each one with a SHA-256 of its input |
| Tests | **171** distinct tests (realm 53 plus 26 golden filetests, walletset 13, grants realm 16 plus 11 filetests, example realm 5, collector 39, site data builder 8). The 13 walletset tests also run inside the realm, which embeds the tree, so CI runs 184. CI runs them on every push against Gno v1.7.0 (mainnet) and v1.9.0-rc.2 (Onyx), including a contract test that signs the collector's own output against the realm [![test](https://github.com/lavinialencar/footfall/actions/workflows/test.yml/badge.svg)](https://github.com/lavinialencar/footfall/actions/workflows/test.yml) |
| Daily public check | a scheduled GitHub Action recomputes the latest snapshot of every realm from the public indexer and compares numbers and hash. Its runs and logs are public, and anyone can rerun or fork it [![verify](https://github.com/lavinialencar/footfall/actions/workflows/verify.yml/badge.svg)](https://github.com/lavinialencar/footfall/actions/workflows/verify.yml) |
| Dependencies | no third-party packages: the realms use only `gno.land/p/nt` and `gno.land/p/moul/txlink`, the collector only the Python standard library |

### Mainnet proof

Every transaction below is on `gnoland-1`. Each hash links to the public RPC, which returns the block and the result.

| What | Block | Transaction |
|---|---|---|
| `walletset` package published | 2,327,436 | [`X1vb1qCF…`](https://rpc.gno.land/tx?hash=0x5f5bdbd6a085094b7f2f51e7c1d410df50ac1c2fbfe08847fe5209bd98be5f98) |
| Registry realm `footfall/v5` published | 2,327,762 | [`CyzZr4My…`](https://rpc.gno.land/tx?hash=0x0b2cd9af8332a847efa3966408ee98e560c741f90deb25869e2ec5c88fce4026) |
| Example realm `footfall/example` published | 2,328,724 | [`johbI6nc…`](https://rpc.gno.land/tx?hash=0x8e885b23a9dcfbfbfdb8d79f28fa0763dabe10493b1a3e1589ec78987502a159) |
| Grants realm `footfall/grants` published | 2,328,781 | [`otRjAydB…`](https://rpc.gno.land/tx?hash=0xa2d46303274122a5e09b7340b6a55acce606b5096ce6f608ecaae53a46d44816) |
| First `Register` (28 in all) | 2,328,832 | [`FpBQCt9r…`](https://rpc.gno.land/tx?hash=0x1690500adf6b64921e125e1efc432e34036b63862cec1df97c6e03b0c7edf9ff) |
| First `Attest` (77 in all) | 2,328,833 | [`Tv3OSB84…`](https://rpc.gno.land/tx?hash=0x4efdce481f386e284dde1e8533c8009016e7e2d6c8ba7d39e4c359fd75bbac41) |
| First `AttachRoot`, the counted-wallets Merkle root (3 in all) | 2,331,341 | [`NSkEP4zA…`](https://rpc.gno.land/tx?hash=0x3529043f8cc0838faffd527baca7eaca20bc9bb1edcb8154351c365fd95712fe) |

All 108 calls to `v5` so far come from the attestor wallet. No outside wallet has called `SetTeam`, `Confirm` or `Dispute` on mainnet yet, and the grants realm has not paid a round there: its payments are covered by filetests.

## The problem

Grant committees, hackathon judges, investors and builders mostly look at **transactions**, because an explorer shows them. A bot or a team wallet calling a function in a loop raises that number as much as a thousand users would.

<img src="docs/assets/compare.svg" alt="Calls versus wallets: bubblerumble6 has 6,099 calls from 28 wallets; gnoswap/order/dca has 2,932 calls from 4 wallets; an Onyx prediction market has 21 wallets and 0 organic, all of them the owner or wallets it funded; an Onyx party game has 20 wallets and 4 organic." width="100%">

**How to read it.** Footfall counts direct calls (`MsgCall`) only, the same rule the Builder Retention Prize uses; realms reached mostly through other realms or `MsgRun` scripts show fewer calls than they serve. `gnoswap/order/dca` looks like one of the busiest realms on mainnet: 2,932 calls. Four wallets made them. On Onyx, every one of the 21 wallets that used a prediction-market realm is either its owner or a wallet the owner had sent coins to, so its organic count is zero. Owners funding their testers is normal on a testnet. An explorer shows none of this, although it all comes from public chain data.

## What it shows over time

<img src="docs/assets/pulse.svg" alt="Seven busy mainnet realms over three weeks: monthly active wallets fell on all of them, from 21% to 51%, while calls rose on some and fell on others." width="100%">

Weekly snapshots show the trend a single number hides: **the GnoSwap launchpad lost half of its monthly active wallets in three weeks**, and `gov/staker` gained 58% more calls while losing 21% of the wallets making them.

## How it works

<img src="docs/assets/pipeline.svg" alt="Four steps: read every call from the public indexer, count in the collector, publish the snapshot and its hash to the Footfall realm, use it from any realm or re-check it with verify." width="100%">

| Part | What it is | Where |
|---|---|---|
| **Realm** | Registry, weekly snapshots, team declarations, disputes, read API for other realms, gnoweb pages | [`realm/`](realm/) |
| **Walletset package** | The Merkle tree of counted wallets as a stateless Gno package in the repo: build a root, build a proof, check one. The realm embeds the same code (`realm/walletset.gno`), because pure packages under an address namespace are not served on mainnet yet; other realms can call it through the realm | [`walletset/`](walletset/) |
| **Example realm** | A second realm that imports Footfall and renders live badges and trend lines, to show that the API composes | [`showcase/`](showcase/) |
| **Collector** | `report`, `attest` and `verify` in one Python file, standard library only | [`collector/footfall.py`](collector/footfall.py) |
| **Website** | A static page over the registries' data, published with GitHub Pages | [`web/`](web/) |

## Why you can trust a number you did not compute

<img src="docs/assets/trust.svg" alt="Four steps: commit a hash of the input, recompute it with verify, dispute on-chain if it does not match, revoke and strike out a bad snapshot." width="100%">

A realm cannot read the transaction history of other realms, so the counting has to happen off-chain. You do not have to take the attestor's word for it. Each snapshot can carry a Merkle root of the wallets it counted as organic: anyone can prove in Gno that a wallet was counted (`ProveCounted`), and if that wallet belongs to the declared team, `ChallengeTeamWallet` marks the snapshot disputed on-chain with no admin involved. Beyond that:

1. **Every snapshot commits to its input.** `dataHash` is the SHA-256 of the exact list of calls (height, tx, message, caller, function), the team and the funded wallets. Same chain data, same hash.
2. **Anyone can recompute it.** `footfall.py verify` reads the snapshot from the realm, rebuilds it from the public indexer and compares every field and the hash. [See it step by step.](docs/verify.md)
3. **Checks live on-chain, both ways.** Anyone who recomputes a snapshot and gets the same hash can say so with `Confirm`; the leaderboard shows ✓ and the count. A confirmation is a public claim by that wallet, not a proof. Objections live on-chain too: `Dispute` puts the objection on the realm's page, next to the snapshot. The leaderboard flags a disputed snapshot with ⚑ and the number of objections, one per address. A revoked snapshot stays visible, struck out, and no longer counts. When the history is full, the oldest snapshot without an open objection goes first, so new snapshots cannot push a disputed one off the page, and the newest snapshot is always kept, so objections cannot freeze the history either.
4. **The team list is declared, in public.** A realm declares its own team with `SetTeam`, either signed by the address in `gno.land/r/<address>/...` or called from the realm's own code, which works for named namespaces such as `gno.land/r/gnoswap/...` too. Once a realm has declared it, an attestor cannot overwrite it. For realms that never declare, an attestor can record the team its builders publish, visible on the realm's page. When no team is known, organic numbers say **n/a** instead of a flattering 100%, and the realm is listed apart: not declaring a team never ranks a realm above one that did.

## Show your traction in your own realm

A builder needs no attestor. From the address that owns `gno.land/r/<you>/...` on the network the registry runs on:

1. `Register("mainnet", "gno.land/r/<you>/app")` puts the realm in the registry.
2. `SetTeam("mainnet", "gno.land/r/<you>/app", "g1...,g1...")` names the team, so its wallets stop counting as users.
3. `python3 collector/footfall.py attest gno.land/r/<you>/app --network mainnet --registry mainnet` computes the snapshot and prints the `Attest` call to sign. The registry shows it with a `self` flag, and anyone can `verify` it and `Confirm` or `Dispute` it on-chain. A realm with no calls yet gets a valid zero snapshot.

A realm under a named namespace has no owner address, so it speaks for itself from its own code (v5):

```go
// anyone can call it; Footfall sees the call coming from this realm
func JoinFootfall(cur realm) {
    const me = "gno.land/r/gnoswap/app"
    if !footfall.IsRegistered(footfall.HomeNetwork, me) { // an attestor may have added it already
        footfall.Register(cross(cur), footfall.HomeNetwork, me)
    }
    footfall.SetTeam(cross(cur), footfall.HomeNetwork, me, "g1...,g1...")
}
```

Then show it:

```go
import "gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/v5" // footfall/v4 on Onyx

func Render(_ string) string {
    return "# My app\n\n" + footfall.Badge("gno.land/r/you/app")
}
```

renders a live line such as:

> Footfall: **53** monthly active, **297** calls, **16.1%** come back, as of 2026-12-14, blocks 1,017,567 to 1,861,186

The [example realm](showcase/showcase.gno), live at `footfall/example`, does exactly this for four realms (wugnot, two GnoSwap realms and itself), plus a trend line from `MAUs()`. Every read function is listed in [the API reference](docs/api.md).

## Pay only what Footfall backs

`IsEligible` tells another realm, before it pays, whether a realm's latest attested numbers pass a bar. It returns true or false and a plain-text reason:

```go
ok, why := footfall.IsEligible("mainnet", "gno.land/r/you/app", 20, 200)
// false "the snapshot ending at block 1861186 has 1 open dispute(s) from an attestor or proven on-chain"
```

It reads the latest snapshot an attestor published and says no, with the reason, when nobody has measured the realm, when only the owner's own numbers exist, when organic numbers were not measured (a realm in a named namespace with no declared team; in an address namespace the owner counts as the team), when organic monthly actives or week-1 retention are under the bar, when no wallets root is attached, or when the snapshot has a dispute that counts. Two kinds count: one filed by an attestor, which holds until the admin dismisses it with a public reason, and one proven on-chain with `ChallengeTeamWallet`, which the admin cannot dismiss and which holds until the snapshot is revoked. A proven dispute also suspends the attestor that signed the snapshot, and any co-signer, on that realm: it cannot publish a newer snapshot to replace the one that was caught, and `IsEligible` refuses a snapshot it published, until the admin revokes the caught snapshot and calls `Reinstate` with a public reason. The suspension stays on the realm's page. A free-text dispute from any other address stays on the page for an attestor to check, but cannot veto a payout by itself, so ten throwaway wallets cannot block a prize.

The [grants realm](grants/grants.gno), at `footfall/grants`, is the reference consumer: a builder-prize round with a bar and a prize in GNOT. Its `Claim` calls `IsEligible` and either pays the realm's payout wallet or aborts with Footfall's reason. Only the payout wallet, or the realm itself from its own code, can claim. The admin reserves each round's prize money with `Fund`; a round pays only from its own reserve, `Withdraw` cannot take reserved money, and a claim needs a snapshot of blocks after the round opened, so an old measurement cannot collect a new prize. Its [filetests](grants/filetests) show a payment, a refusal for a dispute, one for a low bar, one for a foreign realm, one for a snapshot older than the round, a dispute dismissed with a public reason that then pays, a reserve that runs out, a realm paid only once, and a `Withdraw` refused because the GNOT is promised to a round. `grants/accounting_test.gno` checks after every operation of a whole season that the reserves add up and never exceed the balance.

## Try it in one minute

No clone and no install: the collector is one file that uses only the Python standard library.

```bash
curl -sO https://raw.githubusercontent.com/lavinialencar/footfall/main/collector/footfall.py
python3 footfall.py verify gno.land/r/g1leu8d2vsplhehcfkjg50mwgdpxdkt8tztu95wr/wbubble --network mainnet --registry mainnet --to-height 2286092
```

Or with the repository:

```bash
git clone https://github.com/lavinialencar/footfall && cd footfall

# any realm, any network: a full report in the terminal
python3 collector/footfall.py report gno.land/r/gnoswap/router --network mainnet

# re-check a number that is already on-chain
python3 collector/footfall.py verify gno.land/r/g1leu8d2vsplhehcfkjg50mwgdpxdkt8tztu95wr/wbubble --network mainnet --registry mainnet --to-height 2286092
```

`report` on `gno.land/r/gnoland/wugnot` (Onyx, 35 days to block 1,861,186) prints, among other tables:

```
| Metric               | All callers | Organic |
|----------------------|-------------|---------|
| Calls                | 297         | n/a     |
| Unique callers       | 53          | n/a     |
| Monthly active (30d) | 53          | n/a     |
| Weekly active (7d)   | 25          |         |

Top wallet: 8.1% of calls, top 10: 47.5%. Week-1 retention: 16.1%.
Input hash: ce083e21bbfcdd64f09f26176e321a401c09b0a3075088d47b064ee5f708612c
```

and `verify` on the same snapshot ends with `MATCH`; the full output is in [docs/verify.md](docs/verify.md).

| Flag | What it does |
|---|---|
| `--network onyx` or `mainnet` | which chain to read |
| `--days 35`, or `--from-height` and `--to-height` | the range; heights are found by binary search on block time |
| `--team g1a,g1b` | extra team wallets, on top of the ones declared on-chain |
| `--steps Register,Deposit,Swap` | an ordered funnel: how many users reach each step |
| `--json file`, `--md file` | save the snapshot and the report |

## What each number means

| Metric | Definition |
|---|---|
| Calls | successful `MsgCall` messages to the realm in the range (one transaction can hold several) |
| Wallets | distinct callers in the range (35 days by default) |
| Daily, weekly, monthly active | distinct callers in the last 1, 7 and 30 days of the range |
| Organic | callers that are not team wallets and did not receive coins from one. **n/a** when no team is known |
| Week-1 retention | of the wallets first seen in a week, the share that called again the next week, weighted by cohort size. **n/a** until a cohort of new wallets has a complete following week |
| Busiest wallet | share of all calls made by the single busiest wallet; flagged at 50% or more |

The full method, with a worked example from real data, is in [docs/method.md](docs/method.md).

## FAQ

<details>
<summary><b>Why not count on-chain, inside the realm?</b></summary>

A Gno realm can only see calls made to itself, from the moment it starts counting. It cannot read the history of another realm, and a realm that counted its own users would have to change its code and would start from zero. Footfall reads the public indexer instead, so it covers any realm, including ones deployed months ago, without touching them. What goes on-chain is the result, the block range and a hash of the input, which is what makes the off-chain part checkable.
</details>

<details>
<summary><b>What stops the attestor from publishing made-up numbers?</b></summary>

The hash ties each snapshot to one exact input, so a made-up number cannot match a recomputation. `verify` recomputes it with one command and no account. A scheduled GitHub Action reruns `verify` on every tracked realm and publishes the table in its public run log; anyone can rerun it or run `verify-all` themselves. In `v5` (mainnet) a second attestor that recomputes the same range publishes through the same `Attest` call: identical numbers co-sign the snapshot (`+1` on the leaderboard), any difference is refused and pointed to `Dispute`. Anyone else can `Confirm` or `Dispute` on the realm's page. The realm still cannot check the numbers itself; it records who stands behind them.
</details>

<details>
<summary><b>Can bots or a team with many wallets still game it?</b></summary>

Partly. Team wallets and wallets they funded are excluded from organic numbers. The busiest wallet's share of calls is shown and flagged when it reaches half. Calls per wallet are visible, which is how `gnoswap/order/dca` (733 calls per wallet) stands out. What it cannot see: wallets funded through a realm or a second hop, and one person with several unrelated wallets. Those limits are listed below.
</details>

<details>
<summary><b>Why do some realms show n/a for organic users?</b></summary>

Organic means "not the team". For a realm under an address namespace (`gno.land/r/g1.../app`), that address is known to be the team. For a named namespace (`gno.land/r/gnoswap/...`) nobody has declared a team yet, so every caller would count as organic by construction, and the result would be a meaningless 100%. Footfall prints n/a until the team is declared with `SetTeam`: by the realm itself (its address owner, or its own code, which covers named namespaces), or by an attestor recording the team its builders publish.
</details>

<details>
<summary><b>How is this different from GnoScan or other explorers?</b></summary>

An explorer lists blocks and transactions. Footfall reports distinct wallets, retention cohorts, funnels, organic share and concentration, as a weekly series that other realms can read. You would use both, the way a web app has server logs and product analytics.
</details>

<details>
<summary><b>What does it cost to use?</b></summary>

Reading is free: badges, pages and `verify` need no account. Registering a realm and declaring a team are two ordinary transactions. Running the collector is free. A 35-day report on a busy mainnet realm takes a few minutes against the public indexer.
</details>

<details>
<summary><b>What happens after the hackathon?</b></summary>

`v5` is live on mainnet, the Onyx deployment stays up with its history, and the collector keeps working against any network with an indexer. The next steps are a weekly scheduled `attest` so the series extends on its own, counting `MsgRun` scripts and realm-to-realm calls, and inviting a second attestor outside the team.
</details>

## Known limits

1. **Direct calls only.** `MsgRun` scripts and realm-to-realm calls do not reach the realm as a `MsgCall`, so realms used mostly through other realms are undercounted.
2. **Funding is traced one hop by default**, through bank sends. `--funded-hops 2` (or 3) also follows the sends of the wallets the team paid; the choice is written into the snapshot's method (`funded=2hop`), and `verify` reads it back, so the deeper count stays reproducible. Coins moved through a realm are not followed. Rechecked with two hops at block 2,286,092, the two mainnet realms that pass the grants rule keep the same organic monthly actives: wbubble 36, bubblerumble6 20.
3. **Footfall counts addresses**, as the chain does. Session keys can make one person look like several wallets.
4. **Block times are interpolated** from headers sampled every 20,000 blocks, so a chain halt inside one gap (Onyx stopped for about an hour on 2026-12-14 to upgrade) is spread across it. Heights, and so the hash, are exact; only the dates of single calls can be off by that much.
5. **Self-reported snapshots are only as good as their checks.** The owner chooses the team it declares. The hash makes the numbers checkable, the team each snapshot used is stored with it, and the page keeps the `self` flag next to the number of confirmations from wallets outside the team; the owner, the team, the realm itself and the attestor cannot confirm. A self-reported snapshot must end at least 10,000 blocks after the previous one, and it never blocks an attestor, whose snapshots are ordered among themselves. Once an attestor measures a realm, its owner can no longer self-report it.

## Deployments

| Network | Realm | Code |
|---|---|---|
| Gno.land mainnet | [`footfall/v5`](https://gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/v5), [`footfall/example`](https://gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/example) and [`footfall/grants`](https://gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/grants), live since 2026-12-16 with all 28 realms | this branch (`main`) |
| Onyx testnet | [`footfall/v4`](https://onyx.testnets.gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/v4) and [`footfall/example`](https://onyx.testnets.gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/example) | tag [`onyx-v4`](https://github.com/lavinialencar/footfall/tree/onyx-v4) |

Gno packages cannot be changed once published, so each fix that touches the realm gets a new path. `footfall/v2`, `footfall/v3` and `footfall/demo` on Onyx are earlier versions, kept only because the chain keeps them. What runs on Onyx (`v4`) is older than `main`. `v5` adds the Merkle root of counted wallets with on-chain proofs (the `walletset` tree, embedded in the realm), `IsEligible` and the grants realm, suspension of an attestor whose snapshot a proof caught, co-attestation by a second attestor, realms that register and declare their team from their own code, a trend line on the leaderboard, `Hide` and `DismissDispute` against spam, and says plainly that a confirmation is a claim, not a proof.

The Builder Retention Prize thresholds used in the milestone check come from the [hackathon page](https://dorahacks.io/hackathon/gnome-tavern/detail).

## Repository

```
realm/              the Footfall realm (Gno): registry, snapshots, disputes, read API, pages
realm/filetests/    26 golden filetests: events, pages, permissions, disputes, eligibility, proofs
walletset/          the wallets Merkle tree as a reusable pure Gno package; the realm embeds the same code
grants/             a prize realm that pays only realms IsEligible accepts
showcase/           a realm that imports Footfall and renders badges and trends
collector/          footfall.py (report, attest, verify) and its tests
web/                the live site: a static page, build-data.py that reads the
                    registries into data/realms.json, and its test
docs/
  method.md         how every number is computed, with a worked example
  verify.md         how to re-check a snapshot, step by step
  api.md            every function of the realm
  data/             the 77 snapshots published on-chain, as JSON
  assets/           the images in this page, generated from docs/data by build.py
scripts/test.sh     runs every test and the Gno linter
scripts/contract.py generates realm/contract_test.gno from the collector
```

## Develop

```bash
scripts/test.sh   # walletset (13), realm (66 tests, 26 filetests), example realm (5), grants (16, 11 filetests), collector (39), site data builder (8), plus gno lint
```

The collector and the realm are written in two languages, so a mismatch between them only shows up when a real transaction fails. `scripts/contract.py` closes that gap: it runs edge cases (no calls, only the team, unmeasured, a busy realm with a bot) through the collector's own code and writes the resulting `Attest` calls into `realm/contract_test.gno`, which `gno test` signs against the realm. CI also fails if that file is out of date with the collector.

The golden filetests in `realm/filetests/` and `grants/filetests/` pin what other tools and judges read: the events `Register` and `Attest` emit, the markdown of the home and realm pages, the exact error a foreign realm gets when it calls `Attest`, `SetTeam` or `Confirm`, eviction that never drops a disputed snapshot nor the newest one, and every reason `IsEligible` can give. A change to any of them shows up as a diff in review.

The wallets tree has property tests on both sides: in Gno (`walletset/walletset_test.gno`, run in both the package and the realm) and in Python (`collector/test_edges.py`), every wallet of every tree from 1 to 64 wallets is proven, and a proof with one hex digit changed, one sibling moved to the other side, its steps reordered, truncated or padded, or used for another wallet is refused. `realm/eligible_test.gno` walks `IsEligible` through every reason it gives, one realm per row.

The pages offer each call as a gnoweb action link (`gno.land/p/moul/txlink/v0`), next to the plain command for the CLI. Text that users write, such as dispute reasons, goes through the official sanitizer (`gno.land/p/nt/markdown/sanitize/v0`) before it is rendered, so it cannot turn into a link or formatting.

The realms import each other and `gno.land/p` packages, so the script tests them inside a temporary copy of gno's `examples` tree, where those imports resolve offline. CI runs the whole suite twice: on gno `v1.7.0`, the release mainnet runs, and on `v1.9.0-rc.2`, the release Onyx moved to on 2026-12-14. The images are rebuilt from the snapshot data with `python3 docs/assets/build.py`.

## License

MIT. The images embed the Rubik typeface, under the SIL Open Font License.
