// PKGPATH: gno.land/r/demo/main

// The realm page of a measured realm, with one open dispute. The dispute
// reason renders as plain text.
package main

import (
	"testing"

	footfall "gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/v5"
)

const hash = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"

func main(cur realm) {
	testing.SetRealm(testing.NewUserRealm(footfall.Admin))
	footfall.Register(cross(cur), "onyx", "gno.land/r/demo/app")
	footfall.SetTeam(cross(cur), "onyx", "gno.land/r/demo/app", "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5")
	footfall.Attest(cross(cur), "onyx", "gno.land/r/demo/app", 1, 10, "2026-12-15",
		40, 12, 5, 9, 7, 6, 583, 250, 125, "Swap:30:10,Deposit:10:4", "footfall/0.2.0 net=onyx", hash)
	testing.SetRealm(testing.NewUserRealm(address("g1w3jhxapjta047h6lta047h6lta047h6l4mfnm7")))
	footfall.Dispute(cross(cur), "onyx", "gno.land/r/demo/app", 10, "www.example.com ~~x~~ _y_")
	println(footfall.Render("onyx:gno.land/r/demo/app"))
}

// Output:
// # /r/demo/app
//
// `gno.land/r/demo/app` on **onyx**, registered at block 123
//
// Team declared on-chain by `g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt`: 1 wallet(s).
//
// ## Latest (2026-12-15)
//
// | Metric | Value |
// |---|---|
// | Calls | 40 |
// | Unique callers | 12 |
// | Monthly active | 9 |
// | Weekly active | 5 |
// | Organic monthly active | 6 |
// | Organic share of calls | 58.3% |
// | Week-1 retention | 25.0% |
// | Busiest wallet's share of calls | 12.5% |
// | Trend (monthly active, last snapshots) | new |
// | Confirmations (outside the team) | 0 |
//
// ## Milestone check: Gnome Tavern Builder Retention Prize
//
// Latest snapshot, organic only: team wallets and wallets they funded are left out. Unique addresses and calls are counted within the snapshot's range; the prize counts transactions, and one transaction can carry several calls.
//
// | Requirement | This realm | Month 3 | Month 6 |
// |---|---|---|---|
// | Runs on mainnet | no | not yet | not yet |
// | Unique addresses | 7 | not yet 50 | not yet 100 |
// | Direct calls to the realm | 23 | not yet 500 | not yet 1,500 |
// | Monthly active addresses | 6 | not yet 20 | not yet 50 |
//
// ## Functions
//
// | Function | Calls | Callers |
// |---|---|---|
// | `Swap` | 30 | 10 |
// | `Deposit` | 10 | 4 |
//
// ## History
//
// | Date | Blocks | Monthly active | Organic | Week-1 retention | Confirmed | Disputes |
// |---|---|---|---|---|---|---|
// | 2026-12-15 | 1 to 10 | 9 | 6 | 25.0% | 0 | 1 |
//
// **Disputed** (2026-12-15) by `g1w3jhxapjta047h6lta047h6lta047h6l4mfnm7`: www\.example\.com \~\~x\~\~ \_y\_. Shown here; an attestor checks it.
//
// ## Verify
//
// Input hash `0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef`, method `footfall/0.2.0 net=onyx`, attested by `g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt`.
//
//     python3 collector/footfall.py verify gno.land/r/demo/app --network onyx --registry onyx --to-height 10
//
// The collector recomputes the snapshot from the public indexer and compares every number and the hash. If it prints `MATCH`, it also prints a `Confirm` call with the hash it computed; signing it puts your statement on this page. A confirmation is a public, signed claim, not a proof. If it does not match, call `Dispute("onyx", "gno.land/r/demo/app", 10, "reason")`.
//
// From a wallet in gnoweb: [Confirm this snapshot](/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/v5$help&func=Confirm&network=onyx&path=gno.land%2Fr%2Fdemo%2Fapp&toHeight=10) (paste the hash `verify` printed) or [Dispute it](/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/v5$help&func=Dispute&network=onyx&path=gno.land%2Fr%2Fdemo%2Fapp&toHeight=10).
//
// [Back to all realms](/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/v5)
