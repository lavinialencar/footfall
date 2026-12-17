"use strict";
// Footfall web: a static reader for the Footfall registry. All numbers come
// from data/realms.json, which web/build-data.py reads from the chain.

const NA = -1;
const PRIZE = { users: 50, mau: 20 }; // Builder Retention Prize floors
// Usage bars of the prize, as realm/render.gno checks them: unique addresses, direct calls, monthly active.
const BAR3 = [50, 500, 20], BAR6 = [100, 1500, 50];
const BAR_NAMES = ["Unique addresses", "Direct calls", "Monthly active"];
const HOST = { mainnet: "https://gno.land", onyx: "https://onyx.testnets.gno.land" };
// Brand: wallets are orange, calls are warm grey (same as the README images and the demo video).
const C = { or: "#FF5A1F", calls: "#8A857F", cream: "#CFC9C1", dim: "#5b5650", grid: "#2A2724", axis: "#8A857F", surf: "#1E1C19", gr: "#9fd68c", warn: "#F4A28C" };
const icon = (d, color, w = 12) => `<svg width="${w}" height="${w}" viewBox="0 0 12 12" aria-hidden="true">${d.replace(/COLOR/g, color)}</svg>`;
const CHECK = icon('<path d="M2.5 6.2l2.2 2.2 4.8-5" fill="none" stroke="COLOR" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>', C.gr);
const CROSS = icon('<path d="M3 3l6 6M9 3l-6 6" stroke="COLOR" stroke-width="2" stroke-linecap="round"/>', C.warn);
const DOT = icon('<circle cx="6" cy="6" r="2.5" fill="COLOR"/>', C.dim);
const ARROW = '<svg width="16" height="16" viewBox="0 0 18 18" aria-hidden="true"><path d="M5 13L13 5M7 5h6v6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const app = document.getElementById("app");
let DB = null, RANKED = [], homeFilter = null;

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const isNA = (n) => n === NA || n == null;
const num = (n) => (isNA(n) ? '<span class="na">n/a</span>' : Number(n).toLocaleString("en-US"));
const pm = (p) => (isNA(p) ? '<span class="na">n/a</span>' : (p / 10).toFixed(1) + "%");
const short = (p) => p.replace(/^gno\.land/, "");
const live = (r) => r.snapshots.filter((s) => !s.revoked);
const latest = (r) => { const l = live(r); return l[l.length - 1]; };
const src = (r) => DB.sources.find((s) => s.name === r.source) || DB.sources[0];
const regPath = (r) => short(src(r).registry);
const realmURL = (r) => (HOST[r.network] || "https://gno.land") + short(r.path);
const regURL = (r) => src(r).gnoweb + regPath(r) + ":" + r.network + ":" + r.path;
const txURL = (r, fn, args) => src(r).gnoweb + regPath(r) + "$help&func=" + fn + Object.entries(args).map(([k, v]) => "&" + k + "=" + encodeURIComponent(v)).join("");
const key = (r) => r.network + "/" + r.path;
const organic = (s) => (s && s.organic_mau !== NA ? s.organic_mau : NA);
const rankVal = (r) => { const s = latest(r); return s ? (organic(s) !== NA ? organic(s) : -1) : -2; };
const openDisputes = (s) => (s.disputes || []).filter((d) => !d.dismissed);
const mdate = (d, year) => new Date(d + "T00:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", year: year ? "numeric" : undefined, timeZone: "UTC" });
const MINUS = "−";
const signed = (n) => (n > 0 ? "+" : n < 0 ? MINUS : "") + Math.abs(n).toLocaleString("en-US");
const netName = (n) => (n === "mainnet" ? "Mainnet" : n === "onyx" ? "Onyx testnet" : n);

// A realm's display name: the path after r/, with a long address namespace shortened.
function names(r) {
  const rest = r.path.replace(/^gno\.land\/r\//, "");
  const parts = rest.split("/");
  if (parts[0].startsWith("g1") && parts[0].length > 30 && parts.length > 1) return { name: parts.slice(1).join("/"), ns: "r/" + parts[0].slice(0, 6) + "…" + parts[0].slice(-4) };
  return { name: rest, ns: "" };
}
// Calls counted toward the prize: organic calls when the team is known, as realm/render.gno does.
const organicCalls = (s) => (s.organic_share !== NA ? Math.floor((s.calls * s.organic_share) / 1000) : NA);
const prizeVals = (s) => (s && organic(s) !== NA ? [s.organic_users, organicCalls(s), s.organic_mau] : null);
const barsMet = (vals, bar) => vals.reduce((n, v, i) => n + (v >= bar[i] ? 1 : 0), 0);

function dBadge(d) {
  if (d == null) return "";
  return `<span class="d ${d > 0 ? "up" : d < 0 ? "dn" : "flat"}" title="Change since the previous weekly snapshot">${d ? signed(d) : "0"}</span>`;
}
const NEW = '<span class="d new" title="First snapshot">new</span>';
function netBadge(r) { return `<span class="st ${r.network === "mainnet" ? "main" : "onyx"}">${esc(netName(r.network))}</span>`; }
function callsBadge(s) {
  if (!s || s.organic_share === NA) return '<span class="st nm2">Not measured</span>';
  return s.organic_share >= 500 ? '<span class="st org">Mostly organic</span>' : '<span class="st team">Mostly team calls</span>';
}
// Team size the collector used, from the method string ("team=N:hash"). 1 means only the namespace owner.
const teamSize = (s) => { const m = /team=(\d+)/.exec((s && s.method) || ""); return m ? +m[1] : 0; };
const ownerOnly = (s) => s && organic(s) !== NA && teamSize(s) <= 1;
const OWNER_ONLY_TIP = "No team declared on chain: only the namespace owner and the wallets it funded are left out, so the organic count is an upper bound until the owner runs SetTeam.";
function trustBadges(s, withAttested) {
  if (!s) return '<span class="st nm2">No snapshot</span>';
  const out = [];
  if (withAttested && ownerOnly(s)) out.push(`<span class="st nm2" title="${OWNER_ONLY_TIP}">Team: owner only</span>`);
  else if (withAttested && teamSize(s) > 1) out.push(`<span class="st att" title="Team wallets declared on chain with SetTeam">${CHECK}Team declared</span>`);
  if (s.self_reported) out.push('<span class="st self" title="Published by the realm\'s own namespace owner">Self-reported</span>');
  else if (withAttested) out.push(`<span class="st att" title="Published by an attestor; the input hash can be recomputed">${CHECK}Attested</span>`);
  const d = openDisputes(s);
  if (d.some((x) => x.proven)) out.push('<span class="st bad" title="A counted wallet was proven to be a team wallet, checked on chain">Proven dispute</span>');
  else if (d.length) out.push(`<span class="st bad" title="Open disputes on this snapshot">${d.length} open dispute${d.length > 1 ? "s" : ""}</span>`);
  if (withAttested && (s.confirmed || []).length) out.push(`<span class="st att" title="Wallets that recomputed it and got the same hash">${s.confirmed.length} confirmed</span>`);
  return out.join("");
}

// ---------- charts (inline SVG) ----------
// Classes used by the motion layer: .ln line, .ar area, .pt dot, .lb label, .br bar.
function nice(max) {
  if (max <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(max)));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= max) return m * p;
  return 10 * p;
}
const kfmt = (v) => (v >= 1000 ? +(v / 1000).toFixed(2) + "k" : String(Math.round(v)));
const f1 = (x) => x.toFixed(1);
function spark(vals, color, w = 76, h = 24) {
  const v = vals.filter((x) => !isNA(x));
  if (v.length < 2) return `<svg class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><circle cx="${w - 4}" cy="${h / 2}" r="2.5" fill="${color}"/></svg>`;
  const mx = Math.max(...v), mn = Math.min(...v);
  const pts = v.map((x, i) => [3 + (i * (w - 6)) / (v.length - 1), h - 3 - ((x - mn) / (mx - mn || 1)) * (h - 6)]);
  const d = pts.map((p, i) => (i ? "L" : "M") + f1(p[0]) + " " + f1(p[1])).join(" ");
  const last = pts[pts.length - 1];
  return `<svg class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><path class="ln" pathLength="1" d="${d}" fill="none" stroke="${color}" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round"/><circle class="pt" cx="${f1(last[0])}" cy="${f1(last[1])}" r="2.6" fill="${color}"/></svg>`;
}
// series: [{name, color, values, dash}]; first series gets the area fill.
function linechart(dates, series, o = {}) {
  const w = o.w || 780, h = o.h || 260, [L, R, B, T] = o.pad || [44, 40, 30, 24];
  const all = series.flatMap((s) => s.values).filter((x) => !isNA(x));
  if (!all.length || !dates.length) return '<p class="s">Not measured yet.</p>';
  const mx = o.pct ? 1000 : nice(Math.max(...all) * 1.1);
  const X = (i) => L + (dates.length > 1 ? (i * (w - L - R)) / (dates.length - 1) : (w - L - R) / 2);
  const Y = (v) => T + (h - T - B) * (1 - v / mx);
  const yf = o.pct ? (v) => Math.round(v / 10) + "%" : kfmt;
  const vf = o.pct ? (v) => (v / 10).toFixed(1) + "%" : (v) => v.toLocaleString("en-US");
  const out = [`<svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(o.label || series.map((s) => s.name).join(", "))}">`];
  for (let k = 0; k <= 4; k++) {
    const v = (mx * k) / 4, y = Y(v);
    out.push(`<line x1="${L}" x2="${w - R}" y1="${f1(y)}" y2="${f1(y)}" stroke="${C.grid}"${k ? ' stroke-dasharray="2 4"' : ""}/><text x="${L - 10}" y="${f1(y + 4)}" text-anchor="end" font-size="11" fill="${C.axis}">${yf(v)}</text>`);
  }
  dates.forEach((d, i) => out.push(`<text x="${f1(X(i))}" y="${h - 8}" text-anchor="middle" font-size="11" fill="${C.axis}">${mdate(d)}</text>`));
  // The first series is the one that matters: draw it last so it sits on top.
  series.map((s, j) => [s, j]).reverse().forEach(([s, j]) => {
    const pts = s.values.map((v, i) => (isNA(v) ? null : [X(i), Y(v), v])).filter(Boolean);
    if (!pts.length) return;
    const d = pts.map((p, i) => (i ? "L" : "M") + f1(p[0]) + " " + f1(p[1])).join(" ");
    if (j === 0 && o.area && pts.length > 1) out.push(`<path class="ar" d="${d} L${f1(pts[pts.length - 1][0])} ${f1(Y(0))} L${f1(pts[0][0])} ${f1(Y(0))}Z" fill="${o.area}"/>`);
    out.push(`<path class="ln${s.dash ? " dash" : ""}" pathLength="1" d="${d}" fill="none" stroke="${s.color}" stroke-width="${s.dash ? 1.75 : 2.5}"${s.dash ? ' stroke-dasharray="0.012 0.012"' : ""} stroke-linejoin="round" stroke-linecap="round"/>`);
    pts.forEach((p, i) => {
      const lastPt = i === pts.length - 1;
      out.push(`<circle class="pt" cx="${f1(p[0])}" cy="${f1(p[1])}" r="${lastPt ? 4.5 : 3.5}" fill="${lastPt ? s.color : C.surf}" stroke="${s.color}" stroke-width="2"><title>${esc(s.name)}: ${vf(p[2])}</title></circle>`);
      const ly = j === 0 || p[1] + 20 > h - B - 4 ? p[1] - 11 : p[1] + 20;
      if (!s.nolabel && (o.labels === "all" || (o.labels === "last" && lastPt))) out.push(`<text class="lb" x="${f1(p[0])}" y="${f1(ly)}" text-anchor="middle" font-size="12" font-weight="600" fill="${s.color}">${vf(p[2])}</text>`);
    });
  });
  out.push("</svg>");
  return out.join("");
}
function bars(dates, vals, o = {}) {
  const w = o.w || 780, h = o.h || 200, L = 44, R = 40, B = 30, T = 24;
  const v = vals.map((x) => (isNA(x) ? 0 : x));
  if (!v.length) return "";
  const mx = nice(Math.max(...v, 1) * 1.1), n = v.length, slot = (w - L - R) / n, bw = Math.min(56, slot * 0.5);
  const Y = (x) => T + (h - T - B) * (1 - x / mx);
  const out = [`<svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(o.label || "Calls per snapshot")}">`];
  for (let k = 0; k <= 4; k++) {
    const x = (mx * k) / 4, y = Y(x);
    out.push(`<line x1="${L}" x2="${w - R}" y1="${f1(y)}" y2="${f1(y)}" stroke="${C.grid}"${k ? ' stroke-dasharray="2 4"' : ""}/><text x="${L - 10}" y="${f1(y + 4)}" text-anchor="end" font-size="11" fill="${C.axis}">${kfmt(x)}</text>`);
  }
  v.forEach((x, i) => {
    const bx = L + slot * i + (slot - bw) / 2, last = i === n - 1;
    out.push(`<rect class="br" x="${f1(bx)}" y="${f1(Y(x))}" width="${f1(bw)}" height="${f1(Y(0) - Y(x))}" rx="4" fill="${C.calls}" opacity="${last ? 1 : 0.45}"/>`);
    out.push(`<text class="lb" x="${f1(bx + bw / 2)}" y="${f1(Y(x) - 8)}" text-anchor="middle" font-size="12" font-weight="600" fill="${last ? C.cream : C.calls}">${x.toLocaleString("en-US")}</text>`);
    out.push(`<text x="${f1(bx + bw / 2)}" y="${h - 8}" text-anchor="middle" font-size="11" fill="${C.axis}">${mdate(dates[i])}</text>`);
  });
  out.push("</svg>");
  return out.join("");
}
// Calls against wallets, both indexed to 100 at the first snapshot, like the README hero.
function indexChart(dates, calls, wallets, o = {}) {
  const w = o.w || 640, h = o.h || 250, L = 16, R = o.narrow ? 88 : 116, T = 24, B = 32;
  const base = (a) => a.map((v) => (v / a[0]) * 100);
  const ic = base(calls), iw = base(wallets);
  const all = ic.concat(iw), lo = Math.min(...all) - 8, hi = Math.max(...all) + 8;
  const X = (i) => L + (i * (w - L - R)) / (dates.length - 1);
  const Y = (v) => T + (h - T - B) * (1 - (v - lo) / (hi - lo));
  const out = [`<svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(o.label || "Calls and monthly active wallets, indexed to the first snapshot")}">`];
  dates.forEach((d, i) => out.push(`<line x1="${f1(X(i))}" x2="${f1(X(i))}" y1="${T - 8}" y2="${h - B + 6}" stroke="${C.grid}"/><text x="${f1(X(i))}" y="${h - 8}" text-anchor="middle" font-size="12" fill="${C.axis}">${mdate(d)}</text>`));
  // End labels: keep them at least 20px apart when the two lines end close together.
  let ec = Y(ic[ic.length - 1]), ew = Y(iw[iw.length - 1]);
  if (Math.abs(ec - ew) < 20) { const m = (ec + ew) / 2, up = ec <= ew ? -1 : 1; ec = m + up * 10; ew = m - up * 10; }
  const endY = { calls: ec, wallets: ew };
  const draw = (iv, raw, color, label) => {
    const pts = iv.map((v, i) => [X(i), Y(v)]);
    out.push(`<path class="ln" pathLength="1" d="${pts.map((p, i) => (i ? "L" : "M") + f1(p[0]) + " " + f1(p[1])).join(" ")}" fill="none" stroke="${color}" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"/>`);
    pts.forEach((p) => out.push(`<circle class="pt" cx="${f1(p[0])}" cy="${f1(p[1])}" r="5" fill="${C.surf}" stroke="${color}" stroke-width="2.5"/>`));
    const e = pts[pts.length - 1];
    out.push(`<text class="lb" x="${f1(e[0] + 14)}" y="${f1(endY[label] + 5)}" font-size="14" fill="${color}">${raw[raw.length - 1].toLocaleString("en-US")} ${label}</text>`);
  };
  draw(ic, calls, C.calls, "calls");
  draw(iw, wallets, C.or, "wallets");
  out.push("</svg>");
  return out.join("");
}

// ---------- mainnet-wide view ----------
// Sums every mainnet realm per weekly snapshot date. A realm counts at a date if
// it has a live snapshot ending that date or up to 6 days before it. Changes are
// computed only over realms present at both of the last two dates.
function mainnetView() {
  const rs = DB.realms.filter((r) => r.network === "mainnet" && live(r).length);
  const dates = [...new Set(rs.flatMap((r) => live(r).map((s) => s.date)))].sort().slice(-4);
  const at = (r, d) => { const t = Date.parse(d); const l = live(r).filter((s) => s.date <= d && t - Date.parse(s.date) < 7 * 864e5); return l[l.length - 1] || null; };
  const measured = rs.filter((r) => organic(latest(r)) !== NA);
  const series = (list, f) => dates.map((d) => list.reduce((n, r) => { const s = at(r, d); const v = s ? f(s) : NA; return isNA(v) ? n : n + v; }, 0));
  const change = (list, f) => {
    if (dates.length < 2) return null;
    const a = dates[dates.length - 1], b = dates[dates.length - 2];
    let cur = 0, prev = 0, k = 0;
    for (const r of list) { const x = at(r, a), y = at(r, b); if (x && y && x !== y && !isNA(f(x)) && !isNA(f(y))) { cur += f(x); prev += f(y); k++; } }
    return k ? { d: cur - prev, pct: prev ? (100 * (cur - prev)) / prev : null } : null;
  };
  return {
    realms: rs, measured, dates,
    org: series(measured, organic), mau: series(rs, (s) => s.mau), calls: series(rs, (s) => s.calls),
    dOrg: change(measured, organic), dMau: change(rs, (s) => s.mau), dCalls: change(rs, (s) => s.calls),
    lastBlock: Math.max(0, ...rs.map(latest).filter((s) => s && !s.self_reported).map((s) => s.to)),
  };
}

// Four-step diagram on one rail, as in docs/assets/pipeline.svg and trust.svg.
function flow(steps, label) {
  return `<ol class="flow" aria-label="${esc(label)}"><span class="rail" aria-hidden="true"></span>${steps.map(([h, p, ex, strike], i) => `<li><span class="pill" aria-hidden="true">${String(i + 1).padStart(2, "0")}</span><h3>${esc(h)}</h3><p>${p}</p>${ex ? `<code class="${strike ? "x" : ""}">${esc(ex)}</code>` : ""}</li>`).join("")}</ol>`;
}
// A real snapshot to show in the diagrams: the top-ranked realm with an attested snapshot.
function exampleSnap() {
  const r = RANKED.find((x) => { const s = latest(x); return s && !s.self_reported && organic(s) !== NA; }) || RANKED[0];
  return r ? { r, s: latest(r) } : null;
}
function pipelineSteps() {
  const ex = exampleSnap();
  const s = ex && ex.s;
  return [
    ["Read", "Every successful call to the realm, from the public tx-indexer. Any realm, any age, no code change.", s ? `${s.calls.toLocaleString("en-US")} calls` : ""],
    ["Count", "Weekly and monthly active wallets, retention, organic share, and a SHA-256 of the input.", s ? `${s.mau.toLocaleString("en-US")} wallets${isNA(s.retention_w1) ? "" : ", " + (s.retention_w1 / 10).toFixed(1) + "% back"}` : ""],
    ["Publish", "The snapshot and its hash go to the Footfall registry on chain, with the block range it covers.", s ? `blocks ${s.from.toLocaleString("en-US")} to ${s.to.toLocaleString("en-US")}` : ""],
    ["Use", "Any realm can show the numbers with one call, and anyone can re-check them from public data.", "footfall.Badge(path)"],
  ];
}

// ---------- pages ----------
function home() {
  const realms = RANKED;
  const snaps = DB.realms.reduce((n, r) => n + r.snapshots.length, 0);
  const nets = { all: realms.length, mainnet: realms.filter((r) => r.network === "mainnet").length, onyx: realms.filter((r) => r.network === "onyx").length };
  const mn = mainnetView(), M = mn.realms.length, last = (a) => a[a.length - 1];
  const pctTxt = (c) => (c && c.pct != null ? `, ${c.pct >= 0 ? "+" : MINUS}${Math.abs(c.pct).toFixed(1)}% in a week` : "");
  const small = { w: 380, h: 150, pad: [40, 30, 26, 22], labels: "last" };
  const orgCard = mn.measured.length
    ? `<div class="v or"><b data-count>${num(last(mn.org))}</b>${dBadge(mn.dOrg && mn.dOrg.d)}</div><div class="s">Covers the ${mn.measured.length} of ${M} mainnet realms with a declared team. The others have no organic count yet.</div>${linechart(mn.dates, [{ name: "Organic monthly active", color: C.or, values: mn.org }], { ...small, area: "rgba(255,90,31,.10)", label: "Organic monthly active wallets on mainnet per week" })}`
    : `<div class="v or"><b>n/a</b></div><div class="s">No mainnet realm has a declared team yet, so there is no organic count.</div>`;
  const span = mn.dates.length ? (mn.dates.length > 1 ? `Weekly snapshots, ${mdate(mn.dates[0])} to ${mdate(last(mn.dates))}` : `Snapshot ending ${mdate(mn.dates[0], true)}`) : "No mainnet snapshot yet";
  app.innerHTML = `
  <section class="hero wrap">
    <div class="hero-g">
    <h1><span class="l1">Explorers count calls.</span><span class="l2">Footfall counts <em>wallets.</em></span></h1>
    <div class="hero-r"><p class="lede">Footfall ranks gno.land realms by the wallets the team does not own or fund. The counting runs off chain in an open collector; the result and a hash of its input are published on chain, so anyone can recompute them.</p>
    <div class="cta"><a class="btn pri lg" href="#/eligible">Check a realm</a><a class="btn lg" href="#/how">How it works</a></div></div>
    </div>
    <div class="panel">
      <div class="panel-h"><div><h2>Mainnet this week</h2><small>${esc(span)}</small></div>
        ${mn.lastBlock ? `<span class="chip"><i>${CHECK}</i>Attested up to block ${num(mn.lastBlock)}</span>` : ""}</div>
      ${M ? `<div class="nums">
        <div class="nc"><div class="l"><i style="background:${C.or}"></i>Organic monthly active</div>${orgCard}</div>
        <div class="nc"><div class="l"><i style="background:${C.cream}"></i>All monthly active wallets</div><div class="v"><b data-count>${num(last(mn.mau))}</b>${dBadge(mn.dMau && mn.dMau.d)}</div><div class="s">Across all ${M} mainnet realms${pctTxt(mn.dMau)}</div>${linechart(mn.dates, [{ name: "Monthly active wallets", color: C.cream, values: mn.mau }], { ...small, area: "rgba(207,201,193,.06)", label: "Monthly active wallets on mainnet per week" })}</div>
        <div class="nc"><div class="l"><i style="background:${C.calls}"></i>Calls</div><div class="v ca"><b data-count>${num(last(mn.calls))}</b>${dBadge(mn.dCalls && mn.dCalls.d)}</div><div class="s">Across all ${M} mainnet realms${pctTxt(mn.dCalls)}</div>${bars(mn.dates, mn.calls, { w: 380, h: 150, label: "Calls on mainnet per week" })}</div>
      </div>` : '<p class="s" style="padding:24px 28px">No mainnet realm has a snapshot yet.</p>'}
      <div class="panel-f"><span><b data-count>${num(snaps)}</b> verifiable snapshots for <b>${nets.all}</b> realms on mainnet and the Onyx testnet</span><span>Counts are summed per realm, so a wallet active in two realms counts twice.</span></div>
    </div>
  </section>
  <section class="sec wrap" id="ranking">
    <div class="sh"><h2>Realms by organic monthly active wallets</h2><p>Month-3 prize bar: ${BAR3[0]} unique addresses, ${num(BAR3[1])} direct calls and ${BAR3[2]} monthly active, organic wallets only.</p></div>
    <div class="tabbar">
      <div class="tabs" role="group" aria-label="Network"><span class="ind" aria-hidden="true"></span>
        <button class="tab" data-net="all" aria-pressed="true"><span>All<span class="hide-s"> realms</span></span><i>${nets.all}</i></button>
        <button class="tab" data-net="mainnet" aria-pressed="false">Mainnet<i>${nets.mainnet}</i></button>
        <button class="tab" data-net="onyx" aria-pressed="false"><span>Onyx<span class="hide-s"> testnet</span></span><i>${nets.onyx}</i></button>
      </div>
      <div class="key" aria-hidden="true"><span><i style="background:${C.or}"></i>Wallets</span><span><i style="background:${C.calls}"></i>Calls</span></div>
    </div>
    <div class="tw"><table class="rank">
      <thead><tr><th class="l">#</th><th class="l">Realm</th><th class="or">Organic monthly active</th><th class="hide-m">Trend</th><th class="hide-s ca">All monthly active</th><th class="hide-m">Calls</th><th class="l hide-s">Who makes the calls</th><th class="l">Month-3 prize bar</th></tr></thead>
      <tbody></tbody>
    </table></div>
    <p class="note">Mostly organic means at least half of the calls come from wallets the team did not declare or fund; mostly team calls means under half. Not measured means Footfall has not published organic numbers for the realm yet, so it ranks below the measured ones by all monthly active wallets. Direct calls on the prize bar count organic calls only, the way the registry's own milestone check does. Open a row for its history and how to check it.</p>
  </section>
  <section class="sec wrap">
    <div class="flow-intro"><div><h2>Why you can trust a number here</h2><p>A realm cannot read other realms' history, so the counting runs off chain. What lands on chain is the result and a fingerprint of everything it was computed from.</p></div><a class="btn" href="#/how">How it works</a></div>
    ${flow(pipelineSteps(), "How a number gets on chain")}
  </section>`;
  const tbody = app.querySelector("tbody");
  let net = "all", q = (document.getElementById("q").value || "").trim().toLowerCase();
  const draw = (animate) => {
    const rows = realms.filter((r) => (net === "all" || r.network === net) && matches(r, q));
    tbody.innerHTML = rows.map((r) => {
      const s = latest(r), l = live(r), n = names(r), measured = organic(s) !== NA;
      const prev = l.length > 1 ? l[l.length - 2] : null;
      const delta = !s ? "" : !prev ? NEW : measured && organic(prev) !== NA ? dBadge(organic(s) - organic(prev)) : "";
      const p = prizeVals(s);
      const pips = p ? `<span class="pz" title="${BAR_NAMES.map((b, i) => `${b}: ${p[i].toLocaleString("en-US")} of ${BAR3[i].toLocaleString("en-US")}`).join("; ")}">${p.map((v, i) => `<i class="${v >= BAR3[i] ? "ok" : ""}"></i>`).join("")}</span><span class="pzt">${barsMet(p, BAR3)} of 3</span>` : '<span class="na" style="font-size:13px">n/a</span>';
      return `<tr class="row" data-k="${esc(key(r))}" tabindex="0">
        <td class="l n">${r._rank}</td>
        <td class="l"><span class="nm">${esc(n.name).replace(/\//g, "/<wbr>")}${trustBadges(s, false)}</span><span class="ns"><span class="net ${r.network === "mainnet" ? "main" : ""}">${esc(netName(r.network))}</span>${n.ns ? ` <span class="mono">${esc(n.ns)}</span>` : ""}</span></td>
        <td class="org">${measured ? `<b>${num(organic(s))}</b>` : '<span class="na">n/a</span>'}${delta}</td>
        <td class="hide-m">${s ? spark(measured ? l.map(organic) : l.map((x) => x.mau), measured ? C.or : C.dim) : ""}</td>
        <td class="hide-s mau">${s ? num(s.mau) : ""}</td>
        <td class="hide-m calls">${s ? num(s.calls) : ""}</td>
        <td class="l hide-s">${callsBadge(s)}</td>
        <td class="l pzc">${pips}</td></tr>`;
    }).join("") || `<tr><td colspan="8" class="empty">No tracked realm matches "${esc(q)}". <a href="#/eligible/${esc(q)}">Check it on the prize page</a> to see how to register it.</td></tr>`;
    if (animate) Motion.rows(tbody);
  };
  const tabs = [...app.querySelectorAll(".tab")], ind = app.querySelector(".tabs .ind");
  const placeInd = (b, anim) => Motion.indicator(ind, b, anim);
  tabs.forEach((b) => b.addEventListener("click", () => {
    if (net === b.dataset.net) return;
    net = b.dataset.net;
    tabs.forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    placeInd(b, true);
    draw(true);
  }));
  homeFilter = (v) => { q = v; draw(false); };
  const go = (tr) => { location.hash = "#/realm/" + tr.dataset.k; };
  tbody.addEventListener("click", (e) => { const tr = e.target.closest("tr.row"); if (tr) go(tr); });
  tbody.addEventListener("keydown", (e) => { const tr = e.target.closest("tr.row"); if (tr && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); go(tr); } });
  draw(false);
  placeInd(tabs[0], false);
  Motion.page("home");
}

function copyable(cmd) {
  return `<div class="cmd">${esc(cmd)}<button class="copy" type="button">Copy</button></div>`;
}

const CONC = 500; // permille: one wallet making half the calls or more
const concNote = (s) => (s && !isNA(s.top1_share) && s.top1_share >= CONC
  ? `<p class="conc">One wallet makes ${pm(s.top1_share)} of all calls. The grants rule counts wallets, not calls, so this does not block the prize, but most of this realm's activity comes from one address.</p>`
  : "");
const SITE = "https://lavinialencar.github.io/footfall/";
const badgeUrl = (r) => `${SITE}badge/${r.network}/${r.path}.svg`;
const badgeMd = (r) => `[![Footfall](${badgeUrl(r)})](${SITE}#/realm/${key(r)})`;

function ruleRow(ok, label, val, sub) {
  return `<div class="rule"><span class="ck ${ok == null ? "" : ok ? "ok" : "no"}">${ok == null ? DOT : ok ? CHECK : CROSS}</span><span>${label}${sub ? `<small>${sub}</small>` : ""}</span><span class="v">${val}</span></div>`;
}

// The realm's headline: calls against the people making them.
function story(r, l, s) {
  const pct = (a, b) => (a > 0 ? Math.round((b / a - 1) * 100) : null);
  const fmt = (p) => (p > 0 ? "+" : p < 0 ? MINUS : "") + Math.abs(p) + "%";
  const perWallet = s.mau > 0 ? (s.calls / s.mau).toFixed(1) : null;
  const measured = organic(s) !== NA;
  const who = measured
    ? `${num(organic(s))} of the ${num(s.mau)} monthly active wallets are not the team's and were not funded by it.`
    : "The team is not declared yet, so Footfall cannot split outside wallets from the team's own.";
  if (l.length < 2) {
    return `<section class="story"><div><h2>${num(s.calls)} calls from ${num(s.mau)} monthly active wallets</h2><p class="sub">First snapshot, ending ${esc(mdate(s.date, true))}. The trend shows up after the next weekly snapshot.</p>
      <p class="why">${perWallet ? `That is ${perWallet} calls per active wallet. ` : ""}${who}</p></div>
      <div class="big"><div class="c"><b data-count>${num(s.calls)}</b><span>calls</span></div><div class="w"><b data-count>${num(s.mau)}</b><span>monthly active wallets</span></div></div></section>`;
  }
  const a = l[0], dc = pct(a.calls, s.calls), dw = pct(a.mau, s.mau);
  const verb = (p) => (p > 0 ? "grew" : p < 0 ? "fell" : "held");
  const head = dc != null && dw != null
    ? (Math.sign(dc) !== Math.sign(dw) ? `Calls ${verb(dc)} while wallets ${verb(dw)}` : `Calls ${verb(dc)} ${Math.abs(dc)}%, wallets ${verb(dw)} ${Math.abs(dw)}%`)
    : `${num(s.calls)} calls from ${num(s.mau)} monthly active wallets`;
  const canIndex = a.calls > 0 && a.mau > 0;
  const narrow = innerWidth < 640;
  return `<section class="story"><div><h2>${esc(head)}</h2><p class="sub">${l.length} weekly snapshots, ${esc(mdate(a.date))} to ${esc(mdate(s.date, true))}</p>
      <div class="big">${dc != null ? `<div class="c"><b>${fmt(dc)}</b><span>calls</span></div>` : ""}${dw != null ? `<div class="w"><b>${fmt(dw)}</b><span>monthly active wallets</span></div>` : ""}</div>
      <p class="why">${perWallet ? `Now ${perWallet} calls per active wallet. ` : ""}${who}</p></div>
    <div>${canIndex ? indexChart(l.map((x) => x.date), l.map((x) => x.calls), l.map((x) => x.mau), { w: narrow ? 380 : 620, h: narrow ? 220 : 250, narrow }) : ""}</div></section>`;
}

function realmPage(k) {
  const cw = innerWidth < 640 ? 400 : 780;
  const r = DB.realms.find((x) => key(x) === k);
  if (!r) {
    app.innerHTML = `<div class="wrap"><div class="crumb"><a href="#/">Realms</a> / not tracked</div><div class="page-h" style="padding-top:20px"><h1>Not tracked</h1><p><span class="mono">${esc(k)}</span> is not in the registry. <a href="#/eligible">Check a realm</a> to see how to register it.</p></div></div>`;
    return;
  }
  const l = live(r), s = latest(r) || r.snapshots[r.snapshots.length - 1], so = src(r), n = names(r);
  if (!s) { app.innerHTML = `<div class="wrap"><div class="crumb"><a href="#/">Realms</a> / ${esc(n.name)}</div><div class="page-h" style="padding-top:20px"><h1>${esc(n.name)}</h1><p>Registered, with no snapshot yet. An attestor measures new realms at the next weekly run.</p></div></div>`; return; }
  const P = l.length > 1 ? l[l.length - 2] : null, measured = organic(s) !== NA;
  const dates = l.map((x) => x.date);
  const funcs = (s.top_funcs || "").split(",").filter(Boolean).map((f) => { const [a, c, w] = f.split(":"); return { n: a, c: +c, w: +w }; });
  const maxc = Math.max(1, ...funcs.map((f) => f.c));
  const perWallet = s.mau > 0 ? (s.calls / s.mau).toFixed(1) : "n/a";
  const verify = `curl -sO https://raw.githubusercontent.com/lavinialencar/footfall/main/collector/footfall.py\npython3 footfall.py verify ${r.path} --network ${r.network} --to-height ${s.to} --registry ${so.name} --footfall ${so.registry}`;
  const disputes = r.snapshots.flatMap((x) => (x.disputes || []).map((d) => ({ ...d, to: x.to })));
  const vs = P ? `vs ${mdate(P.date)} snapshot` : "First snapshot";
  const delta = (f) => (P ? (isNA(f(s)) || isNA(f(P)) ? "" : dBadge(f(s) - f(P))) : NEW);
  const kc = (measured
    ? [["Organic monthly active", organic, "or"], ["Organic unique addresses", (x) => x.organic_users, ""], ["Calls", (x) => x.calls, "ca"]]
    : [["Monthly active wallets", (x) => x.mau, "or"], ["Unique addresses", (x) => x.users, ""], ["Calls", (x) => x.calls, "ca"]])
    .map(([lab, f, cl]) => `<div class="nc"><div class="l">${lab}</div><div class="v ${cl}"><b data-count>${num(f(s))}</b>${delta(f)}</div><div class="s">${vs}</div></div>`).join("");
  const mk = (measured
    ? [[num(s.mau), "All monthly active"], [num(s.wau), "Weekly active"], [pm(s.retention_w1), "Week-1 retention"], [pm(s.organic_share), "Organic share of calls"]]
    : [[num(s.wau), "Weekly active"], [pm(s.retention_w1), "Week-1 retention"], [perWallet, "Calls per active wallet"], ['<span class="na">n/a</span>', "Organic share of calls"]])
    .map(([v, lab]) => `<div><b>${v}</b><span>${lab}</span></div>`).join("");
  const wallets = [];
  if (l.some((x) => organic(x) !== NA)) wallets.push({ name: "Organic monthly active", color: C.or, values: l.map(organic) });
  wallets.push({ name: "All monthly active", color: wallets.length ? C.cream : C.or, values: l.map((x) => x.mau), nolabel: wallets.length > 0 }, { name: "Weekly active", color: wallets.length ? C.calls : C.cream, values: l.map((x) => x.wau), dash: true });
  const p = prizeVals(s), onMain = r.network === "mainnet";
  const rules = (bar) => p.map((v, i) => ruleRow(v >= bar[i], BAR_NAMES[i], `${num(v)} / ${num(bar[i])}`)).join("");
  const prize = p
    ? `<div class="verdict-l"><span>${barsMet(p, BAR3)} of 3</span> month-3 bars met</div>
       ${ruleRow(onMain, "Runs on mainnet", onMain ? "yes" : "no")}
       <div class="ph">Month 3<span>${barsMet(p, BAR3)} of 3</span></div>${rules(BAR3)}
       <div class="ph">Month 6<span>${barsMet(p, BAR6)} of 3</span></div>${rules(BAR6)}
       ${concNote(s)}
       <p class="s" style="margin-top:12px">Direct calls are the organic ones: calls times the organic share, as the registry counts them. The launch date is not in the data, so both bars show.</p>`
    : `<p class="s" style="margin-top:12px">Organic numbers were not published for this realm, so the prize bars cannot be checked yet. The namespace owner can declare the team with one call to the registry.</p>`;
  const legend = (list) => `<div class="legend">${list.map((w) => `<span style="color:${w.color}"><i class="${w.dash ? "dash" : ""}" style="background:${w.color}"></i><span style="color:var(--mut)">${esc(w.name)}</span></span>`).join("")}</div>`;
  app.innerHTML = `
  <div class="wrap">
  <div class="crumb"><a href="#/">Realms</a> / ${esc(n.name)}</div>
  <div class="rh"><div><h1>${esc(n.name)}</h1><div class="p">${esc(r.path)}</div>
    <div class="tags">${netBadge(r)}${trustBadges(s, true)}${callsBadge(s)}<span class="st nm2">Rank ${r._rank} of ${RANKED.length}</span></div></div>
    <div class="acts"><a class="btn" href="${esc(realmURL(r))}">Open the realm ${ARROW}</a><button class="btn pri" type="button" id="to-verify">Verify this snapshot</button></div></div>
  ${story(r, l, s)}
  <div class="lay">
    <div>
      <div class="kc">${kc}</div>
      <div class="mk">${mk}</div>
      <div class="box"><div class="sh"><h3>Wallets per weekly snapshot</h3>${legend(wallets)}</div>${linechart(dates, wallets, { area: "rgba(255,90,31,.08)", labels: dates.length <= 6 ? "all" : "last", w: cw, h: cw < 780 ? 230 : 280 })}</div>
      <div class="box"><h3>Calls per weekly snapshot</h3><p class="s">${num(s.calls)} calls from ${num(s.mau)} monthly active wallets.${isNA(s.top1_share) ? "" : ` One wallet made ${pm(s.top1_share)} of them.`}</p>${bars(dates, l.map((x) => x.calls), { w: cw })}
        ${funcs.length ? `<div class="fn">${funcs.map((f) => `<div class="f"><span class="k">${esc(f.n)}</span><span class="t"><i style="width:${Math.max(1.5, (100 * f.c) / maxc).toFixed(1)}%"></i></span><span class="v">${num(f.c)} call${f.c === 1 ? "" : "s"}, <b>${num(f.w)}</b> wallet${f.w === 1 ? "" : "s"}</span></div>`).join("")}</div>` : ""}</div>
      <div class="box"><div class="sh"><h3>Retention and organic share</h3>${legend([{ name: "Come back the next week", color: C.or }, { name: "Calls not made by the team or wallets it funded", color: C.cream }])}</div>${linechart(dates, [{ name: "Week-1 retention", color: C.or, values: l.map((x) => x.retention_w1) }, { name: "Organic share of calls", color: C.cream, values: l.map((x) => x.organic_share) }], { pct: true, w: cw, h: cw < 780 ? 190 : 220, labels: "last" })}</div>
    </div>
    <div class="side">
      <div class="box"><h3>Prize check</h3><p class="s">Builder Retention Prize, organic wallets only.</p>${prize}
        <div class="actions">${ownerOnly(s) ? `<a class="btn" href="#/add/${esc(r.path)}" title="${OWNER_ONLY_TIP}">Your realm? Declare the team</a>` : ""}<a class="btn" href="#/eligible/${esc(r.path)}">Full prize check</a></div></div>
      <div class="box" id="verify"><h3>Verify it</h3><p class="s">Recompute the snapshot with the open collector (Python 3, no dependencies) and compare the hash stored on chain.</p>
        ${copyable(verify)}
        <dl class="kv"><dt>Input hash</dt><dd>${esc(s.data_hash)}</dd>${s.wallets_root ? `<dt>Wallets root</dt><dd>${esc(s.wallets_root)}</dd>` : ""}<dt>Blocks</dt><dd>${num(s.from)} to ${num(s.to)}</dd><dt>Ends</dt><dd>${esc(mdate(s.date, true))}</dd><dt>Team on chain</dt><dd>${r.team ? esc(r.team) : "not declared"}</dd></dl>
        <div class="actions">
          <a class="btn pri" href="${esc(txURL(r, "Confirm", { network: r.network, path: r.path, toHeight: s.to }))}">Confirm it</a>
          <a class="btn" href="${esc(txURL(r, "Dispute", { network: r.network, path: r.path, toHeight: s.to }))}">Dispute it</a>
          <a class="btn" href="${esc(regURL(r))}">Registry page</a>
        </div></div>
      <div class="box"><h3>Badge for your README</h3><p class="s">Shows the latest organic monthly actives and links back here. It refreshes with the site, every six hours.</p>
        <p class="badge-prev"><img src="${esc(`badge/${r.network}/${r.path}.svg`)}" alt="Footfall badge" height="20" loading="lazy"></p>
        ${copyable(badgeMd(r))}</div>
    </div>
  </div>
  ${disputes.length ? `<div class="sub"><div class="sh"><h2>Disputes</h2></div>${disputes.map((d) => `<div class="dispute ${d.dismissed ? "dismissed" : ""}"><b>${d.proven ? "Proven on chain" : d.dismissed ? "Dismissed" : "Open"}</b>, snapshot ending at block ${num(d.to)}, by <span class="mono">${esc(d.by)}</span><br>${esc(d.reason)}${d.dismissed ? `<br><span class="muted">Dismissed: ${esc(d.dismiss_reason)}</span>` : ""}</div>`).join("")}</div>` : ""}
  <div class="sub"><div class="sh"><h2>All snapshots</h2><p>${r.snapshots.length} on chain, newest first</p></div>
  <div class="tw"><table class="snaps">
    <thead><tr><th>Ends</th><th>Blocks</th><th>Monthly active</th><th>Organic</th><th>Calls</th><th>Input hash</th><th>Status</th></tr></thead>
    <tbody>${r.snapshots.slice().reverse().map((x) => `<tr class="${x.revoked ? "rv" : ""}"><td>${esc(mdate(x.date, true))}</td><td>${num(x.from)} to ${num(x.to)}</td><td>${num(x.mau)}</td><td class="o">${num(x.organic_mau)}</td><td>${num(x.calls)}</td><td class="h">${esc((x.data_hash || "").slice(0, 16))}…</td><td>${x.revoked ? '<span class="st bad">Revoked</span>' : x.self_reported ? '<span class="st self">Self-reported</span>' : `<span class="st att">${CHECK}Attested</span>`}</td></tr>`).join("")}</tbody>
  </table></div></div>
  </div>`;
  app.querySelector("#to-verify").addEventListener("click", () => document.getElementById("verify").scrollIntoView({ behavior: Motion.reduced() ? "auto" : "smooth", block: "start" }));
  Motion.page("realm");
}

function eligible(prefill) {
  const tracked = RANKED;
  app.innerHTML = `
  <div class="wrap">
  <section class="page-h">
    <h1>Does your realm qualify for the Builder Retention Prize?</h1>
    <p>The prize asks for 50 unique addresses and 20 monthly active ones, and wallets funded by the team do not count. Footfall measures exactly that. Type a realm path to see where it stands.</p>
  </section>
  <form class="field"><input name="p" placeholder="gno.land/r/you/app" autocomplete="off" spellcheck="false" aria-label="Realm path"><button class="btn pri lg" type="submit">Check</button></form>
  <div class="suggest"><span>Try</span>${tracked.slice(0, 6).map((r) => `<button type="button" data-p="${esc(r.path)}">${esc(names(r).name)}</button>`).join("")}</div>
  <div id="result" class="result"></div>
  </div>`;
  const form = app.querySelector("form"), input = form.p, out = app.querySelector("#result");
  const run = (p) => {
    p = p.trim().replace(/^https?:\/\/[^/]+/, "").replace(/^\/?r\//, "gno.land/r/").replace(/^\//, "");
    if (!p) { input.focus(); return; }
    if (!p.startsWith("gno.land/")) p = "gno.land/" + p;
    input.value = p;
    history.replaceState(null, "", "#/eligible/" + p);
    const r = DB.realms.find((x) => x.path === p && x.network === "mainnet") || DB.realms.find((x) => x.path === p);
    if (!r) {
      out.innerHTML = `<div class="verdict wide"><b class="vt">Not tracked yet.</b><p>Footfall has no snapshot for <span class="mono">${esc(p)}</span>. The namespace owner can register it in two wallet signatures.</p>
      <a class="btn pri" href="#/add/${esc(p)}">Add this realm</a></div>`;
      Motion.result(out);
      return;
    }
    const s = latest(r);
    const att = r.snapshots.filter((x) => !x.revoked && !x.self_reported).pop();
    const base = att || s;
    const measured = base.organic_mau !== NA;
    const u = base.organic_users, m = base.organic_mau;
    const blocking = openDisputes(base).filter((d) => d.proven || d.by_attestor);
    const rows = [
      ruleRow(measured ? u >= PRIZE.users : null, "50 unique addresses", measured ? `${num(u)} / 50` : "n/a", "Distinct wallets in the snapshot range, without the team and wallets it funded"),
      ruleRow(measured ? m >= PRIZE.mau : null, "20 monthly active addresses", measured ? `${num(m)} / 20` : "n/a", "Organic wallets active in the last 30 days of the range"),
      ruleRow(measured ? true : null, "Team-funded wallets excluded", measured ? (ownerOnly(base) ? "owner only" : "yes") : "n/a", measured ? (ownerOnly(base) ? OWNER_ONLY_TIP : "Team declared on chain with SetTeam; those wallets and the wallets they funded are removed") : "Organic numbers were not measured in this snapshot"),
      ruleRow(att ? true : false, "Measured by an attestor", att ? "yes" : "no", att ? "Not self-reported, and the input hash can be recomputed" : "Only self-reported numbers so far"),
      ruleRow(blocking.length ? false : true, "No blocking dispute", blocking.length ? blocking.length : "none", blocking.length ? "An attestor dispute or a proven one is open" : "Nothing open that blocks a payout"),
    ];
    const ok = measured && u >= PRIZE.users && m >= PRIZE.mau && att && !blocking.length;
    const onchain = r.eligible ? `<p class="muted">On chain, the grants realm's check (<span class="mono">IsEligible</span> with at least 20 organic monthly actives) answers: ${r.eligible.ok ? "yes" : "no"}${r.eligible.reason ? ", " + esc(r.eligible.reason) : ""}. That check does not include the 50 unique addresses above.</p>` : `<p class="muted">Computed from the published numbers. The registry this realm comes from predates <span class="mono">IsEligible</span>, which newer registries answer on chain.</p>`;
    out.innerHTML = `<div class="box"><h3>${esc(names(r).name)}</h3><p class="s">${esc(netName(r.network))}, <span class="mono">${esc(r.path)}</span></p><div style="margin-top:8px">${rows.join("")}</div>${concNote(base)}</div>
      <div class="verdict ${measured ? (ok ? "yes" : "no") : ""}"><b class="vt">${!measured ? "Cannot tell yet." : ok ? "On track for the prize floor." : "Not there yet."}</b><p>Snapshot ending ${esc(mdate(base.date, true))} on ${esc(netName(r.network))}, blocks ${num(base.from)} to ${num(base.to)}.</p>${onchain}
      <a class="btn" href="#/realm/${esc(key(r))}">See its history and verify it</a></div>`;
    Motion.result(out);
  };
  form.addEventListener("submit", (e) => { e.preventDefault(); run(input.value); });
  app.querySelectorAll(".suggest button").forEach((b) => b.addEventListener("click", () => run(b.dataset.p)));
  if (prefill) run(prefill);
  Motion.page("eligible");
}

function how() {
  const ex = exampleSnap();
  const hash = ex && ex.s.data_hash ? ex.s.data_hash.slice(0, 12) + "…" : "";
  app.innerHTML = `<div class="wrap how-page">
  <section class="page-h">
    <h1>How Footfall works</h1>
    <p>A realm cannot read other realms' transaction history, so the counting happens off chain, in an open-source Python collector that reads the public indexer. What goes on chain is the result, the block range and a SHA-256 hash of the exact input.${ex ? ` The examples below are from ${esc(names(ex.r).name)} on ${esc(netName(ex.r.network))}.` : ""}</p>
  </section>
  <h2 class="sx">How a number gets on chain</h2>
  <p class="lead">Four steps, from public chain data to a number any realm can read.</p>
  ${flow(pipelineSteps(), "How a number gets on chain")}
  <h2 class="sx">What a snapshot holds</h2>
  <div class="held">
    <div><h3>Wallets</h3><p>Distinct callers in the range, active in the last 7 and 30 days, and how many came back the week after their first call.</p></div>
    <div><h3>Organic numbers</h3><p>The same counts without the team's declared wallets and the wallets they funded.</p></div>
    <div><h3>Proof material</h3><p>The method, the block range and the input hash. Snapshots written by the v5 registry also carry a Merkle root of the counted wallets.</p></div>
  </div>
  <h2 class="sx">You do not have to trust the attestor</h2>
  <p class="lead">Each snapshot can be recomputed from public data. If it does not match, the objection goes on chain, on the realm's own page, where every visitor sees it.</p>
  ${flow([
    ["Commit", "The snapshot stores the SHA-256 of its exact input: every call, the team and the funded wallets.", hash],
    ["Recompute", 'The collector\'s <span class="mono">verify</span> command rebuilds it from the indexer and compares every field. A GitHub Action does it daily.', "MATCH or DIFF"],
    ["Dispute", "Anyone files an objection with the block range and a reason. It shows under the snapshot.", "Dispute(..., reason)"],
    ["Revoke", "A bad snapshot is withdrawn. It stays on the page, struck out, and stops counting.", "Revoke(..., toHeight)"],
  ], "How a snapshot is checked")}
  <div class="rely">
    <div><h3>Team wallets can be proven</h3><p>If a counted wallet belongs to the declared team, <span class="mono">ChallengeTeamWallet</span> proves it in Gno and the snapshot is marked disputed, with no admin involved.</p></div>
    <div><h3>Other realms can rely on it</h3><p><span class="mono">IsEligible</span> answers whether a realm's numbers can back a payout; the grants realm pays only when it says yes.</p></div>
  </div>
  <h2 class="sx">Read more</h2>
  <div class="links"><a class="btn" href="https://github.com/lavinialencar/footfall#readme">README</a><a class="btn" href="https://github.com/lavinialencar/footfall/blob/main/docs/method.md">Method</a><a class="btn" href="https://github.com/lavinialencar/footfall/blob/main/docs/verify.md">Verify a snapshot</a><a class="btn" href="https://github.com/lavinialencar/footfall/blob/main/docs/api.md">Realm API</a></div>
  </div>`;
  Motion.page("how");
}

// ---------- motion (GSAP, vendored in web/vendor) ----------
// Everything renders in its final state first. Motion only runs when GSAP loaded
// and the visitor has not asked for reduced motion; hidden "from" states are set
// by GSAP in the same task, so nothing is hidden by CSS.
const Motion = (() => {
  const G = () => window.gsap;
  const reduced = () => !G() || matchMedia("(prefers-reduced-motion: reduce)").matches;
  const EASE = "expo.out";
  let ctx = null, firstLoad = true;
  if (window.gsap && window.ScrollTrigger) gsap.registerPlugin(ScrollTrigger);

  // Count a number up to its exact formatted text, keeping its width so nothing moves.
  function countUp(el, delay) {
    const final = el.innerHTML, target = parseInt(el.textContent.replace(/[^0-9]/g, ""), 10);
    if (!isFinite(target) || target === 0 || /[^0-9,]/.test(el.textContent.trim())) return;
    el.style.minWidth = el.getBoundingClientRect().width + "px";
    const o = { v: 0 };
    gsap.to(o, { v: target, duration: 1.1, delay, ease: "power3.out", onUpdate: () => { el.textContent = Math.round(o.v).toLocaleString("en-US"); }, onComplete: () => { el.innerHTML = final; el.style.minWidth = ""; } });
  }
  function drawChart(svg, delay, tl) {
    const t = tl || gsap.timeline({ delay });
    const lines = svg.querySelectorAll(".ln:not(.dash)"), dashes = svg.querySelectorAll(".ln.dash");
    if (lines.length) t.fromTo(lines, { strokeDasharray: "1 1", strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 1, ease: "power2.inOut", stagger: 0.35, clearProps: "strokeDasharray,strokeDashoffset" }, 0);
    if (dashes.length) t.from(dashes, { opacity: 0, duration: 0.6 }, 0.3);
    const ar = svg.querySelectorAll(".ar");
    if (ar.length) t.from(ar, { opacity: 0, duration: 0.8, ease: "power1.out" }, 0.4);
    const br = svg.querySelectorAll(".br");
    if (br.length) t.from(br, { scaleY: 0, transformOrigin: "50% 100%", duration: 0.7, ease: EASE, stagger: 0.08 }, 0);
    const pts = svg.querySelectorAll(".pt, .lb");
    if (pts.length) t.from(pts, { opacity: 0, duration: 0.35, stagger: 0.03 }, lines.length ? 0.55 : 0.35);
    return t;
  }
  const onScroll = (el, fn) => ScrollTrigger.create({ trigger: el, start: "top 88%", once: true, onEnter: fn });

  function page(kind) {
    if (ctx) { ctx.revert(); ctx = null; }
    if (reduced()) { app.removeAttribute("aria-busy"); return; }
    app.setAttribute("aria-busy", "true");
    ctx = gsap.context(() => {
      if (kind === "home") {
        const tl = gsap.timeline({ defaults: { ease: EASE }, onComplete: () => app.removeAttribute("aria-busy") });
        if (firstLoad) tl.from(".top .mark .fp1, .top .mark .fp2", { y: 6, opacity: 0, duration: 0.5, stagger: 0.18 }, 0);
        tl.from(".hero .l1", { y: 24, opacity: 0, duration: 0.8 }, 0.05)
          .from(".hero .l2", { y: 24, opacity: 0, duration: 0.8 }, 0.3)
          .fromTo(".hero em", { color: "#F3EFE9" }, { color: "#FF5A1F", duration: 0.5, ease: "power1.inOut", clearProps: "color" }, 0.9)
          .from(".hero .lede, .hero .cta", { y: 12, opacity: 0, duration: 0.7, stagger: 0.08 }, 0.45)
          .from(".panel", { y: 28, opacity: 0, duration: 0.9 }, 0.55);
        app.querySelectorAll(".panel [data-count]").forEach((el, i) => countUp(el, 0.75 + i * 0.08));
        app.querySelectorAll(".panel svg.chart").forEach((svg, i) => drawChart(svg, 0.9 + i * 0.12));
        const tb = app.querySelector("tbody");
        onScroll(tb, () => rows(tb, true));
        flows();
      } else if (kind === "realm") {
        const tl = gsap.timeline({ defaults: { ease: EASE }, onComplete: () => app.removeAttribute("aria-busy") });
        tl.from(".rh h1, .rh .p, .rh .tags, .rh .acts", { y: 14, opacity: 0, duration: 0.6, stagger: 0.06 }, 0)
          .from(".story", { y: 20, opacity: 0, duration: 0.7 }, 0.2)
          .from(".story .big > div", { y: 10, opacity: 0, duration: 0.6, stagger: 0.25 }, 0.45);
        const st = app.querySelector(".story svg.chart");
        if (st) drawChart(st, 0.6);
        app.querySelectorAll(".story [data-count], .kc [data-count]").forEach((el, i) => countUp(el, 0.4 + i * 0.06));
        app.querySelectorAll(".lay svg.chart").forEach((svg) => {
          const box = svg.closest(".box");
          if (box.getBoundingClientRect().top < innerHeight) drawChart(svg, 0.6); else onScroll(box, () => drawChart(svg, 0));
        });
        const fn = app.querySelectorAll(".fn .t i");
        if (fn.length) onScroll(fn[0].closest(".fn"), () => gsap.from(fn, { scaleX: 0, duration: 0.8, ease: EASE, stagger: 0.05 }));
        gsap.utils.toArray(".sub, .side .box").forEach((el) => { if (el.getBoundingClientRect().top > innerHeight) { gsap.set(el, { opacity: 0, y: 16 }); onScroll(el, () => gsap.to(el, { opacity: 1, y: 0, duration: 0.6, ease: EASE })); } });
      } else {
        gsap.timeline({ defaults: { ease: EASE }, onComplete: () => app.removeAttribute("aria-busy") })
          .from(".page-h > *", { y: 16, opacity: 0, duration: 0.7, stagger: 0.08 }, 0)
          .from(".field, .suggest", { y: 10, opacity: 0, duration: 0.6, stagger: 0.06 }, 0.2);
        flows();
        gsap.utils.toArray(".held, .rely, .links").forEach((el) => { gsap.set(el, { opacity: 0, y: 16 }); onScroll(el, () => gsap.to(el, { opacity: 1, y: 0, duration: 0.6, ease: EASE })); });
      }
    }, app);
    firstLoad = false;
  }
  // The rail draws left to right and each step lands as the line reaches it.
  function flows() {
    app.querySelectorAll(".flow").forEach((f) => {
      const rail = f.querySelector(".rail"), items = f.querySelectorAll("li");
      const wide = getComputedStyle(rail).display !== "none";
      gsap.set(items, { opacity: 0, y: 16 });
      if (wide) gsap.set(rail, { scaleX: 0 });
      onScroll(f, () => {
        const tl = gsap.timeline({ defaults: { ease: EASE } });
        if (wide) tl.to(rail, { scaleX: 1, duration: 1.4, ease: "power2.inOut" }, 0);
        tl.to(items, { opacity: 1, y: 0, duration: 0.7, stagger: wide ? 0.3 : 0.12 }, 0.1);
        tl.from(f.querySelectorAll(".pill"), { scale: 0.6, duration: 0.5, ease: "back.out(2)", stagger: wide ? 0.3 : 0.12 }, 0.1);
      });
    });
  }
  // Ranking rows: a short capped stagger, on first view and on tab switch only.
  function rows(tbody, scrolled) {
    if (reduced()) return;
    const trs = [...tbody.querySelectorAll("tr")].slice(0, 14);
    const run = () => gsap.from(trs, { opacity: 0, y: 10, duration: 0.45, ease: EASE, stagger: 0.03, clearProps: "opacity,transform" });
    if (scrolled || !ctx) run(); else ctx.add(run);
  }
  function indicator(ind, btn, anim) {
    if (!ind || !btn) return;
    const x = btn.offsetLeft, w = btn.offsetWidth;
    if (!anim || reduced()) { ind.style.transform = `translateX(${x}px)`; ind.style.width = w + "px"; return; }
    gsap.to(ind, { x, width: w, duration: 0.35, ease: "power3.out" });
  }
  function result(out) {
    if (reduced()) return;
    gsap.timeline({ defaults: { ease: EASE } })
      .from(out.children, { y: 14, opacity: 0, duration: 0.55, stagger: 0.1 })
      .from(out.querySelectorAll(".rule"), { opacity: 0, x: -6, duration: 0.35, stagger: 0.05 }, 0.15);
  }
  function sugg(box, opening) {
    if (reduced()) return;
    if (opening) gsap.fromTo(box, { opacity: 0, y: -6 }, { opacity: 1, y: 0, duration: 0.2, ease: "power2.out", clearProps: "opacity,transform" });
    gsap.from(box.children, { opacity: 0, duration: 0.18, stagger: 0.015 });
  }
  function copied(btn) {
    if (reduced()) return;
    gsap.fromTo(btn, { scale: 0.92 }, { scale: 1, duration: 0.35, ease: "back.out(3)" });
  }
  return { page, rows, indicator, result, sugg, copied, reduced };
})();

// ---------- header search ----------
function matches(r, q) {
  if (!q) return true;
  const t = q.replace(/^https?:\/\/[^/]+\//, "").replace(/^\//, "");
  const n = names(r);
  return r.path.toLowerCase().includes(t) || n.name.toLowerCase().includes(t) || (r.network + "/" + r.path).toLowerCase().includes(t);
}
function setupSearch() {
  const q = document.getElementById("q"), box = document.getElementById("sugg");
  let hits = [], sel = 0;
  const close = () => { box.classList.remove("open"); q.setAttribute("aria-expanded", "false"); };
  const paint = () => {
    const v = q.value.trim().toLowerCase();
    if (homeFilter) homeFilter(v);
    if (!v) { hits = []; close(); return; }
    hits = RANKED.filter((r) => matches(r, v)).slice(0, 8);
    sel = 0;
    box.innerHTML = hits.length
      ? hits.map((r, i) => `<a href="#/realm/${esc(key(r))}" role="option" class="${i === sel ? "on" : ""}"><span>${esc(names(r).name)} <span class="muted">${esc(names(r).ns)}</span></span><small>${esc(netName(r.network))}</small></a>`).join("")
      : `<p>No tracked realm matches. Press Enter to check it on the prize page.</p>`;
    const opening = !box.classList.contains("open");
    box.classList.add("open");
    q.setAttribute("aria-expanded", "true");
    Motion.sugg(box, opening);
  };
  const mark = () => box.querySelectorAll("a").forEach((a, i) => a.classList.toggle("on", i === sel));
  q.addEventListener("input", paint);
  q.addEventListener("focus", () => { if (q.value.trim()) paint(); });
  q.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" && hits.length) { e.preventDefault(); sel = (sel + 1) % hits.length; mark(); }
    else if (e.key === "ArrowUp" && hits.length) { e.preventDefault(); sel = (sel - 1 + hits.length) % hits.length; mark(); }
    else if (e.key === "Escape") { close(); q.blur(); }
    else if (e.key === "Enter") {
      e.preventDefault();
      const v = q.value.trim();
      if (!v) return;
      const exact = RANKED.find((r) => r.path.toLowerCase() === v.toLowerCase().replace(/^https?:\/\/[^/]+\//, "gno.land/"));
      const r = exact || hits[sel];
      close(); q.blur();
      if (r) { q.value = ""; location.hash = "#/realm/" + key(r); }
      else location.hash = "#/eligible/" + v;
    }
  });
  box.addEventListener("mousedown", (e) => { if (e.target.closest("a")) q.value = ""; });
  document.addEventListener("click", (e) => { if (!e.target.closest(".hs")) close(); });
  document.addEventListener("keydown", (e) => {
    if (e.key === "/" && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) { e.preventDefault(); q.focus(); }
  });
}

// Add a realm: Register and SetTeam signed in Adena, with gnoweb and gnokey as fallbacks.
const MAINNET = { chainId: "gnoland-1", name: "Gno.land mainnet", rpc: "https://rpc.gno.land:443", gnoweb: "https://gno.land" };
const registryPath = () => ((DB.sources || []).find((s) => s.name === "mainnet") || {}).registry || "gno.land/r/g1gd6lz8u324jgrpaax3tghg07qqlyfjn0kfjhdt/footfall/v5";
const cleanPath = (p) => { p = (p || "").trim().replace(/^https?:\/\/[^/]+/, "").replace(/\$.*$/, "").replace(/^\/?r\//, "gno.land/r/").replace(/^\//, ""); return p && !p.startsWith("gno.land/") ? "gno.land/" + p : p; };
const cleanTeam = (w) => (w || "").split(/[\s,]+/).filter(Boolean).join(",");
const validPath = (p) => /^gno\.land\/r\/[a-z0-9_]+(\/[a-z0-9_.\-]+)+$/i.test(p);
const validTeam = (w) => !w || w.split(",").every((a) => /^g1[0-9a-z]{38}$/.test(a));
function helpLink(func, args) {
  const q = Object.entries(args).map(([k, v]) => `&${k}=${encodeURIComponent(v)}`).join("");
  return `${MAINNET.gnoweb}/${registryPath().replace(/^gno\.land\//, "")}$help&func=${func}${q}`;
}
const gnokeyCmd = (func, args) => `gnokey maketx call -pkgpath "${registryPath()}" -func "${func}" ${args.map((a) => `-args "${a}"`).join(" ")} -gas-fee 1000000ugnot -gas-wanted 20000000 -broadcast -chainid ${MAINNET.chainId} -remote ${MAINNET.rpc} <your key>`;
async function adenaCall(func, args) {
  const w = window.adena;
  if (!w) throw new Error("Adena is not installed in this browser. Use the gnoweb link or the gnokey command below.");
  const est = await w.AddEstablish("Footfall");
  if (est.status !== "success" && est.status !== "already_connected" && est.type !== "ALREADY_CONNECTED") throw new Error(est.message || "Connection refused in Adena.");
  let sw = await w.SwitchNetwork(MAINNET.chainId);
  if (sw.status !== "success" && sw.type !== "REDUNDANT_CHANGE_REQUEST") {
    await w.AddNetwork({ chainId: MAINNET.chainId, chainName: MAINNET.name, rpcUrl: MAINNET.rpc });
    sw = await w.SwitchNetwork(MAINNET.chainId);
  }
  const acc = await w.GetAccount();
  if (acc.status !== "success") throw new Error("Adena did not share an account.");
  const r = await w.DoContract({ messages: [{ type: "/vm.m_call", value: { caller: acc.data.address, send: "", pkg_path: registryPath(), func, args } }], gasFee: 1000000, gasWanted: 20000000 });
  if (r.status !== "success") throw new Error(r.message || "The transaction was not sent.");
  return r.data && (r.data.hash || r.data.txHash);
}
function addRealm(prefill) {
  app.innerHTML = `
  <div class="wrap">
  <section class="page-h">
    <h1>Add your realm in two signatures</h1>
    <p>Sign from the wallet that owns the realm's namespace. <b>Register</b> puts the realm on the board so an attestor measures it. <b>SetTeam</b> lists your own wallets, so they and every wallet they funded stay out of the organic count. You pay only gas and the storage deposit, from your wallet.</p>
  </section>
  <form class="add" novalidate>
    <label>Realm path<input name="p" placeholder="gno.land/r/you/app" autocomplete="off" spellcheck="false" value="${esc(cleanPath(prefill))}"></label>
    <label>Your team wallets <small>optional, comma-separated g1 addresses you or your team control</small><textarea name="w" rows="2" spellcheck="false" placeholder="g1..., g1..."></textarea></label>
  </form>
  <ol class="add-steps" id="steps"></ol>
  <p class="muted">Not sure the realm is already tracked? <a href="#/eligible">Check it first</a>. Want numbers today instead of waiting for an attestor? Run the collector yourself and publish them as self-reported: <a href="https://github.com/lavinialencar/footfall/blob/main/docs/verify.md">how</a>.</p>
  </div>`;
  const form = app.querySelector("form"), steps = app.querySelector("#steps");
  const draw = () => {
    const p = cleanPath(form.p.value), w = cleanTeam(form.w.value);
    const okP = validPath(p), okW = validTeam(w);
    const step = (n, func, args, argObj, what, ready, why) => `<li class="box"><div class="sh"><h3><span class="n">${n}</span>${func}</h3><span class="s">${what}</span></div>
      ${ready ? `<div class="row"><button class="btn pri" type="button" data-f="${func}" data-a='${esc(JSON.stringify(args))}'>Sign in Adena</button><a class="btn" href="${esc(helpLink(func, argObj))}" target="_blank" rel="noopener">Open prefilled in gnoweb</a></div><p class="st-msg" aria-live="polite"></p>
      <details><summary>Or with gnokey</summary>${copyable(gnokeyCmd(func, args))}</details>` : `<p class="s">${why}</p>`}</li>`;
    steps.innerHTML =
      step(1, "Register", ["mainnet", p], { network: "mainnet", path: p }, "Puts the realm on the board.", okP, p ? "That does not look like a realm path. It starts with gno.land/r/." : "Type the realm path above.") +
      step(2, "SetTeam", ["mainnet", p, w], { network: "mainnet", path: p, wallets: w }, "Leaves your own wallets out of the organic count.", okP && okW && w, !okW ? "One of the wallets is not a g1 address." : "Add your team wallets above. Without them, only the namespace owner is left out and the organic count is an upper bound.");
  };
  form.addEventListener("input", draw);
  steps.addEventListener("click", async (e) => {
    const b = e.target.closest("button[data-f]");
    if (!b) return;
    const msg = b.closest("li").querySelector(".st-msg");
    b.disabled = true; msg.textContent = "Waiting for Adena…";
    try {
      const hash = await adenaCall(b.dataset.f, JSON.parse(b.dataset.a));
      msg.innerHTML = `Sent${hash ? `: <a href="https://gnoscan.io/transactions/details?txhash=${encodeURIComponent(hash)}" target="_blank" rel="noopener">see it on GnoScan</a>` : "."}`;
    } catch (err) { msg.textContent = err.message || String(err); }
    b.disabled = false;
  });
  draw();
}

function route() {
  const h = decodeURIComponent(location.hash.replace(/^#\/?/, ""));
  const [page, ...rest] = h.split("/");
  const cur = page === "realm" ? "home" : page || "home";
  document.querySelectorAll("[data-nav]").forEach((a) => a.classList.toggle("on", a.dataset.nav === cur));
  document.getElementById("sugg").classList.remove("open");
  homeFilter = null;
  window.scrollTo(0, 0);
  if (page === "realm") realmPage(rest.join("/"));
  else if (page === "eligible") eligible(rest.join("/"));
  else if (page === "how") how();
  else if (page === "add") addRealm(rest.join("/"));
  else home();
  if (page !== "" && page !== undefined) document.getElementById("q").value = "";
  if (window.ScrollTrigger) ScrollTrigger.refresh();
}

document.addEventListener("click", (e) => {
  const b = e.target.closest(".copy");
  if (!b) return;
  const text = b.parentElement.firstChild.textContent;
  navigator.clipboard?.writeText(text).then(() => { b.textContent = "Copied"; Motion.copied(b); setTimeout(() => (b.textContent = "Copy"), 1400); });
});

fetch("data/realms.json", { cache: "no-cache" })
  .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
  .then((d) => {
    DB = d;
    RANKED = DB.realms.slice().sort((a, b) => rankVal(b) - rankVal(a) || (latest(b)?.mau || 0) - (latest(a)?.mau || 0));
    RANKED.forEach((r, i) => (r._rank = i + 1));
    const t = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})Z$/.exec(d.generated_at);
    const when = t ? `${mdate(t[1], true)} at ${t[2]} UTC` : d.generated_at;
    const ok = d.sources.filter((s) => s.ok).map((s) => `${s.registry.replace(/^gno\.land\/r\//, "")} on ${s.chain_id}`).join(", ");
    document.getElementById("stamp").textContent = `Read from ${ok || "the committed data"}, ${when}.`;
    setupSearch();
    addEventListener("hashchange", route);
    route();
  })
  .catch((e) => { app.innerHTML = `<p class="loading">Could not load the registry data (${esc(e.message)}). Reload the page to try again.</p>`; });
