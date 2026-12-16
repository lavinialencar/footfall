# Verify a snapshot yourself

[Back to the README](../README.md)

You do not need an account, a key or any trust in whoever published a number. You need Python 3.9 or newer and one minute.

## 1. Pick a snapshot

Open a realm's page in the [registry](https://onyx.testnets.gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/v4) and scroll to **Verify**. It shows the hash, the method and the exact command, for example:

```bash
python3 collector/footfall.py verify gno.land/r/gnoland/wugnot --network onyx --to-height 1861186
```

`--to-height` picks the snapshot: the one whose range ends at that block.

## 2. Run it

```bash
git clone https://github.com/lavinialencar/footfall && cd footfall
python3 collector/footfall.py verify gno.land/r/gnoland/wugnot --network onyx --to-height 1861186
```

What happens, in order:

1. It reads the stored snapshot from the realm with a read-only query (`SnapshotLine`), so nothing is signed or paid.
2. It reads the team the snapshot was computed with (`SnapshotTeam`), stored with the snapshot, and the method string, so it recomputes with the same options.
3. It fetches every call in the same block range from the public indexer, traces funding the same way, and computes every metric and the SHA-256 of the input.
4. It compares each field and prints the result.

## 3. Read the result

```
On-chain snapshot gno.land/r/gnoland/wugnot (onyx), blocks 1,017,567 to 1,861,186
  ok  calls          on-chain 297                  recomputed 297
  ok  users          on-chain 53                   recomputed 53
  ok  wau            on-chain 25                   recomputed 25
  ok  mau            on-chain 53                   recomputed 53
  ok  organic_users  on-chain -1                   recomputed -1
  ok  organic_mau    on-chain -1                   recomputed -1
  ok  organic_share  on-chain -1                   recomputed -1
  ok  retention_w1   on-chain 161                  recomputed 161
  ok  top1_share     on-chain 81                   recomputed 81
  ok  data_hash      on-chain ce083e21bbfcdd64f09f26176e321a401c09b0a3075088d47b064ee5f708612c recomputed ce083e21bbfcdd64f09f26176e321a401c09b0a3075088d47b064ee5f708612c
MATCH
```

This is the real output for that snapshot, run on 2026-12-14 against Onyx. `-1` means not measured: no team is declared for `wugnot`, so there are no organic numbers to check.

`MATCH` means the published numbers are exactly what the public chain data gives. Any `DIFF` line shows the field, the stored value and the recomputed one.

After a `MATCH`, co-sign the snapshot on-chain so the next reader sees it was checked:

```
Confirm("onyx", "gno.land/r/gnoland/wugnot", 1861186, "ce083e21bbfcdd64f09f26176e321a401c09b0a3075088d47b064ee5f708612c")
```

The leaderboard shows ✓ and the number of confirmations. The attestor cannot confirm its own snapshot.

## 4. If it does not match

Put the objection on-chain, where everyone who opens the realm's page will see it:

```bash
gnokey maketx call -pkgpath gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/v4 \
  -func Dispute -args onyx -args gno.land/r/gnoland/wugnot -args 1861186 \
  -args "users: stored 53, recomputed 52" \
  -gas-fee 100000ugnot -gas-wanted 10000000 -broadcast \
  -chainid onyx-1 -remote https://rpc.onyx.testnets.gno.land:443 yourkey
```

The reason is plain text, up to 200 characters, one objection per address. Anyone can dispute. In v5 (mainnet) a snapshot takes up to 10 open objections from addresses that are not attestors; an objection the admin dismisses frees its slot, and attestors and proofs (`ChallengeTeamWallet`) are never capped. An attestor's objection blocks `IsEligible`; anyone else's shows on the page for an attestor to check. On Onyx, v4 accepts up to 10 objections per snapshot in total. The admin can then `Revoke` the snapshot: it stays on the page, struck out, and stops counting on the leaderboard.

## Why a correct snapshot can still differ

1. **An older registry.** Footfall v4 and later store the team with each snapshot, so a later `SetTeam` does not change the result. Against an older registry, `verify` falls back to the team declared today and says so when it differs from the one in the method string.
2. **The indexer is behind.** A snapshot ending in the last few minutes may not be fully indexed yet. For this reason the collector ends a snapshot 300 blocks behind the tip unless `--to-height` says otherwise.
