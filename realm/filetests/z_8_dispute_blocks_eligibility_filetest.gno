// PKGPATH: gno.land/r/demo/main

// A dispute from any address shows on the page but does not stop a payout,
// so it cannot be used to veto one. A dispute from an attestor does: IsEligible
// refuses the realm until the admin dismisses it with a public reason.
package main

import (
	"testing"

	footfall "gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/v5"
)

const (
	hash     = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
	app      = "gno.land/r/demo/app"
	stranger = address("g1w3jhxap3ta047h6lta047h6lta047h6l4mfnm7")
	auditor  = address("g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5")
)

func main(cur realm) {
	testing.SetRealm(testing.NewUserRealm(footfall.Admin))
	footfall.SetAttestor(cross(cur), auditor, true)
	footfall.Register(cross(cur), "onyx", app)
	footfall.SetTeam(cross(cur), "onyx", app, "g1u7y667z64x2h7vc6fmpcprgey4ck233jaww9zq")
	footfall.Attest(cross(cur), "onyx", app, 1, 10, "2026-12-15",
		40, 12, 5, 9, 7, 6, 583, 250, 125, "Swap:30:10", "footfall/0.2.0 net=onyx", hash)
	footfall.AttachRoot(cross(cur), "onyx", app, 10, hash)
	println(footfall.IsEligible("onyx", app, 5, 200))

	testing.SetRealm(testing.NewUserRealm(stranger))
	footfall.Dispute(cross(cur), "onyx", app, 10, "my recount gives 4 organic users")
	println(footfall.IsEligible("onyx", app, 5, 200))

	testing.SetRealm(testing.NewUserRealm(auditor))
	footfall.Dispute(cross(cur), "onyx", app, 10, "rerun of verify gives another hash")
	println(footfall.IsEligible("onyx", app, 5, 200))

	testing.SetRealm(testing.NewUserRealm(footfall.Admin))
	footfall.DismissDispute(cross(cur), "onyx", app, 10, 1, "the rerun used another block range")
	println(footfall.IsEligible("onyx", app, 5, 200))
	println(footfall.OrganicSummary("onyx", app))
}

// Output:
// true organic monthly active 6, snapshot ending at block 10
// true organic monthly active 6, snapshot ending at block 10
// false the snapshot ending at block 10 has 1 open dispute(s) from an attestor or proven on-chain
// true organic monthly active 6, snapshot ending at block 10
// to=10 date=2026-12-15 organicMAU=6 organicUsers=7 retentionW1=250 openDisputes=1 blockingDisputes=0 confirmations=0 root=yes
