// PKGPATH: gno.land/r/demo/main

// The measured realm cannot confirm its own snapshot from its code.
package main

import (
	"testing"

	footfall "gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/v5"
)

const hash = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"

func main(cur realm) {
	testing.SetRealm(testing.NewUserRealm(footfall.Admin))
	footfall.Register(cross(cur), "onyx", "gno.land/r/gnoswap/pool")
	footfall.Attest(cross(cur), "onyx", "gno.land/r/gnoswap/pool", 1, 10, "2026-12-15",
		40, 12, 5, 9, -1, -1, -1, 250, 125, "Swap:30:10", "footfall/0.2.0 net=onyx", hash)
	testing.SetRealm(testing.NewCodeRealm("gno.land/r/gnoswap/pool"))
	footfall.Confirm(cross(cur), "onyx", "gno.land/r/gnoswap/pool", 10, hash)
}

// Error:
// the attestor, the owner and the team cannot confirm this snapshot
