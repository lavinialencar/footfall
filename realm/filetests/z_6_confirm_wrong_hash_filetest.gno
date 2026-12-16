// PKGPATH: gno.land/r/demo/main

// A confirmation must carry the hash the snapshot was published with.
package main

import (
	"testing"

	footfall "gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/v5"
)

const hash = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"

func main(cur realm) {
	testing.SetRealm(testing.NewUserRealm(footfall.Admin))
	footfall.Register(cross(cur), "onyx", "gno.land/r/demo/app")
	footfall.Attest(cross(cur), "onyx", "gno.land/r/demo/app", 1, 10, "2026-12-15",
		40, 12, 5, 9, 7, 6, 583, 250, 125, "Swap:30:10", "footfall/0.2.0 net=onyx", hash)
	testing.SetRealm(testing.NewUserRealm(address("g1w3jhxap3ta047h6lta047h6lta047h6l4mfnm7")))
	footfall.Confirm(cross(cur), "onyx", "gno.land/r/demo/app", 10,
		"ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff")
}

// Error:
// hash does not match this snapshot: file a Dispute instead
