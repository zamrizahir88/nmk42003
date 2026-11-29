/* NMK42003 jury page (jury.html#<key>): a private page for competition judges, who do not sign in. A lecturer makes a link
   per competition on Teaching Evidence (evidence.js, "Jury Links"). The key is the long random name of a Firestore document,
   jury/{key}: the rules give it only to someone who already has the key, never as a list, and only until it expires.
   The key sits after the #, so browsers don't send it to the web server. The document is a saved copy of class-level figures
   (totals, averages and percentages; no name, no group under 5) and the comments the lecturer ticked, and it holds only the
   parts the lecturer chose. The TRACE parts come from showcase.js (window.NMKInnovation). */
(function () {
  "use strict";
  const host = document.getElementById("jury");
  if (!host) return;
  const IN = window.NMKInnovation, A = window.NMKAccount;
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const pct = (x) => (x == null ? "–" : `${(+x).toFixed(x % 1 ? 1 : 0)}%`);
  const tile = (n, t) => (n == null ? "" : `<div class="ev-tile"><strong>${n}</strong><span>${t}</span></div>`);
  const bar = (label, v, max, sub) => `<div class="sc-bar"><span class="sc-bl">${label}</span><span class="sc-bt"><i style="width:${Math.max(0, Math.min(100, (v / max) * 100)).toFixed(0)}%"></i></span><span class="sc-bv">${sub}</span></div>`;
  const grade = (s) => (s >= 85.5 ? "excellent" : s >= 71.4 ? "good" : s >= 50.9 ? "OK" : "poor");
  const KEY = /^[A-Za-z0-9]{32,64}$/;
  const key = () => decodeURIComponent(location.hash.slice(1));
  const day = (t) => new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kuala_Lumpur" });
  let on = "idea";

  function closed(t, p) { host.innerHTML = `<div class="callout info"><strong>${t}</strong>${p}</div>`; }
  const gone = () => closed("This link does not work", "It may have expired or been cancelled, or part of the address is missing. Please ask the lecturer who gave it to you for a new link.");

  function results(f) {
    const cos = Object.entries(f.co || {}).filter(([, v]) => v && v.mean != null);
    const lab = f.lab && f.lab.mean != null ? f.lab : null;
    return `<div class="ev-tiles">${tile(f.accounts == null ? null : `${f.accounts}<small>/${f.students}</small>`, "students signed in to save their progress")}${tile(f.solved, "exercises solved")}${tile(f.checks, "answers checked")}
        ${tile(f.afterHint == null ? null : pct(f.afterHint), "of solved exercises were solved after a hint: students kept trying")}${tile(f.game && f.game.players ? f.game.clears : null, `INSTRUMENTA stations cleared by ${f.game ? f.game.players : 0} students`)}
        ${tile(f.attendance && f.attendance.lecture != null ? pct(f.attendance.lecture) : null, "lecture attendance")}</div>
      ${cos.length ? `<h3 class="bd-h">Practice by Course Outcome</h3>${cos.map(([c, v]) => bar(esc(c), v.mean, 100, `${pct(v.mean)} of ${v.items} exercises solved on average; ${pct(v.reach)} of students solved half or more`)).join("")}` : ""}
      ${lab ? `<h3 class="bd-h">CO3 Lab Marks</h3>${bar("CO3", lab.mean, 100, `class average ${pct(lab.mean)}, ${pct(lab.pass)} scoring 50% or more${lab.prev && lab.prev.mean != null ? `; previous cohort${lab.prev.label ? ` (${esc(lab.prev.label)})` : ""} ${pct(lab.prev.mean)}` : ""}`)}` : ""}
      ${(f.results || []).map((r) => `<h3 class="bd-h">${esc(r.name)}${r.co ? ` <span class="ex-co">${esc(r.co)}</span>` : ""}</h3>
        <p class="small-note">Class average ${pct(r.mean)}, ${pct(r.pass)} scoring 50% or more${r.prev ? `; previous cohort${r.prev.label ? ` (${esc(r.prev.label)})` : ""} ${pct(r.prev.mean)} average, ${pct(r.prev.pass)} scoring 50% or more` : ""}.${r.r == null ? "" : ` Correlation between exercises solved on the site and the mark: r = ${(+r.r).toFixed(2)}.`}</p>
        ${(r.groups || []).map((g) => bar(esc(g.t), g.mean, 100, `${pct(g.mean)} average (${g.n} students)`)).join("")}`).join("")}`;
  }
  function survey(s) {
    const conf = Object.entries(s.conf || {}).filter(([, v]) => v && v.now != null);
    return `<p class="small-note">${esc(s.round)}, ${s.n} students who agreed to be included.</p>
      <div class="ev-tiles">${tile(s.sus == null ? null : `${(+s.sus).toFixed(1)}<small>/100</small>`, s.sus == null ? "" : `System Usability Scale (${grade(s.sus)}; 68 is the usual average)`)}</div>
      ${conf.length ? `<h3 class="bd-h">Confidence in Each Course Outcome</h3><p class="small-note">1 to 5: before the course → now.</p>${conf.map(([c, v]) => bar(esc(c), v.now, 5, `${v.before == null ? "" : `${(+v.before).toFixed(1)} → `}<strong>${(+v.now).toFixed(1)}</strong>`)).join("")}` : ""}
      ${(s.eng || []).length ? `<h3 class="bd-h">How Students Learn</h3><p class="small-note">Students who agree (4 or 5 out of 5).</p>${s.eng.map((x) => bar(esc(x.t), x.agree, 100, pct(x.agree))).join("")}` : ""}
      ${(s.feat || []).length ? `<h3 class="bd-h">Usefulness of Each Part of the Website</h3><p class="small-note">1 to 5, from the students who used it.</p>${s.feat.map((x) => bar(esc(x.t.replace(/\s*\(.*\)$/, "")), x.mean, 5, (+x.mean).toFixed(1))).join("")}` : ""}`;
  }
  function comments(list) {
    const q = [...new Set(list.map((c) => c.q))];
    return `<p class="small-note">A selection by the lecturer, from students who agreed to be included. Names are never shown.</p>` + q.map((k) => `<h3 class="bd-h">${esc(k)}</h3><div class="sv-quotes">${list.filter((c) => c.q === k).map((c) => `<figure class="sv-q"><blockquote>${esc(c.t)}</blockquote></figure>`).join("")}</div>`).join("");
  }

  function draw(d) {
    const f = d.figures || {}, hasRes = f.accounts != null || (f.lab && f.lab.mean != null) || (f.results || []).length;
    const T = [["idea", "The Innovation", IN.name() + IN.why() + IN.cycle() + IN.alignment() + IN.compare() + IN.design()]];
    if (hasRes) T.push(["res", "Results", `<section class="sc-sec"><h2 class="h3">Results</h2>${results(f)}</section>`]);
    if (f.survey) T.push(["sv", "Survey", `<section class="sc-sec"><h2 class="h3">Student Survey</h2>${survey(f.survey)}</section>`]);
    if ((d.comments || []).length) T.push(["say", "Student Comments", `<section class="sc-sec"><h2 class="h3">What Students Say</h2>${comments(d.comments)}</section>`]);
    T.push(["try", "Try It", IN.tryIt() + IN.team()]);
    if (!T.some((t) => t[0] === on)) on = "idea";
    host.innerHTML = `${IN.head()}
      <p class="jr-for"><strong>Prepared for ${esc(d.name)}</strong> · ${esc(f.semester || "")}${f.week ? `, up to week ${f.week}` : ""} · figures saved ${esc(day(d.savedAt))} · this link works until ${esc(day(d.expiresAt))}. Class-level figures only: no student is named. Please don't share this link.</p>
      <div class="jr-tabs" role="tablist" aria-label="Jury page">${T.map(([k, t]) => `<button type="button" role="tab" id="jt-${k}" aria-controls="jp-${k}" aria-selected="${k === on}" tabindex="${k === on ? 0 : -1}" data-jt="${k}">${t}</button>`).join("")}</div>
      ${T.map(([k, t, h]) => `<div class="jr-panel" role="tabpanel" id="jp-${k}" aria-labelledby="jt-${k}"${k === on ? "" : " hidden"}>${h}</div>`).join("")}`;
    IN.mount(host);
  }
  const show = (k, focus) => {
    on = k;
    host.querySelectorAll("[data-jt]").forEach((b) => { const x = b.dataset.jt === k; b.setAttribute("aria-selected", x); b.tabIndex = x ? 0 : -1; if (x && focus) b.focus(); });
    host.querySelectorAll(".jr-panel").forEach((p) => { p.hidden = p.id !== `jp-${k}`; });
  };
  host.addEventListener("click", (e) => { const b = e.target.closest("[data-jt]"), g = e.target.closest("[data-go]"); if (b) show(b.dataset.jt); else if (g) show(g.dataset.go === "try" ? "try" : "idea"); });   // the hero's buttons open the right tab first
  host.addEventListener("keydown", (e) => {
    if (!e.target.matches("[data-jt]") || (e.key !== "ArrowRight" && e.key !== "ArrowLeft")) return;
    const t = [...host.querySelectorAll("[data-jt]")], i = t.indexOf(e.target);
    e.preventDefault(); show(t[(i + (e.key === "ArrowRight" ? 1 : t.length - 1)) % t.length].dataset.jt, true);
  });

  function load() {
    const k = key();
    if (!k) { closed("Private page", `This page is for competition judges and opens only with the link from the lecturer. To read about the website, see <a href="showcase.html">About This Innovation</a>.`); return; }
    if (!KEY.test(k)) { gone(); return; }
    if (!A || !A.db || !IN) { closed("The page could not load", "Check your internet connection and reload the page."); return; }
    host.innerHTML = `<p class="small-note">Loading…</p>`;
    A.db.collection("jury").doc(k).get({ source: "server" }).then((s) => {
      const d = s.exists ? s.data() : null, end = d && d.expires && d.expires.toMillis ? d.expires.toMillis() : 0;
      if (!d || end <= Date.now()) { gone(); return; }   // the rules also refuse an expired link
      d.expiresAt = end;
      draw(d);
    }).catch((e) => { if (e && e.code === "unavailable") closed("No connection", "Check your internet connection and reload the page."); else gone(); });
  }
  addEventListener("hashchange", load);
  load();
})();
