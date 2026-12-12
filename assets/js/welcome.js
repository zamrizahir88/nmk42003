/* NMK42003 home banner: TRACE beside the course name, a greeting by nickname, one next step and one line of progress.
   Reads nothing from Firestore: the profile and the to-do list are already loaded by account.js (NMKAccount.state / hub()),
   XP comes from game.js, the last chapter from "nmk-last" (main.js). Works signed out and without account.js. */
(function () {
  "use strict";
  const hero = document.querySelector(".hero.trace"); if (!hero || typeof COURSE === "undefined") return;
  const $ = (s, el) => (el || hero).querySelector(s), esc = (t) => String(t == null ? "" : t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const parse = (k, d) => { try { const x = JSON.parse(localStorage.getItem(k) || "null"); return x == null ? d : x; } catch (e) { return d; } };
  const A = () => window.NMKAccount || null, Q = new URLSearchParams(location.search);

  /* ---------- the five letters ---------- */
  const L = [
    ["T", "Try", "Answer every exercise yourself first. There is no “show answer” button.", "chapters.html", "Open a chapter"],
    ["R", "Reveal", "A wrong try gives you a hint. A right answer opens the full working.", "chapters.html", "Open a chapter"],
    ["A", "Apply", "Change real circuits on screen and rehearse the lab before you go.", "labs.html", "Open the virtual labs"],
    ["C", "Calibrate", "Measure yourself with INSTRUMENTA and the Pre-Lab Check, then adjust.", "missions.html", "Open INSTRUMENTA"],
    ["E", "Excel", "Steady practice earns XP and levels, week after week.", "board.html", "Open the Class Board"]
  ];
  const set = $(".tb-let"), box = $("#tbBox"); let pick = -1;
  set.innerHTML = L.map(([k, w], i) => `<button type="button" data-l="${i}" aria-expanded="false" aria-controls="tbBox" aria-label="${k}: ${w}"><b>${k}</b><span>${w}</span></button>`).join("");
  // a letter opens its box under it; the same letter, ✕, Esc or a click anywhere else closes it
  function letter(i, back) {
    const old = pick; pick = i; set.querySelectorAll("button").forEach((b, k) => b.setAttribute("aria-expanded", k === i));
    if (i < 0) { box.hidden = true; if (back && old >= 0) set.children[old].focus(); return; }
    box.innerHTML = `<h2>${L[i][1]}</h2><p>${L[i][2]}</p><a href="${L[i][3]}">${L[i][4]} →</a><button type="button" class="tb-x1" aria-label="Close">✕</button>`;
    box.hidden = true; void box.offsetWidth; box.hidden = false; place();
  }
  // wide screens: the box slides along with its letter; phones: full width, only the pointer moves
  function place() {
    if (pick < 0) return; const b = set.children[pick].getBoundingClientRect(), m = box.parentElement.getBoundingClientRect(), mid = b.left + b.width / 2 - m.left, w = box.offsetWidth, left = Math.max(0, Math.min(m.width - w, mid - 70));
    box.style.left = `${left}px`; box.style.setProperty("--x", `${mid - left}px`);
  }
  set.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) letter(+b.dataset.l === pick ? -1 : +b.dataset.l); });
  document.addEventListener("click", (e) => { if (pick >= 0 && (e.target.closest(".tb-x1") || !e.target.closest(".tb-let, .tb-box"))) letter(-1, !!e.target.closest(".tb-x1")); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && pick >= 0) letter(-1, true); });
  addEventListener("resize", place);

  /* ---------- the greeting (Malaysia time) ---------- */
  const hour = () => { const q = Q.get("hour"); if (q) return +q; try { return +new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kuala_Lumpur", hour: "2-digit", hour12: false }).format(new Date()) % 24; } catch (e) { return new Date().getHours(); } };
  const partOf = () => { const h = hour(); return h < 12 ? "Good morning" : h < 19 ? "Good afternoon" : "Good evening"; };
  let late = false;   // the account system is slow or blocked: greet as a visitor, the page works without it
  const who = () => {
    const a = A(), s = a && a.state; if (!s || !s.ready) return a && !late ? "wait" : "out"; if (!s.user) return "out";
    if (a.isAdmin(s.user.email)) return "lec"; return s.profile && s.profile.status === "approved" ? "stu" : s.profile && s.profile.status === "pending" ? "pend" : "out";
  };

  /* ---------- the next step ---------- */
  const G = () => window.NMKGame, week = () => (G() ? G().weekOf(G().today()) : 1);
  const weeksOf = (t) => { const n = (String(t).match(/\d+/g) || []).map(Number); return n.length > 1 ? [n[0], n[1]] : [n[0], n[0]]; };
  const thisCh = () => { const w = week(), l = COURSE.topics.filter((t) => t.page); return l.find((t) => { const [a, b] = weeksOf(t.weeks); return w >= a && w <= b; }) || l.filter((t) => weeksOf(t.weeks)[0] <= w).pop() || l[0]; };
  const btn = (c, h, t) => `<a class="hbtn ${c}" href="${esc(h)}">${t}</a>`;
  function chapterStep() {
    const c = parse("nmk-last", null), ok = c && /^chapter-\d+\.html(#[\w-]+)?$/.test(c.href || "") && (!c.t || Date.now() - c.t < 21 * 86400000);
    if (ok) return btn("main", c.href, `▶ Continue: Chapter ${esc(c.no)}`);
    const t = thisCh(); return btn("main", t.page, `▶ ${week() < 1 ? "Start with" : "This week:"} Chapter ${t.no}`);
  }
  // the game: the next boss that is open to this student (a chapter the lecturer locked is not offered)
  function gameStep() {
    const hub = A() && A().hub ? A().hub() : {}; if (!hub.missions || !hub.locks) return null;
    const b = parse("nmk-missions", {}), lk = hub.locks, w = week();
    for (const t of COURSE.topics) {
      if (!t.boss || b[`w${t.no}-s3`]) continue; const todo = [1, 2, 3].filter((k) => !b[`w${t.no}-s${k}`]);
      return lk[`world${t.no}`] || lk[`w${t.no}-s${todo[0]}`] || weeksOf(t.weeks)[0] > w ? null : { t, left: todo.length };
    }
    return null;
  }

  /* ---------- one line of progress ---------- */
  function progress(g) {
    const N = G(); if (!N) return ""; let r; try { r = N.local(); } catch (e) { return ""; }
    const li = N.lvIndex(r.xp), nx = N.LEVELS[li + 1], p = nx ? ((r.xp - N.LEVELS[li][0]) / (nx[0] - N.LEVELS[li][0])) * 100 : 100;
    const t = thisCh(), pre = t.exercises && t.exercises.prefix, all = pre ? Object.keys(N.CATALOG).filter((id) => id.startsWith(pre)) : [], done = parse("nmk-solved", []), left = all.filter((id) => !done.includes(id)).length;
    const goal = g && g.left < 3 ? [`missions.html`, `⚔️ <b>${g.left}</b> ${g.left === 1 ? "battle" : "battles"} left in Chapter ${g.t.no}`] : left ? [`${t.page}#exercises`, `✏️ <b>${left}</b> exercise${left === 1 ? "" : "s"} left in Chapter ${t.no}`] : all.length ? ["board.html", `✅ All Chapter ${t.no} exercises solved`] : null;
    return `<a class="tb-lv" href="board.html"><span class="tb-l">L${li + 1}</span><span class="tb-x"><span><b>${esc(N.LEVELS[li][1])}</b> ${r.xp.toLocaleString("en")} XP</span><i><i style="width:${Math.max(3, p).toFixed(0)}%"></i></i><small>${nx ? `${(nx[0] - r.xp).toLocaleString("en")} XP to ${esc(nx[1])}` : "Top level"}</small></span></a>${goal ? `<a class="tb-goal" href="${esc(goal[0])}">${goal[1]} <span aria-hidden="true">→</span></a>` : ""}`;
  }

  const put = (el, h) => { if (el._h !== h) { el._h = h; el.innerHTML = h; } };   // unchanged parts are left alone
  function draw() {
    const k = who(), a = A(), hi = $(".tb-hi"), bt = $(".tb-btns"), pr = $(".tb-prog"), s = a && a.state, nick = s && s.profile ? s.profile.nickname : "";
    hero.dataset.who = k; if (k === "wait") { put(bt, chapterStep() + btn("alt", "schedule.html", "View the schedule")); return; }
    if (k === "lec") {
      const hub = a.hub(), td = (hub.bell || []).filter((o) => o.todo);
      put(hi, `Welcome back, <span class="tb-who"><b>${esc(nick || "Doctor")}</b> <span class="tb-wave" aria-hidden="true">👋</span></span>`);
      put(bt, btn("main", "attendance.html", "📋 Today's sessions") + btn("alt", "admin.html", "Lecturer Tools"));
      put(pr, td.length ? `<a class="tb-goal" href="admin.html">🔔 <b>${td.length}</b> thing${td.length === 1 ? "" : "s"} need${td.length === 1 ? "s" : ""} your attention <span aria-hidden="true">→</span></a>` + td.slice(0, 2).map((o) => `<a class="tb-goal sm" href="${esc(o.href)}">${o.text}</a>`).join("") : !hub.bellOn || hub.bellBusy ? "" : `<span class="tb-goal">✅ Nothing is waiting for you</span>`);
    } else if (k === "stu") {
      const g = gameStep();
      put(hi, `${partOf()}, <span class="tb-who"><b>${esc(nick)}</b> <span class="tb-wave" aria-hidden="true">👋</span></span>`);
      put(bt, chapterStep() + (g ? btn("alt", "missions.html", g.left === 3 ? `⚔️ Play Chapter ${g.t.no}` : `⚔️ Face the ${esc(g.t.boss)}`) : btn("alt", "schedule.html", "View the schedule")));
      put(pr, progress(g));
    } else {
      put(hi, k === "pend" ? `${partOf()}, <span class="tb-who"><b>${esc(nick)}</b> <span class="tb-wave" aria-hidden="true">👋</span></span>` : `${partOf()}, and <b>welcome!</b> <span class="tb-wave" aria-hidden="true">👋</span>`);
      put(bt, chapterStep() + (k === "out" && a && !(s && s.user) ? `<button type="button" class="hbtn alt" data-in>Sign in with Google</button>` : btn("alt", "schedule.html", "View the schedule")));
      put(pr, k === "out" && !(s && s.user) ? `<span class="tb-note">🎓 NMK42003 students: sign in to keep your XP and play INSTRUMENTA. Everyone is welcome to read the notes.</span>` : "");
    }
  }
  hero.addEventListener("click", (e) => { if (e.target.closest("[data-in]") && A()) A().signIn(); });
  if ("IntersectionObserver" in window) new IntersectionObserver((e) => hero.classList.toggle("off", !e[0].isIntersecting)).observe(hero);   // the signal rests while the banner is off screen
  const boot = () => { draw(); if (A()) A().on(draw); };
  ["nmk:hub", "nmk:synced", "nmk:store"].forEach((n) => document.addEventListener(n, draw));
  if (A()) boot(); else addEventListener("load", boot);
  setTimeout(() => { const a = A(); if (!a || !a.state.ready) { late = true; draw(); } }, 7000);

  /* ---------- About This Course: shortened on phones ---------- */
  const more = document.querySelector(".ab-more");
  if (more) more.addEventListener("click", () => { const o = more.closest(".about-c").classList.toggle("open"); more.textContent = o ? "Show less" : "Read more"; more.setAttribute("aria-expanded", o); });
})();
