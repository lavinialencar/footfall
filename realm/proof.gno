package footfall

// Wallet proofs: the attestor commits to the exact set of wallets it counted
// as organic monthly actives, as a Merkle root. Anyone can then prove, here,
// that a wallet is in that set, and if the wallet is one the snapshot itself
// says is the team's, the realm marks the snapshot disputed on its own: the
// contradiction is checked by code, so the admin cannot dismiss it.
//
// Encoding (collector/footfall.py builds the same tree):
//   - leaves are the organic monthly-active wallet addresses, deduplicated
//     and sorted as strings;
//   - leaf = SHA-256(0x00 || address as UTF-8);
//   - node = SHA-256(0x01 || left || right);
//   - each level pairs nodes left to right; an odd last node moves up unchanged;
//   - the root of an empty set is SHA-256("footfall-wallets-v1:empty");
//   - a proof lists the siblings from the leaf up, comma-separated, each one
//     "l" or "r" (the side the sibling sits on) and 64 hex characters.

import (
	"chain"
	"chain/runtime"
	"crypto/sha256"
	"encoding/hex"
	"strconv"
	"strings"
)

const (
	EventRootAttached = "FootfallRootAttached"
	EventChallenged   = "FootfallChallenged"
	maxProofSteps     = 32 // a tree of up to 2^32 wallets
)

// EmptyWalletsRoot is the root of a snapshot that counted no organic monthly
// active wallet.
var EmptyWalletsRoot = sumHex([]byte("footfall-wallets-v1:empty"))

// AttachRoot records the Merkle root of the wallets a snapshot counted as
// organic monthly actives. The address that published the snapshot, or an
// attestor that co-signed it, can attach it once, and only when organic
// numbers were measured. A co-signer that computed a different root is
// refused, so two attestors cannot commit the same numbers to two wallet sets.
// IsEligible refuses a snapshot without a root.
func AttachRoot(cur realm, network, path string, toHeight int64, root string) {
	caller := cur.Previous().Address()
	p := mustProject(network + ":" + path)
	i := snapshotIndex(p, toHeight)
	s := p.Snapshots[i]
	if caller != s.Attestor && !hasAddress(s.CoAttestors, caller) {
		panic("only the address that published this snapshot, or a co-signer, can attach its wallets root")
	}
	if s.Revoked {
		panic("this snapshot was revoked")
	}
	if s.WalletsRoot != "" && s.WalletsRoot != root {
		panic("differs from the wallets root already attached: run verify, then file a Dispute")
	}
	if s.WalletsRoot != "" {
		panic("this snapshot already has a wallets root")
	}
	if s.OrganicMAU == NA {
		panic("organic numbers were not measured for this snapshot, so there is no wallet set to commit to")
	}
	if !validHash(root) {
		panic("root must be 64 lowercase hex characters")
	}
	if (s.OrganicMAU == 0) != (root == EmptyWalletsRoot) {
		panic("the empty root goes with zero organic monthly actives, and only with it")
	}
	p.Snapshots[i].WalletsRoot = root
	chain.Emit(EventRootAttached, "key", p.Key(), "to", strconv.FormatInt(toHeight, 10), "root", root)
}

// SnapshotRoot returns the wallets root of the snapshot ending at toHeight
// (the live one, if a revoked one ends there too), or "" if none was attached.
func SnapshotRoot(network, path string, toHeight int64) string {
	p := mustProject(network + ":" + path)
	return p.Snapshots[snapshotIndex(p, toHeight)].WalletsRoot
}

// ProveCounted reports whether proof shows that wallet is one of the organic
// monthly actives the snapshot ending at toHeight counted. It answers false,
// without panicking, for a snapshot with no root and for a malformed proof.
func ProveCounted(network, path string, toHeight int64, wallet, proof string) bool {
	v := projects.Get(network + ":" + path)
	if v == nil {
		return false
	}
	i, ok := liveIndex(v.(*Project), toHeight)
	if !ok {
		return false
	}
	s := v.(*Project).Snapshots[i]
	return s.WalletsRoot != "" && checkProof(s.WalletsRoot, wallet, proof)
}

// liveIndex finds the snapshot that ends at toHeight and is not revoked.
func liveIndex(p *Project, toHeight int64) (int, bool) {
	for i := len(p.Snapshots) - 1; i >= 0; i-- {
		if p.Snapshots[i].ToHeight == toHeight && !p.Snapshots[i].Revoked {
			return i, true
		}
	}
	return 0, false
}

// ChallengeTeamWallet proves that a snapshot counted, as an organic user, a
// wallet the same snapshot treats as the team's: one of the team wallets
// stored with it, the namespace owner, or the realm's own address. If the
// proof holds, the realm files the dispute itself. A proven dispute cannot be
// dismissed by the admin, and it makes IsEligible answer false. Anyone can
// call it; one proven dispute per snapshot is enough.
func ChallengeTeamWallet(cur realm, network, path string, toHeight int64, wallet, proof string) {
	caller := cur.Previous().Address()
	p := mustProject(network + ":" + path)
	i, ok := liveIndex(p, toHeight)
	if !ok {
		panic("no live snapshot ends at block " + strconv.FormatInt(toHeight, 10))
	}
	s := p.Snapshots[i]
	if s.WalletsRoot == "" {
		panic("this snapshot has no wallets root to prove against")
	}
	for _, d := range s.Disputes {
		if d.Proven {
			panic("this snapshot already has a proven dispute")
		}
	}
	if !checkProof(s.WalletsRoot, wallet, proof) {
		panic("the proof does not show this wallet in the counted set")
	}
	if !isSnapshotTeam(p, s, wallet) {
		panic("this wallet is not a team wallet of this snapshot, so counting it as organic is allowed")
	}
	p.Snapshots[i].Disputes = append(p.Snapshots[i].Disputes, Objection{
		By:     caller,
		Height: runtime.ChainHeight(),
		Reason: "proven on-chain: team wallet " + wallet + " is counted as an organic monthly active",
		Proven: true,
	})
	chain.Emit(EventChallenged, "key", p.Key(), "to", strconv.FormatInt(toHeight, 10), "wallet", wallet, "by", caller.String())
}

func isSnapshotTeam(p *Project, s Snapshot, wallet string) bool {
	if wallet == "" {
		return false
	}
	if strings.Contains(","+s.Team+",", ","+wallet+",") {
		return true
	}
	if ns := namespaceAddress(p.Path); ns != "" && ns.String() == wallet {
		return true
	}
	return p.Network == HomeNetwork && chain.PackageAddress(p.Path).String() == wallet
}

func checkProof(root, wallet, proof string) bool {
	h := leafHash(wallet)
	if proof != "" {
		steps := strings.Split(proof, ",")
		if len(steps) > maxProofSteps {
			return false
		}
		for _, st := range steps {
			if len(st) != 65 || !validHash(st[1:]) {
				return false
			}
			sib, err := hex.DecodeString(st[1:])
			if err != nil {
				return false
			}
			switch st[0] {
			case 'l':
				h = nodeHash(sib, h)
			case 'r':
				h = nodeHash(h, sib)
			default:
				return false
			}
		}
	}
	return hex.EncodeToString(h) == root
}

func leafHash(wallet string) []byte {
	b := make([]byte, 0, len(wallet)+1)
	b = append(b, 0)
	b = append(b, wallet...)
	sum := sha256.Sum256(b)
	return sum[:]
}

func nodeHash(left, right []byte) []byte {
	b := make([]byte, 0, 65)
	b = append(b, 1)
	b = append(b, left...)
	b = append(b, right...)
	sum := sha256.Sum256(b)
	return sum[:]
}

func sumHex(b []byte) string {
	sum := sha256.Sum256(b)
	return hex.EncodeToString(sum[:])
}
