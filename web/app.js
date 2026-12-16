"use strict";
// Footfall web: a static reader for the Footfall registry. All numbers come
// from data/realms.json, which web/build-data.py reads from the chain.

const NA = -1;
const PRIZE = { users: 50, mau: 20 }; // Builder Retention Prize floors
// Usage bars of the prize, as realm/render.gno checks them: unique addresses, direct calls, monthly active.
const BAR3 = [50, 500, 20], BAR6 = [100, 1500, 50];
const BAR_NAMES = ["Unique addresses", "Direct calls", "Monthly active"];
const HOST = { mainnet: "https://gno.land", onyx: "https://onyx.testnets.gno.land" };
const C = { g: "#0A9A47", ink2: "#3A3E45", gray: "#9AA0A8", light: "#B9BEC6", grid: "#EFF1F3", text: "#6B717C", area: "rgba(10,154,71,.08)" };
const CHECK = '<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 6.2l2.2 2.2 4.8-5" fill="none" stroke="#0A9A47" stroke-width="2" stroke-linecap="round"/></svg>';
const CROSS = '<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6" stroke="#C9372A" stroke-width="2" stroke-linecap="round"/></svg>';
const DOT = '<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><circle cx="6" cy="6" r="2.5" fill="#B9BEC6"/></svg>';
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
const signed = (n) => (n > 0 ? "+" : n < 0 ? "-" : "") + Math.abs(n).toLocaleString("en-US");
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
  return `<span class="d ${d > 0 ? "up" : d < 0 ? "dn" : "flat"}">${d ? signed(d) : "0"}</span>`;
}
const NEW = '<span class="d new">new</span>';
function netBadge(r) { return `<span class="st ${r.network === "mainnet" ? "main" : "onyx"}">${esc(netName(r.network))}</span>`; }
function callsBadge(s) {
  if (!s || s.organic_share === NA) return '<span class="st nm2">Not measured</span>';
  return s.organic_share >= 500 ? '<span class="st org">Mostly organic</span>' : '<span class="st team">Mostly team calls</span>';
}
function trustBadges(s, withAttested) {
  if (!s) return '<span class="st nm2">No snapshot</span>';
  const out = [];
  if (s.self_reported) out.push('<span class="st self" title="Published by the realm\'s own namespace owner">Self-reported</span>');
  else if (withAttested) out.push('<span class="st att" title="Published by an attestor; the input hash can be recomputed">Attested</span>');
  const d = openDisputes(s);
  if (d.some((x) => x.proven)) out.push('<span class="st bad" title="A counted wallet was proven to be a team wallet, checked on chain">Proven dispute</span>');
  else if (d.length) out.push(`<span class="st bad" title="Open disputes on this snapshot">${d.length} open dispute${d.length > 1 ? "s" : ""}</span>`);
  if (withAttested && (s.confirmed || []).length) out.push(`<span class="st att" title="Wallets that recomputed it and got the same hash">${s.confirmed.length} confirmed</span>`);
  return out.join("");
}

// ---------- charts (inline SVG) ----------
function nice(max) {
  if (max <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(max)));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= max) return m * p;
  return 10 * p;
}
const kfmt = (v) => (v >= 1000 ? +(v / 1000).toFixed(2) + "k" : String(Math.round(v)));
function spark(vals, color, w = 72, h = 22) {
  const v = vals.filter((x) => !isNA(x));
  if (v.length < 2) return `<svg class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><circle cx="${w - 4}" cy="${h / 2}" r="2.5" fill="${color}"/></svg>`;
  const mx = Math.max(...v), mn = Math.min(...v);
  const pts = v.map((x, i) => [3 + (i * (w - 6)) / (v.length - 1), h - 3 - ((x - mn) / (mx - mn || 1)) * (h - 6)]);
  const d = pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" ");
  const last = pts[pts.length - 1];
  return `<svg class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><path d="${d}" fill="none" stroke="${color}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="2.5" fill="${color}"/></svg>`;
}
// series: [{name, color, values}]; first series gets the area fill.
function linechart(dates, series, o = {}) {
  const w = o.w || 780, h = o.h || 260, [L, R, B, T] = o.pad || [44, 34, 28, 22];
  const all = series.flatMap((s) => s.values).filter((x) => !isNA(x));
  if (!all.length || !dates.length) return '<p class="s">Not measured yet.</p>';
  const mx = o.pct ? 1000 : nice(Math.max(...all) * 1.08);
  const X = (i) => L + (dates.length > 1 ? (i * (w - L - R)) / (dates.length - 1) : (w - L - R) / 2);
  const Y = (v) => T + (h - T - B) * (1 - v / mx);
  const yf = o.pct ? (v) => Math.round(v / 10) + "%" : kfmt;
  const vf = o.pct ? (v) => (v / 10).toFixed(1) + "%" : (v) => v.toLocaleString("en-US");
  const out = [`<svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(o.label || series.map((s) => s.name).join(", "))}" style="font-family:var(--mono)">`];
  for (let k = 0; k <= 4; k++) {
    const v = (mx * k) / 4, y = Y(v);
    out.push(`<line x1="${L}" x2="${w - R}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" stroke="${C.grid}"/><text x="${L - 10}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="11" fill="${C.text}">${yf(v)}</text>`);
  }
  dates.forEach((d, i) => out.push(`<text x="${X(i).toFixed(1)}" y="${h - 6}" text-anchor="middle" font-size="11" fill="${C.text}">${mdate(d)}</text>`));
  series.forEach((s, j) => {
    const pts = s.values.map((v, i) => (isNA(v) ? null : [X(i), Y(v), v])).filter(Boolean);
    if (!pts.length) return;
    const d = pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" ");
    if (j === 0 && o.area && pts.length > 1) out.push(`<path d="${d} L${pts[pts.length - 1][0].toFixed(1)} ${Y(0).toFixed(1)} L${pts[0][0].toFixed(1)} ${Y(0).toFixed(1)}Z" fill="${o.area}"/>`);
    out.push(`<path d="${d}" fill="none" stroke="${s.color}" stroke-width="2.25" stroke-linejoin="round"/>`);
    pts.forEach((p, i) => {
      const lastPt = i === pts.length - 1;
      out.push(`<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${lastPt ? 4 : 3}" fill="${s.color}"><title>${esc(s.name)}: ${vf(p[2])}</title></circle>`);
      const ly = j === 0 || p[1] + 19 > h - B - 4 ? p[1] - 10 : p[1] + 19;
      if (!s.nolabel && (o.labels === "all" || (o.labels === "last" && lastPt))) out.push(`<text x="${p[0].toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="middle" font-size="11.5" font-weight="600" fill="${s.color}">${vf(p[2])}</text>`);
    });
  });
  out.push("</svg>");
  return out.join("");
}
function bars(dates, vals, o = {}) {
  const w = o.w || 780, h = o.h || 200, L = 44, R = 34, B = 28, T = 22;
  const v = vals.map((x) => (isNA(x) ? 0 : x));
  if (!v.length) return "";
  const mx = nice(Math.max(...v, 1) * 1.08), n = v.length, slot = (w - L - R) / n, bw = Math.min(64, slot * 0.46);
  const Y = (x) => T + (h - T - B) * (1 - x / mx);
  const out = [`<svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(o.label || "Calls per snapshot")}" style="font-family:var(--mono)">`];
  for (let k = 0; k <= 4; k++) {
    const x = (mx * k) / 4, y = Y(x);
    out.push(`<line x1="${L}" x2="${w - R}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" stroke="${C.grid}"/><text x="${L - 10}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="11" fill="${C.text}">${kfmt(x)}</text>`);
  }
  v.forEach((x, i) => {
    const bx = L + slot * i + (slot - bw) / 2, last = i === n - 1, col = last ? C.g : C.gray;
    out.push(`<rect x="${bx.toFixed(1)}" y="${Y(x).toFixed(1)}" width="${bw.toFixed(1)}" height="${(Y(0) - Y(x)).toFixed(1)}" rx="3" fill="${col}" opacity="${last ? 1 : 0.55}"/>`);
    out.push(`<text x="${(bx + bw / 2).toFixed(1)}" y="${(Y(x) - 7).toFixed(1)}" text-anchor="middle" font-size="11.5" font-weight="600" fill="${last ? C.g : C.ink2}">${x.toLocaleString("en-US")}</text>`);
    out.push(`<text x="${(bx + bw / 2).toFixed(1)}" y="${h - 6}" text-anchor="middle" font-size="11" fill="${C.text}">${mdate(dates[i])}</text>`);
  });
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

// ---------- pages ----------
function home() {
  const realms = RANKED;
  const snaps = DB.realms.reduce((n, r) => n + r.snapshots.length, 0);
  const nets = { all: realms.length, mainnet: realms.filter((r) => r.network === "mainnet").length, onyx: realms.filter((r) => r.network === "onyx").length };
  const mn = mainnetView(), M = mn.realms.length, last = (a) => a[a.length - 1];
  const pctTxt = (c) => (c && c.pct != null ? `, ${c.pct >= 0 ? "+" : ""}${c.pct.toFixed(1)}% in a week` : "");
  const small = { w: 380, h: 150, pad: [40, 26, 26, 22], labels: "last" };
  const orgCard = mn.measured.length
    ? `<div class="v gr"><b>${num(last(mn.org))}</b>${dBadge(mn.dOrg && mn.dOrg.d)}</div><div class="s">Covers only the ${mn.measured.length} of ${M} mainnet realms with a declared team. The others have no organic count yet.</div>${linechart(mn.dates, [{ name: "Organic monthly active", color: C.g, values: mn.org }], { ...small, area: C.area, label: "Organic monthly active wallets on mainnet per week" })}`
    : `<div class="v gr"><b>n/a</b></div><div class="s">No mainnet realm has a declared team yet, so there is no organic count.</div>`;
  const span = mn.dates.length ? (mn.dates.length > 1 ? `Weekly snapshots, ${mdate(mn.dates[0])} to ${mdate(last(mn.dates))}` : `Snapshot ending ${mdate(mn.dates[0], true)}`) : "No mainnet snapshot yet";
  app.innerHTML = `
  <div class="wash"></div>
  <section class="hero wrap">
    <h1>Real users, counted on chain.</h1>
    <p>Footfall ranks gno.land realms by the wallets the team does not own or fund, and publishes every count with a hash anyone can recompute.</p>
    <div class="cta"><a class="btn pri lg" href="#/eligible">Check a realm</a><a class="btn lg" href="#/how">How it works</a></div>
    <div class="stage">
      ${mn.lastBlock ? `<div class="float b"><i>${CHECK.replace('stroke="#0A9A47"', 'stroke="#fff"')}</i>Attested on chain up to block ${num(mn.lastBlock)}</div>` : ""}
      <div class="frame"><div class="fbar"><i></i><i></i><i></i><span>${M} mainnet realm${M === 1 ? "" : "s"} tracked</span></div>
        <div class="fin">
          <div class="t"><h2>Mainnet this week</h2><small>${esc(span)}</small></div>
          ${M ? `<div class="nums">
            <div class="nc"><div class="l">Organic monthly active</div>${orgCard}</div>
            <div class="nc"><div class="l">All monthly active wallets</div><div class="v"><b>${num(last(mn.mau))}</b>${dBadge(mn.dMau && mn.dMau.d)}</div><div class="s">Across all ${M} mainnet realms${pctTxt(mn.dMau)}</div>${linechart(mn.dates, [{ name: "Monthly active wallets", color: C.ink2, values: mn.mau }], { ...small, area: "rgba(13,14,16,.04)", label: "Monthly active wallets on mainnet per week" })}</div>
            <div class="nc"><div class="l">Calls</div><div class="v"><b>${num(last(mn.calls))}</b>${dBadge(mn.dCalls && mn.dCalls.d)}</div><div class="s">Across all ${M} mainnet realms${pctTxt(mn.dCalls)}</div>${bars(mn.dates, mn.calls, { w: 380, h: 150, label: "Calls on mainnet per week" })}</div>
          </div>
          <p class="cap">Counts are summed per realm, so a wallet active in two realms counts twice.</p>` : '<p class="cap">No mainnet realm has a snapshot yet.</p>'}
        </div>
      </div>
      <div class="float a"><div class="l">Verifiable snapshots</div><b>${num(snaps)}</b><small>for ${nets.all} realms on mainnet and the Onyx testnet</small></div>
    </div>
  </section>
  <section class="sec wrap" id="ranking">
    <div class="sh"><h2>Realms by organic monthly active wallets</h2><p>Month-3 prize bar: ${BAR3[0]} unique addresses, ${num(BAR3[1])} direct calls, ${BAR3[2]} monthly active, organic wallets only.</p></div>
    <div class="tabs" role="group" aria-label="Network">
      <button class="tab" data-net="all" aria-pressed="true"><span>All<span class="hide-s"> realms</span></span><i>${nets.all}</i></button>
      <button class="tab" data-net="mainnet" aria-pressed="false">Mainnet<i>${nets.mainnet}</i></button>
      <button class="tab" data-net="onyx" aria-pressed="false"><span>Onyx<span class="hide-s"> testnet</span></span><i>${nets.onyx}</i></button>
    </div>
    <div class="tw"><table class="rank">
      <thead><tr><th class="l">#</th><th class="l">Realm</th><th class="l hide-s">Network</th><th>Organic monthly active</th><th class="hide-m">4 weeks</th><th class="hide-s">All monthly active</th><th class="hide-m">Calls</th><th class="l hide-s">Who makes the calls</th><th class="l">Month-3 prize bar</th></tr></thead>
      <tbody></tbody>
    </table></div>
    <p class="note">Mostly organic: at least half of the calls come from wallets the team did not declare or fund. Mostly team calls: under half. Not measured: Footfall has not published organic numbers for this realm yet. Direct calls on the prize bar count organic calls only, the way the registry's own milestone check does. Click a row for its history and how to check it.</p>
  </section>
  <section class="sec wrap">
    <div class="sh"><h2>Why you can trust a number here</h2></div>
    <div class="how">
      <div><span class="num">1</span><h3>Open collector</h3><p>A Python script reads the public indexer and counts distinct wallets, actives and week-1 retention. No dependencies, no private data.</p></div>
      <div><span class="num">2</span><h3>Team wallets removed</h3><p>Wallets the team declares, and wallets they funded, are left out before the organic numbers are computed.</p></div>
      <div><span class="num">3</span><h3>Published with proof</h3><p>Numbers, block range, an input hash and a Merkle root of the counted wallets go on chain. Anyone can confirm or dispute a snapshot.</p></div>
    </div>
  </section>`;
  const tbody = app.querySelector("tbody");
  let net = "all", q = (document.getElementById("q").value || "").trim().toLowerCase();
  const draw = () => {
    const rows = realms.filter((r) => (net === "all" || r.network === net) && matches(r, q));
    tbody.innerHTML = rows.map((r) => {
      const s = latest(r), l = live(r), n = names(r), measured = organic(s) !== NA;
      const prev = l.length > 1 ? l[l.length - 2] : null;
      const delta = !s ? "" : !prev ? NEW : measured && organic(prev) !== NA ? dBadge(organic(s) - organic(prev)) : "";
      const p = prizeVals(s);
      const pips = p ? `<span class="pz" title="${BAR_NAMES.map((b, i) => `${b}: ${p[i].toLocaleString("en-US")} of ${BAR3[i].toLocaleString("en-US")}`).join("; ")}">${p.map((v, i) => `<i class="${v >= BAR3[i] ? "ok" : ""}"></i>`).join("")}</span><span class="pzt">${barsMet(p, BAR3)} of 3</span>` : '<span class="na" style="font-size:12.5px">n/a</span>';
      return `<tr class="row" data-k="${esc(key(r))}" tabindex="0">
        <td class="l n">${r._rank}</td>
        <td class="l"><span class="nm">${esc(n.name).replace(/\//g, "/<wbr>")}${trustBadges(s, false)}</span><span class="ns">${n.ns ? esc(n.ns) : "&nbsp;"}</span></td>
        <td class="l hide-s">${netBadge(r)}</td>
        <td class="org">${measured ? `<b>${num(organic(s))}</b>` : '<span class="na">n/a</span>'} ${delta}</td>
        <td class="hide-m">${s ? spark(measured ? l.map(organic) : l.map((x) => x.mau), measured ? C.g : C.light) : ""}</td>
        <td class="hide-s">${s ? num(s.mau) : ""}</td>
        <td class="hide-m">${s ? num(s.calls) : ""}</td>
        <td class="l hide-s">${callsBadge(s)}</td>
        <td class="l pzc">${pips}</td></tr>`;
    }).join("") || `<tr><td colspan="9" class="empty">No realm matches "${esc(q)}".</td></tr>`;
  };
  app.querySelectorAll(".tab").forEach((b) => b.addEventListener("click", () => {
    net = b.dataset.net;
    app.querySelectorAll(".tab").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    draw();
  }));
  homeFilter = (v) => { q = v; draw(); };
  const go = (tr) => { location.hash = "#/realm/" + tr.dataset.k; };
  tbody.addEventListener("click", (e) => { const tr = e.target.closest("tr.row"); if (tr) go(tr); });
  tbody.addEventListener("keydown", (e) => { const tr = e.target.closest("tr.row"); if (tr && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); go(tr); } });
  draw();
}

function copyable(cmd) {
  return `<div class="cmd">${esc(cmd)}<button class="copy" type="button">Copy</button></div>`;
}

function ruleRow(ok, label, val, sub) {
  return `<div class="rule"><span class="ck ${ok == null ? "" : ok ? "ok" : "no"}">${ok == null ? DOT : ok ? CHECK : CROSS}</span><span>${label}${sub ? `<small>${sub}</small>` : ""}</span><span class="v">${val}</span></div>`;
}

function realmPage(k) {
  const cw = innerWidth < 640 ? 400 : 780;
  const r = DB.realms.find((x) => key(x) === k);
  if (!r) {
    app.innerHTML = `<div class="wrap"><div class="crumb"><a href="#/">Realms</a> / not tracked</div><div class="page-h" style="padding-top:20px"><h1>Not tracked</h1><p><span class="mono">${esc(k)}</span> is not in the registry. <a href="#/eligible">Check a realm</a> to see how to register it.</p></div></div>`;
    return;
  }
  const l = live(r), s = latest(r) || r.snapshots[r.snapshots.length - 1], so = src(r), n = names(r);
  if (!s) { app.innerHTML = `<div class="wrap"><div class="crumb"><a href="#/">Realms</a> / ${esc(n.name)}</div><div class="page-h" style="padding-top:20px"><h1>${esc(n.name)}</h1><p>Registered, with no snapshot yet.</p></div></div>`; return; }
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
    ? [["Organic monthly active", organic, true], ["Organic unique addresses", (x) => x.organic_users, false], ["Calls", (x) => x.calls, false]]
    : [["Monthly active wallets", (x) => x.mau, false], ["Unique addresses", (x) => x.users, false], ["Calls", (x) => x.calls, false]])
    .map(([lab, f, gr]) => `<div class="nc"><div class="l">${lab}</div><div class="v ${gr ? "gr" : ""}"><b>${num(f(s))}</b>${delta(f)}</div><div class="s">${vs}</div></div>`).join("");
  const mk = (measured
    ? [[num(s.mau), "All monthly active"], [num(s.wau), "Weekly active"], [pm(s.retention_w1), "Week-1 retention"], [pm(s.organic_share), "Organic share of calls"]]
    : [[num(s.wau), "Weekly active"], [pm(s.retention_w1), "Week-1 retention"], [perWallet, "Calls per active wallet"], ['<span class="na">n/a</span>', "Organic share of calls"]])
    .map(([v, lab]) => `<div><b>${v}</b><span>${lab}</span></div>`).join("");
  const wallets = [];
  if (l.some((x) => organic(x) !== NA)) wallets.push({ name: "Organic monthly active", color: C.g, values: l.map(organic) });
  wallets.push({ name: "All monthly active", color: C.gray, values: l.map((x) => x.mau), nolabel: wallets.length > 0 }, { name: "Weekly active", color: C.ink2, values: l.map((x) => x.wau) });
  const p = prizeVals(s), onMain = r.network === "mainnet";
  const rules = (bar) => p.map((v, i) => ruleRow(v >= bar[i], BAR_NAMES[i], `${num(v)} / ${num(bar[i])}`)).join("");
  const prize = p
    ? `<div class="verdict-l"><span>${barsMet(p, BAR3)} of 3</span> month-3 bars met</div>
       ${ruleRow(onMain, "Runs on mainnet", onMain ? "yes" : "no")}
       <div class="ph">Month 3<span>${barsMet(p, BAR3)} of 3</span></div>${rules(BAR3)}
       <div class="ph">Month 6<span>${barsMet(p, BAR6)} of 3</span></div>${rules(BAR6)}
       <p class="s" style="margin-top:12px">Direct calls are the organic ones: calls times the organic share, as the registry counts them. The launch date is not in the data, so both bars show.</p>`
    : `<p class="s" style="margin-top:12px">Organic numbers were not published for this realm, so the prize bars cannot be checked yet.</p>`;
  app.innerHTML = `
  <div class="wrap">
  <div class="crumb"><a href="#/">Realms</a> / ${esc(n.name)}</div>
  <div class="rh"><div><h1>${esc(n.name)}</h1><div class="p">${esc(r.path)}</div>
    <div class="tags">${netBadge(r)}${trustBadges(s, true)}${callsBadge(s)}<span class="st nm2">Rank ${r._rank} of ${RANKED.length}</span></div></div>
    <div class="acts"><a class="btn" href="${esc(realmURL(r))}">Open the realm</a><button class="btn pri" type="button" id="to-verify">Verify this snapshot</button></div></div>
  <div class="lay">
    <div>
      <div class="kc">${kc}</div>
      <div class="mk">${mk}</div>
      <div class="box"><div class="sh"><h3>Wallets per weekly snapshot</h3><div class="legend">${wallets.map((w) => `<span><i style="background:${w.color}"></i>${esc(w.name)}</span>`).join("")}</div></div>${linechart(dates, wallets, { area: C.area, labels: dates.length <= 6 ? "all" : "last", w: cw, h: cw < 780 ? 230 : 280 })}</div>
      <div class="box"><h3>Calls per weekly snapshot</h3><p class="s">${num(s.calls)} calls from ${num(s.mau)} monthly active wallets.${isNA(s.top1_share) ? "" : ` One wallet made ${pm(s.top1_share)} of them.`}</p>${bars(dates, l.map((x) => x.calls), { w: cw })}
        ${funcs.length ? `<div class="fn">${funcs.map((f) => `<div class="f"><span class="k">${esc(f.n)}</span><span class="t"><i style="width:${Math.max(1.5, (100 * f.c) / maxc).toFixed(1)}%"></i></span><span class="v">${num(f.c)} calls, ${num(f.w)} wallet${f.w === 1 ? "" : "s"}</span></div>`).join("")}</div>` : ""}</div>
      <div class="box"><div class="sh"><h3>Retention and organic share</h3><div class="legend"><span><i style="background:${C.g}"></i>Come back the next week</span><span><i style="background:${C.ink2}"></i>Calls not made by the team or funded wallets</span></div></div>${linechart(dates, [{ name: "Week-1 retention", color: C.g, values: l.map((x) => x.retention_w1) }, { name: "Organic share of calls", color: C.ink2, values: l.map((x) => x.organic_share) }], { pct: true, w: cw, h: cw < 780 ? 190 : 220, labels: "last" })}</div>
    </div>
    <div class="side">
      <div class="box"><h3>Prize check</h3><p class="s">Builder Retention Prize, organic wallets only.</p>${prize}
        <div class="actions"><a class="btn" href="#/eligible/${esc(r.path)}">Full prize check</a></div></div>
      <div class="box" id="verify"><h3>Verify it</h3><p class="s">Recompute the snapshot with the open collector (Python 3, no dependencies) and compare the hash stored on chain.</p>
        ${copyable(verify)}
        <dl class="kv"><dt>Input hash</dt><dd>${esc(s.data_hash)}</dd>${s.wallets_root ? `<dt>Wallets root</dt><dd>${esc(s.wallets_root)}</dd>` : ""}<dt>Blocks</dt><dd>${num(s.from)} to ${num(s.to)}</dd><dt>Ends</dt><dd>${esc(mdate(s.date, true))}</dd><dt>Team on chain</dt><dd>${r.team ? esc(r.team) : "not declared"}</dd></dl>
        <div class="actions">
          <a class="btn pri" href="${esc(txURL(r, "Confirm", { network: r.network, path: r.path, toHeight: s.to }))}">Confirm it</a>
          <a class="btn" href="${esc(txURL(r, "Dispute", { network: r.network, path: r.path, toHeight: s.to }))}">Dispute it</a>
          <a class="btn" href="${esc(regURL(r))}">Registry page</a>
        </div></div>
    </div>
  </div>
  ${disputes.length ? `<div class="sub"><div class="sh"><h2>Disputes</h2></div>${disputes.map((d) => `<div class="dispute ${d.dismissed ? "dismissed" : ""}"><b>${d.proven ? "Proven on chain" : d.dismissed ? "Dismissed" : "Open"}</b>, snapshot ending at block ${num(d.to)}, by <span class="mono">${esc(d.by)}</span><br>${esc(d.reason)}${d.dismissed ? `<br><span class="muted">Dismissed: ${esc(d.dismiss_reason)}</span>` : ""}</div>`).join("")}</div>` : ""}
  <div class="sub"><div class="sh"><h2>All snapshots</h2><p>${r.snapshots.length} on chain</p></div>
  <div class="tw plain"><table class="snaps">
    <thead><tr><th>Ends</th><th>Blocks</th><th>Monthly active</th><th>Organic</th><th>Calls</th><th>Input hash</th><th>Status</th></tr></thead>
    <tbody>${r.snapshots.slice().reverse().map((x) => `<tr><td>${esc(x.date)}</td><td>${num(x.from)} to ${num(x.to)}</td><td>${num(x.mau)}</td><td>${num(x.organic_mau)}</td><td>${num(x.calls)}</td><td>${esc((x.data_hash || "").slice(0, 16))}…</td><td>${x.revoked ? '<span class="st bad">Revoked</span>' : x.self_reported ? '<span class="st self">Self-reported</span>' : '<span class="st att">Attested</span>'}</td></tr>`).join("")}</tbody>
  </table></div></div>
  </div>`;
  app.querySelector("#to-verify").addEventListener("click", () => document.getElementById("verify").scrollIntoView({ behavior: "smooth", block: "start" }));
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
  <div class="suggest">${tracked.slice(0, 6).map((r) => `<button type="button" data-p="${esc(r.path)}">${esc(names(r).name)}</button>`).join("")}</div>
  <div id="result" class="result"></div>
  </div>`;
  const form = app.querySelector("form"), input = form.p, out = app.querySelector("#result");
  const run = (p) => {
    p = p.trim().replace(/^https?:\/\/[^/]+/, "").replace(/^\/?r\//, "gno.land/r/").replace(/^\//, "");
    if (!p) return;
    if (!p.startsWith("gno.land/")) p = "gno.land/" + p;
    input.value = p;
    history.replaceState(null, "", "#/eligible/" + p);
    const r = DB.realms.find((x) => x.path === p && x.network === "mainnet") || DB.realms.find((x) => x.path === p);
    if (!r) {
      out.innerHTML = `<div class="verdict wide"><b class="vt">Not tracked yet.</b><p>Footfall has no snapshot for <span class="mono">${esc(p)}</span>. Register it from the namespace owner's wallet and an attestor will measure it.</p>
      ${copyable(`gnokey maketx call -pkgpath ${DB.sources[0].registry} -func Register -args mainnet -args ${p} -gas-fee 1000000ugnot -gas-wanted 20000000 -broadcast -chainid gnoland-1 -remote https://rpc.gno.land:443 <your key>`)}</div>`;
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
      ruleRow(measured ? true : null, "Team-funded wallets excluded", measured ? "yes" : "n/a", measured ? "Team declared on chain or namespace owner; wallets it funded are removed" : "Organic numbers were not measured in this snapshot"),
      ruleRow(att ? true : false, "Measured by an attestor", att ? "yes" : "no", att ? "Not self-reported, and the input hash can be recomputed" : "Only self-reported numbers so far"),
      ruleRow(blocking.length ? false : true, "No blocking dispute", blocking.length ? blocking.length : "none", blocking.length ? "An attestor dispute or a proven one is open" : "Nothing open that blocks a payout"),
    ];
    const ok = measured && u >= PRIZE.users && m >= PRIZE.mau && att && !blocking.length;
    const onchain = r.eligible ? `<p class="muted">On chain, <span class="mono">IsEligible</span> answers: ${r.eligible.ok ? "yes" : "no"}${r.eligible.reason ? ", " + esc(r.eligible.reason) : ""}.</p>` : `<p class="muted">Computed from the published numbers. The registry this realm comes from predates <span class="mono">IsEligible</span>; the mainnet registry answers it on chain.</p>`;
    out.innerHTML = `<div class="box"><h3>${esc(names(r).name)}</h3><p class="s">${esc(netName(r.network))}, ${esc(r.path)}</p><div style="margin-top:8px">${rows.join("")}</div></div>
      <div class="verdict ${measured ? (ok ? "yes" : "no") : ""}"><b class="vt">${!measured ? "Cannot tell yet." : ok ? "On track for the prize floor." : "Not there yet."}</b><p>Snapshot ending ${esc(mdate(base.date, true))} on ${esc(netName(r.network))}, blocks ${num(base.from)} to ${num(base.to)}.</p>${onchain}
      <a class="btn" href="#/realm/${esc(key(r))}">See its history and verify it</a></div>`;
  };
  form.addEventListener("submit", (e) => { e.preventDefault(); run(input.value); });
  app.querySelectorAll(".suggest button").forEach((b) => b.addEventListener("click", () => run(b.dataset.p)));
  if (prefill) run(prefill);
}

function how() {
  const li = (i, html) => `<li><span class="num">${i}</span><div>${html}</div></li>`;
  app.innerHTML = `<div class="wrap how-page">
  <section class="page-h">
    <h1>How Footfall works</h1>
    <p>A realm cannot read other realms' transaction history, so the counting happens off chain, in an open-source Python collector that reads the public indexer. What goes on chain is the result, the block range and a SHA-256 hash of the exact input.</p>
  </section>
  <h2>What a snapshot holds</h2>
  <ol class="steps">
    ${li(1, "<strong>Wallets:</strong> distinct callers in the range, active in the last 7 and 30 days, and how many came back the week after their first call.")}
    ${li(2, "<strong>Organic numbers:</strong> the same counts without the team's declared wallets and the wallets they funded.")}
    ${li(3, "<strong>Proof material:</strong> the method, the input hash and, on the mainnet registry, a Merkle root of the counted wallets.")}
  </ol>
  <h2>Why you can trust it</h2>
  <ol class="steps">
    ${li(1, '<strong>Anyone can recompute it.</strong> Run the collector\'s <span class="mono">verify</span> command on any snapshot and compare the hash. A GitHub Action does it every day for every realm.')}
    ${li(2, '<strong>Anyone can dispute it.</strong> A <span class="mono">Dispute</span> shows on the realm\'s page. If a counted wallet belongs to the declared team, <span class="mono">ChallengeTeamWallet</span> proves it in Gno and the snapshot is marked disputed with no admin involved.')}
    ${li(3, '<strong>Other realms can rely on it.</strong> <span class="mono">IsEligible</span> answers whether a realm\'s numbers can back a payout; the grants realm pays only when it says yes.')}
  </ol>
  <h2>Read more</h2>
  <div class="links"><a class="btn" href="https://github.com/lavinialencar/footfall#readme">README</a><a class="btn" href="https://github.com/lavinialencar/footfall/blob/main/docs/method.md">Method</a><a class="btn" href="https://github.com/lavinialencar/footfall/blob/main/docs/verify.md">Verify a snapshot</a><a class="btn" href="https://github.com/lavinialencar/footfall/blob/main/docs/api.md">Realm API</a></div>
  </div>`;
}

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
    box.classList.add("open");
    q.setAttribute("aria-expanded", "true");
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

function route() {
  const h = decodeURIComponent(location.hash.replace(/^#\/?/, ""));
  const [page, ...rest] = h.split("/");
  const cur = page === "realm" ? "home" : page || "home";
  document.querySelectorAll("[data-nav]").forEach((a) => a.classList.toggle("on", a.dataset.nav === cur));
  document.getElementById("sugg").classList.remove("open");
  homeFilter = null;
  if (page === "realm") realmPage(rest.join("/"));
  else if (page === "eligible") eligible(rest.join("/"));
  else if (page === "how") how();
  else home();
  if (page !== "" && page !== undefined) document.getElementById("q").value = "";
  window.scrollTo(0, 0);
}

document.addEventListener("click", (e) => {
  const b = e.target.closest(".copy");
  if (!b) return;
  const text = b.parentElement.firstChild.textContent;
  navigator.clipboard?.writeText(text).then(() => { b.textContent = "Copied"; setTimeout(() => (b.textContent = "Copy"), 1400); });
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
  .catch((e) => { app.innerHTML = `<p class="loading">Could not load the registry data (${esc(e.message)}).</p>`; });
