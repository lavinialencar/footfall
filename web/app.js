"use strict";
// Footfall web: a static reader for the Footfall registry. All numbers come
// from data/realms.json, which web/build-data.py reads from the chain.

const NA = -1;
const PRIZE = { users: 50, mau: 20 }; // Builder Retention Prize floors
const HOST = { mainnet: "https://gno.land", onyx: "https://onyx.testnets.gno.land" };
const COLORS = { a: "#ff5a1f", b: "#f3efe9", c: "#8a857f" };
const app = document.getElementById("app");
let DB = null;

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const num = (n) => (n === NA || n == null ? '<span class="na">n/a</span>' : Number(n).toLocaleString("en-US"));
const pm = (p) => (p === NA || p == null ? '<span class="na">n/a</span>' : (p / 10).toFixed(1) + "%");
const short = (p) => p.replace(/^gno\.land/, "");
const live = (r) => r.snapshots.filter((s) => !s.revoked);
const latest = (r) => { const l = live(r); return l[l.length - 1]; };
const src = (r) => DB.sources.find((s) => s.name === r.source) || DB.sources[0];
const regPath = (r) => short(src(r).registry);
const realmURL = (r) => (HOST[r.network] || "https://gno.land") + short(r.path);
const regURL = (r) => src(r).gnoweb + regPath(r) + ":" + r.network + ":" + r.path;
const txURL = (r, fn, args) => src(r).gnoweb + regPath(r) + "$help&func=" + fn + Object.entries(args).map(([k, v]) => "&" + k + "=" + encodeURIComponent(v)).join("");
const key = (r) => r.network + "/" + r.path;
const organic = (s) => (s.organic_mau !== NA ? s.organic_mau : NA);
const rankVal = (r) => { const s = latest(r); return s ? (organic(s) !== NA ? organic(s) : -1) : -2; };
const openDisputes = (s) => (s.disputes || []).filter((d) => !d.dismissed);

function badges(r, s) {
  const out = [`<span class="badge net">${esc(r.network)}</span>`];
  if (!s) return out.join("");
  if (s.self_reported) out.push('<span class="badge self" title="Published by the realm\'s own namespace owner">self-reported</span>');
  else out.push('<span class="badge att" title="Published by an attestor; the input hash can be recomputed">attested</span>');
  const d = openDisputes(s);
  if (d.some((x) => x.proven)) out.push('<span class="badge proven" title="A counted wallet was proven to be a team wallet, checked on chain">proven dispute</span>');
  else if (d.length) out.push(`<span class="badge disp" title="Open disputes on this snapshot">${d.length} dispute${d.length > 1 ? "s" : ""}</span>`);
  if ((s.confirmed || []).length) out.push(`<span class="badge att" title="Wallets that recomputed it and got the same hash">${s.confirmed.length} confirmed</span>`);
  return out.join("");
}

// ---------- charts (inline SVG) ----------
function nice(max) {
  if (max <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(max)));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= max) return m * p;
  return 10 * p;
}
function spark(vals, w = 110, h = 30) {
  const v = vals.filter((x) => x !== NA);
  if (v.length < 2) return `<svg class="spark" width="${w}" height="${h}" aria-hidden="true"><circle cx="${w - 4}" cy="${h / 2}" r="3" fill="${COLORS.a}"/></svg>`;
  const max = Math.max(...v, 1), min = Math.min(...v, 0);
  const pts = v.map((x, i) => [4 + (i * (w - 8)) / (v.length - 1), h - 4 - ((x - min) / (max - min || 1)) * (h - 8)]);
  const d = pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join("");
  const last = pts[pts.length - 1];
  return `<svg class="spark" width="${w}" height="${h}" aria-hidden="true"><path d="${d}" fill="none" stroke="${COLORS.a}" stroke-width="2" stroke-linejoin="round"/><circle cx="${last[0]}" cy="${last[1]}" r="3" fill="${COLORS.a}"/></svg>`;
}
function chart(title, labels, series, opts = {}) {
  const W = 560, H = 210, L = 44, R = 12, T = 12, B = 26;
  const all = series.flatMap((s) => s.values).filter((x) => x !== NA && x != null);
  const legend = series.map((s) => `<span><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join("");
  if (!all.length) return `<div class="chart"><h3>${esc(title)}</h3><div class="legend">${legend}</div><p class="muted">Not measured for this realm.</p></div>`;
  const top = opts.pct ? 1000 : nice(Math.max(...all));
  const x = (i) => L + (labels.length < 2 ? (W - L - R) / 2 : (i * (W - L - R)) / (labels.length - 1));
  const y = (v) => T + (H - T - B) * (1 - v / top);
  const fmt = (v) => (opts.pct ? Math.round(v / 10) + "%" : v >= 1000 ? (v / 1000).toFixed(v >= 10000 ? 0 : 1) + "k" : String(Math.round(v)));
  let g = "";
  for (let k = 0; k <= 4; k++) {
    const v = (top * k) / 4, yy = y(v);
    g += `<line x1="${L}" x2="${W - R}" y1="${yy}" y2="${yy}" stroke="#3a3632" stroke-width="1"/><text x="${L - 8}" y="${yy + 4}" text-anchor="end">${fmt(v)}</text>`;
  }
  const lab = labels.map((t, i) => (labels.length <= 6 || i === 0 || i === labels.length - 1 || i % Math.ceil(labels.length / 5) === 0) ? `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">${esc(t.slice(5))}</text>` : "").join("");
  const lines = series.map((s) => {
    const pts = s.values.map((v, i) => (v === NA || v == null ? null : [x(i), y(v), v]));
    let d = "", pen = false;
    for (const p of pts) { if (!p) { pen = false; continue; } d += (pen ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1); pen = true; }
    const dots = pts.filter(Boolean).map((p) => `<circle cx="${p[0]}" cy="${p[1]}" r="3.5" fill="${s.color}"><title>${esc(s.name)}: ${fmt(p[2])}</title></circle>`).join("");
    return `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>${dots}`;
  }).join("");
  return `<div class="chart"><h3>${esc(title)}</h3><div class="legend">${legend}</div><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}">${g}${lab}${lines}</svg></div>`;
}

// ---------- pages ----------
function home() {
  const realms = DB.realms.slice().sort((a, b) => rankVal(b) - rankVal(a) || (latest(b)?.mau || 0) - (latest(a)?.mau || 0));
  const snaps = DB.realms.reduce((n, r) => n + r.snapshots.length, 0);
  const nets = { all: realms.length, mainnet: realms.filter((r) => r.network === "mainnet").length, onyx: realms.filter((r) => r.network === "onyx").length };
  const measured = realms.filter((r) => latest(r) && organic(latest(r)) !== NA).length;
  app.innerHTML = `
  <section class="lede">
    <h1>Explorers count calls. Footfall counts <em>wallets</em>.</h1>
    <p>How many distinct wallets use each gno.land realm, how many come back the next week, and how much of the traffic is not the team's own wallets. Every number is published on chain with a hash of its input, so anyone can recompute it.</p>
  </section>
  <div class="stats">
    <div class="stat"><b>${nets.all}</b><span>realms tracked</span></div>
    <div class="stat"><b>${nets.mainnet}</b><span>on mainnet</span></div>
    <div class="stat"><b>${snaps}</b><span>verifiable snapshots</span></div>
    <div class="stat"><b>${measured}</b><span>with organic numbers</span></div>
  </div>
  <div class="bar">
    <div class="tabs" role="group" aria-label="Network">
      <button data-net="all" aria-pressed="true">All ${nets.all}</button>
      <button data-net="mainnet" aria-pressed="false">Mainnet ${nets.mainnet}</button>
      <button data-net="onyx" aria-pressed="false">Onyx ${nets.onyx}</button>
    </div>
    <input class="search" type="search" placeholder="Filter by realm path" aria-label="Filter by realm path">
  </div>
  <table class="board">
    <thead><tr><th>#</th><th>Realm</th><th>Organic monthly active</th><th class="hide-s">Trend</th><th class="hide-s">Week-1 retention</th><th class="hide-s">Organic share of calls</th><th>Status</th></tr></thead>
    <tbody></tbody>
  </table>
  <p class="note">Organic means not the team and not a wallet the team funded. "n/a" means organic numbers were not measured for that snapshot. Click a row for its history and how to check it.</p>`;
  const tbody = app.querySelector("tbody");
  let net = "all", q = "";
  const draw = () => {
    const rows = realms.filter((r) => (net === "all" || r.network === net) && r.path.toLowerCase().includes(q));
    tbody.innerHTML = rows.map((r, i) => {
      const s = latest(r), l = live(r);
      const series = l.map((x) => (organic(x) !== NA ? organic(x) : x.mau));
      const prev = l.length > 1 ? organic(l[l.length - 2]) : NA, cur = s ? organic(s) : NA;
      const delta = prev !== NA && cur !== NA && l.length > 1 ? cur - prev : null;
      return `<tr class="row" data-k="${esc(key(r))}" tabindex="0">
        <td class="rank">${i + 1}</td>
        <td><span class="realm-name">${esc(short(r.path))}<small>${s ? num(s.mau) + " monthly active · " + num(s.calls) + " calls · as of " + esc(s.date) : "no snapshot"}</small></span></td>
        <td><span class="big">${s ? num(cur) : "n/a"}</span>${delta != null && delta !== 0 ? ` <span class="delta ${delta > 0 ? "up" : "down"}">${delta > 0 ? "+" : ""}${delta}</span>` : ""}</td>
        <td class="hide-s">${spark(series)}</td>
        <td class="hide-s">${s ? pm(s.retention_w1) : ""}</td>
        <td class="hide-s">${s ? pm(s.organic_share) : ""}</td>
        <td><div class="badges">${badges(r, s)}</div></td></tr>`;
    }).join("") || `<tr><td colspan="7" class="muted">No realm matches.</td></tr>`;
  };
  app.querySelectorAll(".tabs button").forEach((b) => b.addEventListener("click", () => {
    net = b.dataset.net;
    app.querySelectorAll(".tabs button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    draw();
  }));
  app.querySelector(".search").addEventListener("input", (e) => { q = e.target.value.trim().toLowerCase(); draw(); });
  const go = (tr) => { location.hash = "#/realm/" + tr.dataset.k; };
  tbody.addEventListener("click", (e) => { const tr = e.target.closest("tr.row"); if (tr) go(tr); });
  tbody.addEventListener("keydown", (e) => { const tr = e.target.closest("tr.row"); if (tr && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); go(tr); } });
  draw();
}

function copyable(cmd) {
  return `<div class="cmd">${esc(cmd)}<button class="copy" type="button">Copy</button></div>`;
}

function realmPage(k) {
  const r = DB.realms.find((x) => key(x) === k);
  if (!r) { app.innerHTML = `<p class="crumb"><a href="#/">← All realms</a></p><h1>Not tracked</h1><p class="muted">${esc(k)} is not in the registry. <a href="#/eligible">Check a realm</a>.</p>`; return; }
  const l = live(r), s = latest(r), so = src(r);
  const dates = l.map((x) => x.date);
  const funcs = (s.top_funcs || "").split(",").filter(Boolean).map((f) => { const [n, c, w] = f.split(":"); return { n, c: +c, w: +w }; });
  const maxc = Math.max(1, ...funcs.map((f) => f.c));
  const perWallet = s.mau > 0 ? (s.calls / s.mau).toFixed(1) : "n/a";
  const verify = `curl -sO https://raw.githubusercontent.com/lavinialencar/footfall/main/collector/footfall.py\npython3 footfall.py verify ${r.path} --network ${r.network} --to-height ${s.to} --registry ${so.name} --footfall ${so.registry}`;
  const disputes = r.snapshots.flatMap((x) => (x.disputes || []).map((d) => ({ ...d, to: x.to })));
  app.innerHTML = `
  <p class="crumb"><a href="#/">← All realms</a></p>
  <div class="rhead">
    <h1>${esc(short(r.path))}</h1>
    <div class="badges">${badges(r, s)}</div>
    <p class="muted">Latest snapshot: blocks ${num(s.from)} to ${num(s.to)}, ending ${esc(s.date)}. Team on chain: ${r.team ? `<span class="mono">${esc(r.team)}</span>` : "not declared"}.</p>
  </div>
  <div class="kpis">
    <div class="kpi hero"><b>${num(organic(s))}</b><span>organic monthly active wallets</span></div>
    <div class="kpi"><b>${num(s.mau)}</b><span>monthly active wallets</span></div>
    <div class="kpi"><b>${pm(s.retention_w1)}</b><span>come back the next week</span></div>
    <div class="kpi"><b>${pm(s.organic_share)}</b><span>of calls are organic</span></div>
    <div class="kpi"><b>${num(s.calls)}</b><span>calls · ${perWallet} per active wallet</span></div>
  </div>
  <div class="charts">
    ${chart("Wallets per snapshot", dates, [
      { name: "Monthly active", color: COLORS.b, values: l.map((x) => x.mau) },
      { name: "Organic monthly active", color: COLORS.a, values: l.map((x) => x.organic_mau) },
      { name: "Weekly active", color: COLORS.c, values: l.map((x) => x.wau) }])}
    ${chart("Calls per snapshot", dates, [{ name: "Calls", color: COLORS.b, values: l.map((x) => x.calls) }])}
    ${chart("Week-1 retention", dates, [{ name: "Come back the next week", color: COLORS.a, values: l.map((x) => x.retention_w1) }], { pct: true })}
    ${chart("Organic share of calls", dates, [{ name: "Calls not made by the team or funded wallets", color: COLORS.b, values: l.map((x) => x.organic_share) }], { pct: true })}
  </div>
  ${funcs.length ? `<div class="section-h"><h2>What people call</h2><span class="dim">latest snapshot</span></div>
  <div class="funcs">${funcs.map((f) => `<div class="func"><span class="mono">${esc(f.n)}</span><div class="track"><div class="fill" style="width:${(100 * f.c) / maxc}%"></div></div><span class="dim">${num(f.c)} calls · ${num(f.w)} wallets</span></div>`).join("")}</div>` : ""}
  <div class="panel">
    <h3>Verify it yourself</h3>
    <p class="muted">The collector reads the same public indexer, recomputes this snapshot and checks it against the numbers and the hash stored on chain. Python 3, no dependencies.</p>
    ${copyable(verify)}
    <p class="muted">Input hash on chain: <span class="hash mono">${esc(s.data_hash)}</span>${s.wallets_root ? `<br>Wallets root: <span class="hash mono">${esc(s.wallets_root)}</span>` : ""}</p>
    <div class="actions">
      <a class="btn primary" href="${esc(txURL(r, "Confirm", { network: r.network, path: r.path, toHeight: s.to }))}">Confirm this snapshot</a>
      <a class="btn" href="${esc(txURL(r, "Dispute", { network: r.network, path: r.path, toHeight: s.to }))}">Dispute it</a>
      <a class="btn" href="${esc(regURL(r))}">Registry page</a>
      <a class="btn" href="${esc(realmURL(r))}">Open the realm</a>
    </div>
  </div>
  ${disputes.length ? `<div class="section-h"><h2>Disputes</h2></div>${disputes.map((d) => `<div class="dispute ${d.dismissed ? "dismissed" : ""}"><b>${d.proven ? "Proven on chain" : d.dismissed ? "Dismissed" : "Open"}</b> · snapshot ending ${num(d.to)} · by <span class="mono">${esc(d.by)}</span><br>${esc(d.reason)}${d.dismissed ? `<br><span class="dim">Dismissed: ${esc(d.dismiss_reason)}</span>` : ""}</div>`).join("")}` : ""}
  <div class="section-h"><h2>All snapshots</h2><span class="dim">${r.snapshots.length} on chain</span></div>
  <div style="overflow-x:auto"><table class="snaps">
    <thead><tr><th>Ends</th><th>Blocks</th><th>Monthly active</th><th>Organic</th><th>Calls</th><th>Input hash</th><th>Status</th></tr></thead>
    <tbody>${r.snapshots.slice().reverse().map((x) => `<tr><td>${esc(x.date)}</td><td class="mono">${num(x.from)}–${num(x.to)}</td><td>${num(x.mau)}</td><td>${num(x.organic_mau)}</td><td>${num(x.calls)}</td><td class="hash mono">${esc((x.data_hash || "").slice(0, 16))}…</td><td>${x.revoked ? '<span class="badge disp">revoked</span>' : x.self_reported ? '<span class="badge self">self-reported</span>' : '<span class="badge att">attested</span>'}</td></tr>`).join("")}</tbody>
  </table></div>`;
}

function eligible(prefill) {
  const tracked = DB.realms.slice().sort((a, b) => rankVal(b) - rankVal(a));
  app.innerHTML = `
  <section class="check">
    <h1>Does your realm qualify for the Builder Retention Prize?</h1>
    <p>The prize asks for 50 unique addresses and 20 monthly active ones, and wallets funded by the team do not count. Footfall measures exactly that. Type a realm path to see where it stands.</p>
    <form class="field"><input name="p" placeholder="gno.land/r/you/app" autocomplete="off" spellcheck="false" aria-label="Realm path"><button type="submit">Check</button></form>
    <div class="suggest">${tracked.slice(0, 6).map((r) => `<button type="button" data-p="${esc(r.path)}">${esc(short(r.path))}</button>`).join("")}</div>
    <div id="result"></div>
  </section>`;
  const form = app.querySelector("form"), input = form.p, out = app.querySelector("#result");
  const run = (p) => {
    p = p.trim().replace(/^https?:\/\/[^/]+/, "").replace(/^\/?r\//, "gno.land/r/").replace(/^\//, "");
    if (!p) return;
    if (!p.startsWith("gno.land/")) p = "gno.land/" + p;
    input.value = p;
    history.replaceState(null, "", "#/eligible/" + p);
    const r = DB.realms.find((x) => x.path === p && x.network === "mainnet") || DB.realms.find((x) => x.path === p);
    if (!r) {
      out.innerHTML = `<div class="verdict unk"><b>Not tracked yet.</b> Footfall has no snapshot for <span class="mono">${esc(p)}</span>. Register it from the namespace owner's wallet and an attestor will measure it.</div>
      ${copyable(`gnokey maketx call -pkgpath ${DB.sources[0].registry} -func Register -args mainnet -args ${p} -gas-fee 1000000ugnot -gas-wanted 20000000 -broadcast -chainid gnoland-1 -remote https://rpc.gno.land:443 <your key>`)}`;
      return;
    }
    const s = latest(r);
    const att = r.snapshots.filter((x) => !x.revoked && !x.self_reported).pop();
    const base = att || s;
    const measured = base.organic_mau !== NA;
    const rule = (ok, title, sub, val) => `<li><span class="tick ${ok == null ? "unk" : ok ? "yes" : "no"}">${ok == null ? "?" : ok ? "✓" : "✕"}</span><div>${title}<small>${sub}</small></div><span class="val">${val}</span></li>`;
    const u = base.organic_users, m = base.organic_mau;
    const blocking = openDisputes(base).filter((d) => d.proven || d.by_attestor);
    const rows = [
      rule(measured ? u >= PRIZE.users : null, "50 unique addresses", "Distinct wallets in the snapshot range, without the team and wallets it funded", measured ? `${num(u)} / 50` : "n/a"),
      rule(measured ? m >= PRIZE.mau : null, "20 monthly active addresses", "Organic wallets active in the last 30 days of the range", measured ? `${num(m)} / 20` : "n/a"),
      rule(measured ? true : null, "Team-funded wallets excluded", measured ? "Team declared on chain or namespace owner; wallets it funded are removed" : "Organic numbers were not measured in this snapshot", measured ? "yes" : "n/a"),
      rule(att ? true : false, "Measured by an attestor", att ? "Not self-reported, and the input hash can be recomputed" : "Only self-reported numbers so far", att ? "yes" : "no"),
      rule(blocking.length ? false : true, "No blocking dispute", blocking.length ? "An attestor dispute or a proven one is open" : "Nothing open that blocks a payout", blocking.length ? blocking.length : "none"),
    ];
    const ok = measured && u >= PRIZE.users && m >= PRIZE.mau && att && !blocking.length;
    const onchain = r.eligible ? `<br><span class="muted">On chain, <span class="mono">IsEligible</span> answers: ${r.eligible.ok ? "yes" : "no"}${r.eligible.reason ? ", " + esc(r.eligible.reason) : ""}.</span>` : `<br><span class="muted">Computed from the published numbers. The registry this realm comes from predates <span class="mono">IsEligible</span>; the mainnet registry answers it on chain.</span>`;
    out.innerHTML = `<ul class="rules">${rows.join("")}</ul>
      <div class="verdict ${measured ? (ok ? "yes" : "no") : "unk"}"><b>${!measured ? "Cannot tell yet." : ok ? "On track for the prize floor." : "Not there yet."}</b> Snapshot ending ${esc(base.date)} on ${esc(r.network)}, blocks ${num(base.from)} to ${num(base.to)}.${onchain}
      <br><a href="#/realm/${esc(key(r))}">See its history and verify it →</a></div>`;
  };
  form.addEventListener("submit", (e) => { e.preventDefault(); run(input.value); });
  app.querySelectorAll(".suggest button").forEach((b) => b.addEventListener("click", () => run(b.dataset.p)));
  if (prefill) run(prefill);
}

function how() {
  app.innerHTML = `<section class="how">
  <h1>How Footfall works</h1>
  <p>A realm cannot read other realms' transaction history, so the counting happens off chain, in an open-source Python collector that reads the public indexer. What goes on chain is the result, the block range and a SHA-256 hash of the exact input.</p>
  <h2>What a snapshot holds</h2>
  <ol>
    <li><strong>Wallets:</strong> distinct callers in the range, active in the last 7 and 30 days, and how many came back the week after their first call.</li>
    <li><strong>Organic numbers:</strong> the same counts without the team's declared wallets and the wallets they funded.</li>
    <li><strong>Proof material:</strong> the method, the input hash and, on the mainnet registry, a Merkle root of the counted wallets.</li>
  </ol>
  <h2>Why you can trust it</h2>
  <ol>
    <li><strong>Anyone can recompute it.</strong> Run the collector's <span class="mono">verify</span> command on any snapshot and compare the hash. A GitHub Action does it every day for every realm.</li>
    <li><strong>Anyone can dispute it.</strong> A <span class="mono">Dispute</span> shows on the realm's page. If a counted wallet belongs to the declared team, <span class="mono">ChallengeTeamWallet</span> proves it in Gno and the snapshot is marked disputed with no admin involved.</li>
    <li><strong>Other realms can rely on it.</strong> <span class="mono">IsEligible</span> answers whether a realm's numbers can back a payout; the grants realm pays only when it says yes.</li>
  </ol>
  <h2>Read more</h2>
  <p><a href="https://github.com/lavinialencar/footfall#readme">README</a> · <a href="https://github.com/lavinialencar/footfall/blob/main/docs/method.md">Method</a> · <a href="https://github.com/lavinialencar/footfall/blob/main/docs/verify.md">Verify a snapshot</a> · <a href="https://github.com/lavinialencar/footfall/blob/main/docs/api.md">Realm API</a></p>
  </section>`;
}

function route() {
  const h = decodeURIComponent(location.hash.replace(/^#\/?/, ""));
  const [page, ...rest] = h.split("/");
  document.querySelectorAll("[data-nav]").forEach((a) => a.classList.toggle("on", a.dataset.nav === (page === "realm" ? "home" : page || "home")));
  if (page === "realm") realmPage(rest.join("/"));
  else if (page === "eligible") eligible(rest.join("/"));
  else if (page === "how") how();
  else home();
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
    const ok = d.sources.filter((s) => s.ok).map((s) => `${s.name} (${s.registry.split("/").slice(-1)[0]})`).join(", ");
    document.getElementById("stamp").textContent = `Read from ${ok} at ${d.generated_at}.`;
    addEventListener("hashchange", route);
    route();
  })
  .catch((e) => { app.innerHTML = `<p class="muted">Could not load the registry data (${esc(e.message)}).</p>`; });
