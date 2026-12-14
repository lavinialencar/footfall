# Realm API

[Back to the README](../README.md)

Package: `gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/v4` on Onyx. A project is identified by a **network** (`onyx`, `mainnet`, or any lowercase name) and a **realm path**, so the same registry can describe realms on several chains.

## Read, from any realm or with `vm/qeval`

These are plain functions: no transaction, no fee.

| Function | Returns |
|---|---|
| `Badge(path string) string` | one Markdown line with the latest numbers of a realm on Onyx |
| `BadgeOn(network, path string) string` | the same, for a realm on another network |
| `Latest(network, path string) (Snapshot, bool)` | the newest snapshot that is not revoked |
| `History(network, path string, n int) []Snapshot` | up to `n` newest snapshots, oldest first, revoked ones included |
| `MAUs(network, path string, n int) []int64` | monthly active wallets of up to `n` newest snapshots that are not revoked, oldest first |
| `Team(network, path string) string` | the declared team wallets, comma-separated |
| `IsRegistered(network, path string) bool` | whether the realm is in the registry |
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
| `Revoked`, `Disputes` | its status and the objections filed against it |

## Write, as a transaction

| Function | Who can call it | What it does |
|---|---|---|
| `Register(network, path)` | an attestor; or, on Onyx, the owner of the realm's address namespace | adds a realm to the registry; a namespace owner can register up to 10 |
| `SetTeam(network, path, wallets)` | the same | declares up to 20 team wallets, comma-separated, duplicates dropped; once the namespace owner has declared it, only the owner can change it |
| `Attest(network, path, from, to, date, calls, users, wau, mau, organicUsers, organicMAU, organicShare, retentionW1, top1Share, topFuncs, method, dataHash)` | an attestor, or the namespace owner for its own realm on Onyx | publishes a snapshot; ranges must move forward. Owner snapshots are marked self-reported |
| `Confirm(network, path, toHeight, dataHash)` | anyone but the attestor | co-signs a snapshot after recomputing the same hash; once per address, up to 20 |
| `Dispute(network, path, toHeight, reason)` | anyone | files an objection against one snapshot; one per address, up to 10; no links |
| `Revoke(network, path, toHeight)` | the admin | withdraws a snapshot; it stays visible, struck out, and a corrected one can replace it |
| `Unregister(network, path)` | the admin | removes a realm registered by mistake or as spam |
| `SetAttestor(addr, allowed)` | the admin | adds or removes an attestor |
| `TransferAdmin(newAdmin)` | the admin | hands over the admin role |

Every write emits an event (`FootfallRegistered`, `FootfallTeamSet`, `FootfallAttested`, `FootfallDisputed`, `FootfallConfirmed`, `FootfallRevoked`, `FootfallUnregistered`, `FootfallAttestorSet`), so indexers and other tools can follow the registry without polling it.

## Pages

| Path | Shows |
|---|---|
| `/r/.../footfall/v4` | the leaderboard in two parts: realms with a known team, by organic monthly active wallets; then realms without one, by monthly active wallets. ⚠ marks a warning, ⚑ a disputed snapshot |
| `/r/.../footfall/v4:onyx:gno.land/r/ns/app` | one realm: latest numbers, warnings, functions, weekly history, disputes, and how to verify |
