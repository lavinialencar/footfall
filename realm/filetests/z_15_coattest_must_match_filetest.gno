// PKGPATH: gno.land/r/demo/main

// A second attestor co-signs a snapshot only if it computed the same
// numbers. One more call than the published snapshot is refused.
package main

import (
	"testing"

	footfall "gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/v5"
)

const hash = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"

func main(cur realm) {
	second := address("g1w3jhxap3ta047h6lta047h6lta047h6l4mfnm7")
	testing.SetRealm(testing.NewUserRealm(footfall.Admin))
	footfall.SetAttestor(cross(cur), second, true)
	footfall.Register(cross(cur), "onyx", "gno.land/r/demo/app")
	footfall.Attest(cross(cur), "onyx", "gno.land/r/demo/app", 1, 10, "2026-12-15",
		40, 12, 5, 9, -1, -1, -1, 250, 125, "Swap:30:10", "footfall/0.2.0 net=onyx", hash)
	testing.SetRealm(testing.NewUserRealm(second))
	footfall.Attest(cross(cur), "onyx", "gno.land/r/demo/app", 1, 10, "2026-12-15",
		41, 12, 5, 9, -1, -1, -1, 250, 125, "Swap:30:10", "footfall/0.2.0 net=onyx", hash)
}

// Error:
// differs from the published snapshot for this range: run verify, then file a Dispute
