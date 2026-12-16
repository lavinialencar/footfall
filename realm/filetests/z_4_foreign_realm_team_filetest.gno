// PKGPATH: gno.land/r/demo/main

// A realm under a named namespace registers itself and declares its team
// from its own code. Another realm cannot overwrite that team.
package main

import (
	"testing"

	footfall "gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/v5"
)

const hash = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"

func main(cur realm) {
	testing.SetRealm(testing.NewCodeRealm("gno.land/r/gnoswap/pool"))
	footfall.Register(cross(cur), "onyx", "gno.land/r/gnoswap/pool")
	footfall.SetTeam(cross(cur), "onyx", "gno.land/r/gnoswap/pool", "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5")
	println(footfall.Team("onyx", "gno.land/r/gnoswap/pool"))
	testing.SetRealm(testing.NewCodeRealm("gno.land/r/evil/bot"))
	footfall.SetTeam(cross(cur), "onyx", "gno.land/r/gnoswap/pool", "")
}

// Error:
// only an attestor or the namespace owner can set the team of gno.land/r/gnoswap/pool
