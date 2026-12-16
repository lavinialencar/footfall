// PKGPATH: gno.land/r/demo/main

// After a proof catches its snapshot, the attestor that signed it cannot
// publish a newer snapshot of the same realm: the proven dispute is not
// cleared by measuring again. The admin is an attestor like any other here.
package main

import (
	"crypto/sha256"
	"encoding/hex"
	"testing"

	footfall "gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/v5"
)

const (
	hash = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
	app  = "gno.land/r/demo/app"
	team = "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5"
	user = "g1w3jhxap3ta047h6lta047h6lta047h6l4mfnm7"
)

func leaf(w string) []byte {
	s := sha256.Sum256(append([]byte{0}, w...))
	return s[:]
}

func node(l, r []byte) []byte {
	b := append([]byte{1}, l...)
	s := sha256.Sum256(append(b, r...))
	return s[:]
}

func main(cur realm) {
	root := hex.EncodeToString(node(leaf(team), leaf(user))) // team < user
	testing.SetRealm(testing.NewUserRealm(footfall.Admin))
	footfall.Register(cross(cur), "onyx", app)
	footfall.SetTeam(cross(cur), "onyx", app, team)
	footfall.Attest(cross(cur), "onyx", app, 1, 10, "2026-12-15",
		40, 12, 5, 9, 7, 2, 583, 250, 125, "Swap:30:10", "footfall/0.2.0 net=onyx", hash)
	footfall.AttachRoot(cross(cur), "onyx", app, 10, root)

	testing.SetRealm(testing.NewUserRealm(address(user)))
	footfall.ChallengeTeamWallet(cross(cur), "onyx", app, 10, team, "r"+hex.EncodeToString(leaf(user)))

	testing.SetRealm(testing.NewUserRealm(footfall.Admin))
	footfall.Attest(cross(cur), "onyx", app, 11, 20, "2026-12-16",
		40, 12, 5, 9, 7, 1, 583, 250, 125, "Swap:30:10", "footfall/0.2.0 net=onyx", hash)
}

// Error:
// suspended from attesting this realm after a proven dispute: the admin must revoke that snapshot and call Reinstate
