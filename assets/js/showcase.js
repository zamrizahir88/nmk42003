/* NMK42003 showcase (showcase.html): a public page that explains the innovation: the method, the course-outcome alignment
   (from data.js) and the parts anyone can try. No results and no survey figures are shown here and nothing is read from the
   database (lecturer's choice, Nov 2026): judges see those on the private jury page (jury.html, jury.js), which reuses the
   parts below through window.NMKInnovation. */
(function () {
  "use strict";
  const host = document.getElementById("showcase");
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const CO = window.NMKCO;
  const NAME = "Try-First Digital Learning for Instrumentation";

  const PILLARS = [
    { icon: "⚡", t: "Learn by Doing", d: "Every chapter is a set of live circuits and calculators: change a resistor, a capacitor or a reading and the diagram, the working and the graphs change with it. Students see why the formula works, not just the answer.", href: "chapter-5.html", link: "Try Chapter 5: change Rf and watch the gain" },
    { icon: "🎯", t: "Try First, Then See the Working", d: "Exercises ask for an answer before anything is shown. A wrong try unlocks a hint that guides without giving the number; the full working opens only after a correct answer. Each exercise shows the course outcome it practises.", href: "chapter-1.html#exercises", link: "Try an exercise in Chapter 1 (answer wrongly once)" },
    { icon: "🧪", t: "Rehearse the Bench Before the Bench", d: "Virtual labs walk through the real lab step by step: the ESP32 wiring, block code, the Serial Monitor and the phone app. A Pre-Lab Check (7 of 10) unlocks the lab task, so students arrive ready to build.", href: "labs.html", link: "Open the virtual labs" },
    { icon: "⚔️", t: "Play to Practise", d: "INSTRUMENTA: Legends turns each chapter into three battle stations and a boss. Every strike is a worked calculation with fresh numbers each time; Volt the drone gives hints only after a wrong try. Coins and ranks never count towards grades.", note: "For signed-in students" },
    { icon: "💬", t: "Ask for a Hint, Any Time", d: "Ask Dr. Zamri, an AI study helper on every page, explains ideas and gives hints for exercises and lab tasks, but never the final answer. It says it is an AI when asked.", link: "Try it: the chat button at the bottom of this page" },
    { icon: "🤝", t: "Learn Together", d: "XP, levels, badges and a class board reward steady practice; the Kalam Feed keeps the class talking; the mini project page runs group forming, title approval, a weekly logbook and a confidential peer evaluation.", href: "project.html", link: "See the mini project page" },
    { icon: "✅", t: "One Place for the Class", d: "Attendance by QR code or key, absence notices with documents, lab swaps between classmates, automatic attendance warnings and rubric-based lab marks. Less paperwork for the lecturer, clear records for the student.", note: "For signed-in students and lecturers" }
  ];
  const TRY = [
    ["chapters.html", "All seven chapters", "Live diagrams, calculators and step-by-step working"],
    ["chapter-4.html", "Chapter 4: Transduction Techniques", "Balance a Wheatstone bridge; tune a 555 timer"],
    ["chapter-5.html", "Chapter 5: Signal Conditioning", "Op-amp gains with saturation, filters with Bode plots"],
    ["lab-2.html", "Virtual Lab 2", "Calibrate a potentiometer angle sensor on a virtual ESP32"],
    ["lab-3.html", "Virtual Lab 3", "Read RFID cards and drive an I2C LCD"],
    ["project.html", "Mini Project", "Brief, rubric, timeline and the design requirements"],
    ["schedule.html", "Schedule", "The 19-week plan with what is due each week"]
  ];
  const PRINCIPLES = [
    ["📱", "Phone first", "Most students study on phones: every page works at 360 px, and lab drawings restack for a tall screen."],
    ["🔓", "Open by default", "The chapters, labs and exercises work without signing in. Signing in (UniMAP student accounts only) saves progress across devices."],
    ["🎓", "Practice, not grades", "XP, badges and game coins never count towards grades, so students can try, fail and try again."],
    ["🔒", "Privacy", "Records stay in the course's own database, read only by the lecturers. Survey answers are used in reports only with consent and without names."],
    ["♿", "Accessible", "Light and dark mode, keyboard focus, reduced motion respected, readable type."],
    ["🔁", "Reusable", "Plain HTML, CSS and JavaScript on GitHub Pages: no build step and no licence fees, so another course can copy the structure."]
  ];

  function alignment() {
    const assess = (co) => COURSE.assessment.filter((a) => (a.detail || "").includes(co)).map((a) => `${esc(a.name)} (${a.pct}%)`).join("; ");
    const site = (co) => {
      const ch = COURSE.topics.filter((t) => t.co === co), labs = COURSE.labs.filter((l) => l.co === co && l.page);
      const n = CO ? Object.keys(window.NMKGame ? NMKGame.CATALOG : {}).filter((id) => CO.of(id) === co).length : 0;
      const parts = [];
      if (ch.length) parts.push(`Chapters ${ch.map((t) => t.no).join(", ")}: interactive notes${n ? `, ${n} try-first exercises` : ""}, and INSTRUMENTA game stations as each chapter's world opens`);
      if (labs.length) parts.push(`Virtual Labs ${labs.map((l) => l.no).join(", ")} with Pre-Lab Checks${n ? ` (${n} exercises)` : ""}; the mini project page`);
      return parts.join("; ") || "Taught from week 8 (data transmission, sensor networks and data storage)";
    };
    return `<div class="adm-scroll"><table class="adm sc-align"><thead><tr><th scope="col">Course outcome</th><th scope="col">On this website</th><th scope="col">Assessed in</th></tr></thead><tbody>
      ${COURSE.outcomes.map((o) => `<tr><td><strong>${o.id}</strong> <small>${esc(o.level)} · ${esc(o.po)}</small><span class="sc-cot">${esc(o.text)}</span></td><td>${site(o.id)}</td><td>${assess(o.id) || "–"}</td></tr>`).join("")}</tbody></table></div>`;
  }

  const d = COURSE.developer || {};
  const head = () => `<div class="sc-head"><span class="sc-tag">Teaching and learning innovation</span><h2 class="sc-name">${esc(NAME)}</h2>
        <p>${esc(COURSE.code)} ${esc(COURSE.name)} · ${esc(COURSE.faculty || "")} · ${esc(COURSE.university)} · ${esc(COURSE.session)}</p></div>`;
  const why = () => `<section id="sc-why" class="sc-sec"><h2 class="h3">Why</h2>
        <div class="sc-why"><p>Instrumentation is full of circuits, formulas and lab procedures that are hard to picture from lecture slides alone. Students meet them once in a lecture, often study on a phone, and get only a few hours at the real bench.</p>
        <p>A worked answer on a slide is easy to read and easy to forget. Students learn more when they try a problem themselves, get stuck, get a nudge and try again. The aim was a course website that makes that the normal way to study: active, step by step, any time, on any phone, without giving the answer away.</p></div></section>`;
  const method = () => `<section id="sc-method" class="sc-sec"><h2 class="h3">The Method</h2>
        <div class="sc-cards">${PILLARS.map((p) => `<article class="sc-card"><span class="sc-ic" aria-hidden="true">${p.icon}</span><h3>${esc(p.t)}</h3><p>${esc(p.d)}</p>
          ${p.href ? `<a href="${p.href}">${esc(p.link)} ›</a>` : p.link ? `<span class="sc-note">${esc(p.link)}</span>` : `<span class="sc-note">${esc(p.note)}</span>`}</article>`).join("")}</div>
        <div class="sc-loop" aria-label="The try-first loop"><span>Read and play with the circuit</span><span>Try the exercise</span><span>Wrong? Get a hint</span><span>Right? See the full working</span><span>Practise again in the game</span></div></section>`;
  const alignSec = () => `<section id="sc-alignment" class="sc-sec"><h2 class="h3">Alignment With the Course Outcomes</h2>
        <p class="small-note">Every exercise and game station is tagged with the course outcome it practises, so the practice students do lines up with how they are assessed.</p>${alignment()}</section>`;
  const tryIt = () => `<section id="sc-try" class="sc-sec"><h2 class="h3">Try It Yourself</h2><p class="small-note">These pages are open to everyone; no sign-in needed.</p>
        <ul class="sc-try">${TRY.map(([h, t, d]) => `<li><a href="${h}">${esc(t)}</a><span>${esc(d)}</span></li>`).join("")}</ul></section>`;
  const design = () => `<section id="sc-design" class="sc-sec"><h2 class="h3">Design Principles</h2>
        <div class="sc-princ">${PRINCIPLES.map(([i, t, d]) => `<div><span aria-hidden="true">${i}</span><strong>${esc(t)}</strong><p>${esc(d)}</p></div>`).join("")}</div></section>`;
  const team = () => `<section id="sc-team" class="sc-sec"><h2 class="h3">Team</h2>
        <p><strong>${esc(d.name || "")}</strong>, course coordinator, designer and developer. ${esc(d.affiliation || "")}.${d.link ? ` <a href="${esc(d.link)}" target="_blank" rel="noopener">Profile ›</a>` : ""}</p>
        <p class="small-note">Built with plain HTML, CSS and JavaScript on GitHub Pages, with Google Firebase for sign-in and records. The lecturer built the website with the help of an AI coding assistant; the course content follows the lecturer's own lecture notes and was checked by the lecturer. The study helper uses a large language model and is limited to hints.</p></section>`;
  window.NMKInnovation = { head, why, method, alignment: alignSec, tryIt, design, team };

  if (host) host.innerHTML = `${head()}
      <nav class="sc-toc" aria-label="On this page">${[["why", "Why"], ["method", "The Method"], ["alignment", "Alignment"], ["try", "Try It"], ["design", "Design"], ["team", "Team"]].map(([h, t]) => `<a class="chip-btn" href="#sc-${h}">${t}</a>`).join("")}</nav>
      ${why()}${method()}${alignSec()}${tryIt()}${design()}${team()}`;
})();
