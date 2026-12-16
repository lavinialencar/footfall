#!/bin/sh
# Runs every Footfall test. The realms import each other, the walletset
# package and gno.land/p packages, so they are tested inside a temporary copy
# of gno's examples tree, where those imports resolve without a network.
set -e
here=$(cd "$(dirname "$0")/.." && pwd)
root=$(gno env GNOROOT | sed 's/^GNOROOT=//; s/"//g')
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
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
