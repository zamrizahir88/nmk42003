/* NMK42003 lecturer dashboard (admin.html): approvals, and a bird's-eye view of the class.
   Reads Firestore through account.js (the security rules let only the lecturers read other students' records),
   and works out each student's XP, level, badges and journey with game.js from their saved progress. */
(function () {
  "use strict";
  const host = document.getElementById("admin");
  if (!host) return;
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  if (!window.NMKAccount || !window.NMKGame) { host.innerHTML = `<div class="callout warn"><strong>Lecturer Tools could not load</strong>Check your internet connection and reload the page.</div>`; return; }
  const A = window.NMKAccount, G = window.NMKGame, db = A.db;
  const parse = (s, d) => { try { return s == null ? d : JSON.parse(s); } catch (e) { return d; } };
  const toDate = (v) => (v && v.toDate ? v.toDate() : v ? new Date(v) : null);
  const fmt = (v) => { const d = toDate(v); return d && !isNaN(d) ? d.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "–"; };
  const days = (v) => { const d = toDate(v); return d && !isNaN(d) ? Math.floor((G.today() - d.getTime()) / 86400000) : null; };
  const BADGE = Object.fromEntries(G.BADGES.map((b) => [b.id, b]));
  const STOPS = G.STOPS.filter((s) => s.kind === "ch" || s.built);
  const stopOf = (id) => STOPS.find((s) => s.ids.includes(id));

  let users = [], progress = {}, game = {}, tab = "overview", filter = "", sem = G.SEM, sortBy = "name", stopFilter = "";

  async function load() {
    host.innerHTML = `<p class="adm-empty">Loading the class…</p>`;
    try {
      const [u, p] = await Promise.all([db.collection("users").get(), db.collection("progress").get()]);
      users = u.docs.map((d) => Object.assign({ uid: d.id }, d.data()));
      progress = {}; game = {};
      p.docs.forEach((d) => { progress[d.id] = d.data(); });
      users.forEach((x) => { game[x.uid] = G.compute((progress[x.uid] && progress[x.uid].keys) || {}); });
      draw();
    } catch (e) {
      host.innerHTML = `<div class="callout warn"><strong>Could not load the records</strong>${esc(e.code || e)}. If this says "permission-denied", the latest Firestore rules have not been published yet.</div>`;
    }
  }
  async function setStatus(uid, status) {
    try {
      await db.collection("users").doc(uid).update({ status, reviewedAt: firebase.firestore.FieldValue.serverTimestamp() });
      const u = users.find((x) => x.uid === uid); if (u) u.status = status;
      draw();
    } catch (e) { alert(`Could not change the status: ${e.code || e}`); }
  }

  const inSem = (u) => (u.semester || G.SEM) === sem;
  const students = () => users.filter((u) => u.role !== "lecturer" && inSem(u));
  const approved = () => students().filter((u) => u.status === "approved");
  const matches = (u) => !filter || [u.nickname, u.name, u.email].join(" ").toLowerCase().includes(filter.toLowerCase());
  const lastOf = (u) => { const g = game[u.uid], a = toDate(u.lastActive), b = g && g.lastActive ? new Date(g.lastActive) : null; return a && b ? (a > b ? a : b) : a || b; };
  const who = (u) => `<button type="button" class="bd-name" data-detail="${u.uid}">${esc(u.nickname || "–")}</button><small>${esc(u.name)}</small>`;
  const table = (head, rows, cls = "") => `<table class="adm ${cls}"><thead><tr>${head.map((h) => `<th scope="col">${h}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  const sorted = (list) => list.slice().sort((a, b) => sortBy === "xp" ? game[b.uid].xp - game[a.uid].xp
    : sortBy === "last" ? (lastOf(a) || 0) - (lastOf(b) || 0) : String(a.nickname || a.name).localeCompare(b.nickname || b.name));

  /* ---------- the views ---------- */
  function overview() {
    const ap = approved(), now = G.weekOf(G.today());
    const active = ap.filter((u) => { const d = days(lastOf(u)); return d !== null && d < 7; });
    const stalled = ap.filter((u) => { const d = days(lastOf(u)); return d === null || d >= 14; });
    const avg = ap.length ? Math.round(ap.reduce((s, u) => s + game[u.uid].xp, 0) / ap.length) : 0;
    const perWeek = []; for (let w = 1; w <= Math.max(1, Math.min(now, 20)); w++) perWeek.push(ap.filter((u) => game[u.uid].weeks.includes(w)).length);
    const max = Math.max(1, ap.length), W = 640, H = 170, bw = Math.min(40, (W - 40) / perWeek.length - 6);
    const bars = perWeek.map((n, i) => { const x = 34 + i * ((W - 40) / perWeek.length), h = (n / max) * (H - 40); return `<rect class="adm-bar" x="${x.toFixed(1)}" y="${(H - 22 - h).toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="3"><title>Week ${i + 1}: ${n} active</title></rect><text x="${(x + bw / 2).toFixed(1)}" y="${H - 6}" text-anchor="middle" class="adm-ax">${i + 1}</text>${n ? `<text x="${(x + bw / 2).toFixed(1)}" y="${(H - 26 - h).toFixed(1)}" text-anchor="middle" class="adm-ax n">${n}</text>` : ""}`; }).join("");
    const nextStop = (u) => { const s = game[u.uid].stops.find((x) => (x.kind === "ch" || x.built) && x.done < x.total); return s ? s.label : "all done"; };
    const todo = (A.hub ? A.hub().bell : []).filter((x) => x.todo);
    const need = `<div class="adm-need"><h3>Needs Your Attention</h3>${todo.length ? `<ul>${todo.slice(0, 12).map((x) => `<li><span>${x.text}</span><a class="btn small" href="${esc(x.href || "#")}">Open</a></li>`).join("")}</ul>${todo.length > 12 ? `<p class="small-note">and ${todo.length - 12} more in <a href="notifications.html">Notifications</a>.</p>` : ""}` : `<p class="small-note">Nothing waiting. 🎉</p>`}</div>`;
    const tday = todaySes === null ? (loadToday(), `<p class="small-note">Loading today's sessions…</p>`) : todaySes.length
      ? `<ul class="adm-today">${todaySes.map((x) => `<li><strong>${esc(x.title)}</strong><small>${x.start ? `${hm(x.start)} to ${hm(x.end)} · ` : ""}${x.venue ? `${esc(x.venue)} · ` : ""}${{ planned: "not opened yet", open: "open now", closed: "closed" }[x.state] || esc(x.state)}</small></li>`).join("")}</ul>`
      : `<p class="small-note">No lecture or lab today.</p>`;
    return `${need}<div class="adm-two"><div class="adm-card"><h3>Today</h3>${tday}<p><a class="btn small" href="attendance.html?tab=today">Go to Today's Sessions</a></p></div>
      <div class="adm-card"><h3>This Week</h3><p class="small-note">Week ${now} of the semester.</p><p><a class="btn ghost small" href="attendance.html?tab=sessions">All sessions</a> <a class="btn ghost small" href="attendance.html?tab=analysis">Mark Analysis</a></p></div></div>
      <div class="adm-sum"><div><strong>${ap.length}</strong><span>approved students</span></div><div><strong>${students().filter((u) => u.status === "pending").length}</strong><span>waiting for approval</span></div>
        <div><strong>${active.length}</strong><span>active in the last 7 days</span></div><div class="${stalled.length ? "warn" : ""}"><strong>${stalled.length}</strong><span>no progress for 2+ weeks</span></div><div><strong>${avg}</strong><span>average XP</span></div><div><strong>Week ${now}</strong><span>of the semester</span></div></div>
      <h3 class="bd-h">Students Active Each Week</h3>
      <div class="adm-chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Number of students active in each week of the semester: ${perWeek.join(", ")}"><line x1="30" x2="${W - 4}" y1="${H - 22}" y2="${H - 22}" class="adm-axl"/>${bars}<text x="4" y="14" class="adm-ax">students</text></svg></div>
      <h3 class="bd-h">No Progress for 2 Weeks or More (${stalled.length})</h3>
      ${stalled.length ? `<div class="adm-scroll">${table(["Student", "Last active", "XP", "Next stop", "Email"], stalled.map((u) => [who(u), fmt(lastOf(u)), game[u.uid].xp, nextStop(u), `<small>${esc(u.email)}</small>`]))}</div>` : `<p class="adm-empty">Everyone has made progress in the last two weeks.</p>`}`;
  }
  function heatmap() {
    const list = sorted(approved().filter(matches));
    const cell = (s) => { const p = s.pct, cls = !s.total ? "na" : p >= 100 ? "c4" : p >= 60 ? "c3" : p >= 30 ? "c2" : p > 0 ? "c1" : "c0"; return `<td class="hm ${cls}" title="${esc(s.label)}: ${s.done} of ${s.total}">${s.total ? `${s.done}/${s.total}` : ""}</td>`; };
    const key = `<span class="hm-key"><i class="hm c0"></i>none <i class="hm c1"></i>started <i class="hm c2"></i>30% <i class="hm c3"></i>60% <i class="hm c4"></i>all done</span>`;
    return `<div class="adm-what"><strong>What it shows:</strong> one row per student and one column per chapter (C1…) and virtual lab (L1…). Each cell is how much of that chapter's exercises (or the lab's Pre-Lab Check and review exercises) the student has done on the site, as done / total. Use it to spot who hasn't started a chapter yet. It counts practice on the website only, not lab marks or attendance.</div>
      ${tools(true)}<div class="hm-print"><p class="hm-ph">NMK42003 Instrumentation · Class Heatmap · ${esc(sem)} · ${esc(klNow().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kuala_Lumpur" }))} · ${list.length} students</p>${key}
      <div class="adm-scroll"><table class="adm hmap"><thead><tr><th scope="col">Student</th><th scope="col">Level</th><th scope="col">XP</th>${STOPS.map((s) => `<th scope="col" title="${esc(s.title)}">${s.kind === "lab" ? `L${s.no}` : `C${s.no}`}</th>`).join("")}<th scope="col">Last active</th></tr></thead>
      <tbody>${list.map((u) => { const g = game[u.uid]; return `<tr><td>${who(u)}</td><td>L${g.levelNo}</td><td>${g.xp}</td>${STOPS.map((s) => cell(g.stops.find((x) => x.key === s.key))).join("")}<td>${fmt(lastOf(u))}</td></tr>`; }).join("")}</tbody></table></div>
      </div>${list.length ? "" : `<p class="adm-empty">No approved students yet.</p>`}`;
  }
  // the heatmap on A4 landscape with the colour key and the date (the browser's Save as PDF)
  function heatPdf() {
    const st = document.createElement("style");
    st.textContent = "@page { size: A4 landscape; margin: 10mm; }";
    document.head.appendChild(st); document.body.classList.add("hm-printing");
    const done = () => { st.remove(); document.body.classList.remove("hm-printing"); };
    addEventListener("afterprint", done, { once: true });
    window.print();
  }
  function difficulty() {
    const ap = approved(), logs = ap.map((u) => parse(((progress[u.uid] || {}).keys || {})["nmk-ex-log"], {}));
    const solvedSets = ap.map((u) => new Set(parse(((progress[u.uid] || {}).keys || {})["nmk-solved"], [])));
    let rows = Object.keys(G.CATALOG).map((id) => {
      const tried = logs.filter((l) => l[id]).length, solved = solvedSets.filter((s) => s.has(id)).length;
      const sl = logs.map((l) => l[id]).filter((r) => r && r.solved);
      const avgWrong = sl.length ? sl.reduce((s, r) => s + (r.wrong || 0), 0) / sl.length : null;
      const first = sl.length ? Math.round((sl.filter((r) => r.wrong === 0).length / sl.length) * 100) : null;
      return { id, stop: (stopOf(id) || {}).label || "", title: G.CATALOG[id], tried, solved, rate: ap.length ? Math.round((solved / ap.length) * 100) : 0, avgWrong, first };
    });
    if (stopFilter) rows = rows.filter((r) => r.stop === stopFilter);
    rows.sort((a, b) => (b.avgWrong || 0) - (a.avgWrong || 0) || a.rate - b.rate);
    return `<div class="adm-tools"><label>Show <select data-stop><option value="">all chapters and labs</option>${STOPS.map((s) => `<option${s.label === stopFilter ? " selected" : ""}>${esc(s.label)}</option>`).join("")}</select></label><button type="button" class="btn ghost sm" data-csv="exercises">Download CSV</button><button type="button" class="btn ghost sm" data-reload>Refresh</button></div>
      <p class="small-note">Hardest first: the most wrong tries before solving, then the fewest solved. Go over the top few in class.</p>
      <div class="adm-scroll">${table(["Where", "Exercise", "Tried", "Solved", "% of class solved", "Average wrong tries", "Solved on first try"], rows.map((r) => [esc(r.stop), esc(r.title), r.tried, r.solved, `<span class="adm-pct"><i style="width:${r.rate}%"></i></span>${r.rate}%`, r.avgWrong === null ? "–" : r.avgWrong.toFixed(1), r.first === null ? "–" : `${r.first}%`]))}</div>`;
  }
  function board() {
    const list = approved().filter(matches).sort((a, b) => game[b.uid].xp - game[a.uid].xp);
    return `${tools(false, "board")}<div class="adm-scroll">${table(["#", "Student", "Level", "XP", "Badges", "Streak", "Solved", "Last active"], list.map((u, i) => { const g = game[u.uid]; return [i + 1, who(u), `L${g.levelNo} ${g.level}`, g.xp, `<span class="bd-bs">${g.badges.map((b) => `<span title="${esc(b.name)}">${b.icon}</span>`).join("")}</span>`, g.streak ? `${g.streak} wk` : "–", `${g.solved}/${g.total}`, fmt(lastOf(u))]; }))}</div>
      ${list.length ? "" : `<p class="adm-empty">No approved students yet.</p>`}`;
  }
  function people(pendingOnly) {
    const list = students().filter((u) => (pendingOnly ? u.status === "pending" : true)).filter(matches);
    if (!list.length) return `${pendingOnly ? "" : tools(false)}<p class="adm-empty">${pendingOnly ? "No one is waiting for approval." : "No students found."}</p>`;
    return `${pendingOnly ? "" : tools(false)}<div class="adm-scroll">${table(["Student", "Email", "Status", "Signed up", "Last active", ""], list.map((u) => [who(u), `<small>${esc(u.email)}</small>`, `<span class="adm-st ${u.status}">${esc(u.status)}</span>`, fmt(u.createdAt), fmt(lastOf(u)),
      `<div class="adm-acts">${u.status !== "approved" ? `<button class="btn sm" data-ok="${u.uid}">Approve</button>` : ""}${u.status !== "rejected" ? `<button class="btn ghost sm" data-no="${u.uid}">${u.status === "approved" ? "Remove access" : "Reject"}</button>` : ""}</div>`]))}</div>`;
  }
  const tools = (sortable, csv) => `<div class="adm-tools"><input type="search" placeholder="Search name, nickname or email" value="${esc(filter)}" aria-label="Search students" data-q>
      ${sortable ? `<label>Sort by <select data-sort><option value="name"${sortBy === "name" ? " selected" : ""}>nickname</option><option value="xp"${sortBy === "xp" ? " selected" : ""}>XP</option><option value="last"${sortBy === "last" ? " selected" : ""}>last active (oldest first)</option></select></label>` : ""}
      ${csv ? `<button type="button" class="btn ghost sm" data-csv="${csv}">Download CSV</button>` : ""}<button type="button" class="btn ghost sm" data-reload>Refresh</button></div>`;

  /* ---------- one student in detail ---------- */
  function detail(uid) {
    const u = users.find((x) => x.uid === uid), g = game[uid], k = (progress[uid] && progress[uid].keys) || {};
    if (!u) return;
    const log = parse(k["nmk-ex-log"], {}), solved = new Set(parse(k["nmk-solved"], [])), mc = parse(k["nmk-lab2-mc"], null), cal = parse(k["nmk-lab2-cal"], {}), seen3 = parse(k["nmk-lab3-seen"], {});
    const exRows = STOPS.map((s) => {
      if (!s.ids.length) return "";
      return `<tr class="dt-stop"><th colspan="7">${esc(s.label)}: ${esc(s.title)} <span>${(() => { const st = g.stops.find((x) => x.key === s.key) || {}; return `${st.done || 0} of ${st.total || s.ids.length}`; })()}</span></th></tr>` + s.ids.map((id) => {
        const r = log[id], ok = solved.has(id);
        return `<tr><td>${esc(G.CATALOG[id])}</td><td>${ok ? "✓ solved" : r ? "tried" : "–"}</td><td>${r ? r.checks : ""}</td><td>${r ? r.wrong : ""}</td><td>${r && r.solved ? (r.wrong === 0 ? "yes" : "no") : ""}</td><td><small>${r && r.last ? esc(r.last.join(" | ")) : ""}</small></td><td>${r ? fmt(r.solvedAt || r.at) : ""}</td></tr>`;
      }).join("");
    }).join("");
    const pre = G.STOPS.filter((s) => s.kind === "lab" && s.built).map((s) => { const p = parse(k[`nmk-lab${s.no}-prelab`], null); return `<li>Lab ${s.no} Pre-Lab Check: ${p ? `${p.score}/10 on ${esc(p.date)}${p.first ? " (first attempt)" : ""}` : "not passed yet"}</li>`; }).join("");
    const back = document.createElement("div");
    back.className = "acc-back";
    back.innerHTML = `<div class="acc-modal wide" role="dialog" aria-modal="true" aria-label="${esc(u.name)}">
        <h2>${esc(u.nickname)} <small>${esc(u.name)} · ${esc(u.email)}</small></h2>
        <p><span class="adm-st ${u.status}">${esc(u.status)}</span> · signed up ${fmt(u.createdAt)} · last active ${fmt(lastOf(u))}</p>
        ${G.xpBar(g)}
        <div class="gm-badges">${g.badges.length ? g.badges.map((b) => `<span class="gm-b" title="${esc(b.desc)}"><span aria-hidden="true">${b.icon}</span>${esc(b.name)}</span>`).join("") : `<span class="gm-none">No badges yet.</span>`}</div>
        <p class="gm-meta">${g.solved} of ${g.total} exercises solved · streak ${g.streak} week${g.streak === 1 ? "" : "s"} · active in weeks ${g.weeks.join(", ") || "none"}</p>
        <h3 class="bd-h">Labs</h3><ul class="dt-list">${pre}
          <li>Lab 2 Table 1: ${Object.keys(cal).length} of 19 rows${mc ? ` · equation Angle = ${(+mc.m).toPrecision(5)} × ADC ${mc.c < 0 ? "−" : "+"} ${Math.abs(mc.c).toPrecision(4)}` : " · no equation yet"}</li>
          <li>Lab 3 cards read with the RC522: ${["cardr", "fobr", "tagr"].filter((x) => seen3[x]).length} of 3 · programs merged: ${parse(k["nmk-lab3-merge"], false) ? "yes" : "no"}</li></ul>
        <h3 class="bd-h">Exercises</h3>
        <div class="adm-scroll"><table class="adm dt">${`<thead><tr><th>Exercise</th><th>Status</th><th>Checks</th><th>Wrong</th><th>First try</th><th>Last answers</th><th>When</th></tr></thead>`}<tbody>${exRows}</tbody></table></div>
        <h3 class="bd-h">Where the XP Came From</h3><ul class="dt-list">${g.items.map((i) => `<li>+${i.xp} ${esc(i.what)}</li>`).join("") || "<li>Nothing yet.</li>"}</ul>
        <div class="acc-row"><button type="button" class="btn" data-close>Close</button></div></div>`;
    document.body.appendChild(back);
    const close = () => back.remove();
    back.querySelector("[data-close]").onclick = close; back.querySelector("[data-close]").focus();
    back.addEventListener("click", (e) => { if (e.target === back) close(); });
    document.addEventListener("keydown", function esc_(e) { if (e.key === "Escape") { close(); document.removeEventListener("keydown", esc_); } });
  }

  /* ---------- Missions: release the game to students, and upload each chapter's mission file ----------
     The file (kept in _source/Missions/, never published) returns { world, chapter, title, missions }. It is stored in
     Firestore missions/world{N}; the rules let only lecturers, or students after release, read it.
     Locks: meta/missions.locks { "world1": true (the whole chapter), "w1-s3": true (one station) }. The game already
     reads meta/missions when it opens, so a lock costs students no extra reads; it shows at their next opening.
     Which game opens: meta/missions.game "old" (or empty) = the old game (missions.html), "lec" = the new game (journey.html)
     for lecturers, "all" = for everyone. missions.html sends people to the right one, so every link stays the same; both games
     use the same records, so going back is one tap.
     A lock only hides a station in the game: the chapter file can still be read by approved students, so a chapter
     that must stay secret is deleted (or not uploaded) instead. */
  let ms = null, msMsg = "", msDel = null, todaySes = null;
  const hm = (t) => { if (!t) return ""; const [h, m] = String(t).split(":").map(Number); return `${h % 12 || 12}${m ? ":" + String(m).padStart(2, "0") : ""} ${h < 12 ? "AM" : "PM"}`; };
  // the bell's to-do items arrive after the page is drawn: draw the Overview again when they do (no extra reads)
  document.addEventListener("nmk:hub", () => { if (tab === "overview" && users.length) draw(); });
  async function loadToday() {
    const d = new Date(G.today() + 8 * 3600000).toISOString().slice(0, 10);
    try { const q = await db.collection("sessions").where("date", "==", d).get(); todaySes = q.docs.map((x) => x.data()).filter((x) => !x.semester || x.semester === A.SEM).sort((x, y) => (x.start < y.start ? -1 : 1)); }
    catch (e) { todaySes = []; }
    if (tab === "overview") draw();
  }
  async function loadMissions() {
    try {
      const [m, q] = await Promise.all([db.collection("meta").doc("missions").get(), db.collection("missions").get()]);
      ms = { released: !!(m.exists && m.data().released), at: m.exists ? m.data().updatedAt : null, game: (m.exists && m.data().game) || "old", locks: (m.exists && m.data().locks) || {}, bat: (m.exists && m.data().bat) || { p: [] },
        worlds: q.docs.map((d) => Object.assign({ id: d.id }, d.data())).sort((a, b) => a.world - b.world) };
    } catch (e) { ms = { err: e.code || String(e) }; }
    if (tab === "missions") draw();
  }
  function missionsTab() {
    if (!ms) { loadMissions(); return `<p class="small-note">Loading…</p>`; }
    if (ms.err) return `<div class="callout warn"><strong>Could not load the missions</strong>${esc(ms.err)}. If this says permission-denied, publish the latest firebase/firestore.rules in the Firebase console.</div>`;
    const played = approved().filter((u) => Object.keys(parse(((progress[u.uid] || {}).keys || {})["nmk-missions"], {})).length).length;
    const L = ms.locks || {}, nLocked = Object.keys(L).filter((k) => L[k]).length;
    const lockSw = (k, label) => `<label class="ms-lock${L[k] ? " on" : ""}"><input type="checkbox" data-mlock="${esc(k)}" aria-label="Lock ${esc(label)} for students"${L[k] ? " checked" : ""}> <span>${L[k] ? "🔒 Locked" : "Open"}</span></label>`;
    const stationsOf = (w) => { try { const x = new Function(w.code)(); return ((x && x.missions) || []).map((m) => ({ id: m.id, title: m.title, boss: !!m.boss })); } catch (e) { return []; } };
    const rows = ms.worlds.map((w) => {
      const st = stationsOf(w), name = esc(w.title || w.id);
      return `<tr class="ms-chrow"><td><strong>${name}</strong><br><small>${st.length || w.count || 0} stations · uploaded ${fmt(w.updatedAt && w.updatedAt.toDate ? w.updatedAt.toDate().toISOString() : null)}</small>
          <br><button type="button" class="btn ghost small ms-delbtn" data-mdel="${esc(w.id)}">🗑 Delete this chapter</button></td>
          <td>${lockSw(w.id, `the whole of ${w.title || w.id}`)}</td></tr>
        ${st.map((s, i) => `<tr class="ms-strow${L[w.id] ? " dim" : ""}"><td>Station ${i + 1}${s.boss ? " (boss)" : ""}: ${esc(s.title || s.id)}</td><td>${lockSw(s.id, `Station ${i + 1}, ${s.title || s.id}`)}</td></tr>`).join("")}
        ${msDel === w.id ? `<tr><td colspan="2"><div class="callout warn ms-delask" role="alertdialog" aria-label="Delete ${name}"><strong>Delete ${name} for everyone?</strong>It disappears from the game at each student's next opening. Students keep their coins, stars and boss marks, and you can upload the file again later (from _source/Missions/).
          <p class="ms-row2"><button type="button" class="btn" data-mdelyes="${esc(w.id)}">Delete</button> <button type="button" class="btn ghost" data-mdelno>Cancel</button></p></div></td></tr>` : ""}`;
    }).join("");
    return `<div class="adm-sum"><div><strong>${ms.released ? "On" : "Off"}</strong><span>released to students</span></div><div><strong>${ms.worlds.length}</strong><span>chapters uploaded</span></div><div><strong>${nLocked}</strong><span>locked</span></div><div><strong>${played}</strong><span>students have played</span></div></div>
      <div class="ms-adm">${gameBox()}<label class="ms-rel"><input type="checkbox" data-mrel${ms.released ? " checked" : ""}> <span><strong>Release INSTRUMENTA: Legends (Missions) to students</strong><br><small>Off: only lecturers can open the Missions page (to test). On: signed-in, approved students can play, and Missions appears in their account menu. Each chapter still opens in the week it is lectured. Upload one file per chapter (three stations each; the third is the boss).</small></span></label>
        ${(() => { const p = (ms.bat && ms.bat.p) || [], cur = p.length && !p[p.length - 1].b ? p[p.length - 1] : null;
          return `<label class="ms-rel"><input type="checkbox" data-mbat${cur ? " checked" : ""}> <span><strong>⏸ Pause batteries</strong><br><small>For exam weeks and the semester break: while this is on, nobody's battery runs down, and students see “⏸ Paused”. Turn it off when the game should count again.${cur ? ` Paused since ${esc(fmt(cur.a))}.` : ""}</small></span></label>`; })()}
        <p class="ms-amsg small-note" aria-live="polite">${esc(msMsg)}</p>
        <h3 class="h3">Chapters and Stations</h3>
        <p class="small-note">Lock a whole chapter, or one station. Students see “Locked by your lecturer” the next time they open the game; you can still play everything (tick “Preview as a student” in the game to see their view). A station already defeated keeps its coins and stars while locked, and a fight in progress can be continued once it is open again.</p>
        ${ms.worlds.length ? `<div class="adm-scroll"><table class="adm ms-ltab"><thead><tr><th>Chapter / station</th><th>For students</th></tr></thead><tbody>${rows}</tbody></table></div>` : `<p class="adm-empty">No stations uploaded yet.</p>`}
        <p><label class="btn ghost">Upload a mission file (.js)<input type="file" accept=".js,text/javascript" data-mup hidden></label> <a class="btn ghost" href="missions.html">Open INSTRUMENTA ›</a></p>
        <p class="small-note">Uploading a chapter again replaces it (its locks stay). Students keep their coins and stars.</p></div>`;
  }
  // which game opens (one write per change); "everyone", and going back from it, ask first
  const GAMES = [["old", "Old game", "Everyone plays the old INSTRUMENTA."], ["lec", "New game for lecturers", "Lecturers get the new game from every INSTRUMENTA link. Students keep the old one."], ["all", "New game for everyone", "Students and lecturers get the new game from every INSTRUMENTA link."]];
  let msAsk = "";
  function gameBox() {
    const ask = msAsk === "all" ? ["Open the new game for all students?", "Students see it the next time they open INSTRUMENTA. Their coins, stars, bosses and battles in progress carry over, and you can go back at any time.", "Open the new game"]
      : ["Take students back to the old game?", "Students get the old game the next time they open INSTRUMENTA. They keep their coins (with their path coins), stars and bosses, and a battle in progress can be continued.", "Yes, go back"];
    return `<fieldset class="ms-game"><legend>Which Game Opens</legend>${GAMES.map(([k, t, d]) => `<label class="ms-rel${ms.game === k ? " on" : ""}"><input type="radio" name="msGame" data-mgame="${k}"${(msAsk || ms.game) === k ? " checked" : ""}> <span><strong>${t}</strong>${ms.game === k ? ` <em class="ms-now">Now</em>` : ""}<br><small>${d}</small></span></label>`).join("")}
      ${msAsk ? `<div class="callout warn" role="alertdialog" aria-label="${ask[0]}"><strong>${ask[0]}</strong>${ask[1]}${msAsk === "all" && !ms.released ? " The release below is off, so students still can't play until you turn it on." : ""}
        <p class="ms-row2"><button type="button" class="btn" data-mgyes="${msAsk}">${ask[2]}</button> <button type="button" class="btn ghost" data-mgno>Cancel</button></p></div>` : ""}
      <p class="small-note">Students keep their results whichever game is open. Open one yourself: <a href="journey.html">new game ›</a> · <a href="missions.html?old=1">old game ›</a></p></fieldset>`;
  }
  function setGame(k) {
    host.querySelectorAll("[data-mgame], [data-mgyes], [data-mgno]").forEach((x) => { x.disabled = true; });
    db.collection("meta").doc("missions").set({ game: k, updatedAt: firebase.firestore.FieldValue.serverTimestamp(), by: A.state.user.email.toLowerCase() }, { merge: true })
      .then(() => { ms.game = k; msAsk = ""; msMsg = k === "all" ? "The new game is open for everyone." : k === "lec" ? "The new game is open for lecturers. Students have the old game." : "The old game is open for everyone."; draw(); })
      .catch((ex) => { msAsk = ""; msMsg = `Could not save (${ex.code || ex}).`; draw(); });
  }
  // one write per tap: meta/missions.locks.{key}
  function setLock(key, on, box) {
    const say = (t) => { msMsg = t; const m = host.querySelector(".ms-amsg"); if (m) m.textContent = t; };
    box.disabled = true;
    db.collection("meta").doc("missions").set({ locks: { [key]: on }, updatedAt: firebase.firestore.FieldValue.serverTimestamp(), by: A.state.user.email.toLowerCase() }, { merge: true })
      .then(() => { ms.locks = Object.assign({}, ms.locks, { [key]: on }); msMsg = on ? "Locked. Students see it at their next opening of the game." : "Open again for students."; draw(); })
      .catch((ex) => { box.checked = !on; box.disabled = false; say(`Could not save (${ex.code || ex}).`); });
  }
  // one delete; the list is updated here without reading it again
  async function deleteChapter(id, btn) {
    btn.disabled = true;
    try {
      await db.collection("missions").doc(id).delete();
      const w = ms.worlds.find((x) => x.id === id);
      ms.worlds = ms.worlds.filter((x) => x.id !== id); msDel = null;
      msMsg = `Deleted ${(w && w.title) || id}. Upload its file again to bring it back.`; draw();
    } catch (ex) { btn.disabled = false; msMsg = `Could not delete (${ex.code || ex}).`; draw(); }
  }
  async function uploadMissions(file) {
    const say = (t) => { msMsg = t; const m = host.querySelector(".ms-amsg"); if (m) m.textContent = t; };
    try {
      const code = await file.text();
      const w = new Function(code)();   // check the file before saving it: it must give a world with missions
      if (!w || !Number.isInteger(w.world) || !Array.isArray(w.missions) || !w.missions.length) throw new Error("This file doesn't describe a chapter (world, missions).");
      w.missions.forEach((m) => { const v = m.make(Math.random); m.steps.forEach((s) => { if (!s.choice && !isFinite(s.ans(v))) throw new Error(`${m.title}: "${typeof s.q === "function" ? s.q(v) : s.q}" gives no number.`); }); });
      await db.collection("missions").doc(`world${w.world}`).set({ world: w.world, chapter: w.chapter || w.world, title: w.title || `Station ${w.world}`, count: w.missions.length, code,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp(), by: A.state.user.email.toLowerCase() });
      ms = null; loadMissions();
      say(`Uploaded ${w.title || `Chapter ${w.world}`}: ${w.missions.length} stations.`);
    } catch (e) { say(`Could not upload: ${e.code || e.message || e}`); }
  }

  /* ---------- page frame ---------- */
  const klNow = () => new Date(G.today());
  const HEAD = {
    overview: () => ["Overview", `${klNow().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kuala_Lumpur" })} · Week ${G.weekOf(G.today())}`],
    pending: () => ["Account Approvals", "Students who signed in but aren't on the class list wait here. Students on the class list are approved automatically."],
    students: () => ["All Students", "Every account that has signed in this semester."],
    missions: () => ["INSTRUMENTA Chapters", "Release the game, upload each chapter's file, and lock chapters or stations."],
    board: () => ["Class Board", "The class ranked by XP, with levels, badges and streaks."],
    heatmap: () => ["Class Heatmap", "", `<button type="button" class="btn ghost small" data-hmpdf>⬇ Download PDF</button><button type="button" class="btn ghost small" data-csv="heatmap">⬇ Download CSV</button>`],
    exercises: () => ["Exercise Difficulty", "The exercises students find hardest, from their tries on the site."]
  };
  const TABS = [["overview", "Overview"], ["heatmap", "Class Heatmap"], ["exercises", "Exercise Difficulty"], ["board", "Board"], ["pending", "Waiting for Approval"], ["students", "All Students"], ["missions", "Missions"]];
  function draw() {
    const sems = [...new Set(users.map((u) => u.semester || G.SEM).concat(G.SEM))].sort();
    const pending = students().filter((u) => u.status === "pending").length;
    const view = tab === "overview" ? overview() : tab === "heatmap" ? heatmap() : tab === "exercises" ? difficulty() : tab === "board" ? board() : tab === "missions" ? missionsTab() : people(tab === "pending");
    const semSel = sems.length > 1 ? `<label class="adm-sem">Semester <select data-sem>${sems.map((x) => `<option${x === sem ? " selected" : ""}>${esc(x)}</option>`).join("")}</select></label>` : "";
    const [t, lead, btns] = HEAD[tab] ? HEAD[tab]() : ["Lecturer Tools", "", ""];
    const nav = window.NMKLecMenu ? NMKLecMenu.html("admin.html", tab, { pending }) : "";
    const wasOpen = host.querySelector(".lt-nav.lt-open");
    host.innerHTML = `<div class="lt"><div class="lt-nav${wasOpen ? " lt-open" : ""}">${nav}</div><div class="lt-main">
      <div class="lt-head"><div><h2>${t}</h2>${lead ? `<p>${lead}</p>` : ""}</div><div class="lt-btns">${btns || ""}${semSel}</div></div>${view}</div></div>`;
    const s = host.querySelector("[data-q]");
    if (s && typing) { s.focus(); s.setSelectionRange(filter.length, filter.length); }
    typing = false;
  }

  function csv(kind) {
    let head, lines;
    if (kind === "exercises") {
      const ap = approved(), logs = ap.map((u) => parse(((progress[u.uid] || {}).keys || {})["nmk-ex-log"], {})), sets = ap.map((u) => new Set(parse(((progress[u.uid] || {}).keys || {})["nmk-solved"], [])));
      head = ["Where", "Exercise", "Tried", "Solved", "Average wrong tries"];
      lines = Object.keys(G.CATALOG).map((id) => { const sl = logs.map((l) => l[id]).filter((r) => r && r.solved); return [(stopOf(id) || {}).label || "", G.CATALOG[id], logs.filter((l) => l[id]).length, sets.filter((x) => x.has(id)).length, sl.length ? (sl.reduce((a, r) => a + (r.wrong || 0), 0) / sl.length).toFixed(1) : ""]; });
    } else {
      head = ["Name", "Email", "Nickname", "Level", "XP", "Badges", "Streak (weeks)", "Exercises solved", ...STOPS.map((s) => s.label), "Last active"];
      lines = approved().sort((a, b) => game[b.uid].xp - game[a.uid].xp).map((u) => { const g = game[u.uid]; return [u.name, u.email, u.nickname, g.level, g.xp, g.badges.map((b) => b.name).join("; "), g.streak, g.solved, ...STOPS.map((s) => { const x = g.stops.find((y) => y.key === s.key); return `${x.done}/${x.total}`; }), fmt(lastOf(u))]; });
    }
    const text = [head, ...lines].map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿" + text], { type: "text/csv" }));
    a.download = `nmk42003-${kind}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  }

  // Back returns to the dashboard view before (and a view survives a visit to a profile)
  if (window.NMKBack) {
    if (history.state && history.state.view && history.state.tab) tab = history.state.tab;
    else { const qt = new URLSearchParams(location.search).get("tab"); if (TABS.some(([v]) => v === qt)) tab = qt; }
    NMKBack.view({ tab }, true);
    NMKBack.onView((st) => { tab = st.tab || "overview"; draw(); });
  }

  host.addEventListener("click", (e) => {
    const m = e.target.closest("a[data-tab]");
    if (m) { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); tab = m.dataset.tab; if (window.NMKBack) NMKBack.view({ tab }); draw(); scrollTo({ top: Math.min(scrollY, host.getBoundingClientRect().top + scrollY - 80) }); return; }
    const b = e.target.closest("button");
    if (!b) return;
    if (b.hasAttribute("data-hmpdf")) return heatPdf();
    if (b.dataset.tab) { tab = b.dataset.tab; if (window.NMKBack) NMKBack.view({ tab }); draw(); }
    else if (b.dataset.detail) location.href = `profile.html?u=${encodeURIComponent(b.dataset.detail)}`;
    else if (b.dataset.ok) setStatus(b.dataset.ok, "approved");
    else if (b.dataset.no && confirm("Remove this student's access?")) setStatus(b.dataset.no, "rejected");
    else if (b.dataset.csv) csv(b.dataset.csv);
    else if (b.hasAttribute("data-reload")) load();
    else if (b.dataset.mgyes) setGame(b.dataset.mgyes);
    else if (b.hasAttribute("data-mgno")) { msAsk = ""; draw(); }
    else if (b.dataset.mdel) { msDel = b.dataset.mdel; draw(); }
    else if (b.hasAttribute("data-mdelno")) { msDel = null; draw(); }
    else if (b.dataset.mdelyes) deleteChapter(b.dataset.mdelyes, b);
  });
  let typing = false;
  host.addEventListener("input", (e) => { if (e.target.matches("[data-q]")) { filter = e.target.value; typing = true; draw(); } });
  host.addEventListener("change", (e) => {
    if (e.target.matches("[data-sort]")) { sortBy = e.target.value; draw(); }
    if (e.target.matches("[data-sem]")) { sem = e.target.value; draw(); }
    if (e.target.matches("[data-stop]")) { stopFilter = e.target.value; draw(); }
    if (e.target.matches("[data-mgame]")) { const k = e.target.dataset.mgame; msMsg = ""; if (k === ms.game) { msAsk = ""; draw(); } else if (k === "all" || ms.game === "all") { msAsk = k; draw(); const y = host.querySelector("[data-mgyes]"); if (y) y.focus(); } else setGame(k); return; }
    if (e.target.matches("[data-mup]") && e.target.files[0]) uploadMissions(e.target.files[0]);
    if (e.target.matches("[data-mlock]")) setLock(e.target.dataset.mlock, e.target.checked, e.target);
    if (e.target.matches("[data-mbat]")) {
      // one write: the list of pauses (the last 12), each {a: from, b: to}; the game and the bell read it with the release switch
      const on = e.target.checked, now = new Date().toISOString(), p = ((ms.bat && ms.bat.p) || []).map((x) => Object.assign({}, x));
      if (on) { if (!p.length || p[p.length - 1].b) p.push({ a: now, b: "" }); } else if (p.length && !p[p.length - 1].b) p[p.length - 1].b = now;
      const keep = p.slice(-12);
      db.collection("meta").doc("missions").set({ bat: { p: keep }, updatedAt: firebase.firestore.FieldValue.serverTimestamp(), by: A.state.user.email.toLowerCase() }, { merge: true })
        .then(() => { ms.bat = { p: keep }; msMsg = on ? "Batteries paused: nobody's battery runs down until you turn this off." : "Batteries are running again."; draw(); })
        .catch((ex) => { e.target.checked = !on; const m = host.querySelector(".ms-amsg"); if (m) m.textContent = `Could not save (${ex.code || ex}).`; });
    }
    if (e.target.matches("[data-mrel]")) {
      const on = e.target.checked;
      db.collection("meta").doc("missions").set({ released: on, updatedAt: firebase.firestore.FieldValue.serverTimestamp(), by: A.state.user.email.toLowerCase() }, { merge: true })
        .then(() => { ms.released = on; msMsg = on ? "Released: students can now play Missions." : "Missions are hidden from students again."; draw(); })
        .catch((ex) => { e.target.checked = !on; const m = host.querySelector(".ms-amsg"); if (m) m.textContent = `Could not save (${ex.code || ex}). If this says permission-denied, publish the latest firebase/firestore.rules.`; });
    }
  });

  A.on((st) => {
    if (!st.user) { host.innerHTML = `<div class="adm-gate"><p>This page is for the course lecturers. Sign in with your UniMAP lecturer account to approve students and see their progress.</p><button type="button" class="btn" data-signin>Sign in with Google</button></div>`; const b = host.querySelector("[data-signin]"); if (b) b.onclick = A.signIn; return; }
    if (!A.isAdmin(st.user.email)) { host.innerHTML = `<div class="callout warn"><strong>Lecturers only</strong>You are signed in as ${esc(st.user.email)}, which is not a lecturer account.</div>`; return; }
    load();
  });
})();
