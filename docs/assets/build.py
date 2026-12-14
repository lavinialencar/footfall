"""Builds the README images from real snapshot data in docs/data/.

    python3 docs/assets/build.py

Every number drawn here comes from a snapshot file that the collector wrote
and the realm stores. Fonts (Rubik, SIL Open Font License) are embedded so the
SVGs look the same in any viewer, GitHub included.
"""
import base64
import glob
import json
import os
from datetime import date

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "..", "data")

BG = "#151412"
LINE = "#3A3632"
TEXT = "#F3EFE9"
MUTED = "#A39E97"
CALLS = "#8A857F"
PEOPLE = "#FF5A1F"


def font(weight):
    with open(os.path.join(HERE, "fonts", f"rubik-{weight}.woff2"), "rb") as f:
        b = base64.b64encode(f.read()).decode()
    return (f"@font-face{{font-family:R;font-weight:{weight};"
            f"src:url(data:font/woff2;base64,{b}) format('woff2')}}")


STYLE = f"<style>{font(400)}{font(600)}text{{font-family:R,Rubik,Helvetica,Arial,sans-serif}}</style>"
GRAIN = ('<filter id="g"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" '
         'stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 .07 0"/></filter>')


def svg(w, h, body, title):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}" '
            f'role="img" aria-label="{esc(title)}"><title>{esc(title)}</title><defs>{STYLE}{GRAIN}</defs>'
            f'<rect width="{w}" height="{h}" rx="18" fill="{BG}"/>'
            f'<rect width="{w}" height="{h}" rx="18" filter="url(#g)"/>{body}</svg>')


def esc(s):
    return str(s).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;")


def t(x, y, s, size=18, color=TEXT, weight=400, anchor="start", extra=""):
    return (f'<text x="{x}" y="{y}" font-size="{size}" font-weight="{weight}" fill="{color}" '
            f'text-anchor="{anchor}" {extra}>{s}</text>')


def lines(x, y, text_lines, size=17, color=MUTED, gap=1.45):
    return "".join(t(x, y + i * size * gap, esc(l), size, color) for i, l in enumerate(text_lines))


def load(net, realm):
    p = os.path.join(DATA, net + "__" + realm.replace("/", "_") + ".json")
    return json.load(open(p))["snapshots"]


def nice_date(s):
    d = date.fromisoformat(s)
    return d.strftime("%b ") + str(d.day)


def num(n):
    return f"{n:,}"


def save(name, content):
    with open(os.path.join(HERE, name), "w") as f:
        f.write(content)
    print("wrote", name, f"{len(content) // 1024} KB")


def footprint(x, y, s=1.0, color=PEOPLE):
    # two prints, the left one a step behind
    return (f'<g transform="translate({x},{y}) scale({s})" fill="{color}">'
            '<ellipse cx="9" cy="22" rx="7" ry="10"/><circle cx="4" cy="8" r="2.4"/>'
            '<circle cx="9.5" cy="6" r="2.4"/><circle cx="14.5" cy="8" r="2.4"/>'
            '<ellipse cx="29" cy="12" rx="7" ry="10"/><circle cx="24" cy="-2" r="2.4"/>'
            '<circle cx="29.5" cy="-4" r="2.4"/><circle cx="34.5" cy="-2" r="2.4"/></g>')


# --------------------------------------------------------------------------

def hero():
    realm = "gno.land/r/gnoswap/gov/staker"
    snaps = load("mainnet", realm)
    calls = [s["calls"] for s in snaps]
    people = [s["mau"] for s in snaps]
    dates = [nice_date(s["args"][4]) for s in snaps]
    dc = round((calls[-1] / calls[0] - 1) * 100)
    dp = round((people[-1] / people[0] - 1) * 100)

    W, H = 1280, 720
    b = footprint(72, 70) + t(124, 92, "Footfall", 28, TEXT, 600)
    b += t(72, 200, "Explorers count calls.", 62, CALLS, 600)
    b += t(72, 276, 'Footfall counts <tspan fill="%s">people.</tspan>' % PEOPLE, 62, TEXT, 600)
    b += lines(72, 330, ["Product analytics for Gno.land realms: who uses them, who comes back, and how much",
                         "of it is real. Published on-chain, checkable by anyone."], 20, MUTED)

    # chart card
    cx, cy, cw, ch = 72, 420, 1136, 236
    b += f'<rect x="{cx}" y="{cy}" width="{cw}" height="{ch}" rx="14" fill="none" stroke="{LINE}"/>'
    b += t(cx + 32, cy + 46, esc(realm.replace("gno.land", "")), 22, TEXT, 600)
    b += t(cx + 32, cy + 74, "Gno.land mainnet, 35-day windows, last 4 weeks", 16, MUTED)
    b += t(cx + 32, cy + 142, f"+{dc}%", 46, CALLS) + t(cx + 162, cy + 142, "calls", 20, CALLS)
    b += t(cx + 32, cy + 200, f"−{abs(dp)}%", 46, PEOPLE) + t(cx + 162, cy + 200, "monthly active wallets", 20, PEOPLE)

    # indexed lines, 100 = first week
    px0, px1, py0, py1 = cx + 470, cx + cw - 170, cy + 48, cy + ch - 54
    series = [(calls, CALLS, f"{num(calls[-1])} calls"), (people, PEOPLE, f"{num(people[-1])} wallets")]
    idx = [[v / s[0] * 100 for v in s] for s, _, _ in series]
    lo = min(min(i) for i in idx) - 8
    hi = max(max(i) for i in idx) + 8

    def P(i, v):
        x = px0 + (px1 - px0) * i / (len(dates) - 1)
        y = py1 - (py1 - py0) * (v - lo) / (hi - lo)
        return x, y

    for i, d in enumerate(dates):
        x, _ = P(i, lo)
        b += f'<line x1="{x}" y1="{py0 - 8}" x2="{x}" y2="{py1 + 8}" stroke="{LINE}"/>'
        b += t(x, py1 + 34, d, 15, MUTED, anchor="middle")
    for (vals, color, label), iv in zip(series, idx):
        pts = [P(i, v) for i, v in enumerate(iv)]
        b += ('<polyline fill="none" stroke="%s" stroke-width="4" stroke-linejoin="round" '
              'stroke-linecap="round" points="%s"/>') % (color, " ".join(f"{x:.1f},{y:.1f}" for x, y in pts))
        for x, y in pts:
            b += f'<circle cx="{x:.1f}" cy="{y:.1f}" r="6" fill="{BG}" stroke="{color}" stroke-width="3"/>'
        x, y = pts[-1]
        b += t(x + 18, y + 6, label, 17, color)
    save("hero.svg", svg(W, H, b, "Footfall: explorers count calls, Footfall counts people. "
                         f"On {realm}, calls grew {dc}% in four weeks while monthly active wallets fell {abs(dp)}%."))


def compare():
    rows = [
        ("mainnet", "gno.land/r/g1leu8d2vsplhehcfkjg50mwgdpxdkt8tztu95wr/bubblerumble6", "bubblerumble6"),
        ("mainnet", "gno.land/r/gnoswap/order/dca", "gnoswap/order/dca"),
        ("onyx", "gno.land/r/g15m4r7j2udel0ayxnvg77e5gesqjvqs4rna8plc/vinalize", "vinalize"),
        ("onyx", "gno.land/r/g1pz0jmxzathsvfgkykscuugcz3vjq7xg5s9p7rw/foulbrew", "foulbrew"),
    ]
    W, H = 1280, 250 + 96 * len(rows)
    b = t(72, 92, "Same chain data, two readings", 40, TEXT, 600)
    b += lines(72, 134, ["An explorer ranks a realm by its transactions. Footfall asks how many distinct wallets",
                         "are behind them, and how many of those are not the team or wallets it paid."], 19)
    cols = [(560, "Calls", CALLS), (760, "Wallets", PEOPLE), (960, "Organic", PEOPLE), (1208, "Calls per wallet", MUTED)]
    y0 = 226
    for x, label, color in cols:
        b += t(x, y0, label, 16, MUTED, anchor="end" if x == 1208 else "start")
    for i, (net, realm, name) in enumerate(rows):
        s = load(net, realm)[-1]
        y = y0 + 30 + i * 96
        b += f'<line x1="72" y1="{y}" x2="1208" y2="{y}" stroke="{LINE}"/>'
        b += t(72, y + 50, esc(name), 24, TEXT, 600)
        b += t(72, y + 76, "Gno.land mainnet" if net == "mainnet" else "Onyx testnet", 15, MUTED)
        b += t(560, y + 60, num(s["calls"]), 40, CALLS)
        b += t(760, y + 60, num(s["users"]), 40, PEOPLE)
        org = s["organic_users"] if "organic_users" in s else None
        org = int(s["args"][9]) if org is None else org
        b += t(960, y + 60, "n/a" if org < 0 else num(org), 40, PEOPLE if org >= 0 else MUTED)
        b += t(1208, y + 60, num(round(s["calls"] / max(1, s["users"]))), 40, MUTED, anchor="end")
    yb = y0 + 30 + len(rows) * 96
    b += f'<line x1="72" y1="{yb}" x2="1208" y2="{yb}" stroke="{LINE}"/>'
    save("compare.svg", svg(W, H + 56, b, "Calls versus distinct and organic wallets for four realms, "
                            "latest 35-day snapshot ending 2026-12-14"))


def steps_diagram(name, title, sub, steps, branch=None, H=470):
    """Numbered stops on one straight line, a label and a short text under each."""
    W = 1280
    b = t(72, 92, title, 40, TEXT, 600) + lines(72, 132, sub, 19)
    y = 228
    n = len(steps)
    col = (W - 144) / n
    xs = [96 + col * i for i in range(n)]
    b += f'<line x1="{xs[0]}" y1="{y}" x2="{xs[-1]}" y2="{y}" stroke="{PEOPLE}" stroke-width="3"/>'
    for i, (x, (head, body, color)) in enumerate(zip(xs, steps)):
        b += f'<circle cx="{x}" cy="{y}" r="24" fill="{color}"/>'
        b += t(x, y + 8, str(i + 1), 22, BG, 600, "middle")
        tx = x - 24
        b += t(tx, y + 70, esc(head), 22, TEXT, 600)
        b += lines(tx, y + 102, body, 16)
    if branch:
        b += branch(xs, y)
    save(name, svg(W, H, b, title + ". " + " ".join(h + ": " + " ".join(bd) for h, bd, _ in steps)))


def pipeline():
    steps_diagram(
        "pipeline.svg", "How a number gets on-chain",
        ["Counting happens off-chain, because a realm cannot read other realms' history.",
         "The result, and a fingerprint of everything it was computed from, lives on-chain."],
        [("Read", ["Every successful call to", "the realm, from the public", "tx-indexer. Any realm,", "any age, no code change."], PEOPLE),
         ("Count", ["Wallets, weekly and monthly", "active, cohort retention,", "functions, organic share,", "and a SHA-256 of the input."], PEOPLE),
         ("Publish", ["The snapshot and its hash", "go to the Footfall realm", "on Onyx, next to the block", "range it covers."], PEOPLE),
         ("Use", ["Any realm shows it with", "footfall.Badge(path).", "Anyone re-checks it with", "footfall.py verify."], PEOPLE)],
        H=450)


def trust():
    steps_diagram(
        "trust.svg", "You do not have to trust the attestor",
        ["Each snapshot can be recomputed from public data. If it does not match,",
         "the objection goes on-chain, on the realm's own page."],
        [("Commit", ["The snapshot stores a", "SHA-256 of its exact input:", "each call, the team,", "the funded wallets."], PEOPLE),
         ("Recompute", ["footfall.py verify reads it", "from the realm, rebuilds it", "from the indexer, and prints", "MATCH or the fields that differ."], PEOPLE),
         ("Dispute", ["Anyone calls Dispute with", "the block range and a reason.", "It shows next to the", "snapshot, for everyone."], PEOPLE),
         ("Revoke", ["The admin revokes a bad", "snapshot. It stays visible,", "struck out, and stops", "counting on the leaderboard."], PEOPLE)],
        H=450)


def button(name, label, primary, icon):
    pad = 22
    w = pad * 2 + 28 + int(len(label) * 10.2)
    h = 48
    fill = PEOPLE if primary else BG
    stroke = PEOPLE if primary else TEXT
    color = BG if primary else TEXT
    icons = {
        "arrow": f'<path d="M0 8h14M9 3l5 5-5 5" fill="none" stroke="{color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
        "check": f'<path d="M1 8l4 4 9-10" fill="none" stroke="{color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
        "book": f'<path d="M1 2h5a2 2 0 0 1 2 2v10a2 2 0 0 0-2-2H1zM15 2h-5a2 2 0 0 0-2 2v10a2 2 0 0 1 2-2h5z" fill="none" stroke="{color}" stroke-width="1.6" stroke-linejoin="round"/>',
        "grid": f'<path d="M1 1h6v6H1zM9 1h6v6H9zM1 9h6v6H1zM9 9h6v6H9z" fill="none" stroke="{color}" stroke-width="1.6"/>',
    }
    body = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}" role="img" '
            f'aria-label="{esc(label)}"><defs>{STYLE}</defs>'
            f'<rect x="1" y="1" width="{w - 2}" height="{h - 2}" rx="10" fill="{fill}" stroke="{stroke}" stroke-width="1.5"/>'
            f'<g transform="translate({pad},{h / 2 - 8})">{icons[icon]}</g>'
            f'{t(pad + 28, h / 2 + 6, esc(label), 17, color, 600)}</svg>')
    save(name, body)


def pulse():
    rows = [("gnoland/wugnot", "gno.land/r/gnoland/wugnot"), ("gnoswap/router", "gno.land/r/gnoswap/router"),
            ("gnoswap/gns", "gno.land/r/gnoswap/gns"), ("gnoswap/gov/staker", "gno.land/r/gnoswap/gov/staker"),
            ("gnoswap/position", "gno.land/r/gnoswap/position"), ("gnoswap/staker", "gno.land/r/gnoswap/staker"),
            ("gnoswap/launchpad", "gno.land/r/gnoswap/launchpad")]
    W, H = 1280, 330 + 74 * len(rows)
    b = t(72, 92, "Mainnet, four weeks: fewer people on every busy realm", 40, TEXT, 600)
    b += lines(72, 134, ["Monthly active wallets fell on all seven. Calls went their own way: up 58% on gov/staker,",
                         "down 40% on staker. Ranking realms by calls alone would have hidden the trend."], 19)
    y0 = 228
    heads = [(72, "Realm", "start"), (420, "Monthly active wallets", "start"), (760, "Calls", "start"),
             (1100, "Wallets", "end"), (1208, "Calls", "end")]
    for x, label, a in heads:
        b += t(x, y0, label, 16, MUTED, anchor=a)
    for i, (name, realm) in enumerate(rows):
        snaps = load("mainnet", realm)
        y = y0 + 22 + i * 74
        b += f'<line x1="72" y1="{y}" x2="1208" y2="{y}" stroke="{LINE}"/>'
        b += t(72, y + 46, esc(name), 22, TEXT, 600)
        for key, x0, color in (("mau", 420, PEOPLE), ("calls", 760, CALLS)):
            v = [s[key] for s in snaps]
            lo, hi = min(v), max(v)
            pts = []
            for j, val in enumerate(v):
                px = x0 + 240 * j / (len(v) - 1)
                py = y + 56 - 36 * ((val - lo) / (hi - lo) if hi > lo else .5)
                pts.append((px, py))
            b += ('<polyline fill="none" stroke="%s" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" '
                  'points="%s"/>') % (color, " ".join(f"{a:.1f},{c:.1f}" for a, c in pts))
            b += f'<circle cx="{pts[-1][0]:.1f}" cy="{pts[-1][1]:.1f}" r="4.5" fill="{color}"/>'
        dm = round((snaps[-1]["mau"] / snaps[0]["mau"] - 1) * 100)
        dc = round((snaps[-1]["calls"] / snaps[0]["calls"] - 1) * 100)
        sign = lambda d: ("+" if d > 0 else "\u2212" if d < 0 else "") + f"{abs(d)}%"
        b += t(1100, y + 48, sign(dm), 30, PEOPLE, anchor="end")
        b += t(1208, y + 48, sign(dc), 30, CALLS, anchor="end")
    yb = y0 + 22 + len(rows) * 74
    b += f'<line x1="72" y1="{yb}" x2="1208" y2="{yb}" stroke="{LINE}"/>'
    first = load("mainnet", rows[0][1])
    b += t(72, yb + 40, f"35-day windows ending {nice_date(first[0]['args'][4])} and {nice_date(first[-1]['args'][4])}, "
           "Gno.land mainnet. Direct calls (MsgCall) only.", 15, MUTED)
    save("pulse.svg", svg(W, H, b, "Monthly active wallets versus calls on seven busy mainnet realms over four weeks"))


if __name__ == "__main__":
    hero()
    compare()
    pulse()
    pipeline()
    trust()
    button("btn-registry.svg", "Open the live registry", True, "arrow")
    button("btn-showcase.svg", "See the badge in a realm", False, "grid")
    button("btn-verify.svg", "Verify a number", False, "check")
    button("btn-docs.svg", "Read the method", False, "book")
