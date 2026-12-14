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


WIDTHS = {int(k): v for k, v in json.load(open(os.path.join(HERE, "fonts", "widths.json"))).items()}
MONO = "ui-monospace,SFMono-Regular,Menlo,Consolas,monospace"


def measure(s, size, weight=400):
    table = WIDTHS[weight]
    return sum(table.get(c, 0.55) for c in s) * size


def wrap(text, size, maxw, weight=400):
    """Greedy word wrap with Rubik's real advance widths."""
    out, cur = [], ""
    for word in text.split():
        trial = (cur + " " + word).strip()
        if cur and measure(trial, size, weight) > maxw:
            out.append(cur)
            cur = word
        else:
            cur = trial
    if cur:
        out.append(cur)
    return out


def para(x, y, text, size=21, maxw=1136, color=MUTED, gap=1.45, anchor="start", weight=400):
    """Wrapped paragraph; returns (svg, height used)."""
    ls = wrap(text, size, maxw, weight)
    # no orphan: narrow the box until the last line carries at least two words, same line count
    w = maxw
    while len(ls) > 1 and len(ls[-1].split()) < 2 and w > maxw * 0.7:
        w -= 4
        trial = wrap(text, size, w, weight)
        if len(trial) == len(ls) and len(trial[-1].split()) >= 2:
            ls = trial
    if len(ls) > 1 and len(ls[-1].split()) < 2:
        ls = wrap(text, size, maxw * 0.82, weight)
    s = "".join(t(x, y + i * size * gap, esc(l), size, color, weight, anchor) for i, l in enumerate(ls))
    return s, len(ls) * size * gap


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
    b += t(cx + 32, cy + 74, "Gno.land mainnet, 35-day windows, last 3 weeks", 16, MUTED)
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
                         f"On {realm}, calls grew {dc}% in three weeks while monthly active wallets fell {abs(dp)}%."))


def compare():
    rows = [
        ("mainnet", "gno.land/r/g1leu8d2vsplhehcfkjg50mwgdpxdkt8tztu95wr/bubblerumble6", "bubblerumble6"),
        ("mainnet", "gno.land/r/gnoswap/order/dca", "gnoswap/order/dca"),
        ("onyx", "gno.land/r/g15m4r7j2udel0ayxnvg77e5gesqjvqs4rna8plc/vinalize", "A prediction market"),
        ("onyx", "gno.land/r/g1pz0jmxzathsvfgkykscuugcz3vjq7xg5s9p7rw/foulbrew", "A party game"),
    ]
    W = 1280
    b = t(72, 96, "Same chain data, two readings", 44, TEXT, 600)
    p, h = para(72, 146, "An explorer ranks a realm by its transactions. Footfall asks how many distinct wallets "
                "are behind them, and how many of those are not the team or wallets it paid.", 22)
    b += p
    y0 = 146 + h + 40
    cols = [(600, "Calls", CALLS), (790, "Wallets", PEOPLE), (980, "Organic", PEOPLE), (1208, "Per wallet", MUTED)]
    for x, label, color in cols:
        b += t(x, y0, label, 20, color, 600, "end")
    RH = 104
    for i, (net, realm, name) in enumerate(rows):
        s = load(net, realm)[-1]
        y = y0 + 24 + i * RH
        b += f'<line x1="72" y1="{y}" x2="1208" y2="{y}" stroke="{LINE}"/>'
        b += t(72, y + 52, esc(name), 27, TEXT, 600)
        b += t(72, y + 82, "Gno.land mainnet" if net == "mainnet" else "Onyx testnet", 19, MUTED)
        org = int(s["args"][9])
        b += t(600, y + 66, num(s["calls"]), 44, CALLS, anchor="end")
        b += t(790, y + 66, num(s["users"]), 44, PEOPLE, anchor="end")
        b += t(980, y + 66, "n/a" if org < 0 else num(org), 44, PEOPLE if org >= 0 else MUTED, anchor="end")
        b += t(1208, y + 66, num(round(s["calls"] / max(1, s["users"]))), 44, MUTED, anchor="end")
    yb = y0 + 24 + len(rows) * RH
    b += f'<line x1="72" y1="{yb}" x2="1208" y2="{yb}" stroke="{LINE}"/>'
    b += t(72, yb + 44, "Latest 35-day snapshot of each realm, ending Dec 14, 2026.", 19, MUTED)
    save("compare.svg", svg(W, yb + 84, b, "Calls versus distinct and organic wallets for four realms, "
                            "latest 35-day snapshot ending 2026-12-14"))


def steps_diagram(name, title, sub, steps):
    """Four centered columns: step number, name, what happens, and one real example."""
    W = 1280
    b = t(72, 96, title, 44, TEXT, 600)
    p, h = para(72, 146, sub, 22)
    b += p
    n = len(steps)
    col = 1136 / n
    top = 146 + h + 44
    # hairline with the step numbers sitting on it
    b += f'<line x1="72" y1="{top}" x2="1208" y2="{top}" stroke="{LINE}" stroke-width="1.5"/>'
    tallest = 0
    body_h = max(len(wrap(bd, 20, col - 44)) for _, bd, _ in steps) * 20 * 1.45
    for i, (head, body, example) in enumerate(steps):
        cx = 72 + col * i + col / 2
        b += f'<rect x="{cx - 30}" y="{top - 17}" width="60" height="34" rx="17" fill="{BG}" stroke="{PEOPLE}" stroke-width="1.5"/>'
        b += t(cx, top + 7, f"{i + 1:02d}", 18, PEOPLE, 600, "middle")
        b += t(cx, top + 70, esc(head), 30, TEXT, 600, "middle")
        p, h = para(cx, top + 108, body, 20, col - 44, MUTED, anchor="middle")
        b += p
        ey = top + 108 + body_h + 10
        if example:
            ew = min(col - 36, len(example) * 10.4 + 32)
            b += f'<rect x="{cx - ew / 2:.1f}" y="{ey}" width="{ew:.1f}" height="38" rx="8" fill="#1E1C19" stroke="{LINE}"/>'
            deco = ' text-decoration="line-through"' if example.startswith("~") else ""
            b += (f'<text x="{cx}" y="{ey + 25}" font-size="17" fill="{TEXT}" text-anchor="middle" '
                  f'font-family="{MONO}"{deco}>{esc(example.strip("~"))}</text>')
            ey += 38
        tallest = max(tallest, ey)
        if i:
            x = 72 + col * i
            b += f'<line x1="{x}" y1="{top + 40}" x2="{x}" y2="{top + 230}" stroke="{LINE}" stroke-dasharray="2 6"/>'
    save(name, svg(W, tallest + 56, b, title + ". " + " ".join(f"{hd}: {bd}" for hd, bd, _ in steps)))


def pipeline():
    steps_diagram(
        "pipeline.svg", "How a number gets on-chain",
        "A realm cannot read other realms' history, so the counting runs off-chain. The result, with a "
        "fingerprint of everything it was computed from, is stored on-chain. Example: gnoland/wugnot on Onyx.",
        [("Read", "Every successful call to the realm, from the public tx-indexer. Any realm, any age, no code change.",
          "297 calls, 35 days"),
         ("Count", "Weekly and monthly active wallets, retention, functions, organic share, and a SHA-256 of the input.",
          "53 wallets, 16.1% back"),
         ("Publish", "The snapshot and its hash go to the Footfall realm on Onyx, next to the block range it covers.",
          "blocks 1,017,567 to 1,861,186"),
         ("Use", "Any realm shows the numbers with one call, and anyone can re-check them from public data.",
          "footfall.Badge(path)")])


def trust():
    steps_diagram(
        "trust.svg", "You do not have to trust the attestor",
        "Each snapshot can be recomputed from public data. If it does not match, the objection goes on-chain, "
        "on the realm's own page, where every visitor sees it.",
        [("Commit", "The snapshot stores the SHA-256 of its exact input: every call, the team and the funded wallets.",
          "ce083e21bbfc..."),
         ("Recompute", "footfall.py verify reads the snapshot, rebuilds it from the indexer and compares every field.",
          "MATCH or DIFF"),
         ("Dispute", "Anyone files an objection with the block range and a reason. It shows under the snapshot.",
          "Dispute(..., reason)"),
         ("Revoke", "The admin withdraws a bad snapshot. It stays on the page, struck out, and stops counting.",
          "~blocks to 1,861,186")])


def button(name, label, primary, icon):
    h, pad, isz, gap = 44, 18, 18, 10
    w = round(pad * 2 + isz + gap + measure(label, 16, 600))
    fill = PEOPLE if primary else BG
    stroke = PEOPLE if primary else "#57514A"
    color = BG if primary else TEXT
    ic = BG if primary else PEOPLE
    sw = f'fill="none" stroke="{ic}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"'
    icons = {
        "out": f'<path d="M5 13L13 5M7 5h6v6" {sw}/>',
        "spark": f'<path d="M1.5 13.5l4-5 3.5 2.5 6.5-8" {sw}/><circle cx="15.5" cy="3" r="1.6" fill="{ic}"/>',
        "shield": f'<path d="M9 1.5l6 2.5v5c0 3.6-2.6 6.3-6 7.5-3.4-1.2-6-3.9-6-7.5V4z" {sw}/><path d="M6.2 9l2 2 3.8-4" {sw}/>',
        "book": f'<path d="M9 4.5C7.5 3 5 2.5 2 2.5v11c3 0 5.5.5 7 2 1.5-1.5 4-2 7-2v-11c-3 0-5.5.5-7 2zM9 4.5v11" {sw}/>',
    }
    body = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}" role="img" '
            f'aria-label="{esc(label)}"><defs>{STYLE}</defs>'
            f'<rect x=".75" y=".75" width="{w - 1.5}" height="{h - 1.5}" rx="10" fill="{fill}" stroke="{stroke}" stroke-width="1.5"/>'
            f'<g transform="translate({pad},{(h - isz) / 2})">{icons[icon]}</g>'
            f'{t(pad + isz + gap, h / 2 + 5.5, esc(label), 16, color, 600)}</svg>')
    save(name, body)


def pulse():
    rows = [("gnoland/wugnot", "gno.land/r/gnoland/wugnot"), ("gnoswap/router", "gno.land/r/gnoswap/router"),
            ("gnoswap/gns", "gno.land/r/gnoswap/gns"), ("gnoswap/gov/staker", "gno.land/r/gnoswap/gov/staker"),
            ("gnoswap/position", "gno.land/r/gnoswap/position"), ("gnoswap/staker", "gno.land/r/gnoswap/staker"),
            ("gnoswap/launchpad", "gno.land/r/gnoswap/launchpad")]
    W = 1280
    b = t(72, 96, "Mainnet, three weeks: fewer people on every busy realm", 44, TEXT, 600)
    p, h = para(72, 146, "Monthly active wallets fell on all seven. Calls went their own way: up 58% on gov/staker, "
                "down 40% on staker. Ranking realms by calls alone would have hidden the trend.", 22)
    b += p
    y0 = 146 + h + 40
    SX, SW, CX = 390, 270, 720
    heads = [(72, "Realm", "start", MUTED), (SX, "Monthly active wallets", "start", PEOPLE),
             (CX, "Calls", "start", CALLS), (1100, "Wallets", "end", PEOPLE), (1208, "Calls", "end", CALLS)]
    for x, label, a, c in heads:
        b += t(x, y0, label, 20, c, 600, a)
    RH = 112
    for i, (name, realm) in enumerate(rows):
        snaps = load("mainnet", realm)
        y = y0 + 24 + i * RH
        b += f'<line x1="72" y1="{y}" x2="1208" y2="{y}" stroke="{LINE}"/>'
        b += t(72, y + 64, esc(name), 24, TEXT, 600)
        for key, x0, color in (("mau", SX, PEOPLE), ("calls", CX, CALLS)):
            v = [s[key] for s in snaps]
            lo, hi = min(v), max(v)
            pts = []
            for j, val in enumerate(v):
                px = x0 + SW * j / (len(v) - 1)
                py = y + RH - 22 - (RH - 44) * ((val - lo) / (hi - lo) if hi > lo else .5)
                pts.append((px, py))
            b += ('<polyline fill="none" stroke="%s" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round" '
                  'points="%s"/>') % (color, " ".join(f"{a:.1f},{c:.1f}" for a, c in pts))
            b += f'<circle cx="{pts[-1][0]:.1f}" cy="{pts[-1][1]:.1f}" r="5.5" fill="{color}"/>'
        dm = round((snaps[-1]["mau"] / snaps[0]["mau"] - 1) * 100)
        dc = round((snaps[-1]["calls"] / snaps[0]["calls"] - 1) * 100)
        sign = lambda d: ("+" if d > 0 else "\u2212" if d < 0 else "") + f"{abs(d)}%"
        b += t(1100, y + 68, sign(dm), 34, PEOPLE, anchor="end")
        b += t(1208, y + 68, sign(dc), 34, CALLS, anchor="end")
    yb = y0 + 24 + len(rows) * RH
    b += f'<line x1="72" y1="{yb}" x2="1208" y2="{yb}" stroke="{LINE}"/>'
    first = load("mainnet", rows[0][1])
    b += t(72, yb + 44, f"35-day windows ending {nice_date(first[0]['args'][4])} and {nice_date(first[-1]['args'][4])}, "
           "Gno.land mainnet. Direct calls (MsgCall) only.", 19, MUTED)
    save("pulse.svg", svg(W, yb + 84, b, "Monthly active wallets versus calls on seven busy mainnet realms over three weeks"))


if __name__ == "__main__":
    hero()
    compare()
    pulse()
    pipeline()
    trust()
    button("btn-registry.svg", "Live registry", True, "out")
    button("btn-showcase.svg", "Badge in a realm", False, "spark")
    button("btn-verify.svg", "Verify a number", False, "shield")
    button("btn-docs.svg", "Method", False, "book")
