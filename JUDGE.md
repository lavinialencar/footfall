# For judges

**Live site:** [lavinialencar.github.io/footfall](https://lavinialencar.github.io/footfall/), every tracked realm with its weekly history and prize check, rebuilt from the registries on chain every six hours.

Every row points to code, a test or something live you can open. Code links are pinned to commit [`d9da337`](https://github.com/lavinialencar/footfall/tree/d9da337), so line numbers stay correct.

`F` = [`realm/footfall.gno`](https://github.com/lavinialencar/footfall/blob/d9da337/realm/footfall.gno), `G` = [`grants/grants.gno`](https://github.com/lavinialencar/footfall/blob/d9da337/grants/grants.gno).

## Where to look first

| What | Link |
|---|---|
| Registry on mainnet (v5, 28 realms: 12 mainnet, 16 Onyx) | [gno.land/r/g1gd6l…/footfall/v5](https://gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/v5) |
| Grants realm on mainnet | [gno.land/r/g1gd6l…/footfall/grants](https://gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/grants) |
| Badge inside another realm, mainnet | [gno.land/r/g1gd6l…/footfall/example](https://gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/example) |
| `IsEligible` answering live on mainnet | [wbubble: true, 36 organic monthly actives, wallets root attached](https://gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/v5$help&func=IsEligible&network=mainnet&path=gno.land/r/g1leu8d2vsplhehcfkjg50mwgdpxdkt8tztu95wr/wbubble&minOrganicMAU=1&minRetentionPermille=0), same for bubblerumble6 (20) To see the answer without a wallet: `curl -s "https://rpc.gno.land/abci_query?path=%22vm/qeval%22&data=%22$(printf '%s' 'gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/v5.IsEligible("mainnet","gno.land/r/g1leu8d2vsplhehcfkjg50mwgdpxdkt8tztu95wr/wbubble",1,0)' \| base64 \| tr -d '\n')%22" \| grep -o '"Data": *"[^"]*"' \| cut -d'"' -f4 \| base64 -d` prints `(true bool)` and the reason. |
| Live site | [lavinialencar.github.io/footfall](https://lavinialencar.github.io/footfall/) |
| Registry on Onyx (v4, 28 realms, 77 snapshots) | [onyx.testnets.gno.land/r/g1gd6l…/footfall/v4](https://onyx.testnets.gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/v4) |
| Demo video, 2:37 | [youtu.be/0aFmv5Hbl_0](https://youtu.be/0aFmv5Hbl_0) |
| Mainnet transactions (deploys, first `Register`, `Attest`, `AttachRoot`) | [README, Mainnet proof](README.md#mainnet-proof) |

The hackathon page judges four criteria: technical quality, user appeal, creativity, and docs and demo. The sections below follow that order.

## Technical quality

| Claim | Evidence |
|---|---|
| Runs on mainnet's Gno, not only the testnet's | CI runs the whole suite on Gno v1.7.0 (mainnet) and v1.9.0-rc.2 (Onyx): [all runs](https://github.com/lavinialencar/footfall/actions/workflows/test.yml), matrix in [`.github/workflows/test.yml`](https://github.com/lavinialencar/footfall/blob/d9da337/.github/workflows/test.yml) |
| 171 distinct tests (184 runs) | realm 53 unit + 26 filetests, walletset 13, grants 16 + 11 filetests, example realm 5, collector 39, site data builder 8. The walletset tests also run inside the realm, which embeds the tree, so CI runs 184. Property tests on the wallets tree in Gno and Python (every leaf of trees of 1 to 64 wallets proven; forged, side-swapped, reordered and borrowed proofs refused), `IsEligible` checked against every reason, grants reserves checked after every operation of a season ([`scripts/test.sh`](https://github.com/lavinialencar/footfall/blob/d9da337/scripts/test.sh)) |
| Deeper funding trace, still reproducible | `report --funded-hops 2` also excludes wallets paid by the wallets the team paid; the hop count is written into the method string and `verify` reads it back ([`collector/footfall.py`](https://github.com/lavinialencar/footfall/blob/main/collector/footfall.py), `funded_by`). Rechecked with two hops at block 2,286,092: wbubble stays at 36 organic monthly actives and bubblerumble6 at 20 |
| Proof checked in Gno | Merkle root of counted wallets, `ProveCounted` and `ChallengeTeamWallet` in [`realm/proof.gno`](https://github.com/lavinialencar/footfall/blob/d9da337/realm/proof.gno); the tree itself is [`realm/walletset.gno`](https://github.com/lavinialencar/footfall/blob/d9da337/realm/walletset.gno) ([`Verify`, walletset.gno:86](https://github.com/lavinialencar/footfall/blob/d9da337/realm/walletset.gno#L86)), the same code as the [`walletset`](https://github.com/lavinialencar/footfall/blob/d9da337/walletset/walletset.gno) package. A proven team wallet disputes the snapshot with no admin. The admin cannot dismiss that dispute, and it blocks `IsEligible` until the snapshot is revoked (filetests z_17 to z_20). Revoked snapshots are never proven against ([`liveIndex`, proof.gno:89](https://github.com/lavinialencar/footfall/blob/d9da337/realm/proof.gno#L89), `TestRevokedSnapshotIsNotProven`) |
| A proven dispute costs the attestor | every address that signed the caught snapshot is suspended on that realm ([proof.gno:137](https://github.com/lavinialencar/footfall/blob/d9da337/realm/proof.gno#L137)): `Attest` refuses it there ([F:248](https://github.com/lavinialencar/footfall/blob/d9da337/realm/footfall.gno#L248)) and `IsEligible` refuses a snapshot it published ([F:789](https://github.com/lavinialencar/footfall/blob/d9da337/realm/footfall.gno#L789)), so it cannot clear the dispute by measuring again. Only the admin lifts it, with `Reinstate` and a public reason, after revoking the caught snapshot ([F:580](https://github.com/lavinialencar/footfall/blob/d9da337/realm/footfall.gno#L580)); the suspension stays on the realm's page. Another attestor's newer snapshot is judged on its own. `z_25_new_snapshot_after_proven_dispute`, `z_26_suspended_attestor_cannot_attest`, `TestProvenDisputeSuspendsSigners`, `TestSuspendedAttestorsLatestIsNotEligible`, `TestNewerSnapshotFromAnotherAttestor` |
| A reusable Gno package | [`walletset`](https://github.com/lavinialencar/footfall/blob/d9da337/walletset/walletset.gno), in the repo as a stateless pure package, builds a root and a proof and checks one. The realm embeds the same code, because pure packages under an address namespace are not served on mainnet yet, and `scripts/test.sh` checks the two copies match; the collector's Python follows it as the specification. 13 tests, including every leaf of trees of 1 to 64 wallets and `Root`/`Proof` checked against an independent builder |
| Another realm acts on Footfall's numbers | `Claim` in [G:211](https://github.com/lavinialencar/footfall/blob/d9da337/grants/grants.gno#L211) calls `footfall.IsEligible` ([F:768](https://github.com/lavinialencar/footfall/blob/d9da337/realm/footfall.gno#L768)) and pays in GNOT or aborts with Footfall's reason. Each round pays only from the reserve `Fund` set aside for it ([G:114](https://github.com/lavinialencar/footfall/blob/d9da337/grants/grants.gno#L114)); `Withdraw` cannot touch a reserve ([G:243](https://github.com/lavinialencar/footfall/blob/d9da337/grants/grants.gno#L243)); a claim needs a snapshot of blocks after the round opened ([G:151](https://github.com/lavinialencar/footfall/blob/d9da337/grants/grants.gno#L151)). Tests `TestEachRoundPaysFromItsOwnReserve`, `TestOldSnapshotsDoNotPay`, `TestTransferAdmin`, `TestReservesCoverPromisesAfterEveryStep`, `TestWithdrawNeverTouchesAReserve`. Filetests `grants/filetests/z_1_claim_pays`, `z_2_dispute_refuses`, `z_3_foreign_claim`, `z_5_below_bar`, `z_6_withdraw_keeps_reserve`, `z_7_dismissed_dispute_pays`, `z_8_old_snapshot_refused`, `z_9_reserve_used_up`, `z_10_paid_once` |
| A dispute has a consequence, and cannot be used to grief | a dispute from an attestor, or one proven on-chain, makes `IsEligible` false ([F:785](https://github.com/lavinialencar/footfall/blob/d9da337/realm/footfall.gno#L785)). A free-text dispute from any other address shows on the page but cannot veto a payout, and filling the cap of 10 never locks out an attestor or a proof. `z_8_dispute_blocks_eligibility`, `z_22_sybil_disputes_cannot_veto`, `TestDisputeBlocksThePayout`, `TestProvenDisputeIgnoresTheCap` |
| Callers are checked with interrealm identity | `cur.Previous()` decides who may register, declare a team, attest or confirm. A realm can declare its own team from its own code (`TestRealmDeclaresItself`). Foreign realms are refused: `z_3_foreign_realm_attest`, `z_4_foreign_realm_team`, `z_5_foreign_realm_confirm`; a realm cannot confirm its own numbers (`TestRealmCannotConfirmItself`) |
| Each number can be recomputed | every snapshot stores its block range, the team it excluded and a SHA-256 of its exact input ([`Attest`, F:229](https://github.com/lavinialencar/footfall/blob/d9da337/realm/footfall.gno#L229)). `Confirm` rejects a wrong hash (`z_6_confirm_wrong_hash`). The collector and the realm are tested against each other ([`realm/contract_test.gno`](https://github.com/lavinialencar/footfall/blob/d9da337/realm/contract_test.gno)) |
| A daily public recompute | [verify.yml](https://github.com/lavinialencar/footfall/actions/workflows/verify.yml) recomputes the latest snapshot of every realm from the public indexer. [Scheduled run of 16 Dec](https://github.com/lavinialencar/footfall/actions/runs/49700508695): every realm matches |
| History cannot be gamed | snapshots are kept ordered by end height ([`insertByHeight`, F:881](https://github.com/lavinialencar/footfall/blob/d9da337/realm/footfall.gno#L881)); past 52, the oldest undisputed one goes first, so flooding cannot erase a dispute, and the snapshot just published is never the one dropped, so disputing every stored snapshot cannot freeze a realm ([`evictOldest`, F:896](https://github.com/lavinialencar/footfall/blob/d9da337/realm/footfall.gno#L896), `z_12_eviction_keeps_disputes`, `z_21_eviction_keeps_new_snapshot`). Self-reports need a 10,000-block gap and cannot block an attestor (`z_11_self_report_flood`, `TestSelfReportCannotBlockAttestor`) |
| User text renders inert | reasons go through the official `gno.land/p/nt/markdown/sanitize/v0` ([`render.gno:20`](https://github.com/lavinialencar/footfall/blob/d9da337/realm/render.gno#L20)); disputes with links are refused (`z_13_dispute_rejects_links`, `TestUserTextRendersInert`) |
| The registry cannot be filled shut | namespace owners count toward a cap kept per owner in an avl tree, not by scanning the registry ([`ownedBy`, F:957](https://github.com/lavinialencar/footfall/blob/d9da337/realm/footfall.gno#L957)); attestors are not counted and never blocked, and the admin can raise the cap ([`SetOwnerCap`, F:483](https://github.com/lavinialencar/footfall/blob/d9da337/realm/footfall.gno#L483)). The home page walks the registry once and keeps a top 25 per table; ordering and the top-25 cut are pinned by `TestLeaderboardKeepsTopN` ([`leaderboard`, render.gno:340](https://github.com/lavinialencar/footfall/blob/d9da337/realm/render.gno#L340)). `TestOwnerSlotsCannotLockOutAttestors`, `TestPerOwnerCountFollowsUnregister` |
| Every state change emits an event | golden output in `realm/filetests/z_1_events_filetest.gno` |
| No third-party packages | the realms import only `gno.land/p/nt/*`, `gno.land/p/moul/txlink`; the collector uses only the Python standard library |

## User appeal

| Claim | Evidence |
|---|---|
| Useful without changing your realm | `Register` works on any realm path ([F:151](https://github.com/lavinialencar/footfall/blob/d9da337/realm/footfall.gno#L151)); numbers go back to the realm's first call |
| One line to show your numbers | `footfall.Badge("gno.land/r/you/app")` ([F:723](https://github.com/lavinialencar/footfall/blob/d9da337/realm/footfall.gno#L723)), live in the example realm above |
| A site for people who do not use gnoweb | [lavinialencar.github.io/footfall](https://lavinialencar.github.io/footfall/) lists every tracked realm with its history and prize check, rebuilt from the registries every six hours ([`web/`](https://github.com/lavinialencar/footfall/tree/d9da337/web)) |
| Add a realm without a terminal | [the add page](https://lavinialencar.github.io/footfall/#/add) signs `Register` and `SetTeam` in Adena, and gives a prefilled gnoweb form and a `gnokey` command for wallets without Adena ([`web/app.js`](https://github.com/lavinialencar/footfall/blob/main/web/app.js), `addRealm`) |
| Says how much to trust the organic count | realms with no declared team carry a **Team: owner only** label on their page and in the prize check, because only the owner and the wallets it funded are left out; the page links the owner straight to `SetTeam` |
| A badge for the realm's own README | each realm page gives a Markdown snippet for `lavinialencar.github.io/footfall/badge/<network>/<path>.svg`, rebuilt with the site every six hours ([`web/build-data.py`](https://github.com/lavinialencar/footfall/blob/main/web/build-data.py), `write_badges`) |
| Calls vs wallets on the prize check | when one wallet makes half the calls or more, the prize check says so next to the rules (bubblerumble6: one wallet, 95.8% of the calls), without changing the verdict the grants rule gives |
| Clickable from gnoweb | each realm page has "Confirm this snapshot" and "Dispute it" links built with `txlink`, so a wallet can act without typing a command |
| Answers a question Gno already asks | the Builder Retention Prize counts unique and monthly active addresses and excludes team-funded wallets. Footfall counts the same things the same way |

## Creativity

| Claim | Evidence |
|---|---|
| Counts wallets, not calls | on mainnet, `gnoswap/order/dca` has 2,932 calls from 4 wallets ([README](README.md#the-problem)) |
| Separates outside users from the team | "organic" excludes the declared team and every wallet the team funded ([`docs/method.md`](docs/method.md)) |
| Numbers other realms can trust and pay on | `IsEligible` plus the grants realm turn analytics into a payout rule |

## Docs and demo

| What | Where |
|---|---|
| How it counts | [`docs/method.md`](docs/method.md) |
| How to check any number yourself | [`docs/verify.md`](docs/verify.md) |
| Every function | [`docs/api.md`](docs/api.md) |
| Video | [youtu.be/0aFmv5Hbl_0](https://youtu.be/0aFmv5Hbl_0) |

## The grants rule, case by case

The grants realm and Footfall's own example realm are live on mainnet (links at the top). The live walkthrough with funded demo wallets was not run on mainnet: it needs about 2.2 GNOT more than the deploy left. Each case runs as a golden filetest on Gno v1.7.0 (mainnet's version) and v1.9.0-rc.2 in CI. No third-party realm is touched.

| Case | Filetest |
|---|---|
| Team-funded demo wallets: 3 monthly actives, 0 organic, the claim is refused and the disputed round pays only after the dispute is dismissed in public | [`z_11_team_funded_walkthrough`](https://github.com/lavinialencar/footfall/blob/d9da337/grants/filetests/z_11_team_funded_walkthrough_filetest.gno) |
| Claim refused, below the bar | [`z_5_below_bar`](https://github.com/lavinialencar/footfall/blob/d9da337/grants/filetests/z_5_below_bar_filetest.gno) |
| Claim refused, snapshot disputed by an attestor | [`z_2_dispute_refuses`](https://github.com/lavinialencar/footfall/blob/d9da337/grants/filetests/z_2_dispute_refuses_filetest.gno) |
| Claim paid after the dispute was dismissed | [`z_7_dismissed_dispute_pays`](https://github.com/lavinialencar/footfall/blob/d9da337/grants/filetests/z_7_dismissed_dispute_pays_filetest.gno) |

## How Footfall compares

| | GnoScan | Headcount | Footfall |
|---|---|---|---|
| Works on a realm without changing its code | yes | no, the realm adds a line | yes |
| History from the realm's first call | yes, calls only | no, from the day the line is added | yes |
| Unique wallets, monthly actives, week-1 retention | no | yes | yes |
| Leaves out the team and wallets it funded | no | no | yes |
| Shows how concentrated the calls are and per function | calls per function | no | yes, with a warning |
| Numbers anyone can recompute and challenge on-chain | n/a | counted on-chain | input hash, `verify`, Merkle proof, `Dispute` |
| Another realm can pay on the numbers | no | no | `IsEligible` and the grants realm |

Headcount counts inside the realm, so its numbers need no recomputation; Footfall counts off-chain and makes the count checkable instead (limit 1 below).

## Known limits

1. **Counting happens off-chain.** The collector reads the public indexer and computes the numbers; the realm cannot recount them. What the chain enforces: who may publish, the input hash, ordering, the Merkle proof that a wallet was counted, an automatic dispute when a counted wallet is a declared team wallet, and that a dispute from an attestor or a proof blocks `IsEligible` and therefore any payout through it. `IsEligible` also refuses a snapshot with no wallets root, so every payout rests on a wallet set anyone can challenge. Wallets the team funded are still found off-chain, from transfer history. Trust comes from anyone being able to recompute a snapshot and then `Confirm` or `Dispute` it.
2. **Attestors are appointed by the admin.** Self-reported numbers are shown apart and are never eligible. A free-text dispute from a wallet that is not an attestor is shown but does not stop a payout on its own; an attestor checks it and files its own dispute if it holds.
3. **The admin can reinstate itself.** On mainnet the admin is also the only attestor. If a proof catches one of its snapshots, it is suspended on that realm like any attestor, but it is also the one who can call `Reinstate`. It must revoke the caught snapshot first and give a reason, and the proven dispute, the suspension and the reason stay on the realm's page with an event, so a self-pardon is public. The admin could also appoint another address it controls as attestor with `SetAttestor` and publish a newer snapshot from it; that emits an event too, so it is public, but nothing in the code stops it. A second attestor outside the team would remove both.
4. **A confirmation is a public claim by that wallet, not a proof.**
5. **Only direct calls (`MsgCall`) count**, the same rule as the Builder Retention Prize. Realms reached through other realms or `MsgRun` look smaller than they are.
6. **Outside adoption is still small.** No outside wallet has confirmed a snapshot yet.
7. **`IsEligible` checks two numbers only:** organic monthly actives and week-1 retention. It does not look at how concentrated the calls are or which functions they hit. A realm with no declared team counts every wallet except the namespace owner as organic: wbubble is eligible at 36 of 36, and 241 of its 244 calls are `Approve`. On bubblerumble6 one wallet makes 95.8% of the calls and the organic share of calls is 4.2%: Footfall counts that traffic with the team, so 20 organic monthly actives remain, and the page prints the warning "One wallet makes 95.8% of all calls". The busiest wallet's share and the calls per function are on every realm page, so a grants round that wants a stricter rule can read them before it funds.
