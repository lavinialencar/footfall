// PKGPATH: gno.land/r/demo/main

// History keeps 52 snapshots. Filling it evicts the oldest undisputed one,
// so an objection can never be pushed out by new snapshots.
package main

import (
	"testing"

	footfall "gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/v5"
)

const hash = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"

func main(cur realm) {
	testing.SetRealm(testing.NewUserRealm(footfall.Admin))
	footfall.Register(cross(cur), "onyx", "gno.land/r/demo/app")
	footfall.Attest(cross(cur), "onyx", "gno.land/r/demo/app", 1, 1, "2026-12-15",
		4, 2, 1, 2, -1, -1, -1, 250, 500, "Swap:4:2", "footfall/0.2.0 net=onyx", hash)
	testing.SetRealm(testing.NewUserRealm(address("g1w3jhxap3ta047h6lta047h6lta047h6l4mfnm7")))
	footfall.Dispute(cross(cur), "onyx", "gno.land/r/demo/app", 1, "the first range is wrong")
	testing.SetRealm(testing.NewUserRealm(footfall.Admin))
	for h := int64(2); h <= 60; h++ {
		footfall.Attest(cross(cur), "onyx", "gno.land/r/demo/app", h, h, "2026-12-15",
			4, 2, 1, 2, -1, -1, -1, 250, 500, "Swap:4:2", "footfall/0.2.0 net=onyx", hash)
	}
	all := footfall.History("onyx", "gno.land/r/demo/app", 100)
	println(len(all), "snapshots kept")
	println("oldest ends at block", all[0].ToHeight, "with", len(all[0].Disputes), "dispute")
	println("next ends at block", all[1].ToHeight)
}

// Output:
// 52 snapshots kept
// oldest ends at block 1 with 1 dispute
// next ends at block 10
