// PKGPATH: gno.land/r/demo/main

// Ten throwaway addresses disputing a snapshot cannot stop a payout, and
// filling the dispute cap does not lock out an attestor: its dispute still
// lands and blocks IsEligible.
package main

import (
	"testing"

	"gno.land/p/nt/testutils/v0"

	footfall "gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/v5"
)

const (
	hash = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
	app  = "gno.land/r/demo/app"
)

func main(cur realm) {
	testing.SetRealm(testing.NewUserRealm(footfall.Admin))
	footfall.Register(cross(cur), "onyx", app)
	footfall.SetTeam(cross(cur), "onyx", app, "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5")
	footfall.Attest(cross(cur), "onyx", app, 1, 10, "2026-12-15",
		40, 12, 5, 9, 7, 6, 583, 250, 125, "Swap:30:10", "footfall/0.2.0 net=onyx", hash)
	footfall.AttachRoot(cross(cur), "onyx", app, 10, hash)

	for i := 0; i < 10; i++ {
		testing.SetRealm(testing.NewUserRealm(testutils.TestAddress("sybil" + string(rune('a'+i)))))
		footfall.Dispute(cross(cur), "onyx", app, 10, "nope")
	}
	println(footfall.IsEligible("onyx", app, 5, 200))

	auditor := testutils.TestAddress("auditor")
	testing.SetRealm(testing.NewUserRealm(footfall.Admin))
	footfall.SetAttestor(cross(cur), auditor, true)
	testing.SetRealm(testing.NewUserRealm(auditor))
	footfall.Dispute(cross(cur), "onyx", app, 10, "verify gives another hash")
	println(footfall.IsEligible("onyx", app, 5, 200))
	println(footfall.OrganicSummary("onyx", app))
}

// Output:
// true organic monthly active 6, snapshot ending at block 10
// false the snapshot ending at block 10 has 1 open dispute(s) from an attestor or proven on-chain
// to=10 date=2026-12-15 organicMAU=6 organicUsers=7 retentionW1=250 openDisputes=11 blockingDisputes=1 confirmations=0 root=yes
