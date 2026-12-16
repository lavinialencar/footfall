// PKGPATH: gno.land/r/demo/main

// One open dispute on the latest snapshot stops the payment, with the reason.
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

// setup measures app on Footfall with 6 organic monthly actives and 25%
// week-1 retention, then opens a round asking for 5 and 20% and funds it.
func setup(cur realm) int {
	testing.SetRealm(testing.NewUserRealm(footfall.Admin))
	footfall.Register(cross(cur), "onyx", app)
	footfall.SetTeam(cross(cur), "onyx", app, "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5")
	footfall.Attest(cross(cur), "onyx", app, 1, 10, "2026-12-15",
		40, 12, 5, 9, 7, 6, 583, 250, 125, "Swap:30:10", "footfall/0.2.0 net=onyx", hash)
	id := grants.OpenRound(cross(cur), "Builder retention", 5, 200, 1000000)
	grants.Enter(cross(cur), id, "onyx", app, payee)
	testing.IssueCoins(chain.PackageAddress("gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/grants"),
		chain.Coins{{"ugnot", 5000000}})
	return id
}

func ugnot(a address) int64 { return banker.NewReadonlyBanker().GetCoins(a).AmountOf("ugnot") }

func main(cur realm) {
	id := setup(cur)
	testing.SetRealm(testing.NewUserRealm(address("g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5")))
	footfall.Dispute(cross(cur), "onyx", app, 10, "my recount gives 3 organic users")
	testing.SetRealm(testing.NewUserRealm(payee))
	grants.Claim(cross(cur), id, "onyx", app)
}

// Error:
// not eligible: the snapshot ending at block 10 has 1 open dispute(s)
