# For judges

Every row points to code, a test or something live you can open. Code links are pinned to commit [`d4abbf6`](https://github.com/lavinialencar/footfall/tree/d4abbf6), so line numbers stay correct.

`F` = [`realm/footfall.gno`](https://github.com/lavinialencar/footfall/blob/d4abbf6/realm/footfall.gno), `G` = [`grants/grants.gno`](https://github.com/lavinialencar/footfall/blob/d4abbf6/grants/grants.gno).

## Where to look first

| What | Link |
|---|---|
| Registry on mainnet (v5) | MAINNET_TODO `gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/v5` |
| Grants realm on mainnet | MAINNET_TODO `gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/grants` |
| Badge inside another realm, mainnet | MAINNET_TODO `gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/example` |
| Registry on Onyx (v4, 28 realms, 77 snapshots) | [onyx.testnets.gno.land/r/g1gd6l…/footfall/v4](https://onyx.testnets.gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/v4) |
| Demo video, 2:24 | [youtu.be/fFFDkpK-MR4](https://youtu.be/fFFDkpK-MR4) |

## Technical quality (40%)

| Claim | Evidence |
|---|---|
| Runs on mainnet's Gno, not only the testnet's | CI runs the whole suite on Gno v1.7.0 (mainnet) and v1.9.0-rc.2 (Onyx): [all runs](https://github.com/lavinialencar/footfall/actions/workflows/test.yml), matrix in [`.github/workflows/test.yml`](https://github.com/lavinialencar/footfall/blob/d4abbf6/.github/workflows/test.yml) |
| 154 tests | realm 61 unit + 25 filetests, grants 16 + 11 filetests, example realm 4, collector 37. Property tests on the wallets tree in Gno and Python (every leaf of trees of 1 to 64 wallets proven; forged, side-swapped, reordered and borrowed proofs refused), `IsEligible` checked against every reason, grants reserves checked after every operation of a season ([`scripts/test.sh`](https://github.com/lavinialencar/footfall/blob/d4abbf6/scripts/test.sh)) |
| Proof checked in Gno | Merkle root of counted wallets, `ProveCounted` and `ChallengeTeamWallet` in [`realm/proof.gno`](https://github.com/lavinialencar/footfall/blob/d4abbf6/realm/proof.gno); a proven team wallet disputes the snapshot with no admin. The admin cannot dismiss that dispute; it stops counting only when the snapshot is revoked or a newer one is attested (filetests z_17 to z_20 and z_25). Revoked snapshots are never proven against ([`liveIndex`, proof.gno:98](https://github.com/lavinialencar/footfall/blob/d4abbf6/realm/proof.gno#L98), `TestRevokedSnapshotIsNotProven`) |
| Another realm acts on Footfall's numbers | `Claim` in [G:211](https://github.com/lavinialencar/footfall/blob/d4abbf6/grants/grants.gno#L211) calls `footfall.IsEligible` ([F:682](https://github.com/lavinialencar/footfall/blob/d4abbf6/realm/footfall.gno#L682)) and pays in GNOT or aborts with Footfall's reason. Each round pays only from the reserve `Fund` set aside for it ([G:114](https://github.com/lavinialencar/footfall/blob/d4abbf6/grants/grants.gno#L114)); `Withdraw` cannot touch a reserve ([G:243](https://github.com/lavinialencar/footfall/blob/d4abbf6/grants/grants.gno#L243)); a claim needs a snapshot of blocks after the round opened ([G:151](https://github.com/lavinialencar/footfall/blob/d4abbf6/grants/grants.gno#L151)). Tests `TestEachRoundPaysFromItsOwnReserve`, `TestOldSnapshotsDoNotPay`, `TestTransferAdmin`, `TestReservesCoverPromisesAfterEveryStep`, `TestWithdrawNeverTouchesAReserve`. Filetests `grants/filetests/z_1_claim_pays`, `z_2_dispute_refuses`, `z_3_foreign_claim`, `z_5_below_bar`, `z_6_withdraw_keeps_reserve`, `z_7_dismissed_dispute_pays`, `z_8_old_snapshot_refused`, `z_9_reserve_used_up`, `z_10_paid_once` |
| A dispute has a consequence, and cannot be used to grief | a dispute from an attestor, or one proven on-chain, makes `IsEligible` false ([F:699](https://github.com/lavinialencar/footfall/blob/d4abbf6/realm/footfall.gno#L699)). A free-text dispute from any other address shows on the page but cannot veto a payout, and filling the cap of 10 never locks out an attestor or a proof. `z_8_dispute_blocks_eligibility`, `z_22_sybil_disputes_cannot_veto`, `TestDisputeBlocksThePayout`, `TestProvenDisputeIgnoresTheCap` |
| Callers are checked with interrealm identity | `cur.Previous()` decides who may register, declare a team, attest or confirm. A realm can declare its own team from its own code (`TestRealmDeclaresItself`). Foreign realms are refused: `z_3_foreign_realm_attest`, `z_4_foreign_realm_team`, `z_5_foreign_realm_confirm`; a realm cannot confirm its own numbers (`TestRealmCannotConfirmItself`) |
| Each number can be recomputed | every snapshot stores its block range, the team it excluded and a SHA-256 of its exact input ([`Attest`, F:211](https://github.com/lavinialencar/footfall/blob/d4abbf6/realm/footfall.gno#L211)). `Confirm` rejects a wrong hash (`z_6_confirm_wrong_hash`). The collector and the realm are tested against each other ([`realm/contract_test.gno`](https://github.com/lavinialencar/footfall/blob/d4abbf6/realm/contract_test.gno)) |
| A daily public recompute | [verify.yml](https://github.com/lavinialencar/footfall/actions/workflows/verify.yml) recomputes the latest snapshot of every realm from the public indexer. [Scheduled run of 16 Dec](https://github.com/lavinialencar/footfall/actions/runs/49700508695): every realm matches |
| History cannot be gamed | snapshots are kept ordered by end height ([`insertByHeight`, F:791](https://github.com/lavinialencar/footfall/blob/d4abbf6/realm/footfall.gno#L791)); past 52, the oldest undisputed one goes first, so flooding cannot erase a dispute, and the snapshot just published is never the one dropped, so disputing every stored snapshot cannot freeze a realm ([`evictOldest`, F:806](https://github.com/lavinialencar/footfall/blob/d4abbf6/realm/footfall.gno#L806), `z_12_eviction_keeps_disputes`, `z_21_eviction_keeps_new_snapshot`). Self-reports need a 10,000-block gap and cannot block an attestor (`z_11_self_report_flood`, `TestSelfReportCannotBlockAttestor`) |
| User text renders inert | reasons go through the official `gno.land/p/nt/markdown/sanitize/v0` ([`render.gno:20`](https://github.com/lavinialencar/footfall/blob/d4abbf6/realm/render.gno#L20)); disputes with links are refused (`z_13_dispute_rejects_links`, `TestUserTextRendersInert`) |
| The registry cannot be filled shut | namespace owners count toward a cap kept per owner in an avl tree, not by scanning the registry ([`ownedBy`, F:867](https://github.com/lavinialencar/footfall/blob/d4abbf6/realm/footfall.gno#L867)); attestors are not counted and never blocked, and the admin can raise the cap ([`SetOwnerCap`, F:460](https://github.com/lavinialencar/footfall/blob/d4abbf6/realm/footfall.gno#L460)). The home page walks the registry once and keeps a top 25 per table; with 500 attested realms, rendering it went from 869M to 90M gas, measured by rendering it after 500 registrations in a filetest on `c898907` and on `d4abbf6`; ordering and the top-25 cut are pinned by `TestLeaderboardKeepsTopN` ([`leaderboard`, render.gno:329](https://github.com/lavinialencar/footfall/blob/d4abbf6/realm/render.gno#L329)). `TestOwnerSlotsCannotLockOutAttestors`, `TestPerOwnerCountFollowsUnregister` |
| Every state change emits an event | golden output in `realm/filetests/z_1_events_filetest.gno` |
| No third-party packages | the realms import only `gno.land/p/nt/*` and `gno.land/p/moul/txlink`; the collector uses only the Python standard library |

## User appeal (20%)

| Claim | Evidence |
|---|---|
| Useful without changing your realm | `Register` works on any realm path ([F:133](https://github.com/lavinialencar/footfall/blob/d4abbf6/realm/footfall.gno#L133)); numbers go back to the realm's first call |
| One line to show your numbers | `footfall.Badge("gno.land/r/you/app")` ([F:640](https://github.com/lavinialencar/footfall/blob/d4abbf6/realm/footfall.gno#L640)), live in the example realm above |
| Clickable from gnoweb | each realm page has "Confirm this snapshot" and "Dispute it" links built with `txlink`, so a wallet can act without typing a command |
| Answers a question Gno already asks | the Builder Retention Prize counts unique and monthly active addresses and excludes team-funded wallets. Footfall counts the same things the same way |

## Creativity (20%)

| Claim | Evidence |
|---|---|
| Counts wallets, not calls | on mainnet, `gnoswap/order/dca` has 2,932 calls from 4 wallets ([README](README.md#the-problem)) |
| Separates outside users from the team | "organic" excludes the declared team and every wallet the team funded ([`docs/method.md`](docs/method.md)) |
| Numbers other realms can trust and pay on | `IsEligible` plus the grants realm turn analytics into a payout rule |

## Docs and demo (20%)

| What | Where |
|---|---|
| How it counts | [`docs/method.md`](docs/method.md) |
| How to check any number yourself | [`docs/verify.md`](docs/verify.md) |
| Every function | [`docs/api.md`](docs/api.md) |
| Video | [youtu.be/fFFDkpK-MR4](https://youtu.be/fFFDkpK-MR4) |

## On-chain proof of the grants rule (mainnet)

All three run on Footfall's own example realm; no third-party realm is touched. Three demo wallets that the Footfall wallet created and funded call `Visit` on it. Footfall counts them as 3 monthly actives and 0 organic, because the team funded them. Round A asks for 1 organic user and refuses. Round B has a bar of 0, so the dispute and payout path runs without real organic users; the Footfall wallet is the attestor, the grants admin and the payout wallet, so the prize goes back to it. The same flow runs as a golden test in [`grants/filetests/z_11_team_funded_walkthrough_filetest.gno`](grants/filetests/z_11_team_funded_walkthrough_filetest.gno).

| Case | Transaction |
|---|---|
| Claim refused, below the bar (round A: 0 organic, the demo wallets were team-funded) | MAINNET_TODO |
| Claim refused, snapshot disputed by an attestor (round B) | MAINNET_TODO |
| Claim paid after the dispute was dismissed in public (round B) | MAINNET_TODO |

## Known limits

1. **Counting happens off-chain.** The collector reads the public indexer and computes the numbers; the realm cannot recount them. What the chain enforces: who may publish, the input hash, ordering, the Merkle proof that a wallet was counted, an automatic dispute when a counted wallet is a declared team wallet, and that a dispute from an attestor or a proof blocks `IsEligible` and therefore any payout through it. `IsEligible` also refuses a snapshot with no wallets root, so every payout rests on a wallet set anyone can challenge. Wallets the team funded are still found off-chain, from transfer history. Trust comes from anyone being able to recompute a snapshot and then `Confirm` or `Dispute` it.
2. **Attestors are appointed by the admin.** Self-reported numbers are shown apart and are never eligible. A free-text dispute from a wallet that is not an attestor is shown but does not stop a payout on its own; an attestor checks it and files its own dispute if it holds.
3. **A confirmation is a public claim by that wallet, not a proof.**
4. **Only direct calls (`MsgCall`) count**, the same rule as the Builder Retention Prize. Realms reached through other realms or `MsgRun` look smaller than they are.
5. **Outside adoption is still small.** No outside wallet has confirmed a snapshot yet.
