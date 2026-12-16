# Realm API

[Back to the README](../README.md)

Package: `gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/v5` (this repository, for mainnet). Onyx runs `footfall/v4`, tag [`onyx-v4`](https://github.com/lavinialencar/footfall/tree/onyx-v4), an older version. v4 has `Register`, `SetTeam`, `Attest`, `Confirm`, `Dispute`, `Revoke`, `Unregister`, `SetAttestor`, `TransferAdmin` and the read functions `Badge`, `BadgeOn`, `Latest`, `History`, `MAUs`, `Team`, `IsRegistered`, `IsAttestor`, `Count`, `SnapshotLine`, `SnapshotMethod` and `SnapshotTeam`. It lacks `IsEligible`, `LatestAttested`, `OrganicSummary`, `OwnerSlots`, the wallet proofs (`AttachRoot`, `SnapshotRoot`, `ProveCounted`, `ChallengeTeamWallet`), `Hide`, `DismissDispute`, `SetOwnerCap`, `Reinstate` and `IsSuspended`. Its `Snapshot` has no `CoAttestors` or `WalletsRoot`, its `Objection` has only `By`, `Height` and `Reason`, a second attestor cannot co-sign, and a realm cannot register itself from its own code. A project is identified by a **network** (`onyx`, `mainnet`, or any lowercase name) and a **realm path**, so the same registry can describe realms on several chains.

## Read, from any realm or with `vm/qeval`

These are plain functions: no transaction, no fee.

| Function | Returns |
|---|---|
| `Badge(path string) string` | one Markdown line with the latest numbers of a realm on the network the registry runs on |
| `BadgeOn(network, path string) string` | the same, for a realm on another network |
| `Latest(network, path string) (Snapshot, bool)` | the newest snapshot that is not revoked |
| `History(network, path string, n int) []Snapshot` | up to `n` newest snapshots, oldest first, revoked ones included |
| `MAUs(network, path string, n int) []int64` | monthly active wallets of up to `n` newest snapshots that are not revoked, oldest first |
| `Team(network, path string) string` | the declared team wallets, comma-separated |
| `IsRegistered(network, path string) bool` | whether the realm is in the registry |
| `IsEligible(network, path string, minOrganicMAU, minRetentionPermille int64) (bool, string)` | whether the latest attested snapshot can back a payout, and why not: not measured, only self-reported, organic numbers not measured (named namespace with no declared team), below a minimum, no wallets root attached, a dispute filed by an attestor or proven on-chain, or a snapshot published by an attestor that is suspended on this realm. Free-text disputes from other addresses do not block. A minimum of 0 skips that check |
| `OrganicSummary(network, path string) string` | the latest attested snapshot as `key=value` fields: `to`, `date`, `organicMAU`, `organicUsers`, `retentionW1`, `openDisputes`, `blockingDisputes`, `confirmations`, `root` (`yes` or `no`; `-1` is not measured); empty when nothing is attested |
| `LatestAttested(network, path string) (Snapshot, bool)` | the newest snapshot published by an attestor and not revoked: the one `IsEligible` judges |
| `OwnerSlots() (used, limit int)` | how many realms namespace owners registered, and the cap. Attestors are not counted |
| `IsAttestor(addr address) bool` | whether an address may publish snapshots |
| `IsSuspended(network, path string, addr address) bool` | whether an address is suspended from publishing snapshots of this realm after a proven dispute |
| `Count() int` | number of registered projects |
| `SnapshotLine(network, path string, toHeight int64) string` | one snapshot as a single line of numbers, used by `verify` |
| `SnapshotMethod(network, path string, toHeight int64) string` | the method a snapshot was computed with |
| `SnapshotTeam(network, path string, toHeight int64) string` | the team declared when the snapshot was attested; `verify` recomputes with it |
| `SnapshotRoot(network, path string, toHeight int64) string` | the Merkle root of the organic monthly-active wallets the snapshot counted; empty if none was attached |
| `ProveCounted(network, path string, toHeight int64, wallet, proof string) bool` | whether `proof` shows that `wallet` is one of those counted wallets. False, never a panic, for a missing root or a malformed proof. `footfall.py prove` prints the proof |

`SnapshotMethod(network, path, toHeight)` returns that snapshot's method string, so `verify` recomputes with the same options and notices when the team changed since.

`SnapshotLine` returns, separated by spaces: from height, to height, calls, wallets, weekly active, monthly active, organic users, organic monthly active, organic share, week-1 retention, busiest wallet share, data hash, revoked.

### Snapshot

| Field | Meaning |
|---|---|
| `FromHeight`, `ToHeight` | the block range covered |
| `Date` | UTC day the range ends, `YYYY-MM-DD` |
| `Calls` | successful direct calls in the range |
| `Users` | distinct callers in the range |
| `WAU`, `MAU` | distinct callers in the last 7 and 30 days of the range |
| `OrganicUsers`, `OrganicMAU` | the same, without team and team-funded wallets; `-1` when not measured |
| `OrganicShare` | permille of calls made by organic wallets; `-1` when not measured |
| `RetentionW1` | permille of a weekly cohort that came back the next week; `-1` when not measured |
| `Top1Share` | permille of calls made by the busiest wallet |
| `TopFuncs` | `Function:calls:wallets`, up to five, by calls |
| `Method` | collector version and options |
| `DataHash` | hex SHA-256 of the collector's input |
| `Attestor` | who published it |
| `Team` | the team declared when it was attested |
| `SelfReported` | published by the realm's own namespace owner |
| `CoAttestors` | other attestors that published identical numbers for the same range (v5) |
| `WalletsRoot` | Merkle root of the organic monthly-active wallets, attached with `AttachRoot`; empty for older snapshots |
| `Revoked`, `Disputes`, `Confirmed` | its status, the objections filed against it (each can be dismissed by the admin with a public reason), and who confirmed it |

## Write, as a transaction

| Function | Who can call it | What it does |
|---|---|---|
| `Register(network, path)` | an attestor; or, on the network the registry runs on, whoever controls the realm: the address in `gno.land/r/<address>/...`, or the realm itself calling from its own code (named namespaces too) | adds a realm to the registry. A namespace owner can register up to 10, and all owners together up to a cap (500, raised by the admin with `SetOwnerCap`); attestors are never counted or blocked |
| `SetTeam(network, path, wallets)` | the same | declares up to 20 team wallets, comma-separated, duplicates dropped; once the realm's controller has declared it, only the controller can change it |
| `Attest(network, path, from, to, date, calls, users, wau, mau, organicUsers, organicMAU, organicShare, retentionW1, top1Share, topFuncs, method, dataHash)` | an attestor, or the namespace owner for its own realm on the registry's network | publishes a snapshot; ranges must move forward. Owner snapshots are marked self-reported. In v5, a second attestor sending the same range co-signs it if every number and the hash match, and is refused otherwise |
| `Confirm(network, path, toHeight, dataHash)` | anyone except the attestor, the registrant, the namespace owner and the declared team | a signed, public statement that the caller ran `verify` and got this hash; the realm cannot check that it did. Once per address, up to 20 |
| `Dispute(network, path, toHeight, reason)` | anyone | files an objection against one snapshot, shown on its page; one per address; no links. An attestor's objection blocks `IsEligible`; anyone else's does not. Up to 10 open objections from non-attestors; attestors are never capped |
| `AttachRoot(network, path, toHeight, root)` | the address that published the snapshot, or a co-signer | commits, once, to the exact set of organic monthly-active wallets it counted; refused when organic numbers were not measured, and the empty-set root only goes with zero. A co-signer with a different root is refused. `IsEligible` needs a root |
| `ChallengeTeamWallet(network, path, toHeight, wallet, proof)` | anyone | if `proof` shows that the snapshot counted, as organic, a wallet the same snapshot treats as team (a stored team wallet, the namespace owner, or the realm's own address), the realm files the dispute itself, marked proven. A proven dispute cannot be dismissed, and it blocks `IsEligible` until the snapshot is revoked. The attestor that signed the snapshot, and any co-signer, is suspended on that realm: `Attest` refuses it there, and `IsEligible` refuses a snapshot it published, until the admin revokes the caught snapshot and calls `Reinstate`. A newer snapshot from another attestor is judged on its own. One per snapshot, never stopped by the cap; revoked snapshots cannot be challenged |
| `Revoke(network, path, toHeight)` | the admin | withdraws a snapshot; it stays visible, struck out, and a corrected one can replace it |
| `Hide(network, path, reason)` | the admin | takes a realm off the leaderboard with a public reason; its page and history stay. An empty reason shows it again |
| `Unregister(network, path)` | the admin | removes a realm that has no snapshots yet (a typo, or spam filling the registry); a realm with history can only be hidden |
| `DismissDispute(network, path, toHeight, index, reason)` | the admin | marks an objection as dismissed, with a public reason, freeing a slot and unblocking `IsEligible` if it was an attestor's; the objection stays visible. A proven dispute cannot be dismissed |
| `Reinstate(network, path, attestor, reason)` | the admin | lifts a suspension on one realm, with a public reason, once every snapshot with a proven dispute that the address signed is revoked. The suspension stays on the realm's page, marked lifted. The admin is an attestor too, and can be suspended and reinstated the same way |
| `SetAttestor(addr, allowed)` | the admin | adds or removes an attestor |
| `SetOwnerCap(n)` | the admin | sets how many realms namespace owners can register in total; never below the number already registered |
| `TransferAdmin(newAdmin)` | the admin | hands over the admin role |

Every write emits an event (`FootfallRegistered`, `FootfallTeamSet`, `FootfallAttested`, `FootfallDisputed`, `FootfallConfirmed`, `FootfallRevoked`, `FootfallHidden`, `FootfallDismissed`, `FootfallCoAttested`, `FootfallAttestorSet`, `FootfallRootAttached`, `FootfallChallenged`, `FootfallSuspended`, `FootfallReinstated`, `FootfallUnregistered`, `FootfallCapSet`), so indexers and other tools can follow the registry without polling it.

## Pages

| Path | Shows |
|---|---|
| `/r/.../footfall/v5` (`v4` on Onyx) | the leaderboard in three parts: attested realms with a known team, by organic monthly active wallets; realms without one, by monthly active wallets; then self-reported realms, never ranked against attested ones. Each table shows the top 25; realms with no snapshot yet are only counted. Hidden realms are left out. ⚠ marks a warning, ⚑ open disputes, ✓ confirmations, `self` a self-reported snapshot |
| `/r/.../footfall/v5:onyx:gno.land/r/ns/app` | one realm: latest numbers, warnings, functions, weekly history, disputes, suspended attestors, and how to verify |

## Grants realm

Package: `gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/grants`. It holds GNOT sent to its package address and pays prizes only to realms `IsEligible` accepts, each round from its own reserve.

| Function | Who | What it does |
|---|---|---|
| `OpenRound(name, minOrganicMAU, minRetentionPermille, prize) int` | the admin | opens a round at the current block; the prize is in ugnot |
| `Fund(id, amount)` | the admin | reserves `amount` ugnot of the realm's unreserved balance for the round; send the GNOT to the realm's address first |
| `Enter(id, network, path, payout)` | the admin | enters a realm registered on Footfall, with the wallet its prize goes to |
| `Check(id, network, path) (bool, string)` | anyone, read-only | whether the realm would be paid now, and why |
| `Claim(id, network, path)` | the payout wallet, or the realm from its own code | pays the prize from the round's reserve, or aborts with Footfall's reason. The snapshot must cover blocks after the round opened (on another network: be published after it) |
| `CloseRound(id)` | the admin | stops claims and releases what is left of the round's reserve |
| `Withdraw(amount)` | the admin | sends GNOT no round reserved back to the admin; reserved money cannot be withdrawn |
| `TransferAdmin(newAdmin)` | the admin | hands over the grants admin role |

## Wallet tree

`AttachRoot` commits to the organic monthly-active wallets as a Merkle tree. The tree is defined in [`realm/walletset.gno`](../realm/walletset.gno), part of the realm, which exports `Root(wallets)`, `Proof(wallets, wallet)`, `Verify(root, wallet, proof)`, `ParseProof`, `LeafHash`, `NodeHash`, `EmptyRoot` and `MaxProofSteps` with no state, so any realm that imports Footfall can build or check a proof. The same code sits in the repository as a standalone pure package, [`walletset/`](../walletset/walletset.gno), tested on its own in CI and ready to publish as `gno.land/p/...`; it is not published on mainnet, because pure packages under an address namespace are not served there yet, so the realm embeds it (`scripts/test.sh` checks the two copies match). `collector/footfall.py` implements the same encoding in Python with that code as its specification, and `realm/contract_test.gno` (generated from the collector) checks that every wallet the collector counts proves on-chain:

- leaves: the wallet addresses, deduplicated and sorted as strings;
- leaf = SHA-256(`0x00` || address as UTF-8), node = SHA-256(`0x01` || left || right), so a node can never pass as a leaf;
- each level pairs nodes left to right, and an odd last node moves up unchanged (it is never paired with itself);
- the root of an empty set is SHA-256(`footfall-wallets-v1:empty`);
- a proof is the list of siblings from the leaf up, comma-separated, each `l` or `r` (the side the sibling sits on) followed by 64 hex characters; at most 32 steps.

Wallets the team funded are excluded off-chain, from transfer history, so the realm cannot prove them; a declared team wallet, the namespace owner and the realm's own address it can.
