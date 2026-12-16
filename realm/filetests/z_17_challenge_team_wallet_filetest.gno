// PKGPATH: gno.land/r/demo/main

// The snapshot declares a team wallet, yet its committed wallet set counts that
// wallet as organic. Anyone proves it with a Merkle proof checked by the realm,
// and the realm disputes the snapshot itself: IsEligible turns false.
package main

import (
	"testing"

	footfall "gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/v5"
)

const (
	hash  = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
	team  = "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5"
	root  = "fab1b8a041485f57a5247f6f723dd5e33c48c29e1ec5c5223c86e405ebbb1a61"
	proof = "r9ca186d3ddf8e073990bc13b89b96b60e6a355ce3a889a1528862431b888209c"
)

func main(cur realm) {
	testing.SetRealm(testing.NewUserRealm(footfall.Admin))
	footfall.Register(cross(cur), "onyx", "gno.land/r/demo/app")
	footfall.SetTeam(cross(cur), "onyx", "gno.land/r/demo/app", team)
	footfall.Attest(cross(cur), "onyx", "gno.land/r/demo/app", 1, 10, "2026-12-15",
		40, 12, 5, 9, 7, 6, 583, 250, 125, "Swap:30:10", "footfall/0.2.0 net=onyx", hash)
	footfall.AttachRoot(cross(cur), "onyx", "gno.land/r/demo/app", 10, root)
	println(footfall.IsEligible("onyx", "gno.land/r/demo/app", 5, 0))

	testing.SetRealm(testing.NewUserRealm(address("g1w3jhxap3ta047h6lta047h6lta047h6l4mfnm7")))
	println(footfall.ProveCounted("onyx", "gno.land/r/demo/app", 10, team, proof))
	footfall.ChallengeTeamWallet(cross(cur), "onyx", "gno.land/r/demo/app", 10, team, proof)
	println(footfall.IsEligible("onyx", "gno.land/r/demo/app", 5, 0))
}

// Output:
// true organic monthly active 6, snapshot ending at block 10
// true
// false the snapshot ending at block 10 has 1 open dispute(s) from an attestor or proven on-chain
