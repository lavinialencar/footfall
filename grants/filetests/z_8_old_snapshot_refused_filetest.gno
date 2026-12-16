// PKGPATH: gno.land/r/demo/main

// Numbers measured before a round opened do not win it: the claim waits for a
// snapshot of blocks after the opening.
package main

import (
	"chain"
	"chain/banker"
	"testing"

	"gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/grants"
	footfall "gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/v5"
)

const (
	hash  = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
	app   = "gno.land/r/demo/app"
	payee = address("g1w3jhxap3ta047h6lta047h6lta047h6l4mfnm7")
)

// setup opens a round asking for 5 organic monthly actives and 20% week-1
// retention, reserves its prize money, then measures app on Footfall with 6
// and 25%, attaching the wallets root.
func setup(cur realm) int {
	testing.SetRealm(testing.NewUserRealm(footfall.Admin))
	id := grants.OpenRound(cross(cur), "Builder retention", 5, 200, 1000000)
	testing.IssueCoins(chain.PackageAddress("gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/grants"),
		chain.Coins{{"ugnot", 5000000}})
	grants.Fund(cross(cur), id, 1000000)
	testing.SkipHeights(1) // a prize needs a snapshot of blocks after the round opened
	footfall.Register(cross(cur), "onyx", app)
	footfall.SetTeam(cross(cur), "onyx", app, "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5")
	footfall.Attest(cross(cur), "onyx", app, 1, 124, "2026-12-15",
		40, 12, 5, 9, 7, 6, 583, 250, 125, "Swap:30:10", "footfall/0.2.0 net=onyx", hash)
	footfall.AttachRoot(cross(cur), "onyx", app, 124, hash)
	grants.Enter(cross(cur), id, "onyx", app, payee)
	return id
}

func ugnot(a address) int64 { return banker.NewReadonlyBanker().GetCoins(a).AmountOf("ugnot") }

func main(cur realm) {
	testing.SetRealm(testing.NewUserRealm(footfall.Admin))
	footfall.Register(cross(cur), "onyx", app)
	footfall.SetTeam(cross(cur), "onyx", app, "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5")
	footfall.Attest(cross(cur), "onyx", app, 1, 123, "2026-12-15",
		40, 12, 5, 9, 7, 6, 583, 250, 125, "Swap:30:10", "footfall/0.2.0 net=onyx", hash)
	footfall.AttachRoot(cross(cur), "onyx", app, 123, hash)
	testing.SkipHeights(1)
	id := grants.OpenRound(cross(cur), "Opened after the snapshot", 5, 0, 1000000)
	testing.IssueCoins(chain.PackageAddress("gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/grants"),
		chain.Coins{{"ugnot", 1000000}})
	grants.Fund(cross(cur), id, 1000000)
	grants.Enter(cross(cur), id, "onyx", app, payee)
	testing.SetRealm(testing.NewUserRealm(payee))
	grants.Claim(cross(cur), id, "onyx", app)
}

// Error:
// not eligible: the latest attested snapshot is older than this round, which opened at block 124: wait for a new measurement
