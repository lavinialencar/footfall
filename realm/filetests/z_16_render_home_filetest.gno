// PKGPATH: gno.land/r/demo/main

// The home page ranks measured realms by organic monthly actives.
package main

import (
	"testing"

	footfall "gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/v5"
)

const hash = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"

func main(cur realm) {
	testing.SetRealm(testing.NewUserRealm(footfall.Admin))
	footfall.Register(cross(cur), "onyx", "gno.land/r/demo/app")
	footfall.SetTeam(cross(cur), "onyx", "gno.land/r/demo/app", "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5")
	footfall.Attest(cross(cur), "onyx", "gno.land/r/demo/app", 1, 10, "2026-12-15",
		40, 12, 5, 9, 7, 6, 583, 250, 125, "Swap:30:10", "footfall/0.2.0 net=onyx", hash)
	footfall.Register(cross(cur), "mainnet", "gno.land/r/demo/other")
	println(footfall.Render(""))
}

// Output:
// # Footfall
//
// How many wallets use each realm, whether they come back, and how much of it is the team's own wallets. 2 realms, every number checkable.
//
// ## Ranked by organic monthly active users
//
// Organic = not the team, and not a wallet the team funded.
//
// | Realm | Network | Monthly active | Organic | Trend | Week-1 retention | Busiest wallet | Flags | As of |
// |---|---|---|---|---|---|---|---|---|
// | [/r/demo/app](/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/v5:onyx:gno.land/r/demo/app) | onyx | 9 | 6 | new | 25.0% | 12.5% | | 2026-12-15 |
//
// ## Team not declared
//
// Organic numbers need a declared team, so these are ranked by all monthly active users. A realm can declare its own team with one `SetTeam` call from its own code; an attestor can also record a team its builders publish.
//
// | Realm | Network | Monthly active | Organic | Trend | Week-1 retention | Busiest wallet | Flags | As of |
// |---|---|---|---|---|---|---|---|---|
// | [/r/demo/other](/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/v5:mainnet:gno.land/r/demo/other) | mainnet | waiting for a snapshot | | | | | | |
//
// ## Self-reported
//
// Published by the realm's own owner. Never ranked against attested numbers; check them with `verify` and see the confirmations column.
//
// None yet.
//
// Trend: monthly active users over the last snapshots. Flags: ⚠ a warning on the realm's page, ⚑ open disputes, ✓ confirmations by wallets outside the team, +N more attestors published the identical numbers, self = published by the realm's own owner. Counts direct calls (`MsgCall`).
//
// ## How the numbers are checked
//
// Every snapshot stores its block range, the team it used and a SHA-256 hash of its exact input. Anyone can rerun the [open-source collector](https://github.com/lavinialencar/footfall) and get the same hash. A second attestor that gets the same numbers co-signs the snapshot; anyone else can `Confirm` it or `Dispute` it, on the realm's page.
//
// ## Use it
//
// 1. **Register your realm:** `Register("onyx", "gno.land/r/<your address>/app")`, from the address that owns the namespace, or from the realm's own code (any namespace, named ones too).
//    [Register from your wallet](/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/v5$help&func=Register&network=onyx)
// 2. **Declare your team:** `SetTeam(network, path, "g1...,g1...")`. Their calls, and calls from wallets they funded, stop counting as organic.
//    [Declare it from your wallet](/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/v5$help&func=SetTeam&network=onyx)
// 3. **Get measured:** run `python3 collector/footfall.py attest gno.land/r/<you>/app --network onyx --registry onyx`. It prints the `Attest` call; sign it from the namespace address and the snapshot appears here, marked self. No attestor needed.
// 4. **Check it:** anyone can recompute a snapshot with `footfall.py verify`, then `Confirm` it on-chain or `Dispute` it.
// 5. **Show it:** in your own realm, `footfall.Badge("gno.land/r/you/app")` returns a live line like:
//
// > Footfall: **9** monthly active (**6** organic), **40** calls, **25.0%** come back, as of 2026-12-15, blocks 1 to 10
//
// Read API: `Latest`, `History`, `MAUs`, `Badge`, `BadgeOn`, `Team`, `IsRegistered`, `SnapshotLine`, `SnapshotMethod`, `SnapshotTeam`.
