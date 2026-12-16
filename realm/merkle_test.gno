package footfall

import (
	"crypto/sha256"
	"encoding/hex"
	"strconv"
	"strings"
	"testing"

	"gno.land/p/nt/uassert/v0"
)

// Property tests for the wallets tree. buildTree is an independent,
// straightforward implementation of the encoding in proof.gno (sorted,
// deduplicated leaves; an odd last node moves up unchanged); every proof it
// produces must verify, and every tampered proof must not.

// wallets returns n distinct wallet-like strings, deliberately unsorted.
func wallets(seed string, n int) []string {
	out := make([]string, 0, n)
	for i := 0; i < n; i++ {
		sum := sha256.Sum256([]byte(seed + ":" + strconv.Itoa(i)))
		out = append(out, "g1"+hex.EncodeToString(sum[:])[:38])
	}
	return out
}

func sortedUnique(in []string) []string {
	out := make([]string, 0, len(in))
	for _, w := range in {
		i := 0
		for i < len(out) && out[i] < w {
			i++
		}
		if i < len(out) && out[i] == w {
			continue
		}
		out = append(out, "")
		copy(out[i+1:], out[i:])
		out[i] = w
	}
	return out
}

// buildTree returns the root and, for each sorted leaf, its proof.
func buildTree(in []string) (string, []string, []string) {
	leaves := sortedUnique(in)
	if len(leaves) == 0 {
		return EmptyWalletsRoot, nil, nil
	}
	level := make([][]byte, len(leaves))
	pos := make([]int, len(leaves)) // where each leaf's running node sits in the level
	steps := make([][]string, len(leaves))
	for i, w := range leaves {
		level[i] = leafHash(w)
		pos[i] = i
	}
	for len(level) > 1 {
		next := make([][]byte, 0, (len(level)+1)/2)
		for i := 0; i < len(level); i += 2 {
			if i+1 == len(level) {
				next = append(next, level[i])
				continue
			}
			next = append(next, nodeHash(level[i], level[i+1]))
		}
		for k := range leaves {
			p := pos[k]
			if p%2 == 0 && p+1 < len(level) {
				steps[k] = append(steps[k], "r"+hex.EncodeToString(level[p+1]))
			} else if p%2 == 1 {
				steps[k] = append(steps[k], "l"+hex.EncodeToString(level[p-1]))
			}
			pos[k] = p / 2
		}
		level = next
	}
	proofs := make([]string, len(leaves))
	for k := range leaves {
		proofs[k] = strings.Join(steps[k], ",")
	}
	return hex.EncodeToString(level[0]), leaves, proofs
}

// Every leaf of every tree from 1 to 64 wallets is provable, odd sizes included.
func TestEveryLeafProvable1To64(t *testing.T) {
	for n := 1; n <= 64; n++ {
		root, leaves, proofs := buildTree(wallets("all", n))
		for k, w := range leaves {
			if !checkProof(root, w, proofs[k]) {
				t.Fatalf("n=%d: leaf %d (%s) does not verify", n, k, w)
			}
		}
	}
}

// Input order and duplicates do not change the root: the attestor and any
// verifier get the same commitment from the same set.
func TestRootIgnoresOrderAndDuplicates(t *testing.T) {
	ws := wallets("order", 13)
	root, _, _ := buildTree(ws)
	rev := make([]string, 0, len(ws)*2)
	for i := len(ws) - 1; i >= 0; i-- {
		rev = append(rev, ws[i], ws[i])
	}
	again, leaves, _ := buildTree(rev)
	uassert.Equal(t, root, again)
	uassert.Equal(t, 13, len(leaves))
}

// With an odd count the last node moves up unchanged; it is never paired
// with a copy of itself (that would let a wallet be counted twice).
func TestOddLastNodeIsNotDuplicated(t *testing.T) {
	ws := sortedUnique(wallets("odd", 3))
	a, b, c := leafHash(ws[0]), leafHash(ws[1]), leafHash(ws[2])
	want := hex.EncodeToString(nodeHash(nodeHash(a, b), c))
	root, _, proofs := buildTree(ws)
	uassert.Equal(t, want, root)
	// the third wallet needs one step only
	uassert.Equal(t, 1, len(strings.Split(proofs[2], ",")))
	// the duplicating encoding gives a different root, and its proof fails here
	dup := hex.EncodeToString(nodeHash(nodeHash(a, b), nodeHash(c, c)))
	uassert.NotEqual(t, dup, root)
	uassert.False(t, checkProof(root, ws[2], "r"+hex.EncodeToString(c)+",l"+hex.EncodeToString(nodeHash(a, b))))
}

// A single wallet's root is its leaf hash, proven with an empty proof.
func TestSingleWalletTree(t *testing.T) {
	root, leaves, proofs := buildTree([]string{"g1only"})
	uassert.Equal(t, hex.EncodeToString(leafHash("g1only")), root)
	uassert.Equal(t, "", proofs[0])
	uassert.True(t, checkProof(root, leaves[0], ""))
	uassert.False(t, checkProof(root, "g1other", ""))
}

// Changing any single hex digit of any sibling breaks the proof.
func TestForgedSiblingRefused(t *testing.T) {
	for _, n := range []int{2, 3, 7, 16, 33} {
		root, leaves, proofs := buildTree(wallets("forge", n))
		for k, w := range leaves {
			p := []byte(proofs[k])
			// flip the last hex digit of the first sibling
			if p[64] == '0' {
				p[64] = '1'
			} else {
				p[64] = '0'
			}
			if checkProof(root, w, string(p)) {
				t.Fatalf("n=%d: forged proof for leaf %d verified", n, k)
			}
		}
	}
}

// Moving a sibling to the other side ("l" <-> "r") breaks the proof.
func TestSwappedSideRefused(t *testing.T) {
	for _, n := range []int{2, 5, 9, 32} {
		root, leaves, proofs := buildTree(wallets("swap", n))
		for k, w := range leaves {
			steps := strings.Split(proofs[k], ",")
			for s := range steps {
				alt := make([]string, len(steps))
				copy(alt, steps)
				if alt[s][0] == 'l' {
					alt[s] = "r" + alt[s][1:]
				} else {
					alt[s] = "l" + alt[s][1:]
				}
				if checkProof(root, w, strings.Join(alt, ",")) {
					t.Fatalf("n=%d leaf %d: step %d swapped and still verified", n, k, s)
				}
			}
		}
	}
}

// A proof belongs to one wallet: it does not prove a neighbour, and a wallet
// outside the set cannot be proven with any proof from the tree.
func TestProofIsBoundToItsWallet(t *testing.T) {
	root, leaves, proofs := buildTree(wallets("bound", 10))
	for k := range leaves {
		for j, w := range leaves {
			if j != k && checkProof(root, w, proofs[k]) {
				t.Fatalf("proof of leaf %d verified leaf %d", k, j)
			}
		}
		uassert.False(t, checkProof(root, "g1outsider", proofs[k]))
	}
}

// Steps applied in another order, a truncated proof or a padded one fail.
func TestProofOrderAndLengthMatter(t *testing.T) {
	root, leaves, proofs := buildTree(wallets("order2", 20))
	w, p := leaves[5], proofs[5]
	steps := strings.Split(p, ",")
	uassert.True(t, len(steps) >= 3)
	rev := make([]string, len(steps))
	for i := range steps {
		rev[len(steps)-1-i] = steps[i]
	}
	uassert.False(t, checkProof(root, w, strings.Join(rev, ",")))
	uassert.False(t, checkProof(root, w, strings.Join(steps[:len(steps)-1], ",")))
	uassert.False(t, checkProof(root, w, p+","+steps[0]))
	uassert.False(t, checkProof(root, w, p+","))
}

// Malformed steps are refused before any hashing: wrong side letter,
// uppercase or short hex, and more than 32 steps.
func TestMalformedProofRefused(t *testing.T) {
	root, leaves, proofs := buildTree(wallets("bad", 4))
	w, p := leaves[0], proofs[0]
	uassert.True(t, checkProof(root, w, p))
	uassert.False(t, checkProof(root, w, "x"+p[1:]))
	uassert.False(t, checkProof(root, w, p[:1]+strings.ToUpper(p[1:65])+p[65:]))
	uassert.False(t, checkProof(root, w, p[:64]+p[65:]))
	long := strings.TrimSuffix(strings.Repeat("r"+strings.Repeat("0", 64)+",", maxProofSteps+1), ",")
	uassert.False(t, checkProof(root, w, long))
}

// The empty set has its own root, which no wallet can be proven against.
func TestEmptyRootProvesNothing(t *testing.T) {
	root, leaves, _ := buildTree(nil)
	uassert.Equal(t, EmptyWalletsRoot, root)
	uassert.Equal(t, 0, len(leaves))
	uassert.False(t, checkProof(root, "g1anyone", ""))
}

// The on-chain path: a root attached to a snapshot proves every counted wallet
// through ProveCounted, for an odd-sized set.
func TestProveCountedOddTree(cur realm, t *testing.T) {
	app := path("oddtree")
	testing.SetRealm(testing.NewUserRealm(Admin))
	register(cur, app)
	attest(cur, app, 1, 10, 8, 6) // organicMAU = 5
	root, leaves, proofs := buildTree(wallets("onchain", 5))
	AttachRoot(cross(cur), net, app, 10, root)
	for k, w := range leaves {
		uassert.True(t, ProveCounted(net, app, 10, w, proofs[k]))
	}
	uassert.False(t, ProveCounted(net, app, 10, "g1outsider", proofs[0]))
}
