/* NMK42003 About This Innovation (showcase.html), TRACE: Try, Reveal, Apply, Calibrate, Excel (lecturer's AIPDP 2026 name).
   Public: no results, no student data, no photos of students, nothing read from the database. The same parts make the private
   jury page (jury.js, window.NMKInnovation; mount(root) wires them). Pictures: assets/img/showcase/ (screenshots that show no
   exercise answers). Text motion plays once (about 3 s) and stops; the weekly cycle repeats (lecturer's choice) with a Pause
   button, only while on screen. Nothing moves for reduced motion, without IntersectionObserver or in print. */
(function () {
  "use strict";
  const host = document.getElementById("showcase");
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const IMG = "assets/img/showcase/";
  const CO = window.NMKCO, calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const N = Object.keys(window.NMKGame ? NMKGame.CATALOG : {}).length;
  const FULL = "A Transformative Digital Learning Ecosystem for Instrumentation";
  const shot = (f, alt, w, h) => `<img src="${IMG}${f}" alt="${esc(alt)}" width="${w}" height="${h}" loading="lazy">`;
  const btn = (href, t) => `<a class="tr-btn" href="${href}">${t} <span aria-hidden="true">→</span></a>`;

  /* the five letters */
  const L = [
    { k: "T", w: "Try", s: "Your own answer first", d: "Every exercise asks for the student's own answer before anything is shown. There is no “show answer” button anywhere on the site.", v: () => `<div class="tr-demo"></div>`, a: ["chapter-5.html#exercises", "Try a real exercise"] },
    { k: "R", w: "Reveal", s: "Hints, then the working", d: "Each wrong try reveals a hint that guides without giving the number. The full working is revealed only after a correct answer.", v: () => `<ol class="tr-flow"><li><b>Answer</b>Type your own value</li><li><b>Hint 1</b>After a wrong try</li><li><b>Hint 2</b>After another try</li><li class="tr-ok"><b>Working</b>When it is correct</li></ol>`, a: ["chapter-4.html#exercises", "See how hints open"] },
    { k: "A", w: "Apply", s: "Live circuits and virtual labs", d: "Change a resistor and the diagram, the working and the graph answer at once. Virtual labs rehearse the real ESP32 bench, step by step.", v: () => shot("lab2.jpg", "Virtual Lab 2: a potentiometer on a protractor wired to an ESP32", 1100, 640), a: ["lab-2.html", "Open Virtual Lab 2"] },
    { k: "C", w: "Calibrate", s: "Check and adjust your level", d: "The game, the Pre-Lab Check and the class board let students measure themselves and adjust before it counts. Points never affect grades.", v: () => shot("game.jpg", "INSTRUMENTA: Legends: the hero faces Misreadra, with Volt the drone", 1100, 430), a: ["labs.html", "See the Pre-Lab Check"] },
    { k: "E", w: "Excel", s: "Steady effort, early support", d: "XP, eight levels and nine game ranks reward steady practice, and lecturers see early who needs help.", v: () => shot("ranks.jpg", "The nine INSTRUMENTA ranks, from Apprentice to Legend of Measurement", 1100, 640), a: ["board.html#levels", "See the levels"] }
  ];
  const WHY = [
    ["🪑", "Passive lectures", "Worked examples were watched, not tried.", "Every exercise asks for an answer first."],
    ["📄", "No practice between classes", "Static notes gave no feedback.", "Live circuits, hints and checks, any time, on any phone."],
    ["🔌", "Unprepared for the lab", "The ESP32 was met for the first time at the bench.", "A virtual bench and a Pre-Lab Check come first."],
    ["👀", "Struggles stayed hidden", "Nobody saw who was falling behind until the marks came in.", "Lecturers see practice and attendance every week."]
  ];
  const CYCLE = [["📘", "Learn", "Interactive chapters with live circuits and calculators."], ["✍️", "Try", "Exercises with hints; the working comes last."], ["🧪", "Rehearse", "Virtual labs, then the Pre-Lab Check."], ["⚔️", "Play", "INSTRUMENTA: Legends turns each chapter into a quest."], ["📈", "Track", "Progress for students; early signals for lecturers."]];
  const LMS = ["Exercises with guiding hints; working after a correct answer", "Live circuit calculators and diagrams", "Virtual lab benches with a Pre-Lab Check", "Chapter practice as a game", "An AI helper that gives hints, not answers", "Practice tagged to each course outcome", "Lab-session swaps between classmates"];
  const TRYIT = [["chapters.html", "chapters.jpg", "Interactive chapters", "Live diagrams, calculators and working"], ["lab-2.html", "lab2.jpg", "Virtual Lab 2", "Calibrate an angle sensor on an ESP32"], ["labs.html", "labs.jpg", "All laboratories", "The five labs and their virtual benches"], ["project.html", "project.jpg", "Mini project", "IoT in Industry: brief and rubric"]];
  const PRINC = [["📱", "Phone first", "Every page works on a 360 px phone."], ["🔓", "Open", "Chapters, labs and exercises need no sign-in."], ["🎓", "Never graded", "XP, coins and ranks never count."], ["🔒", "Private", "Marks are seen only by the lecturers."], ["♿", "Accessible", "Light and dark, keyboard, reduced motion."], ["🔁", "Reusable", "No licence fee; another course can copy it."]];

  const H = (id, over, t, sub) => `<div class="tr-sh"><span class="tr-over">${over}</span><h2 id="${id}-h" class="tr-h">${t}</h2>${sub ? `<p>${sub}</p>` : ""}</div>`;
  const sec = (id, body, cls) => `<section id="sc-${id}" class="tr-sec ${cls || ""}" aria-labelledby="sc-${id}-h">${body}</section>`;

  /* ---------- parts (the jury page uses the same ones) ---------- */
  const head = (page) => `<div class="tr-hero${page ? " full" : ""}"><svg class="tr-wave" viewBox="0 0 1200 220" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="M0,130H250l22,-34 26,68 24,-96 26,112 24,-72 22,22H640c40,0 50,-58 90,-58s50,104 92,104 50,-78 92,-78 46,32 80,32H1200"/></svg>
      ${page ? `<h1 class="tr-kick">About this innovation</h1>` : `<p class="tr-kick">Teaching and learning innovation</p>`}
      <h2 class="tr-name" aria-label="TRACE">${L.map((x, i) => `<span aria-hidden="true" style="--i:${i}">${x.k}</span>`).join("")}</h2>
      <p class="tr-full">${FULL}</p>
      <ul class="tr-words">${L.map((x, i) => `<li style="--i:${i}"><b>${x.k}</b>${x.w.slice(1)}</li>`).join("")}</ul>
      <div class="tr-cta"><button type="button" class="tr-btn big" data-go="try">Try it now</button><button type="button" class="tr-btn big line" data-go="name">How it works</button></div>
      <p class="tr-meta">${esc(COURSE.code)} ${esc(COURSE.name)} · ${esc(COURSE.faculty || "")} · ${esc(COURSE.university)}</p></div>`;
  const facts = () => `<ul class="tr-facts"><li><b>7</b>interactive chapters</li><li><b>${N}</b>exercises with hints</li><li><b>3</b>virtual labs</li><li><b>0</b>marks from points or ranks</li></ul>`;
  const why = () => sec("why", H("sc-why", "The problem", "Students watched, but did not practise", "Instrumentation is full of circuits, formulas and lab procedures that are hard to picture from slides alone.")
    + `<div class="tr-why">${WHY.map(([i, t, p, a]) => `<article><span aria-hidden="true">${i}</span><h3>${t}</h3><p>${p}</p><p class="tr-ans"><b>TRACE</b> ${a}</p></article>`).join("")}</div>`);
  const name = () => sec("name", H("sc-name", "The name", "What TRACE stands for", "In measurement, <em>traceability</em> links every reading to a trusted standard. TRACE links every student's practice to a course outcome.")
    + `<div class="tr-pick"><div class="tr-tabs" role="tablist" aria-label="TRACE">${L.map((x, i) => `<button type="button" role="tab" id="trt-${x.k}" aria-controls="trp" aria-selected="${!i}" tabindex="${i ? -1 : 0}" data-l="${i}"><b>${x.k}</b><span>${x.w}</span></button>`).join("")}</div><div class="tr-panel" id="trp" role="tabpanel" aria-labelledby="trt-T">${panel(0)}</div></div><ul class="tr-all">${L.map((x) => `<li><b>${x.w}</b>: ${x.s}. ${x.d}</li>`).join("")}</ul>`);
  const panel = (i) => { const x = L[i]; return `<div class="tr-pt"><h3><b>${x.k}</b>${x.w.slice(1)}</h3><p class="tr-ps">${x.s}</p><p>${x.d}</p>${btn(x.a[0], x.a[1])}</div><div class="tr-pv">${x.v()}</div>`; };
  const cycle = () => { const R = 120; return sec("cycle", H("sc-cycle", "The method", "One ecosystem, one weekly cycle") + `<div class="tr-cycle"><div class="tr-ring"><svg viewBox="0 0 320 320" aria-hidden="true"><circle class="base" cx="160" cy="160" r="${R}"/><g class="tr-orbit"><path class="tail" d="M${(160 + R * Math.sin(-1)).toFixed(1)},${(160 - R * Math.cos(-1)).toFixed(1)}A${R},${R} 0 0 1 160,${160 - R}" pathLength="1"/><circle class="glow" cx="160" cy="${160 - R}" r="11"/><circle class="dot" cx="160" cy="${160 - R}" r="6"/></g></svg><div class="tr-core"><b>TRACE</b><span>every week</span></div>${CYCLE.map(([ic, t], i) => { const a = -Math.PI / 2 + i * 2 * Math.PI / 5; return `<div class="tr-node" style="left:${(50 + 37.5 * Math.cos(a)).toFixed(2)}%;top:${(50 + 37.5 * Math.sin(a)).toFixed(2)}%;--i:${i}"><span aria-hidden="true">${ic}</span>${t}</div>`; }).join("")}<button type="button" class="tr-pause" aria-pressed="false">⏸ Pause</button></div><ol class="tr-steps">${CYCLE.map(([ic, t, d], i) => `<li style="--i:${i}"><b>${t}</b>${d}</li>`).join("")}</ol></div>`); };
  function alignment() {
    const ass = (c) => COURSE.assessment.filter((a) => (a.detail || "").includes(c)).map((a) => `${esc(a.name)} (${a.pct}%)`);
    const site = (c) => { const ch = COURSE.topics.filter((t) => t.co === c), lb = COURSE.labs.filter((l) => l.co === c && l.page), n = CO && window.NMKGame ? Object.keys(NMKGame.CATALOG).filter((id) => CO.of(id) === c).length : 0, o = [];
      if (ch.length) o.push(`Chapters ${ch[0].no} to ${ch[ch.length - 1].no}`); if (lb.length) o.push(`Virtual Labs ${lb.map((l) => l.no).join(", ")}`, "Mini project page"); if (n) o.push(`${n} exercises`); return o.length ? o : ["Taught from week 8"]; };
    return sec("alignment", H("sc-alignment", "Constructive alignment", "Practice that follows the course outcomes") + `<div class="tr-cos">${COURSE.outcomes.map((o) => `<article><div class="tr-coh"><b>${esc(o.id)}</b><span>${esc(o.level)} · ${esc(o.po)}</span></div><p>${esc(o.text)}</p><h4>On TRACE</h4><ul>${site(o.id).map((x) => `<li>${esc(x)}</li>`).join("")}</ul><h4>Assessed in</h4><p class="tr-as">${ass(o.id).join(" · ") || "–"}</p></article>`).join("")}</div>`);
  }
  const compare = () => sec("compare", H("sc-compare", "Added value", "What a standard LMS alone does not offer", "URLearn stays the official place for submissions and records. The two work side by side.") + `<ul class="tr-lms">${LMS.map((t) => `<li><span aria-hidden="true">✓</span>${t}</li>`).join("")}</ul>`);
  const tryIt = () => sec("try", H("sc-try", "Open to everyone", "Try it yourself", "No sign-in needed.") + `<div class="tr-cards">${TRYIT.map(([h, f, t, d]) => `<a href="${h}"><span class="tr-im">${shot(f, "", 1100, 640)}</span><b>${t} <i aria-hidden="true">→</i></b><small>${d}</small></a>`).join("")}</div>`);
  const design = () => sec("design", H("sc-design", "Design principles", "Built for how students study") + `<ul class="tr-princ">${PRINC.map(([i, t, d]) => `<li><span aria-hidden="true">${i}</span><div><b>${t}</b>${d}</div></li>`).join("")}</ul>`);
  const team = () => sec("team", H("sc-team", "The team", "The people behind TRACE") + `<div class="tr-team">${(COURSE.team || []).slice(0, 2).map((p, i) => `<figure>${p.photo ? `<img src="${esc(p.photo)}" alt="" width="96" height="96" loading="lazy">` : ""}<figcaption><b>${esc(p.name)}</b>${i ? "Team member · teaching lecturer" : "Team leader · course coordinator, designer and developer"}</figcaption></figure>`).join("")}</div>
      <p class="tr-ai"><b>Use of AI.</b> The website was built with the help of an AI coding assistant. The course content follows the lecturer's own notes and was checked by the lecturer. The study helper, Ask Dr. Zamri, uses a large language model and gives hints only.</p>`);

  /* ---------- the small live exercise (T) ---------- */
  function demo(box) {
    let n = 0;
    box.innerHTML = `<form class="tr-ex" novalidate><span class="tr-tag">Try one</span><p>A <b>9 V</b> supply drives a <b>3 kΩ</b> resistor. What is the current?</p><div class="tr-row"><input inputmode="decimal" autocomplete="off" aria-label="Current in milliamps" placeholder="?"><span>mA</span><button type="submit" class="tr-btn">Check</button></div><div class="tr-out" aria-live="polite"></div></form>`;
    const f = box.querySelector("form"), out = f.querySelector(".tr-out");
    f.addEventListener("submit", (e) => {
      e.preventDefault(); e.stopPropagation();
      const raw = f.querySelector("input").value.trim().replace(",", "."), v = parseFloat(raw);
      if (!raw || isNaN(v)) { out.innerHTML = `<p class="tr-hint">Type a number first.</p>`; return; }
      if (Math.abs(v - 3) <= 0.06) { out.innerHTML = `<p class="tr-ok"><b>✓ Correct. The working opens now:</b></p><p>I = V ÷ R = 9 V ÷ 3 kΩ = <b>3 mA</b></p>`; return; }
      n++;
      out.innerHTML = `<p class="tr-hint"><b>Hint 1</b> Which law links voltage, current and resistance?</p>${n > 1 ? `<p class="tr-hint"><b>Hint 2</b> I = V ÷ R, and volts ÷ kilohms gives milliamps.</p>` : ""}`;
    });
  }
  /* ---------- behaviour ---------- */
  function mount(root) {
    const hook = () => root.querySelectorAll(".tr-demo").forEach((b) => { if (!b.firstChild) demo(b); });
    const go = (id) => { const t = root.querySelector(`#sc-${id}`); if (t) t.scrollIntoView({ behavior: calm() ? "auto" : "smooth" }); };
    const open = (i, focus) => {
      const p = root.querySelector("#trp"); if (!p) return;
      root.querySelectorAll("[data-l]").forEach((b) => { const on = +b.dataset.l === i; b.setAttribute("aria-selected", on); b.tabIndex = on ? 0 : -1; if (on && focus) b.focus(); });
      p.setAttribute("aria-labelledby", `trt-${L[i].k}`); p.innerHTML = panel(i); hook();
      if (!calm()) { p.classList.remove("in"); void p.offsetWidth; p.classList.add("in"); }
    };
    if (!root.trWired) root.addEventListener("click", (e) => { const a = e.target.closest("[data-l]"), g = e.target.closest("[data-go]"); if (a) open(+a.dataset.l); else if (g) { e.preventDefault(); go(g.dataset.go); } });
    if (!root.trWired) root.addEventListener("keydown", (e) => { if (!e.target.matches("[data-l]")) return; const i = +e.target.dataset.l, d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: 4, ArrowUp: 4 }[e.key]; if (d) { e.preventDefault(); open((i + d) % 5, true); } });
    hook();
    if (!("IntersectionObserver" in window)) return;
    if (!calm()) {
      root.classList.add("tr-motion");
      const io = new IntersectionObserver((es) => es.forEach((x) => { if (x.isIntersecting) { x.target.classList.add("seen"); io.unobserve(x.target); } }), { threshold: 0.15, rootMargin: "0px 0px -6% 0px" });
      root.querySelectorAll(".tr-sh, .tr-hero").forEach((x) => io.observe(x));
      // the weekly cycle keeps going round, but only while it is on screen and not paused
      const cyc = new IntersectionObserver((es) => es.forEach((x) => x.target.classList.toggle("play", x.isIntersecting)), { threshold: 0.25 });
      root.querySelectorAll(".tr-cycle").forEach((x) => { x.classList.add("loop"); cyc.observe(x); });
      if (!root.trWired) root.addEventListener("click", (e) => { const b = e.target.closest(".tr-pause"); if (!b) return; const on = b.closest(".tr-cycle").classList.toggle("stop"); b.setAttribute("aria-pressed", on); b.textContent = on ? "▶ Play" : "⏸ Pause"; });
    }
    root.trWired = true;
    const links = [...root.querySelectorAll(".tr-nav [data-go]")];
    if (links.length) {
      const spy = new IntersectionObserver((es) => es.forEach((x) => { if (x.isIntersecting) links.forEach((a) => { const on = `sc-${a.dataset.go}` === x.target.id; a.classList.toggle("on", on); if (on) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current"); }); }), { rootMargin: "-30% 0px -60% 0px" });
      root.querySelectorAll(".tr-sec").forEach((x) => spy.observe(x));
    }
  }
  window.NMKInnovation = { head, facts, why, name, method: () => name() + cycle(), cycle, alignment, compare, tryIt, design, team, mount };
  if (host) {
    const NAV = [["name", "The name"], ["why", "Why"], ["cycle", "Method"], ["alignment", "Outcomes"], ["compare", "Added value"], ["try", "Try it"], ["team", "Team"]];
    host.innerHTML = `${head(true)}${facts()}<nav class="tr-nav" aria-label="On this page">${NAV.map(([k, t]) => `<a href="#sc-${k}" data-go="${k}">${t}</a>`).join("")}</nav>${name()}${why()}${cycle()}${alignment()}${compare()}${tryIt()}${design()}${team()}`;
    mount(host);
  }
})();
