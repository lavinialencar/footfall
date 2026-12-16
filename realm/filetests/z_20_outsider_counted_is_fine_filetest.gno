// PKGPATH: gno.land/r/demo/main

// Proving that an outside wallet was counted is not a contradiction: the
// challenge is refused and the snapshot stays eligible.
package main

import (
	"testing"

	footfall "gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/v5"
)

const (
	hash     = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
	team     = "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5"
	outsider = "g1w3jhxap3ta047h6lta047h6lta047h6l4mfnm7"
	root     = "fab1b8a041485f57a5247f6f723dd5e33c48c29e1ec5c5223c86e405ebbb1a61"
	proof    = "l62833b5ed562f833b9fdf636821adc3afd923e935b2351e98e011ffcabc4e20f"
)

func main(cur realm) {
	testing.SetRealm(testing.NewUserRealm(footfall.Admin))
	footfall.Register(cross(cur), "onyx", "gno.land/r/demo/app")
	footfall.SetTeam(cross(cur), "onyx", "gno.land/r/demo/app", team)
	footfall.Attest(cross(cur), "onyx", "gno.land/r/demo/app", 1, 10, "2026-12-15",
		40, 12, 5, 9, 7, 6, 583, 250, 125, "Swap:30:10", "footfall/0.2.0 net=onyx", hash)
	footfall.AttachRoot(cross(cur), "onyx", "gno.land/r/demo/app", 10, root)
	println(footfall.ProveCounted("onyx", "gno.land/r/demo/app", 10, outsider, proof))
	println(footfall.ProveCounted("onyx", "gno.land/r/demo/app", 9, outsider, proof))

	testing.SetRealm(testing.NewUserRealm(address(outsider)))
	footfall.ChallengeTeamWallet(cross(cur), "onyx", "gno.land/r/demo/app", 10, outsider, proof)
}

// Error:
// this wallet is not a team wallet of this snapshot, so counting it as organic is allowed
