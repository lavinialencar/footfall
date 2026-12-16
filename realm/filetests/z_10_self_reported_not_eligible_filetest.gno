// PKGPATH: gno.land/r/demo/main

// The owner of an address namespace can publish its own numbers, but
// self-reported numbers never make a realm eligible.
package main

import (
	"testing"

	footfall "gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/v5"
)

const hash = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"

func main(cur realm) {
	owner := address("g1w3jhxap3ta047h6lta047h6lta047h6l4mfnm7")
	app := "gno.land/r/g1w3jhxap3ta047h6lta047h6lta047h6l4mfnm7/app"
	testing.SetRealm(testing.NewUserRealm(owner))
	footfall.Register(cross(cur), "onyx", app)
	footfall.SetTeam(cross(cur), "onyx", app, "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5")
	footfall.Attest(cross(cur), "onyx", app, 1, 10, "2026-12-15",
		40, 12, 5, 9, 7, 6, 583, 250, 125, "Swap:30:10", "footfall/0.2.0 net=onyx", hash)
	println(footfall.Badge(app))
	println(footfall.IsEligible("onyx", app, 0, 0))
}

// Output:
// Footfall: **9** monthly active (**6** organic), **40** calls, **25.0%** come back, as of 2026-12-15, blocks 1 to 10, self-reported
// false only self-reported snapshots: no attestor has measured this realm
