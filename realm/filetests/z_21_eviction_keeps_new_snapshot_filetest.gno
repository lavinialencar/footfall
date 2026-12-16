// PKGPATH: gno.land/r/demo/main

// Disputing all 52 stored snapshots cannot freeze a realm's history: the
// next snapshot is kept, and the oldest disputed one makes room for it.
package main

import (
	"testing"

	footfall "gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/v5"
)

const (
	hash     = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
	app      = "gno.land/r/demo/app"
	stranger = address("g1w3jhxap3ta047h6lta047h6lta047h6l4mfnm7")
)

func attest(cur realm, from, to int64) {
	testing.SetRealm(testing.NewUserRealm(footfall.Admin))
	footfall.Attest(cross(cur), "onyx", app, from, to, "2026-12-15",
		40, 12, 5, 9, 7, 6, 583, 250, 125, "Swap:30:10", "footfall/0.2.0 net=onyx", hash)
}

func main(cur realm) {
	testing.SkipHeights(1000)
	testing.SetRealm(testing.NewUserRealm(footfall.Admin))
	footfall.Register(cross(cur), "onyx", app)
	for i := int64(1); i <= footfall.MaxSnapshots; i++ {
		attest(cur, i*10-9, i*10)
		testing.SetRealm(testing.NewUserRealm(stranger))
		footfall.Dispute(cross(cur), "onyx", app, i*10, "x")
	}
	attest(cur, 521, 530)
	s, _ := footfall.Latest("onyx", app)
	h := footfall.History("onyx", app, 100)
	println("latest ends at", s.ToHeight)
	println("stored", len(h), "oldest ends at", h[0].ToHeight)
}

// Output:
// latest ends at 530
// stored 52 oldest ends at 20
