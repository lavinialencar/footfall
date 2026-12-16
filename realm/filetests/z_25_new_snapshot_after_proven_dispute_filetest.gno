// PKGPATH: gno.land/r/demo/main

// A dispute proven on-chain cannot be dismissed, and the attestor that signed
// the caught snapshot is suspended on that realm, so it cannot clear the
// dispute by publishing a newer snapshot. Another attestor's new measurement
// is judged on its own. The admin revokes the caught snapshot before it can
// reinstate the attestor, and the suspension stays on the page.
package main

import (
	"crypto/sha256"
	"encoding/hex"
	"strings"
	"testing"

	"gno.land/p/nt/testutils/v0"
	footfall "gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/v5"
)

const (
	hash = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
	app  = "gno.land/r/demo/app"
	team = "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5"
	user = "g1w3jhxap3ta047h6lta047h6lta047h6l4mfnm7"
)

var other = testutils.TestAddress("other")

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
	// the first snapshot wrongly counts the team wallet as organic
	root := hex.EncodeToString(node(leaf(team), leaf(user))) // team < user
	testing.SetRealm(testing.NewUserRealm(footfall.Admin))
	footfall.Register(cross(cur), "onyx", app)
	footfall.SetTeam(cross(cur), "onyx", app, team)
	footfall.Attest(cross(cur), "onyx", app, 1, 10, "2026-12-15",
		40, 12, 5, 9, 7, 2, 583, 250, 125, "Swap:30:10", "footfall/0.2.0 net=onyx", hash)
	footfall.AttachRoot(cross(cur), "onyx", app, 10, root)

	testing.SetRealm(testing.NewUserRealm(address(user)))
	footfall.ChallengeTeamWallet(cross(cur), "onyx", app, 10, team, "r"+hex.EncodeToString(leaf(user)))
	println(footfall.IsEligible("onyx", app, 1, 0))
	println(footfall.IsSuspended("onyx", app, footfall.Admin))

	// a second attestor remeasures without the team wallet
	testing.SetRealm(testing.NewUserRealm(footfall.Admin))
	footfall.SetAttestor(cross(cur), other, true)
	testing.SetRealm(testing.NewUserRealm(other))
	footfall.Attest(cross(cur), "onyx", app, 11, 20, "2026-12-16",
		40, 12, 5, 9, 7, 1, 583, 250, 125, "Swap:30:10", "footfall/0.2.0 net=onyx", hash)
	footfall.AttachRoot(cross(cur), "onyx", app, 20, hex.EncodeToString(leaf(user)))
	println(footfall.IsEligible("onyx", app, 1, 0))

	// the admin revokes the caught snapshot, then reinstates its attestor
	testing.SetRealm(testing.NewUserRealm(footfall.Admin))
	footfall.Revoke(cross(cur), "onyx", app, 10)
	footfall.Reinstate(cross(cur), "onyx", app, footfall.Admin, "snapshot 10 revoked; the collector now reads the team from the chain")
	println(footfall.IsSuspended("onyx", app, footfall.Admin))
	page := footfall.Render("onyx:" + app)
	println(strings.Contains(page, "**Disputed, proven on-chain**"))
	println(strings.Contains(page, "**Attestor suspended**"))
	println(strings.Contains(page, "when the admin reinstated it: snapshot 10 revoked"))
	footfall.DismissDispute(cross(cur), "onyx", app, 10, 0, "looks fine to me")
}

// Output:
// false the snapshot ending at block 10 has 1 open dispute(s) from an attestor or proven on-chain
// true
// true organic monthly active 1, snapshot ending at block 20
// false
// true
// true
// true

// Error:
// a dispute proven on-chain cannot be dismissed: revoke the snapshot instead
