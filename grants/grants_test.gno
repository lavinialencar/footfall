package grants

import (
	"chain"
	"chain/banker"
	"testing"

	"gno.land/p/nt/testutils/v0"
	"gno.land/p/nt/uassert/v0"

	"gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/v5"
)

var (
	alice = testutils.TestAddress("alice")
	bob   = testutils.TestAddress("bob")
	here  = chain.PackageAddress("gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/grants")
)

const (
	net  = "onyx"
	hash = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
)

func balance(a address) int64 {
	return banker.NewReadonlyBanker().GetCoins(a).AmountOf("ugnot")
}

// measured registers a realm on Footfall, declares its team and publishes an
// attested snapshot with the given organic monthly actives and retention.
func measured(cur realm, path string, organicMAU, retention int64) {
	testing.SetRealm(testing.NewUserRealm(footfall.Admin))
	footfall.Register(cross(cur), net, path)
	footfall.SetTeam(cross(cur), net, path, bob.String())
	footfall.Attest(cross(cur), net, path, 1, 10, "2026-12-15",
		100, 40, 10, 30, 35, organicMAU, 800, retention, 100,
		"Swap:100:40", "footfall/0.2.0 net=onyx", hash)
}

// round opens a round asking for 20 organic monthly actives and 20% week-1
// retention, enters path with alice as payout, and funds the realm.
func round(cur realm, path string) int {
	testing.SetRealm(testing.NewUserRealm(footfall.Admin))
	id := OpenRound(cross(cur), "Builder retention", 20, 200, 500)
	Enter(cross(cur), id, net, path, alice)
	testing.IssueCoins(here, chain.Coins{{"ugnot", 1000}})
	return id
}

func TestClaimPaysARealmFootfallBacks(cur realm, t *testing.T) {
	app := "gno.land/r/demo/paid"
	measured(cur, app, 25, 300)
	id := round(cur, app)

	ok, why := Check(id, net, app)
	uassert.True(t, ok, why)

	before := balance(alice)
	testing.SetRealm(testing.NewUserRealm(alice))
	Claim(cross(cur), id, net, app)
	uassert.Equal(t, before+500, balance(alice))

	// a prize is paid once
	uassert.AbortsContains(t, cur, "already paid", func() { Claim(cross(cur), id, net, app) })
}

func TestDisputeBlocksThePayout(cur realm, t *testing.T) {
	app := "gno.land/r/demo/disputed"
	measured(cur, app, 25, 300)
	id := round(cur, app)

	testing.SetRealm(testing.NewUserRealm(bob))
	footfall.Dispute(cross(cur), net, app, 10, "my recount gives 12 organic users")

	testing.SetRealm(testing.NewUserRealm(alice))
	uassert.AbortsContains(t, cur, "1 open dispute", func() { Claim(cross(cur), id, net, app) })

	// once the admin dismisses the objection in public, the claim goes through
	testing.SetRealm(testing.NewUserRealm(footfall.Admin))
	footfall.DismissDispute(cross(cur), net, app, 10, 0, "recount used the wrong team list")
	testing.SetRealm(testing.NewUserRealm(alice))
	Claim(cross(cur), id, net, app)
}

func TestBelowTheBarIsRefused(cur realm, t *testing.T) {
	low := "gno.land/r/demo/fewusers"
	measured(cur, low, 8, 300)
	id := round(cur, low)
	testing.SetRealm(testing.NewUserRealm(alice))
	uassert.AbortsContains(t, cur, "organic monthly active 8 is below 20", func() { Claim(cross(cur), id, net, low) })

	churn := "gno.land/r/demo/churn"
	measured(cur, churn, 25, 50)
	id = round(cur, churn)
	testing.SetRealm(testing.NewUserRealm(alice))
	uassert.AbortsContains(t, cur, "week-1 retention 5.0% is below 20.0%", func() { Claim(cross(cur), id, net, churn) })
}

func TestSelfReportedNumbersNeverPay(cur realm, t *testing.T) {
	app := "gno.land/r/" + alice.String() + "/selfie"
	testing.SetRealm(testing.NewUserRealm(alice))
	footfall.Register(cross(cur), net, app)
	footfall.SetTeam(cross(cur), net, app, bob.String())
	footfall.Attest(cross(cur), net, app, 1, 10, "2026-12-15",
		100, 40, 10, 30, 35, 25, 800, 300, 100, "Swap:100:40", "footfall/0.2.0 net=onyx", hash)
	id := round(cur, app)
	testing.SetRealm(testing.NewUserRealm(alice))
	uassert.AbortsContains(t, cur, "only self-reported snapshots", func() { Claim(cross(cur), id, net, app) })
}

func TestOnlyThePayoutWalletOrTheRealmClaims(cur realm, t *testing.T) {
	app := "gno.land/r/demo/claimer"
	measured(cur, app, 25, 300)
	id := round(cur, app)

	testing.SetRealm(testing.NewUserRealm(bob))
	uassert.AbortsContains(t, cur, "only the payout wallet or the realm itself", func() { Claim(cross(cur), id, net, app) })
	testing.SetRealm(testing.NewCodeRealm("gno.land/r/demo/other"))
	uassert.AbortsContains(t, cur, "only the payout wallet or the realm itself", func() { Claim(cross(cur), id, net, app) })

	// the realm itself, from its own code, can claim; the prize still goes to alice
	before := balance(alice)
	testing.SetRealm(testing.NewCodeRealm(app))
	Claim(cross(cur), id, net, app)
	uassert.Equal(t, before+500, balance(alice))
}

func TestOnlyTheAdminRunsRounds(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(bob))
	uassert.AbortsContains(t, cur, "ownable", func() { OpenRound(cross(cur), "x", 1, 0, 1) })

	testing.SetRealm(testing.NewUserRealm(footfall.Admin))
	id := OpenRound(cross(cur), "Small", 1, 0, 100)
	uassert.AbortsContains(t, cur, "not registered on Footfall", func() {
		Enter(cross(cur), id, net, "gno.land/r/demo/unknown", alice)
	})
	uassert.AbortsContains(t, cur, "name must be", func() { OpenRound(cross(cur), "[x](y)", 1, 0, 1) })

	testing.SetRealm(testing.NewUserRealm(bob))
	uassert.AbortsContains(t, cur, "ownable", func() { CloseRound(cross(cur), id) })
	uassert.AbortsContains(t, cur, "ownable", func() { Withdraw(cross(cur), 1) })
}

func TestClosedRoundPaysNothing(cur realm, t *testing.T) {
	app := "gno.land/r/demo/late"
	measured(cur, app, 25, 300)
	id := round(cur, app)
	testing.SetRealm(testing.NewUserRealm(footfall.Admin))
	CloseRound(cross(cur), id)
	testing.SetRealm(testing.NewUserRealm(alice))
	uassert.AbortsContains(t, cur, "round is closed", func() { Claim(cross(cur), id, net, app) })
}
