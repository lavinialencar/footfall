// PKGPATH: gno.land/r/demo/main

// Every refusal from IsEligible says why, in plain text.
package main

import (
	"testing"

	footfall "gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/v5"
)

const hash = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"

func main(cur realm) {
	println(footfall.IsEligible("onyx", "gno.land/r/demo/none", 0, 0))
	testing.SetRealm(testing.NewUserRealm(footfall.Admin))
	footfall.Register(cross(cur), "onyx", "gno.land/r/demo/app")
	println(footfall.IsEligible("onyx", "gno.land/r/demo/app", 0, 0))
	footfall.Attest(cross(cur), "onyx", "gno.land/r/demo/app", 1, 10, "2026-12-15",
		40, 12, 5, 9, -1, -1, -1, -1, 125, "Swap:30:10", "footfall/0.2.0 net=onyx", hash)
	println(footfall.IsEligible("onyx", "gno.land/r/demo/app", 0, 0))
	footfall.SetTeam(cross(cur), "onyx", "gno.land/r/demo/app", "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5")
	footfall.Attest(cross(cur), "onyx", "gno.land/r/demo/app", 11, 20, "2026-12-16",
		40, 12, 5, 9, 7, 6, 583, -1, 125, "Swap:30:10", "footfall/0.2.0 net=onyx", hash)
	println(footfall.IsEligible("onyx", "gno.land/r/demo/app", 10, 0))
	println(footfall.IsEligible("onyx", "gno.land/r/demo/app", 5, 200))
	println(footfall.IsEligible("onyx", "gno.land/r/demo/app", 5, 0))
	footfall.AttachRoot(cross(cur), "onyx", "gno.land/r/demo/app", 20, hash)
	println(footfall.IsEligible("onyx", "gno.land/r/demo/app", 5, 0))
	footfall.Revoke(cross(cur), "onyx", "gno.land/r/demo/app", 20)
	println(footfall.IsEligible("onyx", "gno.land/r/demo/app", 0, 0))
	footfall.Hide(cross(cur), "onyx", "gno.land/r/demo/app", "registered by mistake")
	println(footfall.IsEligible("onyx", "gno.land/r/demo/app", 0, 0))
}

// Output:
// false not registered on onyx
// false no snapshot yet
// false team not declared, so organic users are unknown
// false organic monthly active 6 is below 10
// false week-1 retention is not measured yet
// false no wallets root attached to the snapshot ending at block 20, so the counted wallets cannot be challenged
// true organic monthly active 6, snapshot ending at block 20
// false team not declared, so organic users are unknown
// false hidden from the leaderboard: registered by mistake
