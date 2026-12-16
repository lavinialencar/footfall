// PKGPATH: gno.land/r/demo/main

// The mainnet walkthrough, on the team's own realm. Three demo wallets the
// team funded call it: 3 monthly actives, 0 organic, so the snapshot commits
// the empty wallets root. A round asking for 1 organic user refuses it. A
// round with a bar of 0 shows the dispute path: an attestor dispute holds the
// payout, the admin dismisses it with a public reason, and the prize is paid.
package main

import (
	"chain"
	"chain/banker"
	"testing"

	"gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/grants"
	footfall "gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/v5"
)

const (
	hash = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
	app  = "gno.land/r/demo/app"
	team = "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5"
)

func ugnot(a address) int64 { return banker.NewReadonlyBanker().GetCoins(a).AmountOf("ugnot") }

func main(cur realm) {
	admin := footfall.Admin
	testing.SetRealm(testing.NewUserRealm(admin))
	bar1 := grants.OpenRound(cross(cur), "Walkthrough A: bar of 1 organic user", 1, 0, 1000000)
	bar0 := grants.OpenRound(cross(cur), "Walkthrough B: bar of 0, payout path", 0, 0, 1000000)
	testing.IssueCoins(chain.PackageAddress("gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/grants"),
		chain.Coins{{"ugnot", 1500000}})
	grants.Fund(cross(cur), bar0, 1000000)
	testing.SkipHeights(1)

	footfall.Register(cross(cur), "onyx", app)
	footfall.SetTeam(cross(cur), "onyx", app, team)
	// 3 callers, all funded by the team: none of them is organic
	footfall.Attest(cross(cur), "onyx", app, 1, 124, "2026-12-16",
		3, 3, 3, 3, 0, 0, 0, -1, 333, "Visit:3:3", "footfall/0.2.0 net=onyx", hash)
	footfall.AttachRoot(cross(cur), "onyx", app, 124, footfall.EmptyWalletsRoot)
	grants.Enter(cross(cur), bar1, "onyx", app, admin)
	grants.Enter(cross(cur), bar0, "onyx", app, admin)

	println(grants.Check(bar1, "onyx", app))
	footfall.Dispute(cross(cur), "onyx", app, 124, "walkthrough of the dispute path")
	println(grants.Check(bar0, "onyx", app))
	footfall.DismissDispute(cross(cur), "onyx", app, 124, 0, "the dispute only showed that it blocks payout")
	println(grants.Check(bar0, "onyx", app))

	before := ugnot(admin)
	grants.Claim(cross(cur), bar0, "onyx", app)
	println("paid:", ugnot(admin)-before)
	println(grants.Check(bar1, "onyx", app))
}

// Output:
// false organic monthly active 0 is below 1
// false the snapshot ending at block 124 has 1 open dispute(s) from an attestor or proven on-chain
// true organic monthly active 0, snapshot ending at block 124
// paid: 1000000
// false organic monthly active 0 is below 1
