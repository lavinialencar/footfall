// PKGPATH: gno.land/r/demo/main

// A realm with published snapshots cannot be unregistered: its numbers and
// disputes stay on-chain. The admin can only hide it, with a reason.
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
		40, 12, 5, 9, -1, -1, -1, 250, 125, "Swap:30:10", "footfall/0.2.0 net=onyx", hash)
	footfall.Unregister(cross(cur), "onyx", "gno.land/r/demo/app")
}

// Error:
// this realm has published snapshots: use Hide instead
