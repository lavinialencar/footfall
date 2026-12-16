// PKGPATH: gno.land/r/demo/main

// An owner cannot flood its history with tiny self-reported ranges.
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
	footfall.Attest(cross(cur), "onyx", app, 1, 10, "2026-12-15",
		40, 12, 5, 9, -1, -1, -1, 250, 125, "Swap:30:10", "footfall/0.2.0 net=onyx", hash)
	footfall.Attest(cross(cur), "onyx", app, 11, 20, "2026-12-15",
		40, 12, 5, 9, -1, -1, -1, 250, 125, "Swap:30:10", "footfall/0.2.0 net=onyx", hash)
}

// Error:
// a self-reported snapshot must end at least 10000 blocks after the previous one
