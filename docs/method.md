# How Footfall computes every number

[Back to the README](../README.md)

This page follows one real snapshot from raw chain data to the line stored on-chain: **`vinalize`** on the Onyx testnet, 35 days ending 2026-12-14. Every value below is in [`docs/data/`](data/) and in the Footfall realm.

## 1. Choose the range

A snapshot covers a block range, not a vague "last month". The collector finds it by **binary search on block time**: the last block, and the first block whose time is at least 35 days earlier.

| | Block | Time (UTC) |
|---|---|---|
| Start | **1,017,567** | 2026-11-09 |
| End | **1,861,186** | 2026-12-14 |

Inside the range, the time of any block is interpolated from block headers sampled every 20,000 blocks. Between samples the error is usually a few minutes, but a chain halt inside one gap spreads over it (up to about an hour on Onyx on 2026-12-14). Heights, and so the hash, are exact. Either way the error stays far below the one-day resolution of the metrics.

## 2. Read every call

The collector asks the public tx-indexer for every **successful** transaction in the range that contains a `MsgCall` to `gno.land/r/g15m4r7j2udel0ayxnvg77e5gesqjvqs4rna8plc/vinalize`. The indexer caps one answer at 10,000 elements, so the range is walked in windows; a window that hits the cap is split in two, and any other error stops the run, because a silent gap would make the numbers wrong.

Each call becomes one row: `height tx message caller function`. One transaction can hold several calls; each counts once.

| Function | Calls | Wallets |
|---|---|---|
| `Bet` | 94 | 21 |
| `CreateMarket` | 47 | 13 |
| `Claim` | 32 | 19 |
| `Settle` | 27 | 2 |
| **All** | **200** | **21** |

## 3. Know the team

Organic numbers need to know who the team is. Footfall uses two public sources and nothing else:

1. **The namespace owner.** `gno.land/r/g15m4.../vinalize` lives under the address `g15m4...`, which deployed it. That wallet is team.
2. **The declared team.** Whatever the owner registered with `SetTeam`, read from the Footfall realm at collection time.

Then it traces **one hop of funding**: every wallet that received coins from a team wallet through a bank send, at any time up to the end of the range. Those wallets are excluded too. A wallet the team paid to click is not an organic user.

`--funded-hops 2` (up to 3) goes one step further: it also excludes the wallets that the funded wallets themselves sent coins to, which catches a team that pays testers through an intermediate wallet. The default stays at one hop, so every published snapshot recomputes as before. The method field records the choice (`funded=2hop`), and `verify` reads it back. It also warns when the snapshot was made by a different collector version than the one running, so a difference caused by the collector itself is not filed as a dispute.

For `vinalize`, the team is one wallet, and **every one of the 21 wallets that called the realm is either that wallet or one it had sent coins to**. Organic users: **0**. On a testnet this is expected, since owners fund the wallets they test with; it is used here because it shows the funding rule at work, not as a judgment of the realm.

When there is no team to exclude (a named namespace with no declaration), organic numbers are **not measured** and print as n/a. Counting everyone as organic would always give 100%, which says nothing.

## 4. Count wallets, not calls

| Metric | Rule | vinalize |
|---|---|---|
| Calls | rows from step 2 | **200** |
| Wallets | distinct callers in the range | **21** |
| Monthly active | distinct callers in the last 30 days | **21** |
| Weekly active | distinct callers in the last 7 days | **0** |
| Organic users | wallets that are neither team nor funded by the team | **0** |
| Busiest wallet | share of calls made by the single busiest caller | **29.5%** |

Weekly active is zero: nobody called `vinalize` in its last 7 days. Monthly active still counts the 21 who did earlier. Both are right, and together they say the realm went quiet.

## 5. Retention by weekly cohort

Each wallet belongs to the week it first appeared in the range. Week-1 retention is the share of a cohort that called again in the following week, averaged across cohorts and weighted by their size.

The cohort of the range's **first week** is left out, because it also holds wallets that were active before the range began; they are not new users. Retention prints n/a until at least one cohort of new wallets has a complete following week to be measured against.

## 6. Commit to the input

The collector hashes the exact input of the snapshot with SHA-256:

```
footfall-input-v1
<network> <realm> <from> <to>
<height> <tx> <message> <caller> <function>     one line per call, sorted
team <wallets, sorted, comma-separated>
funded <wallets, sorted, comma-separated>
```

For `vinalize`: `217bfb4a8d4e5d21310bd6f83f37e55c4fda478326d80ff1173a1850474959f9`.

Change one call, one wallet or one block of the range, and the hash changes. That is what lets [`verify`](verify.md) tell a correct snapshot from a wrong one.

## 7. Store it

The snapshot goes to the realm with `Attest`, every value as an integer: counts as they are, ratios in permille (0 to 1000), and `-1` for not measured. The realm refuses inconsistent input before storing it:

1. wallets cannot exceed calls, monthly active cannot exceed wallets, weekly cannot exceed monthly
2. organic users and organic monthly active are measured together or not at all
3. a range on the home network cannot end in the future
4. dates must be `YYYY-MM-DD`, the hash 64 hex characters, text free of markup

The `Method` field records what it takes to recompute: `footfall/0.2.0 net=onyx days=35 funded=1hop team=1:c84d9fa9cb9a`, that is the collector version, the window, the funding rule, and the size and hash of the team list.
