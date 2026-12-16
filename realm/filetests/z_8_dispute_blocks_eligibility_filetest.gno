// PKGPATH: gno.land/r/demo/main

// A dispute has a consequence: IsEligible refuses the realm until the admin
// dismisses the objection with a public reason.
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
	println(footfall.IsEligible("onyx", "gno.land/r/demo/app", 5, 200))

	testing.SetRealm(testing.NewUserRealm(address("g1w3jhxap3ta047h6lta047h6lta047h6l4mfnm7")))
	footfall.Dispute(cross(cur), "onyx", "gno.land/r/demo/app", 10, "my recount gives 4 organic users")
	println(footfall.IsEligible("onyx", "gno.land/r/demo/app", 5, 200))

	testing.SetRealm(testing.NewUserRealm(footfall.Admin))
	footfall.DismissDispute(cross(cur), "onyx", "gno.land/r/demo/app", 10, 0, "recount left out block 9")
	println(footfall.IsEligible("onyx", "gno.land/r/demo/app", 5, 200))
}

// Output:
// true organic monthly active 6, snapshot ending at block 10
// false the snapshot ending at block 10 has 1 open dispute(s)
// true organic monthly active 6, snapshot ending at block 10
