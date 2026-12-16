// PKGPATH: gno.land/r/demo/main

// An attestor's dispute holds the payout; the admin dismisses it with a public
// reason, and the same snapshot pays. The reason stays on the realm's page.
package main

import (
	"chain"
	"chain/banker"
	"strings"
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
	id := setup(cur)
	auditor := address("g1u7y667z64x2h7vc6fmpcprgey4ck233jaww9zq")
	footfall.SetAttestor(cross(cur), auditor, true)
	testing.SetRealm(testing.NewUserRealm(auditor))
	footfall.Dispute(cross(cur), "onyx", app, 124, "my recount gives 3 organic users")
	println(grants.Check(id, "onyx", app))

	testing.SetRealm(testing.NewUserRealm(footfall.Admin))
	footfall.DismissDispute(cross(cur), "onyx", app, 124, 0, "the recount left out week 1")
	println(grants.Check(id, "onyx", app))
	testing.SetRealm(testing.NewUserRealm(payee))
	grants.Claim(cross(cur), id, "onyx", app)
	println("paid:", ugnot(payee))
	println(strings.Contains(footfall.Render("onyx:"+app), "Dismissed by the admin: the recount left out week 1"))
}

// Output:
// false the snapshot ending at block 124 has 1 open dispute(s) from an attestor or proven on-chain
// true organic monthly active 6, snapshot ending at block 124
// paid: 1000000
// true
