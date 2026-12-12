/* INSTRUMENTA Journey, the screens around the run: Opening → Camp → World map → Chapter road → Ready, and the gate (who may play).
   Exit to course is on the Camp only; every other screen has one Back. All art is original SVG. */
(function () {
  "use strict";
  const g = window.JGAME, JS = g.JS, X = g.X, { $, G, reduce, touch, hero, BEST, H } = g, J = window.JArt, ART = window.NMKLegendsArt, B = J.bits, EN = ART.ENEMIES;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const face = () => `<svg viewBox="-40 -64 80 80" aria-hidden="true">${ART.heroSvg(hero, "fa", 0).replace(/<animate[^>]*\/>/g, "")}</svg>`;
  let standPic = "", runPic = "", cur = "open";

  /* ---------- the chapters ---------- */
  const CH = [
    { t: "Introduction to Electronic Instrumentation", boss: "Lord Nullus", c: ["#6b4fa0", "#4a3579", "#d7a43a"] },
    { t: "Embedded Controller", boss: "Protocol Hydra", c: ["#1f7a78", "#12504f", "#38e1c9"] },
    { t: "Transducers, Sensors and Actuators", boss: "Flux Warden", c: ["#a5673a", "#744321", "#ffc46b"] },
    { t: "Transduction Techniques", boss: "Wheatstone Warlord", c: ["#8d3f4d", "#5f2533", "#ff8f7a"] },
    { t: "Signal Conditioning", boss: "Op-Amp Overlord", c: ["#3d5aa8", "#263a78", "#8fb8ff"] },
    { t: "Data Conversion and Acquisition", boss: "Codex Colossus", c: ["#4b7f9c", "#2c566f", "#c9f1ff"] },
    { t: "Transducer Calibration", boss: "Grand Uncalibrator", c: ["#7a4f9e", "#4d2d6d", "#ff9df0"] }
  ];
  CH.forEach((c, i) => { if (g.STAS[i]) c.st = g.STAS[i].map((x) => [x.place, x.key, x.theme, x.wk]); });
  const bossOf = (ch) => (CH[ch - 1] && CH[ch - 1].boss) || "the boss";
  function prog() {
    return CH.map((c, i) => {
      if (!c.st || !g.WS[i]) return { lock: "Coming soon", why: "A new castle is being built here." };
      const b = [0, 1, 2].map((k) => BEST(i, k)), shut = JS.chapter(g.WS[i], bossOf);
      return Object.assign({ open: !shut, done: b[2].done, stars: b.reduce((n, x) => n + x.stars, 0), coins: b.reduce((n, x) => n + x.ans + x.path, 0) }, shut || {});
    });
  }
  const coins = () => g.allCoins();
  const nowCh = () => { const p = prog(); let k = 0; p.forEach((x, i) => { if (x.open && !x.done) k = i; }); return k; };

  /* ---------- going from screen to screen ---------- */
  const DEPTH = { open: 0, camp: 0, place: 1, map: 1, road: 2, play: 3 };
  let depth = 0, skipPop = 0;
  function nav(name) {   // one browser history step for each level, so the phone's Back goes one screen back
    cur = name; const d = DEPTH[name];
    if (d > depth) { for (let i = depth + 1; i <= d; i++) history.pushState({ jd: i }, ""); }
    else if (d < depth) { skipPop++; history.go(d - depth); }
    depth = d;
  }
  addEventListener("popstate", (e) => {
    if (skipPop) { skipPop--; return; }
    const d = (e.state && e.state.jd) || 0; if (d >= depth) { depth = d; return; }
    depth = d;
    if (cur === "play") {
      if (g.state !== "ready" && g.state !== "win" && !g.paused && $("#over").hidden) { depth = 3; history.pushState({ jd: 3 }, ""); g.pause(true); return; }   // Back while running: pause first
      road(true);
    } else if (cur === "road") map(null, true); else if (cur === "place" && X.JR.dirty()) { depth = 1; history.pushState({ jd: 1 }, ""); if ($("#over").hidden) X.JR.guard(() => go(() => camp())); } else if (cur === "map" || cur === "place") camp(true);
  });
  function back() { if (cur === "play") road(); else if (cur === "road") map(); else if (cur === "map" || cur === "place") camp(); }
  let fading = false;
  function go(fn) {   // a short fade between screens
    const f = $("#fade"); if (reduce || fading) { fn(); return; }
    fading = true; f.classList.add("on"); setTimeout(() => { fn(); setTimeout(() => { f.classList.remove("on"); fading = false; }, 60); }, 190);
  }
  const focus = (sel) => { const b = $(sel); if (b) b.focus({ preventScroll: true }); };
/* full screen. Only a tap or a key may open it (a browser rule), and the phone's Back leaves it, so a small button comes back
     whenever the game is not in full screen, a run pauses when it is lost, and the usual buttons open it again on phones.
     iPhones have no full screen for pages: no button there; opened from the home screen the game already fills the screen. */
  const FSEL = document.documentElement, fsReq = FSEL.requestFullscreen || FSEL.webkitRequestFullscreen, fsOff = document.exitFullscreen || document.webkitExitFullscreen;
  const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement || null, app = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true, canFs = !!fsReq && !app;
  let want = touch;   // phones go to full screen by themselves, until the student turns it off (this visit)
  function setFs(on) {
    try {
      const r = on ? fsReq && !fsEl() && fsReq.call(FSEL, { navigationUI: "hide" }) : fsEl() && fsOff.call(document);
      if (on) { if (r && r.then) r.then(() => { if (touch && screen.orientation && screen.orientation.lock) screen.orientation.lock("landscape").catch(() => {}); }).catch(() => {}); } else if (r && r.catch) r.catch(() => {});
    } catch (e) { /* not allowed here */ }
  }
  function full() { if (want && canFs && !fsEl()) setFs(true); }
  function toggleFs() { if (!canFs) return; want = !fsEl(); setFs(want); }
  const fsBtn = (c) => (canFs ? `<button class="fsb ${c || "line"}" data-f="fs" aria-label="Full screen" title="Full screen${touch ? "" : " (F)"}"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" fill="none" stroke="currentColor" stroke-width="2.800" stroke-linecap="round" stroke-linejoin="round"/></svg></button>` : "");
  function fsMark() { G.classList.toggle("nofs", canFs && !fsEl()); const b = $("#over [data-f=fulls]"); if (b) b.setAttribute("aria-checked", !!fsEl()); }
  ["fullscreenchange", "webkitfullscreenchange"].forEach((n) => document.addEventListener(n, () => { fsMark(); if (fsEl()) return; if (!touch) want = false; lostFs(); }));
  addEventListener("keydown", (e) => { if (!/^f$/i.test(e.key) || e.repeat || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName)) return; e.preventDefault(); toggleFs(); }, true);
  function lostFs() {   // a run never goes on by itself after full screen is lost
    if (document.hidden) return;
    if (G.classList.contains("counting")) { const h = hidF; cancelCount(); if (g.state !== "run" && h) h(); }
    if (g.state === "run" || g.state === "meet") g.pause(true, true);
  }

  /* ---------- opening ---------- */
  function opening() {
    cur = "open"; g.show("title", "s-open", "open");
    $("#open").innerHTML = `<div class="o-in"><div class="t-logo">${ART.logo()}</div><p class="o-tag">Play, learn and master each chapter</p></div><button class="o-tap" data-f="enter"${g.A ? "" : " disabled"}>${g.A ? `${touch ? "Tap" : "Click or press Enter"} to start` : "Loading…"}</button><p class="o-by">Created by Ts. Dr. Zamri Zahir<br><span>© 2026 Zamm Studio™</span></p>`;
  }
  // who may play: a message in the game's own style
  let gated = false;
  const GATE = {
    in: ["Sign in to play", "INSTRUMENTA: Legends is for NMK42003 students. Sign in with your studentmail account (lecturers: your UniMAP account).", '<button class="big" data-f="signin">Sign in with Google</button>'],
    wait: ["Almost there", "Finish setting up your account, then the game opens.", ""],
    approve: ["Waiting for approval", "The game opens once your lecturer approves your account.", ""],
    soon: ["Coming soon", "Your lecturer will open INSTRUMENTA: Legends when it's ready.", ""],
    old: ["A new journey is coming", "The new INSTRUMENTA is being prepared. Your coins, stars and bosses will be here when it opens.", '<a class="big" href="missions.html">Play INSTRUMENTA</a>'],
    none: ["No chapters yet", "Your lecturer will add the chapters soon.", ""],
    fail: ["Could not load the game", "Check your connection, then try again.", '<button class="big" data-f="retry">Try again</button>'],
    noacc: ["Could not load the game", "The course account system didn't load. Check your connection, then reload the page.", '<button class="big" data-f="reload">Reload the page</button>']
  };
  function gate(k, code) {
    if (k === "load") { gated = false; opening(); return; }
    const [t, x, b] = GATE[k]; gated = true; cur = "open"; g.show("title", "s-open", "open");
    $("#open").innerHTML = `<div class="o-in"><div class="t-logo">${ART.logo()}</div></div><div class="o-gate" role="status"><h2>${t}</h2><p>${x}${code ? ` <small>(${esc(code)})</small>` : ""}</p><div class="btns">${b}<button class="line" data-f="exit">✕ Back to the course</button></div></div><p class="o-by">Created by Ts. Dr. Zamri Zahir<br><span>© 2026 Zamm Studio™</span></p>`;
  }
  function enter() { if (!g.A) return; g.sound(g.snd, g.mus); g.quiet(0.7); full(); g.beep(523, 0.18, "triangle", 0.08); g.beep(784, 0.3, "triangle", 0.08, null, 0.12); go(() => camp()); }

  /* ---------- camp ---------- */
  const ic = {
    hall: `<svg viewBox="0 0 100 96" aria-hidden="true"><path d="M14 92V76h22V62h28v14h22v16z" fill="#6f6a86" stroke="#1b2a4a" stroke-width="3" stroke-linejoin="round"/><path d="M36 62h28v30H36z" fill="#8c87a6"/><path d="M34 12h32c0 24-4 34-16 38C38 46 34 36 34 12Z" fill="#ffd84d" stroke="#7a5200" stroke-width="3"/><path d="M34 18H22c0 14 6 20 15 21M66 18h12c0 14-6 20-15 21" fill="none" stroke="#e0a91c" stroke-width="5"/><path d="M46 48h8v8h7v6H39v-6h7z" fill="#e0a91c" stroke="#7a5200" stroke-width="2.500"/><path d="M41 17c0 12 2 19 6 24" stroke="#fff6c4" stroke-width="4" fill="none" stroke-linecap="round"/></svg>`,
    ward: `<svg viewBox="0 0 100 96" aria-hidden="true"><path d="M50 6v86M26 92h48" stroke="#7a5a3c" stroke-width="7" stroke-linecap="round"/><path d="M50 14q-26 2 -26 16M50 14q26 2 26 16" fill="none" stroke="#7a5a3c" stroke-width="5"/><path d="M24 30q-12 26 -14 46q14 6 30 0q2-28 -8-46z" fill="#0b6e6e" stroke="#1b2a4a" stroke-width="3" stroke-linejoin="round"/><path d="M20 40q-4 18 -5 34M30 40q4 18 3 36" stroke="#38e1c9" stroke-width="2.500" fill="none"/><path d="M62 42q0-18 14-18t14 18z" fill="#ffcf3a" stroke="#1b2a4a" stroke-width="3"/><path d="M58 42h36" stroke="#1b2a4a" stroke-width="5" stroke-linecap="round"/><path d="M76 24v18" stroke="#b97a06" stroke-width="3"/></svg>`,
    guide: `<svg viewBox="0 0 100 96" aria-hidden="true"><path d="M50 56v32M32 92h36" stroke="#7a5a3c" stroke-width="8" stroke-linecap="round"/><path d="M50 24Q30 10 8 18v42q22-8 42 6q20-14 42-6V18Q70 10 50 24Z" fill="#fff3d6" stroke="#1b2a4a" stroke-width="3.500" stroke-linejoin="round"/><path d="M50 24v42" stroke="#1b2a4a" stroke-width="3"/><path d="M16 30q13-4 26 2M16 40q13-4 26 2M16 50q13-4 26 2" stroke="#b08a52" stroke-width="3" fill="none"/><path d="M60 48a13 13 0 0 1 24 0" fill="none" stroke="#1b2a4a" stroke-width="3"/><path d="M72 49l7-14" stroke="#d1382c" stroke-width="3.500" stroke-linecap="round"/></svg>`
  };
  const BI = { charged: ["⚡", "Charged"], low: ["🔋", "Low-Battery"], flat: ["🪫", "Flat-Battery"] }, BN = { charged: "Charged", low: "Low battery", flat: "Flat battery" };
  const batNote = (b) => { const n = (x) => `${x} day${x > 1 ? "s" : ""}`; return b.paused ? "Paused by your lecturer" : b.st === "charged" ? `Low in ${n(Math.max(1, Math.ceil(7 - b.d)))}` : b.st === "low" ? `Flat in ${n(Math.max(1, Math.ceil(14 - b.d)))}` : "Play one battle to recharge"; };
  // the camp's one line of news: a removed hero name, or the battery
  function news() {
    if (JS.nameRemoved && !hero.name) return "Your lecturer removed your hero name. Choose another one in the Wardrobe.";
    const b = JS.battery(); if (!b || b.paused || b.st === "charged") return "";
    const left = Math.max(1, Math.ceil(14 - b.d));
    return b.st === "flat" ? "🪫 Your battery is flat. Play one battle to recharge!" : b.d >= 12 ? `🪫 ${left} day${left > 1 ? "s" : ""} until your battery is flat! Play one battle to recharge.` : "🔋 Your battery is getting low. Play one battle to recharge!";
  }
  function bar(extra) {
    const c = coins(), ri = ART.rankOf(c), R = ART.RANKS, nx = R[ri + 1], pc = nx ? clamp((c - R[ri].min) / (nx.min - R[ri].min), 0, 1) * 100 : 100, name = hero.name || JS.nick() || "Your hero", bt = JS.battery();
    return `<div class="c-bar"><button class="c-me" data-f="place" data-p="guide:ranks" aria-label="Your rank"><span class="c-face">${face()}</span><span class="c-n"><b>${esc(name)}</b><small>${bt ? `<em class="b-${bt.st}">${BI[bt.st][0]} ${BI[bt.st][1]}</em> ` : ""}${R[ri].n}</small><i class="c-xp" title="${nx ? `${nx.min - c} coins to ${nx.n}` : "Top rank"}"><i style="width:${pc}%"></i></i></span></button><div class="c-st"><button class="c-coin" data-f="place" data-p="guide:ranks" aria-label="${c} coins"><span class="ci sm"></span><b>${c}</b></button>${bt ? `<button class="c-bat b-${bt.st}" data-f="place" data-p="guide:battery" aria-label="Battery: ${BN[bt.st]}. ${batNote(bt)}"><i style="--v:${Math.max(6, Math.round(bt.fill * 100))}%"></i><b>${bt.paused ? "⏸ " : ""}${BN[bt.st]}</b></button>` : ""}${extra || ""}</div></div>`;
  }
  function camp(fromPop) {
    X.JR.leave();
    if (fromPop) cur = "camp"; else nav("camp");
    g.clear(); g.show("title", "s-camp", "camp"); g.quiet(0.7);
    const n = nowCh();
    $("#camp").innerHTML = bar(`${fsBtn("c-gear")}<button class="c-gear" data-f="set" aria-label="Settings">⚙</button><button class="line c-exit" data-f="exit">✕ Exit<span class="x-c"> to course</span></button>`) + `${news() ? `<p class="c-news top" role="status">${news()}</p>` : ""}<div class="c-logo">${ART.logo()}</div>
      <div class="c-go">${news() ? `<p class="c-news" role="status">${news()}</p>` : ""}<button class="c-journey" data-f="map"><span>Journey</span><small>World Map · ${CH.length} chapters</small><small class="c-nx">${prog()[n].open ? `${coins() ? "Continue" : "Start"}: Chapter ${n + 1}` : "No chapter is open yet"}</small></button>
      <div class="c-pl">${[["hall", "Hall of Legends"], ["ward", "Wardrobe"], ["guide", "Guide"]].map(([k, t]) => `<button class="c-p" data-f="place" data-p="${k}">${ic[k]}<span>${t}</span></button>`).join("")}</div></div>`;
    focus("#camp .c-journey");
  }
  // the camp picture on the canvas: evening, tent, fire, the hero
  const CAMP = {};
  const tentSvg = `<path d="M8 128L92 14l92 114z" fill="#1f6f74" stroke="#132544" stroke-width="4" stroke-linejoin="round"/><path d="M92 14L66 128h52z" fill="#0c2333"/><path d="M92 14L52 128h14zM92 14l26 114h14z" fill="#2c9c98"/><path d="M92 14L22 110M92 14l70 96" stroke="#ffd84d" stroke-width="3"/><path d="M92 14V-4" stroke="#7a5a3c" stroke-width="5"/><path d="M92 -8h34l-9 9 9 9H92z" fill="#ffd84d" stroke="#132544" stroke-width="2.500" stroke-linejoin="round"/><path d="M98 1h5l3-6 5 11 4-7h4" stroke="#132544" stroke-width="2" fill="none"/><circle cx="36" cy="104" r="11" fill="#fff8e2" stroke="#132544" stroke-width="3"/><path d="M29 106a7 7 0 0 1 14 0" stroke="#132544" stroke-width="1.800" fill="none"/><path d="M36 106l4-7" stroke="#d1382c" stroke-width="2.400"/>`;
  const logsSvg = `<g stroke="#2a1a14" stroke-width="3" stroke-linejoin="round"><path d="M6 30l46-16 5 9-46 17z" fill="#7a4c2a"/><path d="M74 30L28 14l-5 9 46 17z" fill="#8d5a33"/></g><g fill="#6a6480" stroke="#2a2440" stroke-width="2.500"><ellipse cx="6" cy="39" rx="9" ry="6"/><ellipse cx="26" cy="43" rx="9" ry="6"/><ellipse cx="54" cy="43" rx="9" ry="6"/><ellipse cx="74" cy="39" rx="9" ry="6"/></g>`;
  function loaded() {
    const A = g.A; standPic = A.hero_stand.toDataURL(); runPic = A.hero[2].toDataURL();
    J.pic(J.box(0, -16, 192, 152, tentSvg), 192, 152, 2).then((c) => { CAMP.tent = c; }); J.pic(J.box(-6, 0, 92, 52, logsSvg), 92, 52, 2).then((c) => { CAMP.logs = c; });
    document.querySelectorAll("img[data-h]").forEach((i) => { i.src = i.dataset.h === "run" ? runPic : standPic; });
  }
  const pic = (k) => `<img data-h="${k}" src="${(k === "run" ? runPic : standPic) || "data:,"}" alt="">`;
  function drawCamp(cx, o) {
    const { W, T, light, A, port } = o, gx = port ? W * 0.5 : W * 0.31, gy = o.hl.y + 14, f = 1 + Math.sin(T * 9) * 0.05 + Math.sin(T * 23) * 0.04;
    cx.fillStyle = "rgba(12,14,58,.5)"; cx.fillRect(-20, -400, W + 40, 800);
    const gl = cx.createRadialGradient(gx, gy - 20, 8, gx, gy - 20, 230 * f); gl.addColorStop(0, "rgba(255,190,90,.62)"); gl.addColorStop(0.45, "rgba(255,140,60,.24)"); gl.addColorStop(1, "rgba(255,140,60,0)"); cx.fillStyle = gl; cx.fillRect(gx - 260, gy - 270, 520, 420);
    const tx = gx - (port ? 168 : 190), ty = o.hl.y - 152 - 22; if (CAMP.tent) { o.shadow(tx + 96, ty + 146, 88); cx.drawImage(CAMP.tent, tx, ty, 192, 152); }
    const hx = gx + (port ? 78 : 84), hy = o.hl.y + 6, bt = JS.battery(), bs = bt ? bt.st : "";      // the hero stands by the fire
    if (bs === "charged") { const r = cx.createRadialGradient(hx, hy - 62, 8, hx, hy - 62, 104); r.addColorStop(0, "rgba(255,216,77,.5)"); r.addColorStop(1, "rgba(255,216,77,0)"); cx.fillStyle = r; cx.fillRect(hx - 110, hy - 170, 220, 220); }
    o.shadow(hx, hy, 28); cx.save(); cx.translate(hx, 0); cx.scale(-1, 1); o.hero(0, hy + Math.sin(T * 2.4) * 1.3, 1.06, A.hero_stand, 1, 0); cx.restore();
    o.shadow(gx, gy + 12, 48); if (CAMP.logs) cx.drawImage(CAMP.logs, gx - 46, gy - 26, 92, 52);
    cx.save(); cx.translate(gx, gy + 2); [[1, "#ff7a2a"], [0.68, "#ffb52e"], [0.38, "#fff0a0"]].forEach(([k, c], i) => { const w = 25 * k, h = 70 * k * f, s = (n) => Math.sin(T * (6 + n) + n * 2 + i) * 5 * k; cx.fillStyle = c; cx.globalAlpha = 0.92; cx.beginPath(); cx.moveTo(-w, 0); cx.bezierCurveTo(-w * 1.2, -h * 0.4, -w * 0.3 + s(1), -h * 0.5, s(2), -h); cx.bezierCurveTo(w * 0.3 + s(3), -h * 0.55, w * 1.2, -h * 0.4, w, 0); cx.quadraticCurveTo(0, 10 * k, -w, 0); cx.fill(); });
    if (!light && !reduce) for (let i = 0; i < 9; i++) { const k = (T * 0.4 + i / 9) % 1; cx.globalAlpha = (1 - k) * 0.9; cx.fillStyle = "#ffcf6b"; cx.beginPath(); cx.arc(Math.sin(T * 1.7 + i * 2.4) * 16 * (0.4 + k), -40 - k * 130, 2 * (1 - k * 0.6), 0, 7); cx.fill(); }
    cx.restore(); cx.globalAlpha = 1;
    if (bs === "flat") { cx.fillStyle = "#dfe9ff"; cx.textAlign = "left"; [0, 1, 2].forEach((i) => { const k = reduce ? i / 3 : (T * 0.35 + i / 3) % 1; cx.globalAlpha = reduce ? 1 : Math.min(1, (1 - k) * 2); cx.font = `800 ${16 + i * 3}px "Exo 2", sans-serif`; cx.fillText("z", hx - 46 - k * 14, hy - 112 - k * 34); }); cx.globalAlpha = 1; }
    if (A.volt) cx.drawImage(A.volt, hx + 26 + Math.sin(T * 1.6) * 5, hy - 156 + Math.sin(T * 2.7) * 5, 54, 52);
  }

  /* ---------- the rooms (rooms.js) ---------- */
  function place(k) { nav("place"); g.show("title", "s-place", "camp"); X.JR.open(k); }
  function settings() {
    const o = $("#over"), sw = (id, t, on) => `<button class="s-sw" data-f="${id}" role="switch" aria-checked="${on}"><span>${t}</span><i></i></button>`;
    o.innerHTML = `<div class="card st" role="dialog" aria-modal="true" aria-label="Settings"><h2>Settings</h2><div class="btns">${sw("mus", "Music", g.mus)}<label class="s-vol"><span>Music volume</span><input type="range" id="sVol" min="0" max="100" step="5" value="${Math.round(g.vol * 100)}"></label>${sw("sfx", "Sound effects", g.snd)}${canFs ? sw("fulls", touch ? "Full screen" : "Full screen (F)", !!fsEl()) : ""}${JS.isLec ? `${sw("asstu", "Preview as a student", JS.asStu)}<p class="dm" style="margin:0">Your plays are never counted.</p>` : ""}<button class="big" data-f="close">Done</button></div></div>`;
    o.hidden = false; $("#sVol").oninput = (e) => { g.sound(g.snd, g.mus, e.target.value / 100); g.quiet(0.7); }; focus("#over .s-sw");
  }

  /* ---------- world map ---------- */
  const INS = {   // the instrument on each castle
    0: '<circle r="13" fill="#fff8e2" stroke="#1b2a4a" stroke-width="3"/><path d="M-8 2a8 8 0 0 1 16 0" fill="none" stroke="#1b2a4a" stroke-width="2"/><path d="M0 4L5 -7" stroke="#d1382c" stroke-width="3" stroke-linecap="round"/>',
    1: '<rect x="-11" y="-11" width="22" height="22" rx="3" fill="#14322f" stroke="#1b2a4a" stroke-width="3"/><path d="M-16 -5h5M-16 5h5M11 -5h5M11 5h5M-5 -16v5M5 -16v5M-5 11v5M5 11v5" stroke="#ffd84d" stroke-width="3"/><circle r="4" fill="#38e1c9"/>',
    2: '<circle r="13" fill="#3d2413" stroke="#1b2a4a" stroke-width="3"/><circle r="3" fill="#ffd84d"/><path d="M-5 -5a7 7 0 0 0 0 10M5 -5a7 7 0 0 1 0 10M-8 -8a11.500 11.500 0 0 0 0 16M8 -8a11.500 11.500 0 0 1 0 16" stroke="#ffd84d" stroke-width="2" fill="none"/>',
    3: '<path d="M0 -15L15 0L0 15L-15 0Z" fill="#fff1e6" stroke="#1b2a4a" stroke-width="3" stroke-linejoin="round"/><path d="M-9 0h18" stroke="#d1382c" stroke-width="2"/><circle r="4" fill="#ffd84d" stroke="#1b2a4a" stroke-width="2"/>',
    4: '<path d="M-12 -14L15 0L-12 14Z" fill="#eaf1ff" stroke="#1b2a4a" stroke-width="3" stroke-linejoin="round"/><path d="M-8 -5h5M-8 5h5M-5.500 2.500v5" stroke="#1b2a4a" stroke-width="2"/>',
    5: '<rect x="-15" y="-13" width="30" height="26" rx="4" fill="#0d2a38" stroke="#1b2a4a" stroke-width="3"/><path d="M-11 8h5V3h5V-2h5V-7h7" fill="none" stroke="#8dffef" stroke-width="2.600"/>',
    6: '<circle r="14" fill="#fff" stroke="#1b2a4a" stroke-width="3"/><circle r="9" fill="none" stroke="#d1382c" stroke-width="3"/><circle r="3.500" fill="#d1382c"/><path d="M0 -17v8M0 9v8M-17 0h8M9 0h8" stroke="#1b2a4a" stroke-width="2.400"/>'
  };
  function castle(i, st) {
    const [w, d, f] = CH[i].c, fl = st.done ? hero.color || "#0b6e6e" : "#d23c4f", tw = (x, y, ww, h, r) => `<rect x="${x}" y="${y}" width="${ww}" height="${h}" fill="${w}" stroke="#1b1538" stroke-width="3"/><path d="M${x - 5} ${y}L${x + ww / 2} ${y - r}L${x + ww + 5} ${y}Z" fill="${d}" stroke="#1b1538" stroke-width="3" stroke-linejoin="round"/><rect x="${x + ww / 2 - 3}" y="${y + 10}" width="6" height="11" rx="3" fill="${st.open ? "#ffe08a" : "#22183f"}"/>`;
    return `<svg viewBox="0 0 120 124" aria-hidden="true"><ellipse cx="60" cy="112" rx="54" ry="10" fill="rgba(10,10,40,.28)"/>${tw(12, 58, 22, 52, 26)}${tw(86, 58, 22, 52, 26)}<path d="M26 66h8v-6h9v6h9v-6h16v6h9v-6h9v6h8v46H26z" fill="${d}" stroke="#1b1538" stroke-width="3" stroke-linejoin="round"/>${tw(44, 42, 32, 44, 30)}<path d="M48 112V98a12 12 0 0 1 24 0v14z" fill="${st.open ? "#2a1640" : "#150d2c"}" stroke="#1b1538" stroke-width="3"/>${st.open ? `<path d="M52 112V99a8 8 0 0 1 16 0v13z" fill="${f}" opacity=".5"/>` : ""}<g transform="translate(60 76) scale(.82)">${INS[i]}</g>${st.open ? `<path d="M60 13V-4" stroke="#5a3c22" stroke-width="4" transform="translate(0 4)"/><path class="m-flag" d="M60 1q10-5 18 0t16 0v14q-8 5-16 0t-18 0z" fill="${fl}" stroke="#1b1538" stroke-width="2.500"/>` : ""}</svg>`;
  }
  const cat = (p, close) => { const n = p.length, at = (i) => (close ? p[(i + n) % n] : p[clamp(i, 0, n - 1)]); let d = `M${p[0]}`; for (let i = 0; i < (close ? n : n - 1); i++) { const a = at(i - 1), b = at(i), c = at(i + 1), e = at(i + 2); d += `C${(b[0] + (c[0] - a[0]) / 6).toFixed(1)} ${(b[1] + (c[1] - a[1]) / 6).toFixed(1)} ${(c[0] - (e[0] - b[0]) / 6).toFixed(1)} ${(c[1] - (e[1] - b[1]) / 6).toFixed(1)} ${c[0]} ${c[1]}`; } return d + (close ? "Z" : ""); };
  const L = {   // land and castles: landscape (1120 × 430) and portrait (400 × 1080, Chapter 1 at the bottom)
    land: { w: 1120, h: 430, pts: [[128, 296], [272, 190], [420, 300], [570, 176], [720, 292], [868, 176], [1010, 270]], camp: [40, 352], blob: [[14, 330], [44, 226], [150, 104], [300, 62], [430, 112], [540, 52], [690, 54], [780, 108], [890, 54], [1030, 88], [1104, 210], [1094, 320], [990, 372], [850, 330], [760, 386], [610, 392], [480, 358], [360, 394], [200, 366], [84, 394]] },
    port: { w: 400, h: 1080, pts: [[128, 910], [272, 790], [128, 660], [274, 530], [130, 405], [272, 280], [138, 160]], camp: [250, 1010], blob: [[200, 1064], [90, 1034], [42, 930], [56, 800], [34, 680], [58, 540], [36, 400], [62, 260], [90, 130], [190, 56], [300, 96], [352, 210], [346, 330], [366, 470], [344, 620], [364, 760], [346, 900], [326, 1030]] }
  };
  let mapK = null, sel = 0, at = -1, walkId = 0;
  function map(open, fromPop, party) {
    if (fromPop) { cur = "map"; } else nav("map");
    g.clear(); g.show("title", "s-map", "none"); g.quiet(0.7);
    sel = open != null ? open : nowCh(); const next = party && CH[sel + 1] ? sel + 1 : sel; if (party) { at = sel; if (prog()[next].open) sel = next; } if (at < 0 || !prog()[at].open) at = sel;
    $("#mapv").innerHTML = `<div class="r-top"><button class="line" data-f="back">← Camp</button><h2>World Map</h2><span class="c-coin"><span class="ci sm"></span><b>${coins()}</b></span>${JS.isLec ? `<button class="line m-demo" data-f="asstu">${JS.asStu ? "Student view" : "Lecturer view"} ⇄</button>` : ""}${fsBtn()}</div><div class="m-box" id="mBox"></div><div class="m-info" id="mInfo" aria-live="polite"></div>`;
    info(); paintMap(); focus(`#mBox [data-c="${sel}"]`);
    if (party) { const m = $("#mBox .m-in"), from = at; m.classList.add("party"); g.FX.rank(); const t = document.createElement("div"); t.className = "m-party"; t.innerHTML = `🏰 Castle conquered!<small>${prog()[next].open && next !== from ? `The fog over Chapter ${next + 1} has cleared.` : "Your flag flies over the castle."}</small>`; $("#mapv").appendChild(t); setTimeout(() => t.remove(), 4200); const s2 = sel; putHero(from); if (s2 !== from) setTimeout(() => { if (cur === "map" && sel === s2) choose(s2); }, reduce ? 50 : 2200); }
  }
  function paintMap() {
    const box = $("#mBox"); if (!box) return; const port = g.isPort(), M = port ? L.port : L.land, cw = box.clientWidth, chh = box.clientHeight; if (!cw || !chh) return;
    const h = port ? M.h : clamp((M.w * chh) / cw, 400, 860), ky = h / M.h, vw = port ? cw : Math.min(cw, (chh * M.w) / h), s = vw / M.w, vh = port ? M.h * s : h * s, y = (v) => v * ky, P = prog(), pts = M.pts.map(([a, b]) => [a, y(b)]), all = [[M.camp[0], y(M.camp[1])], ...pts], r = B.rnd(9);
    mapK = { port, pts, M, h, s };
    const k = nowCh(), seg = all.slice(0, -1).map((p, i) => { const a = all[Math.max(0, i - 1)], c = all[i + 1], e = all[Math.min(all.length - 1, i + 2)]; return `M${p}C${p[0] + (c[0] - a[0]) / 5} ${p[1] + (c[1] - a[1]) / 5} ${c[0] - (e[0] - p[0]) / 5} ${c[1] - (e[1] - p[1]) / 5} ${c}`; });
    const decor = []; const free = (x, yy, d) => pts.every((p) => Math.hypot(p[0] - x, (p[1] - 20 - yy) * 1.2) > d);
    const offRoad = (x, yy) => all.slice(0, -1).every((p, i) => { const q = all[i + 1], dx = q[0] - p[0], dy = q[1] - p[1], t = clamp(((x - p[0]) * dx + (yy - p[1]) * dy) / (dx * dx + dy * dy), 0, 1); return Math.hypot(p[0] + dx * t - x, p[1] + dy * t - yy + 8) > 30; });
    const lumps = Array.from({ length: port ? 26 : 34 }, () => { const a = all[Math.floor(r() * all.length)], x = a[0] + (r() - 0.5) * 170, yy = clamp(a[1] + (r() - 0.5) * 170 * ky, 90 * ky, h - 80); return `<ellipse cx="${x.toFixed(0)}" cy="${yy.toFixed(0)}" rx="${(26 + r() * 36).toFixed(0)}" ry="${(8 + r() * 10).toFixed(0)}" fill="${r() < 0.5 ? "#fff" : "#12304a"}" opacity=".09"/>`; }).join("");
    // small things on the land, changing with the region
    for (let i = 0, n = 0; i < 260 && n < (port ? 34 : 46); i++) {
      const j = Math.floor(r() * all.length), b = all[j], x = b[0] + (r() - 0.5) * (port ? 260 : 190), yy = b[1] + (r() - 0.5) * (port ? 120 : 210) * ky, lim = port ? x > 66 && x < 336 && yy > 80 && yy < 1040 : x > 60 && x < 1075 && yy > y(120) && yy < y(365);
      if (!lim || !free(x, yy, port ? 62 : 70) || !offRoad(x, yy)) continue; n++;
      const z = port ? 1 - yy / M.h : x / M.w, kd = r(), sc = 0.2 + r() * 0.1;
      decor.push([yy, z < 0.3 ? (kd < 0.7 ? B.tree(x, yy, sc * 1.25, ["#23665a", "#2f8568", "#7cc98a"]) : `<g transform="translate(${x} ${yy}) scale(.4)">${B.dial(0, -34, 22, "#f0a83a", 34)}</g>`) : z < 0.46 ? (kd < 0.5 ? B.scopeShroom(x, yy, sc * 1.3) : `<g transform="translate(${x} ${yy})"><rect x="-9" y="-12" width="18" height="12" rx="2" fill="#14322f" stroke="#1b2a4a" stroke-width="1.500"/><path d="M-6 0v4M0 0v4M6 0v4M-6 -12v-3M0 -12v-3M6 -12v-3" stroke="#ffd84d" stroke-width="1.800"/></g>`) : z < 0.62 ? `<path d="M${x - 24} ${yy}Q${x - 8} ${yy - 22} ${x + 2} ${yy - 8}Q${x + 12} ${yy - 18} ${x + 26} ${yy}Z" fill="#c98a52" opacity=".8"/>` : z < 0.8 ? `<path d="M${x - 18} ${yy}L${x - 2} ${yy - 34}L${x + 16} ${yy}Z" fill="#56608f" stroke="#2c3563" stroke-width="1.500"/><path d="M${x - 8} ${yy - 21}L${x - 2} ${yy - 34}L${x + 5} ${yy - 20}L${x - 1} ${yy - 24}Z" fill="#eef4ff"/>` : `<path d="M${x - 7} ${yy}L${x - 11} ${yy - 16}L${x} ${yy - 34}L${x + 9} ${yy - 15}L${x + 6} ${yy}Z" fill="#b78bff" stroke="#4d2d6d" stroke-width="1.500"/><path d="M${x} ${yy - 34}L${x - 2} ${yy}" stroke="#eadcff" stroke-width="1.500"/>`]);
    }
    const waves = Array.from({ length: port ? 22 : 30 }, () => { const x = r() * M.w, yy = r() * h; return `<path d="M${x} ${yy}q6-5 12 0t12 0" fill="none" stroke="#5fb3d4" stroke-width="2" opacity=".4"/>`; }).join("");
    const blob = cat(M.blob.map(([a, b]) => [a, y(b)]), true), gd = port ? 'x1="0" y1="1" x2="0" y2="0"' : 'x1="0" y1="0" x2="1" y2="0"';
    box.innerHTML = `<div class="m-in${!port && vw < 1000 ? " nar" : ""}${!port && vh < 300 ? " low" : ""}" style="width:${vw}px;height:${vh}px"><svg class="m-svg" viewBox="0 0 ${M.w} ${h}" aria-hidden="true"><defs><linearGradient id="mL" ${gd}><stop offset="0" stop-color="#5fae72"/><stop offset=".24" stop-color="#58a884"/><stop offset=".36" stop-color="#4f9c96"/><stop offset=".5" stop-color="#dcae76"/><stop offset=".64" stop-color="#a08a9c"/><stop offset=".76" stop-color="#b9cbe6"/><stop offset=".9" stop-color="#8f7fc4"/><stop offset="1" stop-color="#7a5ab0"/></linearGradient></defs>${waves}<path d="${blob}" fill="#0a2a4a" opacity=".5" transform="translate(0 14)"/><path d="${blob}" fill="#7b5a3e" transform="translate(0 8)"/><path d="${blob}" fill="url(#mL)" stroke="#f3e0b4" stroke-width="5"/><path d="${blob}" fill="none" stroke="#fff" stroke-opacity=".25" stroke-width="16" stroke-linejoin="round"/>${lumps}${decor.sort((a, b) => a[0] - b[0]).map((d) => d[1]).join("")}${seg.map((d, i) => `<path d="${d}" fill="none" stroke="#6b4a2c" stroke-opacity=".55" stroke-width="15" stroke-linecap="round"/>`).join("")}${seg.map((d, i) => `<path d="${d}" fill="none" stroke="${i <= k ? "#ffe9a8" : "#d9cbb4"}" stroke-opacity="${i <= k ? 1 : 0.75}" stroke-width="9" stroke-linecap="round"/>`).join("")}${seg.map((d, i) => `<path id="sg${i}" d="${d}" fill="none" stroke="${i <= k ? "#e08a00" : "#a08d70"}" stroke-width="2.500" stroke-dasharray="3 10" stroke-linecap="round"/>`).join("")}<g transform="translate(${M.camp[0] - 22} ${y(M.camp[1]) - 30}) scale(.26)">${tentSvg}</g></svg>${CH.map((c, i) => {
      const st = P[i], w = (port ? 0.27 : 0.112) * vw * (i === k ? 1.06 : 1), x = pts[i][0] * s, yy = pts[i][1] * s;
      return `<button class="m-c${!st.open ? " fog" : st.done ? " done" : " now"}" data-c="${i}" style="left:${x}px;top:${yy}px;width:${w}px" aria-label="Chapter ${i + 1}, ${c.t}${st.open ? (st.done ? ", conquered" : ", open") : `, locked: ${st.lock}`}">${castle(i, st)}${st.open ? "" : '<span class="m-fog"></span><span class="m-lock">🔒</span>'}<span class="m-pl"><b>Chapter ${i + 1}</b><span>${c.t}</span><small>${!st.open ? st.lock : st.done ? `★ ${st.stars} of 9 · Conquered` : st.coins ? "In progress" : "Open now"}</small></span></button>`;
    }).join("")}<span class="m-hero" id="mHero">${pic("stand")}</span></div>`;
    putHero(at); pickCss(); if (port) { const t = pts[sel][1] * s - chh * 0.55; box.scrollTop = t; }
  }
  const spot = (i) => { const p = mapK.pts[i], w = (mapK.port ? 0.27 : 0.112) * mapK.M.w; return mapK.port ? [p[0] + (p[0] > 200 ? 0.62 : -0.62) * w, p[1] + w * 0.16] : [p[0] - w * 0.5, p[1] + w * 0.16]; };
  function setHero(x, y) { const m = $("#mHero"); if (m) { m.style.left = x * mapK.s + "px"; m.style.top = y * mapK.s + "px"; m.style.width = clamp((mapK.port ? 0.2 : 0.075) * mapK.M.w * mapK.s, 46, 92) + "px"; } }
  function putHero(i) { if (mapK) setHero(...spot(i)); }
  const pickCss = () => document.querySelectorAll(".m-c").forEach((b) => b.setAttribute("aria-pressed", +b.dataset.c === sel));
  function choose(i) {
    sel = i; pickCss(); info(); g.beep(560, 0.08, "triangle", 0.06); if (mapK.port) $("#mBox").scrollTo({ top: mapK.pts[i][1] * mapK.s - $("#mBox").clientHeight * 0.55, behavior: reduce ? "auto" : "smooth" }); if (!prog()[i].open) return;
    const id = ++walkId, dir = Math.sign(i - at); if (!dir) return; if (reduce) { at = i; putHero(i); return; }
    const m = $("#mHero"); m.classList.add("walk"); m.classList.toggle("left", mapK.pts[i][0] < mapK.pts[at][0]); m.querySelector("img").src = runPic;
    let a = at; const step = () => { if (id !== walkId || cur !== "map") return; if (a === i) { m.classList.remove("walk"); m.querySelector("img").src = standPic; return; }
      const n = a + dir, ps = $("#sg" + Math.max(a, n)), len = ps.getTotalLength(), A0 = spot(a), A1 = spot(n), t0 = performance.now(), D = 620; m.classList.toggle("left", mapK.pts[n][0] < mapK.pts[a][0]);
      const fr = (t) => { if (id !== walkId || cur !== "map" || !$("#mHero")) return; const k = clamp((t - t0) / D, 0, 1), p = ps.getPointAtLength(len * (dir > 0 ? k : 1 - k)), b0 = mapK.pts[a], b1 = mapK.pts[n]; setHero(p.x + (A0[0] - b0[0]) * (1 - k) + (A1[0] - b1[0]) * k, p.y + (A0[1] - b0[1]) * (1 - k) + (A1[1] - b1[1]) * k); if (k < 1) requestAnimationFrame(fr); else { a = at = n; step(); } }; requestAnimationFrame(fr); };
    step();
  }
  function info() {
    const c = CH[sel], st = prog()[sel], e = $("#mInfo"); if (!e) return;
    e.innerHTML = `<div class="m-t"><small>Chapter ${sel + 1}</small><b>${c.t}</b></div><div class="m-s">${!st.open ? `<span>${st.why}</span>${st.coins ? `<span class="gd">★ ${st.stars}</span> <span>best ${st.coins} coins, kept</span>` : ""}` : st.done ? `<span class="ok">🏰 Conquered</span> <span class="gd">★ ${st.stars} of 9</span> <span>best ${st.coins} coins</span>` : (st.coins ? `<span class="gd">★ ${st.stars}</span> <span>best ${st.coins} coins</span>` : `<span>${c.boss} rules this castle.</span>`)}</div>${st.open ? `<button class="big" data-f="road">${st.done ? "Visit" : "Enter"} Chapter ${sel + 1} →</button>` : `<button class="big" disabled>🔒 Locked</button>`}`;
  }

  /* ---------- chapter road ---------- */
  const vign = (th, i, k, open) => `<span class="r-art">${J.thumb(th).map((u, n) => `<img class="l${n}" src="${u}" alt="" draggable="false">`).join("")}${k === 2 ? `<span class="r-keep">${castle(i, { open })}</span>` : ""}</span>`;
  function road(fromPop) {
    JS.flush();
    if (fromPop === true) cur = "road"; else nav("road");
    g.clear(); g.show("title", "s-road", "view"); g.quiet(0.7); cancelCount();
    const i = sel, c = CH[i], st = prog()[i], w = g.WS[i], sts = (c.st || []).map((x, k) => { const no = st.open ? JS.station(w, k) : st.lock; return { x, k, no, done: BEST(i, k).done, open: !no, sv: no ? null : g.SAVED(i, k) }; }), nx = sts.findIndex((s) => s.open && !s.done);
    $("#roadv").innerHTML = `<div class="r-top"><button class="line" data-f="back">← World map</button><h2>Chapter ${i + 1} <small>The road to ${c.boss}'s castle</small></h2><a class="line r-notes" href="chapter-${i + 1}.html">📘 Chapter ${i + 1} notes</a>${fsBtn()}</div>
      <div class="r-list">${sts.map(({ x: [pl, key, kind, wk], k, done, open, sv, no }) => {
        const en = EN[key], b = BEST(i, k), stars = b.stars;
        return `<article class="${open ? "" : "fog"}${k === nx ? " nx" : ""}${k ? "" : " st"}"><div class="r-pic">${vign(kind, i, k, open)}${open ? `<svg class="r-en" viewBox="${en.boss ? "-170 -250 340 268" : "-130 -232 260 250"}" aria-hidden="true">${en.svg}</svg>` : '<span class="r-fog"></span><span class="m-lock">🔒</span>'}${k === nx ? `<span class="r-hero">${pic("stand")}</span>` : ""}</div><b>${pl}</b><p>${open ? `<span class="r-e">${en.name}</span><small>${wk}</small>` : `<span>${no === "before" && k ? `Defeat ${EN[c.st[k - 1][1]].name} first` : no}</span>`}</p><p class="r-res">${done ? `${"★".repeat(stars)}${"☆".repeat(3 - stars)}<small>Best ${b.ans + b.path} coins: answers ${b.ans} + path ${b.path}</small>` : open ? (sv ? "In progress" : "Not played yet") : ""}</p>${open ? `<button class="big" data-f="st" data-k="${k}">${sv ? `Continue<small>Question ${sv.leg + 1} · ${sv.hearts} ♥ · ${sv.ans + Math.floor(Math.min(60, sv.bank) / 3)} coins</small>` : done ? "Play again" : "Start"}</button>${sv ? `<button class="r-over" data-f="fresh" data-k="${k}">Start over</button>` : ""}` : '<button class="big" disabled>🔒 Locked</button>'}</article>`;
      }).join("")}</div><p class="w-tip" id="rTip" aria-live="polite"></p>`;
    focus(`#roadv article.nx .big`);
  }
  function station(k, over) {
    if (over) g.drop(sel, k); play(sel, k);
  }
  let loadingSt = false;
  function play(c, k) { if (loadingSt) return; loadingSt = true; sel = c; const t = $("#rTip"); if (t) t.textContent = g.A.T[g.STAS[c][k].theme] ? "" : "Loading the place…"; g.station(c, k).then(() => { loadingSt = false; go(() => ready()); }); }

  /* ---------- Ready: nothing moves until the student says so ---------- */
  function ready() {
    cancelCount(); $("#over").hidden = true; nav("play"); g.clear(); sel = g.ci; const sv = g.SAVED(g.ci, g.si); g.newGame(sv); const A0 = g.STAS[g.ci][g.si], E0 = EN[A0.key]; g.show("ready", "s-ready", "none"); g.quiet(0.5); $("#rdy").innerHTML = "";
    g.turned(() => {
      if (cur !== "play" || g.state !== "ready") return; g.show("ready", "s-ready", "none");
      const ctl = touch ? `<span class="g-ph"><em></em></span><b>Swipe up or down, or tap ▲ ▼</b>` : `<span class="g-keys"><span class="g-key">↑</span><span class="g-key">↓</span></span><b>Press ↑ ↓, or click above or below the hero${canFs ? "<br>F: full screen" : ""}</b><span class="g-mouse"></span>`;
      $("#rdy").innerHTML = `<div class="y-card"><h2>Ready?</h2><p class="y-sub">${A0.place} · ${sv ? `question ${sv.leg + 1} of ${g.S.n}, ${sv.hearts} ♥` : `face ${E0.name}`}</p><div class="y-g"><span class="y-demo" aria-hidden="true"><i></i><i></i><em class="y-ob"></em><em class="y-co"></em>${pic("run")}</span><div class="y-c">${ctl}</div></div><p class="y-f"><span class="ci sm"></span>3 small coins = 1 coin · avoid the obstacles</p><button class="big" data-f="go">${sv ? "Continue" : "Let's go!"}</button><button class="y-back" data-f="back">‹ Back</button></div>`;
      focus("#rdy .big");
    });
  }
  function letsGo() { full(); g.quiet(1); $("#rdy").innerHTML = ""; if (document.activeElement) document.activeElement.blur(); if (g.S.fight) { g.resumeFight(); return; } count(() => { H.pose = null; g.startRun(); }, () => ready(), () => { H.pose = "cheer"; }); }
  /* ---------- share card (the same card as today's game) ---------- */
  function share(w) {
    const st = g.STAS[w.ci][w.si], E0 = EN[st.key], c = g.allCoins(), rk = ART.rankOf(c);
    shareCard({ kind: "win", hero, tier: g.tier(), name: hero.name || JS.nick() || "Player", rank: rk, rankName: ART.RANKS[rk].n, coins: w.tot, where: `CHAPTER ${w.ci + 1} · STATION ${w.si + 1}${w.si === 2 ? " · BOSS" : ""}`, title: `I defeated ${E0.name}!`, enemySvg: E0.svg, enemyScale: E0.scale || 1, stars: "★".repeat(w.st) + "☆".repeat(3 - w.st), extra: w.si === 2 ? "Boss defeated" : `${w.firsts}/${w.n} first try` }, "Share Your Win", `I defeated ${E0.name} in INSTRUMENTA: Legends, created by Ts. Dr. Zamri Zahir! Can you beat my score? #INSTRUMENTALegends #UniMAP`);
  }
  function shareCard(d, title, text) {
    const o = $("#over"), card = ART.card(d);
    o.innerHTML = '<div class="card sh" role="dialog" aria-modal="true" aria-label="Share your card"><div class="sh-im"><p>Making your card…</p></div><div class="sh-t"><h2>' + title + '</h2><div class="btns"><button class="big" id="shGo" disabled>📤 Share</button><button class="line" id="shSave" disabled>⬇ Save image</button><button class="line" data-o="hide">Close</button></div><p class="w-tip" id="shTip" aria-live="polite"></p></div></div>'; o.hidden = false;
    const im = new Image(); im.onerror = () => { $("#shTip").textContent = "The card could not be made."; };
    im.onload = () => { const k = document.createElement("canvas"); k.width = 1080; k.height = 1920; k.getContext("2d").drawImage(im, 0, 0, 1080, 1920); k.toBlob((b) => { if (!b || !$("#shGo")) return; const u = URL.createObjectURL(b), f = new File([b], "INSTRUMENTA-Legends.png", { type: "image/png" }); $(".sh-im").innerHTML = `<img src="${u}" alt="Your card">`; const S = $("#shGo"), D = $("#shSave"); S.disabled = D.disabled = false; S.onclick = async () => { try { if (navigator.canShare && navigator.canShare({ files: [f] })) await navigator.share({ files: [f], text }); else if (navigator.share) await navigator.share({ text }); else $("#shTip").textContent = "Sharing is not available here. Use Save image."; } catch (e) { /* closed */ } }; D.onclick = () => { const a = document.createElement("a"); a.href = u; a.download = f.name; a.click(); $("#shTip").textContent = "Saved."; }; }, "image/png"); };
    im.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(card);
  }
  let cId = 0, cT = [], hidF = null;
  function cancelCount() { cId++; cT.forEach(clearTimeout); cT = []; $("#cnt").hidden = true; G.classList.remove("counting"); }
  function count(done, hid, atGo) {   // "Ready… Go!"; leaving the page during it goes back to the screen before
    cancelCount(); hidF = hid; const id = cId, c = $("#cnt"), T = (ms, f) => cT.push(setTimeout(() => { if (id !== cId) return; if (document.hidden) { cancelCount(); hid(); return; } f(); }, ms)), say = (t, cls) => { c.className = "cnt"; void c.offsetWidth; c.textContent = t; c.className = "cnt " + cls; c.hidden = false; };
    G.classList.add("counting"); say("Ready…", "a"); g.beep(520, 0.14, "triangle", 0.11); T(430, () => g.beep(520, 0.14, "triangle", 0.11));
    T(860, () => { say("Go!", "b"); g.beep(1040, 0.34, "triangle", 0.13); if (atGo) atGo(); }); T(1380, () => { cancelCount(); done(); });
  }

  /* ---------- taps and keys ---------- */
  function click(b) {
    if (b.dataset.r && X.JR.click(b)) return true; const f = b.dataset.f; if (b.dataset.c != null) { choose(+b.dataset.c); return true; }
    if (!f) return false; if (f !== "go" && f !== "enter") g.beep(640, 0.06, "sine", 0.04);
    if (f === "enter") enter(); else if (f === "map") go(() => map()); else if (f === "back") { if (cur === "place" && X.JR.guard(() => go(() => camp()))) return true; go(back); } else if (f === "place") go(() => place(b.dataset.p)); else if (f === "road") go(() => { at = sel; road(); });
    else if (f === "st") station(+b.dataset.k); else if (f === "fresh") station(+b.dataset.k, true); else if (f === "go") letsGo(); else if (f === "set") settings(); else if (f === "close") { $("#over").hidden = true; focus("#camp [data-f=set]"); }
    else if (f === "mus") { g.sound(g.snd, !g.mus); g.quiet(0.7); b.setAttribute("aria-checked", g.mus); } else if (f === "sfx") { g.sound(!g.snd, g.mus); g.quiet(0.7); b.setAttribute("aria-checked", g.snd); }
    else if (f === "fulls" || f === "fs") toggleFs();
    else if (f === "asstu") { JS.asStu = !JS.asStu; at = -1; if (cur === "map") map(); else b.setAttribute("aria-checked", JS.asStu); }
    else if (f === "signin") JS.A.signIn(); else if (f === "retry") JS.retry(); else if (f === "reload") location.reload();
    else if (f === "exit") { JS.flush(); let u = "index.html"; try { const r = new URL(/\/missions\.html/.test(document.referrer) ? sessionStorage.getItem("nmkj-from") || "" : document.referrer); if (r.origin === location.origin && r.pathname !== location.pathname && !/\/missions\.html$/.test(r.pathname)) u = r.href; } catch (e) { /* opened directly */ } want = false; setFs(false); location.href = u; }
    return true;
  }
  function key(e) {
    if (cur === "open") { if (!$(".o-tap")) return false; if (e.key === "Enter" || e.key === " ") { e.preventDefault(); enter(); } return true; }
    if (!$("#over").hidden && g.state === "title") { if (e.key === "Escape") { $("#over").hidden = true; if (cur === "camp") focus("#camp [data-f=set]"); } return true; }
    if (cur === "map" && /^Arrow(Left|Right)$/.test(e.key)) { e.preventDefault(); choose(clamp(sel + (e.key === "ArrowRight" ? 1 : -1), 0, CH.length - 1)); focus(`#mBox [data-c="${sel}"]`); return true; }
    if (g.state === "title" || g.state === "ready") { if (e.key === "Escape" && cur !== "camp" && !G.classList.contains("counting")) { if (!(cur === "place" && X.JR.guard(() => go(() => camp())))) go(back); } return true; }
    if (G.classList.contains("counting")) { if (e.key === "Escape") g.pause(true); return true; }
    return false;
  }
  let rs = 0;
  function resize() { if (cur === "map") { clearTimeout(rs); rs = setTimeout(() => { if (cur === "map") { walkId++; at = prog()[sel].open ? sel : at; paintMap(); } }, 120); } }
  X.JF = { full, fsBtn, canFs, noFs: () => { want = false; }, yesFs: () => { want = true; full(); }, play, share, shareCard, coins, loaded, drawCamp, camp, map, road, ready, count, cancelCount, click, key, resize, get cur() { return cur; }, get depth() { return depth; } };
  const hb = $("#bPause"); if (canFs) hb.insertAdjacentHTML("beforebegin", fsBtn("h-btn")); fsMark();
  history.replaceState({ jd: 0 }, ""); opening();
  g.boot(gate, () => { if (cur === "open") opening(); });
  // the account's newer records (another device) arrived: draw the screen again
  JS.synced = () => { if (!g.A) return; const h = JS.parse(JS.ls.get("nmk-hero"), null); if (h && String(h.at || "") > String(hero.at || "") && !X.JR.dirty()) { Object.assign(hero, g.HERO0, h); g.redraw().then(loaded); } if (g.state !== "title" || !$("#over").hidden) return; if (cur === "camp") camp(true); else if (cur === "map") map(sel, true); else if (cur === "road") road(true); };
  delete window.JGAME; delete window.JSTORE;
})();
