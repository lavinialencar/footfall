// PKGPATH: gno.land/r/demo/main

// An attestor's dispute blocks payouts until the admin dismisses it, and a
// dismissal needs a public reason that stays on the realm's page.
package main

import (
	"strings"
	"testing"

	footfall "gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/v5"
)

const (
	hash = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
	app  = "gno.land/r/demo/app"
)

func main(cur realm) {
	testing.SetRealm(testing.NewUserRealm(footfall.Admin))
	footfall.Register(cross(cur), "onyx", app)
	footfall.SetTeam(cross(cur), "onyx", app, "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5")
	footfall.Attest(cross(cur), "onyx", app, 1, 10, "2026-12-15",
		40, 12, 5, 9, 7, 6, 583, 250, 125, "Swap:30:10", "footfall/0.2.0 net=onyx", hash)
	footfall.AttachRoot(cross(cur), "onyx", app, 10, hash)
	auditor := address("g1u7y667z64x2h7vc6fmpcprgey4ck233jaww9zq")
	footfall.SetAttestor(cross(cur), auditor, true)

	testing.SetRealm(testing.NewUserRealm(auditor))
	footfall.Dispute(cross(cur), "onyx", app, 10, "my recount gives 3 organic users")
	println(footfall.IsEligible("onyx", app, 5, 0))

	testing.SetRealm(testing.NewUserRealm(footfall.Admin))
	footfall.DismissDispute(cross(cur), "onyx", app, 10, 0, "the recount used a 7 day window")
	println(footfall.IsEligible("onyx", app, 5, 0))
	page := footfall.Render("onyx:" + app)
	println(strings.Contains(page, "my recount gives 3 organic users"))
	println(strings.Contains(page, "Dismissed by the admin: the recount used a 7 day window"))
	footfall.DismissDispute(cross(cur), "onyx", app, 10, 0, "")
}

// Output:
// false the snapshot ending at block 10 has 1 open dispute(s) from an attestor or proven on-chain
// true organic monthly active 6, snapshot ending at block 10
// true
// true

// Error:
// reason must be 1 to 200 characters, no markdown or links
