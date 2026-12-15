// PKGPATH: gno.land/r/demo/main

// Register and Attest emit the events the collector and indexers read.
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
		40, 12, 5, 9, 7, 6, 583, 250, 125, "Swap:30:10,Deposit:10:4", "footfall/0.2.0 net=onyx", hash)
	println(footfall.SnapshotLine("onyx", "gno.land/r/demo/app", 10))
}

// Output:
// 1 10 40 12 5 9 7 6 583 250 125 0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef false

// Events:
// [
//   {
//     "type": "FootfallRegistered",
//     "attrs": [
//       {
//         "key": "key",
//         "value": "onyx:gno.land/r/demo/app"
//       },
//       {
//         "key": "by",
//         "value": "g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt"
//       }
//     ],
//     "pkg_path": "gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/v5"
//   },
//   {
//     "type": "FootfallAttested",
//     "attrs": [
//       {
//         "key": "key",
//         "value": "onyx:gno.land/r/demo/app"
//       },
//       {
//         "key": "to",
//         "value": "10"
//       },
//       {
//         "key": "users",
//         "value": "12"
//       },
//       {
//         "key": "mau",
//         "value": "9"
//       },
//       {
//         "key": "hash",
//         "value": "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
//       }
//     ],
//     "pkg_path": "gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/v5"
//   }
// ]
