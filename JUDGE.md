# For judges

Every row points to code, a test or something live you can open. Code links are pinned to commit [`c3a0e48`](https://github.com/lavinialencar/footfall/tree/c3a0e48), so line numbers stay correct.

`F` = [`realm/footfall.gno`](https://github.com/lavinialencar/footfall/blob/c3a0e48/realm/footfall.gno), `G` = [`grants/grants.gno`](https://github.com/lavinialencar/footfall/blob/c3a0e48/grants/grants.gno).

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
| Runs on mainnet's Gno, not only the testnet's | CI runs the whole suite on Gno v1.7.0 (mainnet) and v1.9.0-rc.2 (Onyx): [run for c3a0e48](https://github.com/lavinialencar/footfall/actions/runs/49722550670), matrix in [`.github/workflows/test.yml`](https://github.com/lavinialencar/footfall/blob/c3a0e48/.github/workflows/test.yml) |
| 95 tests | realm 37 unit + 20 filetests, grants 7 + 5 filetests, example realm 3, collector 23 ([`scripts/test.sh`](https://github.com/lavinialencar/footfall/blob/3a3485f/scripts/test.sh)) |
| Proof checked in Gno | Merkle root of counted wallets, `ProveCounted` and `ChallengeTeamWallet` in [`realm/proof.gno`](https://github.com/lavinialencar/footfall/blob/3a3485f/realm/proof.gno); a proven team wallet disputes the snapshot with no admin, and only `Revoke` clears it (filetests z_17 to z_20) |
| Another realm acts on Footfall's numbers | `Claim` in [G:153](https://github.com/lavinialencar/footfall/blob/c3a0e48/grants/grants.gno#L153) calls `footfall.IsEligible` ([F:601](https://github.com/lavinialencar/footfall/blob/c3a0e48/realm/footfall.gno#L601)) and pays in GNOT or aborts with Footfall's reason. Filetests `grants/filetests/z_1_claim_pays`, `z_2_dispute_refuses`, `z_3_foreign_claim`, `z_5_below_bar` |
| A dispute has a consequence | an open dispute makes `IsEligible` false until the admin dismisses it with a public reason or revokes the snapshot ([F:618](https://github.com/lavinialencar/footfall/blob/c3a0e48/realm/footfall.gno#L618)). `realm/filetests/z_8_dispute_blocks_eligibility`, `TestDisputeBlocksThePayout` |
| Callers are checked with interrealm identity | `cur.Previous()` decides who may register, declare a team, attest or confirm. A realm can declare its own team from its own code (`TestRealmDeclaresItself`). Foreign realms are refused: `z_3_foreign_realm_attest`, `z_4_foreign_realm_team`, `z_5_foreign_realm_confirm`; a realm cannot confirm its own numbers (`TestRealmCannotConfirmItself`) |
| Each number can be recomputed | every snapshot stores its block range, the team it excluded and a SHA-256 of its exact input ([`Attest`, F:193](https://github.com/lavinialencar/footfall/blob/c3a0e48/realm/footfall.gno#L193)). `Confirm` rejects a wrong hash (`z_6_confirm_wrong_hash`). The collector and the realm are tested against each other ([`realm/contract_test.gno`](https://github.com/lavinialencar/footfall/blob/c3a0e48/realm/contract_test.gno)) |
| A daily public recompute | [verify.yml](https://github.com/lavinialencar/footfall/actions/workflows/verify.yml) recomputes the latest snapshot of every realm from the public indexer. [Scheduled run of 16 Dec](https://github.com/lavinialencar/footfall/actions/runs/49700508695): every realm matches |
| History cannot be gamed | snapshots are kept ordered by end height ([`insertByHeight`, F:691](https://github.com/lavinialencar/footfall/blob/c3a0e48/realm/footfall.gno#L691)); past 52, the oldest undisputed one goes first, so flooding cannot erase a dispute ([`evictOldest`, F:705](https://github.com/lavinialencar/footfall/blob/c3a0e48/realm/footfall.gno#L705), `z_12_eviction_keeps_disputes`). Self-reports need a 10,000-block gap and cannot block an attestor (`z_11_self_report_flood`, `TestSelfReportCannotBlockAttestor`) |
| User text renders inert | reasons go through the official `gno.land/p/nt/markdown/sanitize/v0` ([`render.gno:20`](https://github.com/lavinialencar/footfall/blob/c3a0e48/realm/render.gno#L20)); disputes with links are refused (`z_13_dispute_rejects_links`, `TestUserTextRendersInert`) |
| Every state change emits an event | golden output in `realm/filetests/z_1_events_filetest.gno` |
| No third-party packages | the realms import only `gno.land/p/nt/*` and `gno.land/p/moul/txlink`; the collector uses only the Python standard library |

## User appeal (20%)

| Claim | Evidence |
|---|---|
| Useful without changing your realm | `Register` works on any realm path ([F:121](https://github.com/lavinialencar/footfall/blob/c3a0e48/realm/footfall.gno#L121)); numbers go back to the realm's first call |
| One line to show your numbers | `footfall.Badge("gno.land/r/you/app")` ([F:565](https://github.com/lavinialencar/footfall/blob/c3a0e48/realm/footfall.gno#L565)), live in the example realm above |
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

| Case | Transaction |
|---|---|
| Claim refused, snapshot disputed | MAINNET_TODO |
| Claim refused, below the bar | MAINNET_TODO |
| Claim paid | MAINNET_TODO |

## Known limits

1. **Counting happens off-chain.** The collector reads the public indexer and computes the numbers; the realm cannot recount them. What the chain enforces: who may publish, the input hash, ordering, the Merkle proof that a wallet was counted, an automatic dispute when a counted wallet is a declared team wallet, and that an open dispute blocks `IsEligible` and therefore any payout through it. Wallets the team funded are still found off-chain, from transfer history. Trust comes from anyone being able to recompute a snapshot and then `Confirm` or `Dispute` it.
2. **Attestors are appointed by the admin.** Self-reported numbers are shown apart and are never eligible.
3. **A confirmation is a public claim by that wallet, not a proof.**
4. **Only direct calls (`MsgCall`) count**, the same rule as the Builder Retention Prize. Realms reached through other realms or `MsgRun` look smaller than they are.
5. **Outside adoption is still small.** No outside wallet has confirmed a snapshot yet.
