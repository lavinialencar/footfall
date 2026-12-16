#!/bin/sh
# Runs every Footfall test. The realms import each other and gno.land/p
# packages, so they are tested inside a temporary copy of gno's examples tree,
# where those imports resolve without a network. The walletset package is
# tested on its own too.
set -e
here=$(cd "$(dirname "$0")/.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
# The realm embeds the walletset package: same code below the package clause.
for f in walletset.gno walletset_test.gno; do
  sed '1,/^package /d' "$here/walletset/$f" > "$work/a"
  sed '1,/^package /d' "$here/realm/$f" > "$work/b"
  if ! cmp -s "$work/a" "$work/b"; then
    echo "realm/$f differs from walletset/$f" >&2
    exit 1
  fi
done
root=$(gno env GNOROOT | sed 's/^GNOROOT=//; s/"//g')
cp -R "$root/examples" "$work/"
dest="$work/examples/gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall"
pkg="$work/examples/gno.land/p/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/walletset"
mkdir -p "$dest/v5" "$dest/example" "$dest/grants" "$pkg"
cp -R "$here"/walletset/. "$pkg/"
cp -R "$here"/realm/. "$dest/v5/"
cp "$here"/showcase/* "$dest/example/"
cp -R "$here"/grants/. "$dest/grants/"
export GNOHOME="$work/gnohome"
(cd "$pkg" && gno test . && gno lint .)
(cd "$dest/v5" && gno test . && gno lint .)
(cd "$dest/example" && gno test . && gno lint .)
(cd "$dest/grants" && gno test . && gno lint .)
python3 -m unittest discover -s "$here/collector" -p 'test_*.py'
python3 -m unittest discover -s "$here/web" -p 'test_*.py'
python3 "$here/scripts/contract.py" --check
