# Realm API

[Back to the README](../README.md)

Package: `gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/v5` (this repository, for mainnet). Onyx runs `footfall/v4`, tag [`onyx-v4`](https://github.com/lavinialencar/footfall/tree/onyx-v4), which has the same read API without `Hide` and `DismissDispute`. A project is identified by a **network** (`onyx`, `mainnet`, or any lowercase name) and a **realm path**, so the same registry can describe realms on several chains.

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
| `IsEligible(network, path string, minOrganicMAU, minRetentionPermille int64) (bool, string)` | whether the latest attested snapshot can back a payout, and why not: not measured, only self-reported, team not declared, below a minimum, or an open dispute. A minimum of 0 skips that check |
| `OrganicSummary(network, path string) string` | the latest attested snapshot as `key=value` fields: `to`, `date`, `organicMAU`, `organicUsers`, `retentionW1`, `openDisputes`, `confirmations` (`-1` is not measured); empty when nothing is attested |
| `IsAttestor(addr address) bool` | whether an address may publish snapshots |
| `Count() int` | number of registered projects |
| `SnapshotLine(network, path string, toHeight int64) string` | one snapshot as a single line of numbers, used by `verify` |
| `SnapshotMethod(network, path string, toHeight int64) string` | the method a snapshot was computed with |
| `SnapshotTeam(network, path string, toHeight int64) string` | the team declared when the snapshot was attested; `verify` recomputes with it |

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
| `Revoked`, `Disputes`, `Confirmed` | its status, the objections filed against it (each can be dismissed by the admin with a public reason), and who confirmed it |

## Write, as a transaction

| Function | Who can call it | What it does |
|---|---|---|
| `Register(network, path)` | an attestor; or, on the network the registry runs on, whoever controls the realm: the address in `gno.land/r/<address>/...`, or the realm itself calling from its own code (named namespaces too) | adds a realm to the registry; a namespace owner can register up to 10 |
| `SetTeam(network, path, wallets)` | the same | declares up to 20 team wallets, comma-separated, duplicates dropped; once the realm's controller has declared it, only the controller can change it |
| `Attest(network, path, from, to, date, calls, users, wau, mau, organicUsers, organicMAU, organicShare, retentionW1, top1Share, topFuncs, method, dataHash)` | an attestor, or the namespace owner for its own realm on the registry's network | publishes a snapshot; ranges must move forward. Owner snapshots are marked self-reported. In v5, a second attestor sending the same range co-signs it if every number and the hash match, and is refused otherwise |
| `Confirm(network, path, toHeight, dataHash)` | anyone except the attestor, the registrant, the namespace owner and the declared team | a signed, public statement that the caller ran `verify` and got this hash; the realm cannot check that it did. Once per address, up to 20 |
| `Dispute(network, path, toHeight, reason)` | anyone | files an objection against one snapshot; one per address, up to 10; no links |
| `Revoke(network, path, toHeight)` | the admin | withdraws a snapshot; it stays visible, struck out, and a corrected one can replace it |
| `Hide(network, path, reason)` | the admin | takes a realm off the leaderboard with a public reason; its page and history stay. An empty reason shows it again |
| `Unregister(network, path)` | the admin | removes a realm that has no snapshots yet (a typo, or spam filling the registry); a realm with history can only be hidden |
| `DismissDispute(network, path, toHeight, index, reason)` | the admin | marks a spam objection as dismissed, with a public reason, freeing one of the 10 open slots; the objection stays visible |
| `SetAttestor(addr, allowed)` | the admin | adds or removes an attestor |
| `TransferAdmin(newAdmin)` | the admin | hands over the admin role |

Every write emits an event (`FootfallRegistered`, `FootfallTeamSet`, `FootfallAttested`, `FootfallDisputed`, `FootfallConfirmed`, `FootfallRevoked`, `FootfallHidden`, `FootfallDismissed`, `FootfallCoAttested`, `FootfallAttestorSet`), so indexers and other tools can follow the registry without polling it.

## Pages

| Path | Shows |
|---|---|
| `/r/.../footfall/v4` | the leaderboard in three parts: attested realms with a known team, by organic monthly active wallets; realms without one, by monthly active wallets; then self-reported realms, never ranked against attested ones. Hidden realms are left out. ⚠ marks a warning, ⚑ open disputes, ✓ confirmations, `self` a self-reported snapshot |
| `/r/.../footfall/v4:onyx:gno.land/r/ns/app` | one realm: latest numbers, warnings, functions, weekly history, disputes, and how to verify |

## Grants realm

Package: `gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/grants`. It holds GNOT sent to its package address and pays prizes only to realms `IsEligible` accepts.

| Function | Who | What it does |
|---|---|---|
| `OpenRound(name, minOrganicMAU, minRetentionPermille, prize) int` | the admin | opens a round; the prize is in ugnot |
| `Enter(id, network, path, payout)` | the admin | enters a realm registered on Footfall, with the wallet its prize goes to |
| `Check(id, network, path) (bool, string)` | anyone, read-only | whether the realm would be paid now, and why |
| `Claim(id, network, path)` | the payout wallet, or the realm from its own code | pays the prize, or aborts with Footfall's reason |
| `CloseRound(id)`, `Withdraw(amount)` | the admin | stops claims; sends unclaimed GNOT back |

