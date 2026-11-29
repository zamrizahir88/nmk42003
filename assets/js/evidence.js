/* NMK42003 Teaching Evidence (evidence.html, lecturers only): the figures a teaching-innovation report needs, worked out
   from what the site already records.
   - Reach and engagement: accounts, weekly activity, exercise attempts, "try first" behaviour (first try, after hints).
   - Course outcome (CO) attainment: practice on the site per CO (data.js co / coMap through NMKCO), and the real CO3
     lab marks (labmarks, meta/labmarks weights).
   - Results: assessment marks the lecturer pastes in (a test, quizzes), with the previous cohort's figures for
     comparison, and the link between practice on the site and the marks (Firestore evidence/{semKey}, lecturers only).
   - INSTRUMENTA (the game), attendance, and the course survey (survey.js, NMKSurvey; consenting answers only).
   Everything can be downloaded as anonymised CSV or printed as a PDF. Nothing is published to students or the public
   (lecturer's choice): "Jury Links" saves a copy of class-level figures (never a name, no group smaller than 5) in
   jury/{random key} for the judges of one competition (jury.html#key, jury.js), until it expires or is cancelled. */
(function () {
  "use strict";
  const host = document.getElementById("evidence");
  if (!host) return;
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  if (!window.NMKAccount || !window.NMKGame || !window.NMKSurvey || !window.NMKCO) { host.innerHTML = `<div class="callout warn"><strong>The page could not load</strong>Check your internet connection and reload the page.</div>`; return; }
  const A = window.NMKAccount, G = window.NMKGame, SV = window.NMKSurvey, CO = window.NMKCO, db = A.db, FV = firebase.firestore.FieldValue;
  const parse = (s, d) => { try { return s == null ? d : JSON.parse(s) || d; } catch (e) { return d; } };
  const SEM = G.SEM, KEY = SV.semKey();
  const PASS = 50, MIN_GROUP = 5;
  const DEFAULT_W = { 1: { d: 2, r: 3 }, 2: { d: 2, r: 3 }, 3: { d: 2, r: 2 }, 4: { d: 1, r: 1 }, 5: { t: 4 } };
  const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
  const sd = (a) => { const m = mean(a); return a.length > 1 ? Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)) : null; };
  const pct = (x, d = 0) => (x == null || isNaN(x) ? "–" : `${x.toFixed(d)}%`);
  const num = (x, d = 1) => (x == null || isNaN(x) ? "–" : x.toFixed(d));
  const share = (a, b) => (b ? (a / b) * 100 : null);
  function pearson(xs, ys) {
    const n = xs.length; if (n < 3) return null;
    const mx = mean(xs), my = mean(ys); let sxy = 0, sxx = 0, syy = 0;
    for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; syy += (ys[i] - my) ** 2; }
    return sxx && syy ? sxy / Math.sqrt(sxx * syy) : null;
  }
  const table = (head, rows, cls = "") => `<div class="adm-scroll"><table class="adm ${cls}"><thead><tr>${head.map((h) => `<th scope="col">${h}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  const tile = (n, t, cls = "") => `<div class="ev-tile ${cls}"><strong>${n}</strong><span>${t}</span></div>`;
  const bar = (p) => `<span class="adm-pct"><i style="width:${Math.max(0, Math.min(100, p || 0)).toFixed(0)}%"></i></span>`;

  let D = null, msg = {};
  // a link straight to a section (evidence.html#jury, #survey): the sections exist only once the records have loaded
  let landed = false;
  function toHash() {
    const t = /^#[a-z]+$/.test(location.hash) && document.getElementById(location.hash.slice(1)); if (!t) return;
    const h = document.documentElement, b = h.style.scrollBehavior; h.style.scrollBehavior = "auto"; t.scrollIntoView(); h.style.scrollBehavior = b;
  }

  /* ---------- load everything once ---------- */
  async function load() {
    host.innerHTML = `<p class="small-note">Loading the semester's records…</p>`;
    const get = (q) => q.get();
    try {
      const [u, p, r, at, lm, lw, sv, ev, ju] = await Promise.all([get(db.collection("users")), get(db.collection("progress")), get(db.collection("roster")),
        get(db.collection("attendance").where("semester", "==", SEM)), get(db.collection("labmarks").where("semester", "==", SEM)),
        db.collection("meta").doc("labmarks").get(), get(db.collection("survey").where("semKey", "==", KEY)).catch(() => ({ docs: [] })),
        db.collection("evidence").doc(KEY).get().catch(() => null), get(db.collection("jury")).catch((e) => ({ docs: [], err: e.code || String(e) }))]);
      D = { users: u.docs.map((d) => Object.assign({ uid: d.id }, d.data())), progress: Object.fromEntries(p.docs.map((d) => [d.id, d.data()])),
        roster: r.docs.map((d) => Object.assign({ id: d.id }, d.data())).filter((x) => x.status === "active"),
        att: at.docs.map((d) => d.data()), labmarks: Object.fromEntries(lm.docs.map((d) => [d.data().email, d.data()])),
        W: Object.assign({}, DEFAULT_W, (lw.exists && lw.data().w) || {}), survey: sv.docs.map((d) => d.data()),
        ev: (ev && ev.exists && ev.data()) || { sets: {} }, jury: ju.docs.map((d) => Object.assign({ id: d.id }, d.data())), juryErr: ju.err || "" };
      if (!D.ev.sets) D.ev.sets = {};
      build();
      draw();
      if (!landed) { landed = true; toHash(); }
    } catch (e) {
      host.innerHTML = `<div class="callout warn"><strong>Could not load the records</strong>${esc(e.code || e)}. If this says "permission-denied", publish the latest firebase/firestore.rules in the Firebase console.</div>`;
    }
  }

  /* ---------- one record per student on the class list ---------- */
  const NOW_WEEK = () => G.weekOf(G.today());
  const released = () => G.STOPS.filter((s) => s.week <= NOW_WEEK() && s.ids.length);
  const releasedIds = () => released().flatMap((s) => s.ids);
  function labPct(rec) {
    let got = 0, max = 0;
    [1, 2, 3, 4].forEach((n) => {
      const x = (rec || {})[`l${n}`] || {}, w = D.W[n] || {};
      if (x.d != null) { got += (x.d / 50) * w.d; max += w.d; }
      if (x.i != null && x.r != null && x.c != null) { got += ((x.i + x.r + x.c) / 50) * w.r; max += w.r; }
    });
    const x5 = (rec || {}).l5 || {};
    if (x5.t != null && D.W[5] && D.W[5].t) { got += x5.t; max += D.W[5].t; }
    return max ? (got / max) * 100 : null;
  }
  function build() {
    const byEmail = Object.fromEntries(D.users.filter((u) => u.role !== "lecturer").map((u) => [String(u.email || "").toLowerCase(), u]));
    const ids = releasedIds();
    const coIds = {}; ids.forEach((id) => { const c = CO.of(id); if (c) (coIds[c] = coIds[c] || []).push(id); });
    D.coIds = coIds;
    D.students = D.roster.map((r) => {
      const u = byEmail[r.id], approved = !!(u && u.status === "approved"), keys = (u && D.progress[u.uid] && D.progress[u.uid].keys) || {};
      const g = G.compute(keys), log = parse(keys["nmk-ex-log"], {}), solved = new Set(parse(keys["nmk-solved"], []).filter((id) => G.CATALOG[id]));
      const co = {}; Object.keys(coIds).forEach((c) => { co[c] = share(coIds[c].filter((id) => solved.has(id)).length, coIds[c].length); });
      const mis = parse(keys["nmk-missions"], {}), st = Object.keys(mis).filter((id) => /^w\d+-s\d+$/.test(id));
      const recs = D.att.filter((x) => x.email === r.id), rate = (k) => { const a = recs.filter((x) => x.kind === k); return a.length ? share(a.filter((x) => x.status === "P" || x.status === "L").length, a.length) : null; };
      const marks = {}; Object.entries(D.ev.sets).forEach(([k, s]) => { const v = (s.marks || {})[r.id]; if (v != null && s.max) marks[k] = (v / s.max) * 100; });
      return { r, u, account: approved, g, log, solved, co, lab: labPct(D.labmarks[r.id]), mis, stations: st, lec: rate("lecture"), labAtt: rate("lab"), marks };
    });
  }

  /* ---------- the sections ---------- */
  function summary() {
    const S = D.students, acc = S.filter((s) => s.account), now = NOW_WEEK();
    const tried = acc.filter((s) => Object.keys(s.log).length);
    const solves = S.reduce((a, s) => a + s.solved.size, 0), checks = S.reduce((a, s) => a + Object.values(s.log).reduce((b, x) => b + (x.checks || 0), 0), 0);
    const recent = acc.filter((s) => s.g.lastActive && (G.today() - new Date(s.g.lastActive).getTime()) / 86400000 < 7);
    const avgWeeks = mean(acc.map((s) => s.g.weeks.filter((w) => w >= 1 && w <= now).length));
    return `<section id="summary" class="ev-sec"><h2 class="h3">At a Glance</h2>
      <p class="small-note">${esc(SEM)} · week ${now} · ${S.length} students on the class list. Figures update each time this page loads.</p>
      <div class="ev-tiles">${tile(`${acc.length}<small>/${S.length}</small>`, `students signed in (${pct(share(acc.length, S.length))})`)}${tile(tried.length, "have tried exercises")}
        ${tile(recent.length, "active in the last 7 days")}${tile(num(avgWeeks), `active weeks per student (of ${now})`)}${tile(solves, "exercises solved in total")}${tile(checks, "answers checked in total")}</div>
      ${weekly()}</section>`;
  }
  function weekly() {
    const now = Math.max(1, Math.min(NOW_WEEK(), 19)), acc = D.students.filter((s) => s.account);
    const act = [], sol = [];
    for (let w = 1; w <= now; w++) {
      act.push(acc.filter((s) => s.g.weeks.includes(w)).length);
      sol.push(acc.reduce((a, s) => a + Object.values(s.log).filter((x) => x.solved && x.solvedAt && G.weekOf(x.solvedAt) === w).length, 0));
    }
    return `<div class="ev-two"><div><h3 class="bd-h">Students Active Each Week</h3>${chart(act, "students")}</div><div><h3 class="bd-h">Exercises Solved Each Week</h3>${chart(sol, "solved")}</div></div>`;
  }
  function chart(vals, unit) {
    const W = 520, H = 170, n = vals.length, max = Math.max(1, ...vals), step = (W - 40) / n, bw = Math.min(36, step - 6);
    return `<div class="adm-chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${unit} per week: ${vals.join(", ")}"><line x1="30" x2="${W - 4}" y1="${H - 22}" y2="${H - 22}" class="adm-axl"/>
      ${vals.map((v, i) => { const x = 34 + i * step, h = (v / max) * (H - 44); return `<rect class="adm-bar" x="${x.toFixed(1)}" y="${(H - 22 - h).toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="3"><title>Week ${i + 1}: ${v} ${unit}</title></rect><text x="${(x + bw / 2).toFixed(1)}" y="${H - 6}" text-anchor="middle" class="adm-ax">${i + 1}</text>${v ? `<text x="${(x + bw / 2).toFixed(1)}" y="${(H - 26 - h).toFixed(1)}" text-anchor="middle" class="adm-ax n">${v}</text>` : ""}`; }).join("")}
      <text x="4" y="14" class="adm-ax">${unit}</text></svg></div>`;
  }

  function alignment() {
    const stops = (co) => G.STOPS.filter((s) => s.ids.some((id) => CO.of(id) === co)).map((s) => s.label);
    const worlds = (co) => COURSE.topics.filter((t) => t.co === co).length;
    const assess = (co) => COURSE.assessment.filter((a) => (a.detail || "").includes(co)).map((a) => `${a.name} (${a.pct}%)`);
    return `<section id="alignment" class="ev-sec"><h2 class="h3">Course Outcome Alignment</h2>
      <p class="small-note">What students practise on the site for each course outcome, and where it is assessed. Each exercise shows its CO tag, so students see what it is for.</p>
      ${table(["CO", "Outcome", "Practice on the site", "Assessed in"], CO.outcomes.map((o) => {
        const n = Object.keys(G.CATALOG).filter((id) => CO.of(id) === o.id).length, st = stops(o.id);
        return [`<strong>${o.id}</strong><small>${esc(o.level)} · ${esc(o.po)}</small>`, esc(o.text),
          n ? `${n} try-first exercises in ${esc(st.join(", "))}${worlds(o.id) ? "; INSTRUMENTA stations for each chapter uploaded to the game" : ""}${o.id === "CO3" ? "; Pre-Lab Checks and virtual benches; the mini project page" : ""}` : "Not on the site yet: taught from week 8 (data transmission, sensor networks, data storage)",
          esc(assess(o.id).join("; ") || "–")];
      }))}</section>`;
  }

  function attainment() {
    const acc = D.students.filter((s) => s.account), cos = Object.keys(D.coIds).sort();
    const rows = cos.map((c) => {
      const v = acc.map((s) => s.co[c]).filter((x) => x != null);
      return [`<strong>${c}</strong>`, D.coIds[c].length, `${bar(mean(v))}${pct(mean(v))}`, pct(share(v.filter((x) => x >= PASS).length, acc.length)), pct(share(v.filter((x) => x >= PASS).length, D.students.length))];
    });
    const lab = D.students.map((s) => s.lab).filter((x) => x != null);
    const perLab = [1, 2, 3, 4, 5].map((n) => {
      const recs = D.students.map((s) => (D.labmarks[s.r.id] || {})[`l${n}`]).filter(Boolean);
      const dm = recs.filter((x) => x.d != null).map((x) => (x.d / 50) * 100), rp = recs.filter((x) => x.i != null && x.r != null && x.c != null).map((x) => ((x.i + x.r + x.c) / 50) * 100);
      const t5 = n === 5 ? recs.filter((x) => x.t != null).map((x) => (x.t / (D.W[5].t || 4)) * 100) : [];
      return n === 5 ? (t5.length ? [`Lab 5`, "–", "–", `${pct(mean(t5))} (${t5.length})`, pct(share(t5.filter((x) => x >= PASS).length, t5.length))] : null)
        : dm.length || rp.length ? [`Lab ${n}`, `${pct(mean(dm))} (${dm.length})`, `${pct(mean(rp))} (${rp.length})`, "–", pct(share(dm.concat(rp).filter((x) => x >= PASS).length, dm.length + rp.length))] : null;
    }).filter(Boolean);
    return `<section id="attainment" class="ev-sec"><h2 class="h3">CO Attainment</h2>
      <h3 class="bd-h">Practice on the Site, by CO</h3>
      <p class="small-note">Exercises released so far (chapters and labs up to week ${NOW_WEEK()}). A student "reaches" a CO here when they have solved at least ${PASS}% of its exercises. Practice only: these points never count towards grades.</p>
      ${rows.length ? table(["CO", "Exercises", "Average solved (signed-in students)", "Signed-in students reaching 50%", "Whole class reaching 50%"], rows) : `<p class="adm-empty">No exercises released yet.</p>`}
      <h3 class="bd-h">CO3 from the Lab Marks</h3>
      ${lab.length ? `<div class="ev-tiles">${tile(pct(mean(lab)), `average lab mark so far (${lab.length} students)`)}${tile(pct(share(lab.filter((x) => x >= PASS).length, lab.length)), `scoring ${PASS}% or more`)}</div>
        ${table(["Lab", "Demonstration average (n)", "Report average (n)", "Total keyed in (n)", `Parts at ${PASS}% or more`], perLab)}
        ${prevRow("lab", "CO3 lab marks", mean(lab), share(lab.filter((x) => x >= PASS).length, lab.length))}`
        : `<p class="adm-empty">No lab marks keyed in yet (Attendance → Lab Marks).</p>`}</section>`;
  }

  function behaviour() {
    const acc = D.students.filter((s) => s.account), recs = acc.flatMap((s) => Object.values(s.log));
    const sol = recs.filter((r) => r.solved), first = sol.filter((r) => r.wrong === 0).length, few = sol.filter((r) => r.wrong >= 1 && r.wrong <= 2).length, many = sol.filter((r) => r.wrong > 2).length;
    const open = recs.filter((r) => !r.solved).length;
    const rows = G.STOPS.filter((s) => s.ids.length && s.week <= NOW_WEEK()).map((s) => {
      const per = acc.map((x) => s.ids.filter((id) => x.solved.has(id)).length / s.ids.length * 100), tried = acc.filter((x) => s.ids.some((id) => x.log[id])).length;
      const sl = acc.flatMap((x) => s.ids.map((id) => x.log[id]).filter((r) => r && r.solved));
      return [`${esc(s.label)}<small>${esc(s.title)}</small>`, `<span class="ex-co">${esc(CO.of(s.ids[0]))}</span>`, tried, `${bar(mean(per))}${pct(mean(per))}`, pct(share(sl.filter((r) => r.wrong === 0).length, sl.length)), num(mean(sl.map((r) => r.wrong || 0)))];
    });
    return `<section id="behaviour" class="ev-sec"><h2 class="h3">Try-First Learning</h2>
      <p class="small-note">Every exercise asks for an answer first. A wrong try unlocks a hint; the full working opens only after a correct answer. These figures show students persisting rather than copying a worked answer.</p>
      <div class="ev-tiles">${tile(sol.length, "exercises solved")}${tile(pct(share(first, sol.length)), "solved on the first try")}${tile(pct(share(few + many, sol.length)), "solved after a hint (kept trying)")}${tile(open, "tried, not solved yet")}</div>
      <div class="ev-stack" role="img" aria-label="Solved on the first try ${first}, after one or two hints ${few}, after more tries ${many}, not solved yet ${open}">
        ${[["first", first, "First try"], ["few", few, "After 1–2 hints"], ["many", many, "After more tries"], ["open", open, "Not solved yet"]].map(([c, n, t]) => n ? `<span class="${c}" style="flex:${n}"><b>${n}</b> ${t}</span>` : "").join("")}</div>
      <h3 class="bd-h">By Chapter and Lab</h3>
      ${table(["Where", "CO", "Students who tried", "Average done", "Solved on the first try", "Average wrong tries before solving"], rows)}</section>`;
  }

  /* results: marks the lecturer pastes in, the previous cohort, and practice against results */
  function prevRow(key, label, nowMean, nowPass) {
    const p = (D.ev.prev || {})[key] || {};
    return `<form class="ev-prev" data-prev="${key}"><span class="ev-prev-t">Previous cohort, ${esc(label)}:</span>
      <label>Cohort <input name="label" value="${esc(p.label || "")}" placeholder="2025/26" size="8"></label>
      <label>Mean % <input name="mean" type="number" step="0.1" min="0" max="100" value="${p.mean == null ? "" : p.mean}"></label>
      <label>Pass % <input name="pass" type="number" step="0.1" min="0" max="100" value="${p.pass == null ? "" : p.pass}"></label>
      <button class="btn ghost sm">Save</button>
      ${p.mean != null ? `<span class="ev-diff">This cohort ${pct(nowMean, 1)} vs ${pct(p.mean, 1)} (${diff(nowMean, p.mean)}); pass ${pct(nowPass)} vs ${pct(p.pass)} (${diff(nowPass, p.pass)})</span>` : ""}
      <span class="ev-msg" aria-live="polite">${esc(msg[`prev-${key}`] || "")}</span></form>`;
  }
  const diff = (a, b) => (a == null || b == null ? "–" : `${a - b >= 0 ? "+" : "−"}${Math.abs(a - b).toFixed(1)} points`);
  function groups(key) {
    const S = D.students.filter((s) => (key === "lab" ? s.lab : s.marks[key]) != null), val = (s) => (key === "lab" ? s.lab : s.marks[key]);
    const used = S.filter((s) => s.solved.size > 0).sort((a, b) => a.solved.size - b.solved.size), none = S.filter((s) => !s.solved.size);
    const third = Math.ceil(used.length / 3), g = [["No practice on the site", none], ["Low practice", used.slice(0, third)], ["Middle", used.slice(third, 2 * third)], ["High practice", used.slice(2 * third)]];
    const r = pearson(S.map((s) => s.solved.size), S.map(val));
    return { r, n: S.length, rows: g.map(([t, a]) => ({ t, n: a.length, mean: mean(a.map(val)), pass: share(a.filter((s) => val(s) >= PASS).length, a.length), range: !a.length ? "" : a[0].solved.size === a[a.length - 1].solved.size ? String(a[0].solved.size) : `${a[0].solved.size}–${a[a.length - 1].solved.size}` })) };
  }
  function results() {
    const sets = Object.entries(D.ev.sets).sort((a, b) => String(a[1].at || "").localeCompare(String(b[1].at || "")));
    const block = (key, name, co, vals) => {
      const gr = groups(key), m = mean(vals), p = share(vals.filter((x) => x >= PASS).length, vals.length);
      return `<div class="ev-set"><h3 class="bd-h">${esc(name)} ${co ? `<span class="ex-co">${esc(co)}</span>` : ""}</h3>
        <div class="ev-tiles">${tile(vals.length, "students with a mark")}${tile(pct(m, 1), "class average")}${tile(pct(p), `scoring ${PASS}% or more`)}${tile(gr.r == null ? "–" : gr.r.toFixed(2), "correlation: exercises solved vs mark (r)")}</div>
        ${table(["Practice on the site", "Exercises solved", "Students", "Average mark", `${PASS}% or more`], gr.rows.map((x) => [x.t, x.range, x.n, x.n ? pct(x.mean, 1) : "–", x.n ? pct(x.pass) : "–"]))}
        ${key !== "lab" ? prevRow(key, name, m, p) : ""}
        ${key !== "lab" ? `<p class="ev-del"><button type="button" class="btn ghost sm" data-delset="${esc(key)}">Remove this set of marks</button></p>` : ""}</div>`;
    };
    const lab = D.students.map((s) => s.lab).filter((x) => x != null);
    return `<section id="results" class="ev-sec"><h2 class="h3">Results and Practice</h2>
      <p class="small-note">Paste the marks of an assessment (from URLearn or your mark sheet) to compare this cohort with the previous one, and students who practised more on the site with those who practised less. Groups are by exercises solved on the site (thirds of the students who used it). This shows an association, not proof of cause: say so in a report.</p>
      ${sets.map(([k, s]) => block(k, s.name, s.co, D.students.map((x) => x.marks[k]).filter((x) => x != null))).join("")}
      ${lab.length ? block("lab", "Lab Marks So Far", "CO3", lab) : ""}
      <details class="ev-import"${sets.length ? "" : " open"}><summary>Add a set of marks</summary>
        <form data-import novalidate>
          <div class="ev-irow"><label>Assessment <input name="name" placeholder="Test (week 8)" required></label>
            <label>CO <select name="co">${CO.outcomes.map((o) => `<option>${o.id}</option>`).join("")}<option value="">–</option></select></label>
            <label>Out of <input name="max" type="number" min="1" step="any" placeholder="100" required></label></div>
          <label class="ev-paste">One student per line: matric number (or studentmail address), then the mark. Copy two columns straight from a spreadsheet.
            <textarea name="rows" rows="6" placeholder="231234567	15.5&#10;231234568	12"></textarea></label>
          <button class="btn">Save the marks</button> <span class="ev-msg" aria-live="polite">${esc(msg.import || "")}</span>
        </form><p class="small-note">Saved only for lecturers (Firestore evidence). Students never see it; a jury link carries class averages only, and only if you tick them.</p></details></section>`;
  }

  function game() {
    const acc = D.students.filter((s) => s.account), pl = acc.filter((s) => s.stations.length);
    const clears = pl.reduce((a, s) => a + s.stations.length, 0), bosses = pl.reduce((a, s) => a + s.stations.filter((id) => s.mis[id].boss).length, 0);
    const worlds = [...new Set(pl.flatMap((s) => s.stations.map((id) => +id.match(/^w(\d+)/)[1])))].sort((a, b) => a - b);
    const rows = worlds.map((w) => {
      const st = (k) => pl.filter((s) => s.mis[`w${w}-s${k}`]).length, bs = pl.map((s) => s.mis[`w${w}-s3`]).filter((x) => x && x.boss).map((x) => x.s || 0);
      const t = COURSE.topics.find((x) => x.no === w);
      return [`Chapter ${w}<small>${esc(t ? t.title : "")}</small>`, `<span class="ex-co">${esc(CO.of(`w${w}-s1`))}</span>`, st(1), st(2), st(3), bs.length ? `${num(mean(bs))} ★` : "–"];
    });
    return `<section id="game" class="ev-sec"><h2 class="h3">INSTRUMENTA: Legends</h2>
      <p class="small-note">Game-based practice: three stations per chapter, the third a boss. Coins, stars and hearts are the score (no marks). Coins and ranks never count towards grades.</p>
      ${pl.length ? `<div class="ev-tiles">${tile(pl.length, "students have played")}${tile(clears, "stations cleared")}${tile(bosses, "bosses defeated")}${tile(num(mean(pl.flatMap((s) => s.stations.map((id) => s.mis[id].s || 0)))), "average stars per station")}</div>
        ${table(["Chapter", "CO", "Cleared station 1", "Cleared station 2", "Defeated the boss", "Average boss stars"], rows)}` : `<p class="adm-empty">No one has played yet.</p>`}</section>`;
  }

  function attendance() {
    const recs = D.att, by = (k) => recs.filter((x) => x.kind === k), rate = (a) => share(a.filter((x) => x.status === "P" || x.status === "L").length, a.length);
    const L = by("lecture"), B = by("lab");
    const acc = D.students.filter((s) => s.account && s.lec != null), non = D.students.filter((s) => !s.account && s.lec != null);
    return `<section id="attendance" class="ev-sec"><h2 class="h3">Attendance</h2>
      ${recs.length ? `<div class="ev-tiles">${tile(pct(rate(L)), `lecture attendance (${L.length} records)`)}${tile(pct(rate(B)), `lab attendance (${B.length} records)`)}${tile(pct(share(recs.filter((x) => x.by === "self").length, recs.filter((x) => x.status === "P" || x.status === "L").length)), "of present marks made by students themselves (QR or key)")}</div>
        <p class="small-note">Lecture attendance of students who use the site: ${pct(mean(acc.map((s) => s.lec)))} (${acc.length}); of students without an account: ${non.length >= MIN_GROUP ? pct(mean(non.map((s) => s.lec))) : "too few to compare"} (${non.length}).</p>` : `<p class="adm-empty">No attendance records yet.</p>`}</section>`;
  }

  // a Middle / End answer's "before" confidence for one CO: its own b_ rating, else the same student's Start answer (with consent)
  /* ---------- Course Survey: tabs (Overview, Confidence, Learning, Website Parts, Usability, Comments) ---------- */
  function beforeOf(x, c) {
    const b = x.a && x.a[`b_${c}`];
    if (b >= 1) return b;
    const pre = D.survey.find((y) => y.round === "pre" && y.uid === x.uid && y.consent);
    return pre && pre.a ? pre.a[`n_${c}`] : null;
  }
  const SVT = [["over", "Overview", "📊"], ["conf", "Confidence", "🎯"], ["learn", "How Students Learn", "📚"], ["parts", "Website Parts", "🧩"], ["sus", "Usability", "⭐"], ["say", "Comments", "💬"]];
  const SVQ = { o0: ["Expect to Find Hardest", "Start of semester"], o1: ["Helped Most", "Middle and end"], o2: ["To Improve", "Middle and end"] };
  // comment topics: whole-word starts, English and Malay
  const TOPICS = [
    ["labs", "Labs", /\b(lab|labs|pre-lab|prelab|makmal|practical|amali|hands-on)/i],
    ["calc", "Calculations", /\b(calculat|formula|kira|math|equation|bode|filter|amplifier|op-amp|opamp|adc|dac|bridge|circuit|litar)/i],
    ["ex", "Exercises and Hints", /\b(exercise|hint|working|try|latihan|soalan|question|quiz|practi[cs]e|tutorial)/i],
    ["game", "INSTRUMENTA", /\b(game|instrumenta|battle|boss|coin|permainan|legend)/i],
    ["ai", "Ask Dr. Zamri", /\b(ai|ask dr|chatbot|bot|assistant)\b/i],
    ["notes", "Notes and Lectures", /\b(lecture|note|slide|explain|kuliah|nota|animation|animasi|diagram|video|class)/i],
    ["sens", "Sensors", /\b(sensor|sensing|penderia|transducer|calibrat)/i],
    ["proj", "Mini Project", /\b(project|projek|proposal|logbook|group)/i],
    ["code", "Coding", /\b(code|coding|program|tuniot|arduino|block|sketch|esp32)/i],
    ["web", "Website and Phone", /\b(website|web|page|phone|mobile|slow|load|laman|button|design|interface|ui|login|sign)/i],
    ["att", "Attendance", /\b(attendance|kehadiran|swap|absence|absent)/i],
    ["time", "Time and Workload", /\b(time|busy|masa|deadline|workload|too many|banyak|rush)/i]
  ];
  const NONE = /^\s*(-+|\.+|no|none|nothing|nil|n\/?a|na|tiada|takde|tak ada|nope|no comment)?\s*\.?\s*$/i;   // blank, "-", "none"…
  const SVS = { tab: "over", round: null, q: null, topic: "all", find: "" };
  try { Object.assign(SVS, JSON.parse(sessionStorage.getItem("ev-sv") || "{}"), { find: "" }); } catch (e) { /* private window */ }
  const svSave = () => { try { sessionStorage.setItem("ev-sv", JSON.stringify({ tab: SVS.tab, round: SVS.round, q: SVS.q, topic: SVS.topic })); } catch (e) { /* ignore */ } };
  const short = (t) => t.replace(/\s*\(.*\)\s*$/, "");

  function svData() {
    const R = Object.keys(SV.ROUNDS).map((k) => [k, D.survey.filter((x) => x.round === k && x.consent)]).filter(([, a]) => a.length);
    const all = D.survey.length, consent = D.survey.filter((x) => x.consent).length;
    const m = (a, k) => mean(a.map((x) => x.a[k]).filter((v) => v >= 1));
    const mb = (a, c) => mean(a.map((x) => beforeOf(x, c)).filter((v) => v >= 1));
    const later = R.filter(([k]) => SV.later(k)), last = later[later.length - 1];
    const conf = (a, k) => SV.COS.map((c) => ({ c, now: m(a, `n_${c}`), before: SV.later(k) ? mb(a, c) : null }));
    const feat = (a) => SV.FEAT.map(([k, t]) => { const v = a.map((x) => x.a[`f_${k}`]).filter((y) => y != null), used = v.filter((y) => y >= 1); return { k, t, used: share(used.length, v.length), mean: mean(used), n: used.length }; }).sort((x, y) => (y.mean || 0) - (x.mean || 0));
    const sus = (a) => a.map((x) => SV.susScore(x.a)).filter((v) => v != null);
    const quotes = D.survey.filter((x) => x.consent).flatMap((x) => ["o0", "o1", "o2"].filter((k) => x.a[k] != null && String(x.a[k]).trim()).map((k) => ({ k, t: String(x.a[k]).trim(), r: x.round })));
    return { R, all, consent, m, later, last, conf, feat, sus, quotes };
  }
  const grade = (s) => (s == null ? "–" : s >= 85.5 ? "Excellent" : s >= 71.4 ? "Good" : s >= 50.9 ? "OK" : "Poor");

  /* small charts */
  function dumbbell(rows) {   // rows: {c, before, now}
    const W = 560, l = 64, r = 70, top = 26, rh = 46, H = top + rows.length * rh + 26, X = (v) => l + ((v - 1) / 4) * (W - l - r);
    let s = "";
    [1, 2, 3, 4, 5].forEach((v) => { s += `<line class="sv-gl" x1="${X(v)}" x2="${X(v)}" y1="${top - 8}" y2="${H - 22}"/><text class="sv-ax" x="${X(v)}" y="${H - 6}" text-anchor="middle">${v}</text>`; });
    s += `<text class="sv-ax" x="${l}" y="12">1 = not at all confident</text><text class="sv-ax" x="${W - r}" y="12" text-anchor="end">5 = very confident</text>`;
    rows.forEach((o, i) => {
      const y = top + i * rh + rh / 2;
      s += `<text class="sv-co" x="4" y="${y + 5}">${o.c}</text>`;
      if (o.before != null) s += `<line class="sv-db" x1="${X(o.before)}" x2="${X(o.now)}" y1="${y}" y2="${y}"/><circle class="sv-b" cx="${X(o.before)}" cy="${y}" r="7"><title>Before: ${num(o.before, 2)}</title></circle>`;
      s += `<circle class="sv-n" cx="${X(o.now)}" cy="${y}" r="8"><title>Now: ${num(o.now, 2)}</title></circle>`;
      s += `<text class="sv-val" x="${W - r + 10}" y="${y + 5}">${o.before != null ? `${o.now - o.before >= 0 ? "+" : "−"}${num(Math.abs(o.now - o.before), 2)}` : num(o.now, 2)}</text>`;
    });
    return `<div class="sv-chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Confidence in each course outcome${rows[0] && rows[0].before != null ? ", before and now" : ""}: ${rows.map((o) => `${o.c} ${o.before != null ? num(o.before, 2) + " to " : ""}${num(o.now, 2)}`).join("; ")}">${s}</svg></div>`;
  }
  function likert(a, k) {   // % disagree (1–2), neutral (3), agree (4–5)
    const v = a.map((x) => x.a[k]).filter((y) => y >= 1), n = v.length || 1;
    const d = v.filter((y) => y <= 2).length / n * 100, u = v.filter((y) => y === 3).length / n * 100, g = 100 - d - u;
    const seg = (p, cls, t) => (p >= 0.5 ? `<span class="${cls}" style="width:${p.toFixed(1)}%" title="${t}: ${p.toFixed(0)}%">${p >= 9 ? `${p.toFixed(0)}%` : ""}</span>` : "");
    return { g, html: `<div class="sv-lk">${seg(d, "d", "Disagree")}${seg(u, "u", "Neutral")}${seg(g, "g", "Agree")}</div>` };
  }
  function gauge(score) {
    const cx = 150, cy = 140, R0 = 110, w = 22, A = (v) => Math.PI * (1 - v / 100), P = (v, r) => [cx + r * Math.cos(A(v)), cy - r * Math.sin(A(v))];
    const arc = (a, b, cls) => { const [x1, y1] = P(a, R0), [x2, y2] = P(b, R0), [x3, y3] = P(b, R0 - w), [x4, y4] = P(a, R0 - w); return `<path class="${cls}" d="M${x1.toFixed(1)},${y1.toFixed(1)}A${R0},${R0} 0 0 1 ${x2.toFixed(1)},${y2.toFixed(1)}L${x3.toFixed(1)},${y3.toFixed(1)}A${R0 - w},${R0 - w} 0 0 0 ${x4.toFixed(1)},${y4.toFixed(1)}Z"/>`; };
    let s = arc(0, 50.9, "sv-gp") + arc(50.9, 71.4, "sv-go") + arc(71.4, 85.5, "sv-gg") + arc(85.5, 100, "sv-ge");
    const [mx1, my1] = P(68, R0 + 6), [mx2, my2] = P(68, R0 - w - 6), [tx, ty] = P(68, R0 + 18);
    s += `<line class="sv-g68" x1="${mx1.toFixed(1)}" y1="${my1.toFixed(1)}" x2="${mx2.toFixed(1)}" y2="${my2.toFixed(1)}"/><text class="sv-ax" x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" text-anchor="middle">68 average</text>`;
    if (score != null) { const [nx, ny] = P(score, R0 - w - 14); s += `<line class="sv-needle" x1="${cx}" y1="${cy}" x2="${nx.toFixed(1)}" y2="${ny.toFixed(1)}"/><circle class="sv-hub" cx="${cx}" cy="${cy}" r="7"/>`; }
    s += `<text class="sv-ax" x="${cx - R0 + w / 2}" y="${cy + 18}" text-anchor="middle">0</text><text class="sv-ax" x="${cx + R0 - w / 2}" y="${cy + 18}" text-anchor="middle">100</text>`;
    return `<svg class="sv-gauge" viewBox="0 0 300 170" role="img" aria-label="Usability score ${num(score, 1)} out of 100, ${grade(score)}">${s}</svg>`;
  }
  function hist(vals) {
    const bins = Array(10).fill(0); vals.forEach((v) => { bins[Math.min(9, Math.floor(v / 10))]++; });
    const W = 420, H = 150, max = Math.max(1, ...bins), bw = (W - 40) / 10;
    return `<div class="sv-chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="How the students' usability scores spread: ${bins.map((b, i) => `${i * 10} to ${i * 10 + 10}: ${b}`).join(", ")}">
      <line class="sv-gl" x1="30" x2="${W - 6}" y1="${H - 24}" y2="${H - 24}"/>
      ${bins.map((b, i) => { const h = (b / max) * (H - 50), x = 32 + i * bw; return `<rect class="sv-hb${i >= 7 ? " hi" : ""}" x="${x.toFixed(1)}" y="${(H - 24 - h).toFixed(1)}" width="${(bw - 4).toFixed(1)}" height="${h.toFixed(1)}" rx="3"><title>${i * 10} to ${i * 10 + 10}: ${b} students</title></rect>${b ? `<text class="sv-ax n" x="${(x + bw / 2 - 2).toFixed(1)}" y="${(H - 28 - h).toFixed(1)}" text-anchor="middle">${b}</text>` : ""}<text class="sv-ax" x="${(x + bw / 2 - 2).toFixed(1)}" y="${H - 8}" text-anchor="middle">${i * 10}</text>`; }).join("")}
      <text class="sv-ax" x="4" y="12">students</text></svg></div>`;
  }

  function svPanel(S) {
    const rk = SVS.round, ra = (S.R.find(([k]) => k === rk) || S.R[S.R.length - 1])[1], isLater = SV.later(rk);
    const lt = isLater ? [rk, ra] : S.last, lname = lt ? SV.ROUNDS[lt[0]] : "";
    const askedLater = `<p class="adm-empty">This part is asked from the Middle of semester round. ${S.last ? `Choose <strong>${esc(SV.ROUNDS[S.last[0]])}</strong> above.` : "No answers yet."}</p>`;
    if (SVS.tab === "over") {
      const c = S.conf(ra, rk), gains = c.filter((o) => o.before != null).map((o) => o.now - o.before), f = lt ? S.feat(lt[1]) : [], su = lt ? S.sus(lt[1]) : [];
      const best = c.filter((o) => o.before != null).sort((x, y) => (y.now - y.before) - (x.now - x.before))[0];
      const lk = SV.ENG.map(([k, t]) => ({ t, g: likert(ra, k).g })).sort((x, y) => y.g - x.g)[0];
      const find = [best ? `Confidence in <strong>${best.c}</strong> rose the most: ${num(best.before, 1)} → ${num(best.now, 1)} out of 5.` : `Average confidence across the course outcomes is <strong>${num(mean(c.map((o) => o.now).filter((v) => v != null)), 1)}</strong> out of 5.`,
        f[0] && f[0].mean ? `The most useful part of the website: <strong>${esc(short(f[0].t))}</strong>, ${num(f[0].mean, 2)} out of 5.` : "",
        su.length ? `Usability is <strong>${grade(mean(su)).toLowerCase()}</strong>: ${num(mean(su), 1)} out of 100, against a usual average of 68.` : "",
        lk ? `<strong>${lk.g.toFixed(0)}%</strong> agree: “${esc(lk.t)}”` : ""].filter(Boolean);
      return `<div class="ev-tiles sv-kpi">
          ${tile(`${S.consent}<small> of ${S.all}</small>`, `answers with consent (only these are shown)`)}
          ${tile(gains.length ? `${mean(gains) >= 0 ? "+" : "−"}${num(Math.abs(mean(gains)), 1)}` : "–", gains.length ? `average confidence gain per CO, before → now (${esc(SV.ROUNDS[rk])})` : "confidence gain: shown from the Middle round")}
          ${tile(su.length ? `${num(mean(su), 0)}<small> / 100</small>` : "–", su.length ? `usability (SUS): <b class="sv-badge ${grade(mean(su)).toLowerCase()}">${grade(mean(su))}</b>` : "usability: asked from the Middle round")}
          ${tile(f[0] && f[0].mean ? `${num(f[0].mean, 2)}<small> / 5</small>` : "–", f[0] && f[0].mean ? `top-rated part: ${esc(short(f[0].t))}` : "website parts: asked from the Middle round")}</div>
        <div class="sv-card"><h4>Key Findings${lname ? ` <span>${esc(isLater ? SV.ROUNDS[rk] : lname)}</span>` : ""}</h4><ul class="sv-find">${find.map((t) => `<li>${t}</li>`).join("")}</ul></div>
        <div class="sv-card"><h4>Answers in Each Round</h4><div class="sv-rounds">${S.R.map(([k, a]) => `<div><span>${esc(SV.ROUNDS[k])}</span><b>${a.length}</b><i style="width:${share(a.length, Math.max(...S.R.map((x) => x[1].length))).toFixed(0)}%"></i></div>`).join("")}</div></div>`;
    }
    if (SVS.tab === "conf") {
      const c = S.conf(ra, rk);
      return `<div class="sv-card"><h4>Confidence in Each Course Outcome <span>${esc(SV.ROUNDS[rk])}</span></h4>
          ${isLater ? `<p class="sv-key"><i class="sv-kb"></i> before this course <i class="sv-kn"></i> now</p>` : ""}${dumbbell(c)}
          <dl class="sv-cos">${SV.COS.map((co) => `<div><dt><span class="ex-co">${co}</span></dt><dd>${esc(SV.CO_TEXT[co])}</dd></div>`).join("")}</dl>
          <p class="small-note">${isLater ? "“Before” is the student's own “before this course” rating, or their Start-of-semester answer when the two rounds were open together." : "The Start round asks how confident students are now; from the Middle round, before and now."}</p></div>`;
    }
    if (SVS.tab === "learn") {
      const prev = S.R[S.R.findIndex(([k]) => k === rk) - 1];
      return `<div class="sv-card"><h4>How Students Learn <span>${esc(SV.ROUNDS[rk])}</span></h4>
          <p class="sv-key"><i class="sv-kd"></i> disagree (1–2) <i class="sv-ku"></i> neutral (3) <i class="sv-kg"></i> agree (4–5)</p>
          <div class="sv-lks">${SV.ENG.map(([k, t]) => { const L = likert(ra, k), mn = S.m(ra, k), pm = prev ? S.m(prev[1], k) : null;
            return `<div class="sv-lrow"><p>${esc(t)}</p>${L.html}<span class="sv-mean">${num(mn, 2)}${pm != null && mn != null ? `<small class="${mn - pm >= 0 ? "up" : "down"}">${mn - pm >= 0 ? "▲" : "▼"} ${num(Math.abs(mn - pm), 2)} since ${esc(SV.ROUNDS[prev[0]].replace(" of semester", ""))}</small>` : ""}</span></div>`; }).join("")}</div>
          <p class="small-note">The number on the right is the average (1 to 5).</p></div>`;
    }
    if (SVS.tab === "parts") {
      if (!lt) return askedLater;
      const f = S.feat(lt[1]);
      return `<div class="sv-card"><h4>Usefulness of Each Part of the Website <span>${esc(lname)}</span></h4>
          <div class="sv-bars">${f.map((o, i) => `<div class="sv-bar${i < 3 && o.mean ? " top" : ""}"><div class="sv-bl"><b>${i < 3 && o.mean ? ["🥇", "🥈", "🥉"][i] + " " : ""}${esc(short(o.t))}</b><small>${esc((o.t.match(/\((.*)\)/) || [])[1] || "")}</small></div>
            <div class="sv-bt"><i style="width:${o.mean ? ((o.mean / 5) * 100).toFixed(1) : 0}%"></i></div><span class="sv-bv">${num(o.mean, 2)}</span><span class="sv-used">used by ${pct(o.used)}</span></div>`).join("")}</div>
          <p class="small-note">Usefulness 1 to 5, from the students who used that part (${lt[1].length} answers).</p></div>`;
    }
    if (SVS.tab === "sus") {
      if (!lt) return askedLater;
      const su = S.sus(lt[1]), mu = mean(su);
      return `<div class="sv-two"><div class="sv-card sv-gcard"><h4>System Usability Scale <span>${esc(lname)}</span></h4>${gauge(mu)}
            <p class="sv-big">${num(mu, 1)}<small> / 100</small> <b class="sv-badge ${grade(mu).toLowerCase()}">${grade(mu)}</b></p>
            <p class="small-note">${su.length} students · SD ${num(sd(su), 1)} · bands: poor below 51, OK 51 to 71, good 71 to 86, excellent above 86.</p></div>
          <div class="sv-card"><h4>How the Scores Spread</h4>${hist(su)}<p class="small-note">Each student's own SUS score (10 statements, worked out the standard way). 70 and above is shaded.</p></div></div>`;
    }
    return svComments(S);
  }

  function svComments(S) {
    const groups = Object.keys(SVQ).filter((k) => S.quotes.some((x) => x.k === k));
    if (!groups.length) return `<p class="adm-empty">No written comments yet.</p>`;
    if (!groups.includes(SVS.q)) SVS.q = groups[0];
    const inQ = S.quotes.filter((x) => x.k === SVS.q), real = inQ.filter((x) => !NONE.test(x.t)), blank = inQ.length - real.length;
    const tagged = real.map((x) => Object.assign({ tags: TOPICS.filter(([, , re]) => re.test(x.t)).map(([k]) => k) }, x));
    const counts = TOPICS.map(([k, t]) => [k, t, tagged.filter((x) => x.tags.includes(k)).length]).filter(([, , n]) => n).sort((a, b) => b[2] - a[2]);
    const other = tagged.filter((x) => !x.tags.length).length;
    if (SVS.topic !== "all" && SVS.topic !== "other" && !counts.some(([k]) => k === SVS.topic)) SVS.topic = "all";
    return `<div class="sv-qtabs" role="tablist" aria-label="Question">${groups.map((k) => `<button type="button" role="tab" class="sv-qt${k === SVS.q ? " on" : ""}" aria-selected="${k === SVS.q}" data-svq="${k}"><b>${SVQ[k][0]}</b><span>${S.quotes.filter((x) => x.k === k && !NONE.test(x.t)).length} comments · ${SVQ[k][1]}</span></button>`).join("")}</div>
      <div class="sv-filter"><div class="sv-topics" role="group" aria-label="Topics"><button type="button" class="sv-tc${SVS.topic === "all" ? " on" : ""}" data-svtopic="all" aria-pressed="${SVS.topic === "all"}">All <b>${tagged.length}</b></button>${counts.map(([k, t, n]) => `<button type="button" class="sv-tc t-${k}${SVS.topic === k ? " on" : ""}" data-svtopic="${k}" aria-pressed="${SVS.topic === k}">${t} <b>${n}</b></button>`).join("")}${other ? `<button type="button" class="sv-tc${SVS.topic === "other" ? " on" : ""}" data-svtopic="other" aria-pressed="${SVS.topic === "other"}">Other <b>${other}</b></button>` : ""}</div>
        <label class="sv-find-in"><span class="sr-only">Search the comments</span><input type="search" data-svsearch placeholder="🔍 Search the comments" value="${esc(SVS.find)}"></label></div>
      <div class="sv-quotes" data-svlist>${svCards(tagged)}</div>
      ${blank ? `<p class="small-note">${blank} ${blank === 1 ? "answer was" : "answers were"} left blank or just “-” or “none”, and ${blank === 1 ? "is" : "are"} not shown.</p>` : ""}`;
  }
  function svCards(tagged) {
    const f = SVS.find.trim().toLowerCase();
    const list = tagged.filter((x) => (SVS.topic === "all" || (SVS.topic === "other" ? !x.tags.length : x.tags.includes(SVS.topic))) && (!f || x.t.toLowerCase().includes(f)));
    if (!list.length) return `<p class="adm-empty">No comments match.</p>`;
    const name = (k) => (TOPICS.find((t) => t[0] === k) || [])[1];
    const mark = (t) => { let h = esc(t); if (f) h = h.replace(new RegExp(`(${f.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "gi"), "<mark>$1</mark>"); return h; };
    return `<p class="sv-shown">Showing ${list.length} of ${tagged.length}</p>` + list.map((x) => `<figure class="sv-q${x.t.length > 160 ? " long" : ""}"><blockquote>${mark(x.t)}</blockquote><figcaption><span class="sv-r">${esc(SV.ROUNDS[x.r].replace(" of semester", ""))}</span>${x.tags.map((k) => `<span class="sv-tag t-${k}">${esc(name(k))}</span>`).join("")}</figcaption></figure>`).join("");
  }

  function survey() {
    const S = svData();
    if (!S.R.length) return `<section id="survey" class="ev-sec"><h2 class="h3">Course Survey</h2><p class="adm-empty">${S.all ? `${S.all} answers so far, none with consent for reports yet.` : "No answers yet."} Open a round on the <a href="survey.html">Course Survey</a> page.</p></section>`;
    if (!S.R.some(([k]) => k === SVS.round)) SVS.round = S.R[S.R.length - 1][0];
    if (!SVT.some(([k]) => k === SVS.tab)) SVS.tab = "over";
    return `<section id="survey" class="ev-sec sv">${svInner(S)}</section>`;
  }
  function svInner(S) {
    S = S || svData();
    return `<div class="sv-head"><div><h2 class="h3">Course Survey</h2><p class="small-note">Scale 1 to 5 unless stated. Only answers with consent are shown.</p></div>
        <div class="sv-round" role="group" aria-label="Survey round">${S.R.map(([k, a]) => `<button type="button" class="${k === SVS.round ? "on" : ""}" aria-pressed="${k === SVS.round}" data-svround="${k}">${esc(SV.ROUNDS[k].replace(" of semester", ""))} <small>${a.length}</small></button>`).join("")}</div></div>
      <div class="sv-tabs" role="tablist" aria-label="Survey results">${SVT.map(([k, t, ic]) => `<button type="button" role="tab" id="svt-${k}" class="sv-tab${k === SVS.tab ? " on" : ""}" aria-selected="${k === SVS.tab}" tabindex="${k === SVS.tab ? 0 : -1}" data-svtab="${k}"><span aria-hidden="true">${ic}</span>${t}</button>`).join("")}</div>
      <div class="sv-panel" role="tabpanel" aria-labelledby="svt-${SVS.tab}">${svPanel(S)}</div>
      <div class="sv-print">${SVT.map(([k, t]) => { const keep = SVS.tab; SVS.tab = k; const h = `<h3 class="bd-h">${t}</h3>${k === "say" ? svAllComments(S) : svPanel(S)}`; SVS.tab = keep; return h; }).join("")}</div>`;
  }
  // for print: every comment group in full
  function svAllComments(S) {
    return Object.keys(SVQ).map((k) => { const q = S.quotes.filter((x) => x.k === k && !NONE.test(x.t)); return q.length ? `<h4>${SVQ[k][0]} (${q.length})</h4><div class="sv-quotes">${q.map((x) => `<figure class="sv-q"><blockquote>${esc(x.t)}</blockquote></figure>`).join("")}</div>` : ""; }).join("");
  }
  const svRedraw = (focusSel) => { const sec = document.getElementById("survey"); if (!sec) return; sec.innerHTML = svInner(); svSave(); if (focusSel) { const b = sec.querySelector(focusSel); if (b) b.focus(); } };
  host.addEventListener("click", (e) => {
    const b = e.target.closest("[data-svtab],[data-svround],[data-svq],[data-svtopic]");
    if (!b || !b.closest("#survey")) return;
    const kb = e.detail === 0;   // keyboard: keep the focus on the same button after the redraw
    if (b.dataset.svtab) { SVS.tab = b.dataset.svtab; svRedraw(kb && `[data-svtab="${SVS.tab}"]`); }
    else if (b.dataset.svround) { SVS.round = b.dataset.svround; svRedraw(kb && `[data-svround="${SVS.round}"]`); }
    else if (b.dataset.svq) { SVS.q = b.dataset.svq; SVS.topic = "all"; SVS.find = ""; svRedraw(kb && `[data-svq="${SVS.q}"]`); }
    else if (b.dataset.svtopic) { SVS.topic = b.dataset.svtopic; svRedraw(kb && `[data-svtopic="${SVS.topic}"]`); }
  });
  host.addEventListener("keydown", (e) => {   // arrow keys move between the tabs
    const b = e.target.closest("[data-svtab]"); if (!b || (e.key !== "ArrowRight" && e.key !== "ArrowLeft")) return;
    const i = SVT.findIndex(([k]) => k === b.dataset.svtab), n = SVT[(i + (e.key === "ArrowRight" ? 1 : SVT.length - 1)) % SVT.length][0];
    e.preventDefault(); SVS.tab = n; svRedraw(`[data-svtab="${n}"]`);
  });
  host.addEventListener("input", (e) => {
    if (!e.target.matches("[data-svsearch]")) return;
    SVS.find = e.target.value;
    const S = svData(), list = document.querySelector("[data-svlist]"); if (!list) return;
    const real = S.quotes.filter((x) => x.k === SVS.q && !NONE.test(x.t)).map((x) => Object.assign({ tags: TOPICS.filter(([, , re]) => re.test(x.t)).map(([k]) => k) }, x));
    list.innerHTML = svCards(real);
  });

  function sharing() {
    return `<section id="share" class="ev-sec ev-noprint"><h2 class="h3">Export</h2>
      <div class="ev-actions"><button type="button" class="btn" data-print>Print or save as PDF</button>
        <button type="button" class="btn ghost" data-csv="students">Download student data (anonymised CSV)</button>
        <button type="button" class="btn ghost" data-csv="survey">Download survey answers (anonymised CSV)</button></div></section>`;
  }

  /* ---------- Jury Links: a private, expiring page for the judges of one competition (jury.html#key, jury.js) ---------- */
  const JPARTS = [["use", "Website use and attendance", "students signed in, exercises solved, practice by CO, INSTRUMENTA, attendance", true],
    ["marks", "Quiz, test and lab averages", "class averages, last year's, and by practice group", false],
    ["survey", "Survey results", "usability, confidence, how students learn, usefulness of each part", true],
    ["say", "Student comments", "only the ones you tick below; none is ticked for you", false]];
  const JF = { name: "", until: "", parts: Object.fromEntries(JPARTS.map(([k, , , on]) => [k, on])), say: {}, open: false };
  const juryUrl = (id) => `${location.href.replace(/[^/]*([?#].*)?$/, "")}jury.html#${id}`;
  const myDay = (t) => new Date(t + 8 * 36e5).toISOString().slice(0, 10);      // Malaysia date
  const endMs = (j) => (j.expires && j.expires.toMillis ? j.expires.toMillis() : 0);
  const comments = () => svData().quotes.filter((x) => !NONE.test(x.t)).map((x) => Object.assign({ i: `${x.k}|${x.t}` }, x)).filter((x, i, a) => a.findIndex((y) => y.i === x.i) === i);   // the same words twice: listed once
  function newKey() {   // 40 characters from crypto random (about 238 bits), no modulo bias
    const A0 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"; let k = "";
    while (k.length < 40) crypto.getRandomValues(new Uint8Array(64)).forEach((b) => { if (b < 248 && k.length < 40) k += A0[b % 62]; });
    return k;
  }
  // the saved copy: only the parts that were ticked go into the document at all
  function juryCopy(parts, say) {
    const f = figures(!!parts.marks), out = { semester: f.semester, week: f.week };
    if (parts.use) ["students", "accounts", "solved", "checks", "firstTry", "afterHint", "exercises", "co", "attendance", "game"].forEach((k) => { out[k] = f[k]; });
    if (parts.marks) { out.lab = f.lab; out.results = f.results.map((r) => Object.assign({}, r, { groups: r.groups.filter((g) => g.mean != null && g.n >= MIN_GROUP) })); }
    if (parts.survey && f.survey && f.survey.n >= MIN_GROUP) {
      const later = Object.keys(SV.ROUNDS).filter((k) => SV.later(k) && D.survey.some((x) => x.consent && x.round === k)).pop(), a = D.survey.filter((x) => x.consent && x.round === later);
      out.survey = Object.assign({}, f.survey, { eng: SV.ENG.map(([k, t]) => { const v = a.map((x) => x.a[k]).filter((y) => y >= 1); return { t, n: v.length, agree: v.length >= MIN_GROUP ? Math.round(share(v.filter((y) => y >= 4).length, v.length)) : null }; }).filter((x) => x.agree != null) });
    }
    const list = parts.say ? comments().filter((c) => say[c.i]).map((c) => ({ q: SVQ[c.k][0], t: c.t })) : [];
    return { figures: JSON.parse(JSON.stringify(out)), comments: list, parts: Object.assign({}, parts), savedAt: new Date().toISOString() };
  }
  function jury() {
    const now = Date.now(), list = D.jury.slice().sort((x, y) => endMs(y) - endMs(x)), q = JF.parts.say ? comments() : [];
    const part = (j) => JPARTS.filter(([k]) => (j.parts || {})[k]).map(([, t]) => t).join(" · ") || "The innovation only";
    return `<section id="jury" class="ev-sec ev-noprint"><h2 class="h3">Jury Links</h2>
      <p class="small-note">A private page for competition judges, with no sign-in. Anyone who has the link can open it until it expires or you cancel it, so give it to the judges only. Students and visitors never see these results: <a href="showcase.html">About This Innovation</a> shows the method only.</p>
      ${D.juryErr ? `<div class="callout warn"><strong>Jury links are not ready yet</strong>Publish the latest firebase/firestore.rules in the Firebase console, then press Refresh. (${esc(D.juryErr)})</div>` : ""}
      ${list.length ? `<div class="jl-list">${list.map((j) => { const ok = endMs(j) > now; return `<article class="jl${ok ? "" : " off"}"><div class="jl-h"><strong>${esc(j.name)}</strong><span class="jl-s">${ok ? `works until ${esc(myDay(endMs(j)))}` : "expired"}</span></div>
          <p>${esc(part(j))}${(j.comments || []).length ? ` (${j.comments.length} comments)` : ""}<br>Figures saved ${esc(String(j.savedAt || "").slice(0, 10))}</p>
          ${JF.cancel === j.id ? `<p class="jl-ask"><strong>Cancel this link?</strong> Judges can no longer open it. This cannot be undone.</p><div class="ev-actions"><button type="button" class="btn" data-jdel="${esc(j.id)}">Yes, cancel it</button><button type="button" class="btn ghost" data-jkeep>Keep it</button></div>`
            : `<div class="ev-actions">${ok ? `<button type="button" class="btn sm" data-jcopy="${esc(j.id)}">Copy link</button><button type="button" class="btn ghost sm" data-jqr="${esc(j.id)}">${JF.qr === j.id ? "Hide QR" : "QR code"}</button><a class="btn ghost sm" href="${esc(juryUrl(j.id))}" target="_blank" rel="noopener">Open ›</a><button type="button" class="btn ghost sm" data-jsave="${esc(j.id)}">Update figures</button>` : ""}<button type="button" class="btn ghost sm" data-jask="${esc(j.id)}">${ok ? "Cancel link" : "Remove"}</button></div>`}
          ${JF.qr === j.id && ok ? `<div class="jl-qr" data-qrbox="${esc(juryUrl(j.id))}"></div>` : ""}</article>`; }).join("")}</div>` : `<p class="adm-empty">No jury links yet.</p>`}
      <details class="ev-import"${JF.open ? " open" : ""} data-jform><summary>New jury link</summary><form data-jury>
        <div class="ev-irow"><label>Competition <input name="name" maxlength="80" required value="${esc(JF.name)}" placeholder="e.g. AIPDP 2026"></label>
          <label>Works until (end of the day) <input type="date" name="until" required min="${myDay(now)}" value="${esc(JF.until || myDay(now + 30 * 864e5))}"></label></div>
        <fieldset class="jl-parts"><legend>What the judges see (besides the method)</legend>${JPARTS.map(([k, t, d]) => `<label class="ev-chk"><input type="checkbox" data-jpart="${k}"${JF.parts[k] ? " checked" : ""}> <span><b>${t}</b><small>${d}</small></span></label>`).join("")}</fieldset>
        ${JF.parts.say ? `<fieldset class="jl-say"><legend>Tick the comments to show (read each one first: it must not name or point to anyone)</legend>${q.length ? q.map((c, i) => `<label class="ev-chk"><input type="checkbox" data-jsay="${i}"${JF.say[c.i] ? " checked" : ""}> <span>${esc(c.t)}<small>${esc(SVQ[c.k][0])}</small></span></label>`).join("") : "<p>No comments with consent yet.</p>"}</fieldset>` : ""}
        <button type="submit" class="btn">Create the link</button></form></details>
      <p class="ev-msg" aria-live="polite">${esc(msg.jury || "")}</p></section>`;
  }
  const keepForm = () => { const f = document.querySelector("[data-jury]"); if (f) { JF.name = f.elements.name.value; JF.until = f.elements.until.value; } const d = document.querySelector("[data-jform]"); if (d) JF.open = d.open; };
  function juryDraw() {
    const s = document.getElementById("jury"); if (!s) return;
    s.outerHTML = jury(); juryQr();
  }
  function juryQr() {   // the QR library (already used on the Attendance page) loads only when a QR code is asked for
    const box = document.querySelector("[data-qrbox]"); if (!box) return;
    const make = () => { if (!box.isConnected || box.firstChild) return; new QRCode(box, { text: box.dataset.qrbox, width: 220, height: 220, correctLevel: QRCode.CorrectLevel.M }); };
    if (window.QRCode) { make(); return; }
    const sc = document.createElement("script"); sc.src = "https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js"; sc.onload = make; sc.onerror = () => { box.textContent = "The QR code could not load. Copy the link instead."; };
    document.head.appendChild(sc);
  }
  const juryFail = (e) => { msg.jury = e.code === "permission-denied" ? "Not saved: publish the latest firebase/firestore.rules in the Firebase console first." : `Not saved (${e.code || e}).`; juryDraw(); };
  async function juryCreate(form) {
    keepForm();
    const name = JF.name.trim(), until = Date.parse(`${JF.until}T23:59:59+08:00`);
    if (!name || !(until > Date.now())) { msg.jury = "Give the competition's name and a date from today on."; juryDraw(); return; }
    const id = newKey(), rec = Object.assign({ name, semKey: KEY, expires: firebase.firestore.Timestamp.fromDate(new Date(until)) }, juryCopy(JF.parts, JF.say));
    const b = form.querySelector("[type=submit]"); b.disabled = true;
    try { await db.collection("jury").doc(id).set(rec); D.jury.push(Object.assign({ id }, rec)); Object.assign(JF, { name: "", until: "", say: {}, open: false, qr: id }); msg.jury = `Link for ${name} created ✓`; juryDraw(); }
    catch (e) { juryFail(e); }
  }
  async function juryUpdate(id) {   // fresh figures, the same parts; the comments stay the ones ticked before
    const j = D.jury.find((x) => x.id === id); if (!j) return;
    const c = juryCopy(Object.assign({}, j.parts, { say: false }), {}), up = { figures: c.figures, savedAt: c.savedAt };
    try { await db.collection("jury").doc(id).update(up); Object.assign(j, up); msg.jury = `Figures updated for ${j.name} ✓`; juryDraw(); } catch (e) { juryFail(e); }
  }
  async function juryCancel(id) {
    const j = D.jury.find((x) => x.id === id);
    try { await db.collection("jury").doc(id).delete(); D.jury = D.jury.filter((x) => x.id !== id); JF.cancel = JF.qr = null; msg.jury = `The link for ${j ? j.name : "the competition"} no longer works.`; juryDraw(); } catch (e) { juryFail(e); }
  }
  host.addEventListener("click", (e) => {
    const b = e.target.closest("#jury button"); if (!b) return;
    const v = b.dataset; keepForm();
    if (v.jcopy) { const u = juryUrl(v.jcopy), done = (t) => { msg.jury = t; juryDraw(); }; if (navigator.clipboard) navigator.clipboard.writeText(u).then(() => done("Link copied ✓"), () => done(u)); else done(u); }
    else if (v.jqr) { JF.qr = JF.qr === v.jqr ? null : v.jqr; juryDraw(); }
    else if (v.jask) { JF.cancel = v.jask; juryDraw(); }
    else if ("jkeep" in v) { JF.cancel = null; juryDraw(); }
    else if (v.jdel) { b.disabled = true; juryCancel(v.jdel); }
    else if (v.jsave) { b.disabled = true; juryUpdate(v.jsave); }
  });
  host.addEventListener("change", (e) => {
    const t = e.target;
    if (t.dataset.jpart) { keepForm(); JF.open = true; JF.parts[t.dataset.jpart] = t.checked; juryDraw(); const x = host.querySelector(`[data-jpart="${t.dataset.jpart}"]`); if (x) x.focus(); }
    else if (t.dataset.jsay != null) { const c = comments()[+t.dataset.jsay]; if (c) JF.say[c.i] = t.checked; }
  });

  function draw() {
    const NAV = [["summary", "At a Glance"], ["alignment", "Alignment"], ["attainment", "CO Attainment"], ["behaviour", "Try-First"], ["results", "Results"], ["game", "INSTRUMENTA"], ["attendance", "Attendance"], ["survey", "Survey"], ["share", "Export"], ["jury", "Jury Links"]];
    const y = window.scrollY;
    host.innerHTML = `<nav class="ev-nav ev-noprint" aria-label="Sections">${NAV.map(([h, t]) => `<a class="chip-btn" href="#${h}">${t}</a>`).join("")}<button type="button" class="btn ghost sm" data-reload>Refresh</button></nav>
      ${summary()}${alignment()}${attainment()}${behaviour()}${results()}${game()}${attendance()}${survey()}${sharing()}${jury()}`;
    juryQr();
    window.scrollTo(0, y);
  }

  /* ---------- saving: marks and the previous cohort ---------- */
  const ref = () => db.collection("evidence").doc(KEY);
  async function importMarks(f) {
    const name = f.name.value.trim(), max = +f.max.value, co = f.co.value, out = {}, bad = [];
    if (!name || !(max > 0)) { msg.import = "Give the assessment a name and the full mark (out of)."; draw(); return; }
    const byMatric = Object.fromEntries(D.roster.map((r) => [String(r.matric || "").trim(), r.id]));
    f.rows.value.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).forEach((l) => {
      const parts = l.split(/[\t,;]+|\s{2,}/).map((x) => x.trim()).filter(Boolean);
      if (parts.length < 2) return;
      const id = parts[0].toLowerCase(), mark = parseFloat(parts[parts.length - 1]);
      const em = id.includes("@") ? (D.roster.some((r) => r.id === id) ? id : null) : byMatric[parts[0]];
      if (!isFinite(mark)) { if (!/^[a-z]/i.test(parts[parts.length - 1])) bad.push(parts[0]); return; }   // a header line is skipped quietly
      if (!em) { bad.push(parts[0]); return; }
      if (mark < 0 || mark > max) { bad.push(`${parts[0]} (${mark})`); return; }
      out[em] = mark;
    });
    if (!Object.keys(out).length) { msg.import = `No marks matched the class list${bad.length ? ` (not matched: ${bad.slice(0, 5).join(", ")})` : ""}.`; draw(); return; }
    const key = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "set";
    const set = { name, co, max, marks: out, at: new Date().toISOString(), by: A.state.user.email.toLowerCase() };
    try {
      await ref().set({ semester: SEM, sets: { [key]: set }, updatedAt: FV.serverTimestamp() }, { merge: true });
      D.ev.sets[key] = set; build();
      msg.import = `Saved ${Object.keys(out).length} marks for ${name}.${bad.length ? ` Not matched or out of range: ${bad.join(", ")}.` : ""}`;
    } catch (e) { msg.import = `Could not save (${e.code || e}).`; }
    draw();
  }
  async function savePrev(f) {
    const key = f.dataset.prev, val = (x) => (x.value === "" ? null : +x.value);
    const p = { label: f.label.value.trim(), mean: val(f.mean), pass: val(f.pass) };
    try { await ref().set({ semester: SEM, prev: { [key]: p } }, { merge: true }); D.ev.prev = Object.assign({}, D.ev.prev, { [key]: p }); msg[`prev-${key}`] = "Saved ✓"; }
    catch (e) { msg[`prev-${key}`] = `Could not save (${e.code || e}).`; }
    draw();
  }
  async function delSet(key) {
    if (!confirm(`Remove the marks of "${D.ev.sets[key].name}" from this page?`)) return;
    try { await ref().update({ [`sets.${key}`]: FV.delete() }); delete D.ev.sets[key]; build(); } catch (e) { alert(`Could not remove: ${e.code || e}`); }
    draw();
  }
  // class-level figures for the jury links: no names, no matric numbers, no group under MIN_GROUP
  function figures(withResults) {
    const S = D.students, acc = S.filter((s) => s.account), recs = acc.flatMap((s) => Object.values(s.log)), sol = recs.filter((r) => r.solved);
    const ok = (n, v) => (n >= MIN_GROUP ? v : null), r1 = (x) => (x == null || isNaN(x) ? null : Math.round(x * 10) / 10);
    const co = {}; Object.keys(D.coIds).forEach((c) => { const v = acc.map((s) => s.co[c]).filter((x) => x != null); co[c] = { items: D.coIds[c].length, mean: ok(v.length, r1(mean(v))), reach: ok(v.length, r1(share(v.filter((x) => x >= PASS).length, v.length))) }; });
    const lab = S.map((s) => s.lab).filter((x) => x != null), pl = acc.filter((s) => s.stations.length);
    const rate = (k) => { const a = D.att.filter((x) => x.kind === k); return ok(a.length, r1(share(a.filter((x) => x.status === "P" || x.status === "L").length, a.length))); };
    const sv = D.survey.filter((x) => x.consent), later = Object.keys(SV.ROUNDS).filter((k) => SV.later(k) && sv.some((x) => x.round === k)).pop();
    const last = later ? sv.filter((x) => x.round === later) : [], sus = last.map((x) => SV.susScore(x.a)).filter((v) => v != null);
    const conf = {}; if (later) SV.COS.forEach((c) => { const b = last.map((x) => beforeOf(x, c)).filter((v) => v >= 1), n = last.map((x) => x.a[`n_${c}`]).filter((v) => v >= 1); conf[c] = { before: ok(b.length, r1(mean(b))), now: ok(n.length, r1(mean(n))) }; });
    const feat = later ? SV.FEAT.map(([k, t]) => { const u = last.map((x) => x.a[`f_${k}`]).filter((v) => v >= 1); return { t, mean: ok(u.length, r1(mean(u))), n: u.length }; }).filter((f) => f.mean != null).sort((a, b) => b.mean - a.mean) : [];
    const res = !withResults ? [] : Object.entries(D.ev.sets).map(([k, s]) => {
      const v = S.map((x) => x.marks[k]).filter((x) => x != null), g = groups(k), p = (D.ev.prev || {})[k] || {};
      return { name: s.name, co: s.co, n: v.length, mean: ok(v.length, r1(mean(v))), pass: ok(v.length, r1(share(v.filter((x) => x >= PASS).length, v.length))), r: g.r == null ? null : Math.round(g.r * 100) / 100,
        groups: g.rows.map((x) => ({ t: x.t, n: x.n, mean: ok(x.n, r1(x.mean)) })), prev: p.mean != null ? { label: p.label || "", mean: p.mean, pass: p.pass } : null };
    }).filter((x) => x.mean != null);
    return { semester: SEM, week: NOW_WEEK(), students: S.length, accounts: acc.length, solved: sol.length, checks: recs.reduce((a, r) => a + (r.checks || 0), 0),
      firstTry: r1(share(sol.filter((r) => r.wrong === 0).length, sol.length)), afterHint: r1(share(sol.filter((r) => r.wrong > 0).length, sol.length)),
      exercises: Object.keys(G.CATALOG).length, co, lab: { n: lab.length, mean: ok(lab.length, r1(mean(lab))), pass: ok(lab.length, r1(share(lab.filter((x) => x >= PASS).length, lab.length))), prev: (D.ev.prev || {}).lab || null },
      attendance: { lecture: rate("lecture"), lab: rate("lab") }, game: { players: pl.length, clears: pl.reduce((a, s) => a + s.stations.length, 0), bosses: pl.reduce((a, s) => a + s.stations.filter((id) => s.mis[id].boss).length, 0) },
      survey: later ? { round: SV.ROUNDS[later], n: last.length, sus: ok(sus.length, r1(mean(sus))), conf, feat } : null, results: res };
  }
  /* ---------- anonymised CSV ---------- */
  function csv(kind) {
    let head, lines;
    const code = {}; D.students.slice().sort((a, b) => String(a.r.matric).localeCompare(String(b.r.matric))).forEach((s, i) => { code[s.r.id] = `S${String(i + 1).padStart(3, "0")}`; });
    if (kind === "survey") {
      const byUid = Object.fromEntries(D.users.map((u) => [u.uid, String(u.email || "").toLowerCase()]));
      const keys = [...new Set(D.survey.flatMap((x) => Object.keys(x.a || {})))].filter((k) => k !== "v").sort();   // v: the form version, not an answer
      head = ["Student", "Round", "Consent"].concat(keys, ["SUS score"]);
      lines = D.survey.map((x) => [code[byUid[x.uid]] || "–", SV.ROUNDS[x.round] || x.round, x.consent ? "yes" : "no"].concat(keys.map((k) => (x.a || {})[k] == null ? "" : x.a[k]), [SV.susScore(x.a) == null ? "" : SV.susScore(x.a)]));
    } else {
      const sets = Object.entries(D.ev.sets), cos = Object.keys(D.coIds).sort();
      head = ["Student", "Section", "Signed in", "Exercises solved", "Solved on first try", "XP", "Active weeks", ...cos.map((c) => `${c} practice %`), "CO3 lab marks %", ...sets.map(([, s]) => `${s.name} %`), "Lecture attendance %", "Lab attendance %", "INSTRUMENTA stations"];
      lines = D.students.map((s) => [code[s.r.id], s.r.section || "", s.account ? "yes" : "no", s.solved.size, Object.values(s.log).filter((r) => r.solved && r.wrong === 0).length, s.g.xp, s.g.weeks.length,
        ...cos.map((c) => (s.co[c] == null ? "" : s.co[c].toFixed(1))), s.lab == null ? "" : s.lab.toFixed(1), ...sets.map(([k]) => (s.marks[k] == null ? "" : s.marks[k].toFixed(1))),
        s.lec == null ? "" : s.lec.toFixed(1), s.labAtt == null ? "" : s.labAtt.toFixed(1), s.stations.length]).sort((a, b) => (a[0] < b[0] ? -1 : 1));
    }
    const text = [head, ...lines].map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿" + text], { type: "text/csv" }));
    a.download = `nmk42003-evidence-${kind}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  }

  host.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.hasAttribute("data-reload")) load();
    else if (b.hasAttribute("data-print")) window.print();
    else if (b.dataset.csv) csv(b.dataset.csv);
    else if (b.dataset.delset) delSet(b.dataset.delset);
  });
  host.addEventListener("submit", (e) => {
    e.preventDefault();
    if (e.target.matches("[data-import]")) importMarks(e.target);
    else if (e.target.matches("[data-prev]")) savePrev(e.target);
    else if (e.target.matches("[data-jury]")) juryCreate(e.target);
  });

  A.on((st) => {
    if (!st.user) { host.innerHTML = `<div class="adm-gate"><p>This page is for the course lecturers. Sign in with your UniMAP lecturer account.</p><button type="button" class="btn" data-signin>Sign in with Google</button></div>`; host.querySelector("[data-signin]").onclick = () => A.signIn(); return; }
    if (!A.isAdmin(st.user.email)) { host.innerHTML = `<div class="callout warn"><strong>Lecturers only</strong>You are signed in as ${esc(st.user.email)}, which is not a lecturer account.</div>`; return; }
    if (!D) load();
  });
})();
