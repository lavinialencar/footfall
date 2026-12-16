// PKGPATH: gno.land/r/demo/main

// Anyone can rebuild a wallet proof from the published encoding, with nothing
// but SHA-256: three wallets, the odd last one moves up unchanged. A tree that
// duplicates the odd node instead gives a root the realm does not accept.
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
	a, b, c := "g1aaa", "g1bbb", "g1ccc" // already sorted
	ab := node(leaf(a), leaf(b))
	root := hex.EncodeToString(node(ab, leaf(c)))

	testing.SetRealm(testing.NewUserRealm(footfall.Admin))
	footfall.Register(cross(cur), "onyx", app)
	footfall.SetTeam(cross(cur), "onyx", app, "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5")
	footfall.Attest(cross(cur), "onyx", app, 1, 10, "2026-12-15",
		40, 12, 5, 9, 7, 3, 583, 250, 125, "Swap:30:10", "footfall/0.2.0 net=onyx", hash)
	footfall.AttachRoot(cross(cur), "onyx", app, 10, root)

	println(footfall.ProveCounted("onyx", app, 10, a, "r"+hex.EncodeToString(leaf(b))+",r"+hex.EncodeToString(leaf(c))))
	println(footfall.ProveCounted("onyx", app, 10, b, "l"+hex.EncodeToString(leaf(a))+",r"+hex.EncodeToString(leaf(c))))
	println(footfall.ProveCounted("onyx", app, 10, c, "l"+hex.EncodeToString(ab)))
	// the duplicating encoding needs one more step for c, and fails here
	println(footfall.ProveCounted("onyx", app, 10, c, "r"+hex.EncodeToString(leaf(c))+",l"+hex.EncodeToString(ab)))
	// a's proof does not prove b
	println(footfall.ProveCounted("onyx", app, 10, b, "r"+hex.EncodeToString(leaf(b))+",r"+hex.EncodeToString(leaf(c))))
}

// Output:
// true
// true
// true
// false
// false
