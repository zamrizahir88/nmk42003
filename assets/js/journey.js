/* INSTRUMENTA Journey, the engine: the run, the fight, the result. The screens around it (opening, camp, world map, chapter road,
   Ready) are in journey-frame.js, the rooms in journey-rooms.js, the records and who may play in journey-store.js.
   Everything on the path is placed by TIME (when it reaches the hero), so every screen size has the same path and the same speed.
   Hearts and answer coins change only in a fight; obstacles take only path coins. Dodge and strike are automatic. */
(function () {
  "use strict";
  const $ = (s) => document.querySelector(s), G = $("#game"), cv = $("#cv"), cx = cv.getContext("2d"), J = window.JArt, MUS = window.NMKLegendsMusic, JS = window.JSTORE, X = {};   // X.JF, X.JR: the screens and the rooms (linked when they load)
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches, touch = matchMedia("(pointer: coarse)").matches || navigator.maxTouchPoints > 0;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = (a, b, k) => a + (b - a) * k, ease = (k) => 1 - Math.pow(1 - clamp(k, 0, 1), 3);
  const HERO0 = { look: "m", hairM: "spiky", hairF: "long", face: "none", head: "none", eyes: "none", hair: "#1f1a17", skin: "#f6d5b5", color: "#0b6e6e", tud: "#e8d6c0", tudS: "bawal", brooch: "none", badge: "none", weapon: "sword", name: "" };
  const hero = Object.assign({}, HERO0, JS.parse(JS.ls.get("nmk-hero"), {}));
  if (touch) G.classList.add("touch");

  const O = { sec: 12 };     // the same run for everyone: 12 seconds, one path, no options (lecturer)
  const LANE = [{ y: 236, s: 0.86 }, { y: 281, s: 0.96 }, { y: 330, s: 1.08 }];
  let A = null, W = 760, VH = 360, K = 1, top = 0, dpr = 1, light = false, state = "title", paused = false, T = 0, last = 0;
  let S = null, scene = "open";   // the journey so far; the picture behind the menu screens: open | camp | none

  /* ---------- the stations and their questions (the real chapter file, the same numbers and rules as the live game) ---------- */
  const STAS = [
    [{ key: "misreadra", theme: "meadow", place: "Misty meadow", wk: "Errors and accuracy" }, { key: "scatterwisp", theme: "forest", place: "Forest of falling meters", wk: "Mean and deviation" }, { key: "nullus", theme: "castle", place: "Castle of Lord Nullus", wk: "Wheatstone bridge" }],
    [{ key: "bootloop", theme: "bay", place: "Boot Bay", wk: "Uploading and programming modes" }, { key: "pinjack", theme: "pins", place: "Pin Harbour", wk: "Inputs and outputs" }, { key: "hydra", theme: "ccity", place: "Castle of the Hydra", wk: "UART, SPI, I²C and wireless" }],
    [{ key: "driftgolem", theme: "dunes", place: "Drifting dunes", wk: "Sensor parameters" }, { key: "mimicrelay", theme: "marsh", place: "Relay marsh", wk: "Sensors and actuators" }, { key: "fluxwarden", theme: "coilkeep", place: "Castle of the Warden", wk: "Resistive, capacitive, inductive" }],
    [{ key: "divvy", theme: "downs", place: "Divider downs", wk: "Dividers and circuits" }, { key: "galvano", theme: "grove", place: "Galvano grove", wk: "The balanced bridge" }, { key: "warlord", theme: "canyon", place: "Castle of the Warlord", wk: "Bridges with sensors" }],
    [{ key: "clipjaw", theme: "cove", place: "Clipper Cove", wk: "Gain and saturation" }, { key: "humbug", theme: "humhill", place: "Humming Hills", wk: "RC filters" }, { key: "overlord", theme: "ampkeep", place: "Castle of the Overlord", wk: "The differential amplifier" }],
    [{ key: "bitbandit", theme: "bazaar", place: "Binary Bazaar", wk: "Bits, codes and resolution" }, { key: "stairgeist", theme: "stairs", place: "Staircase Ruins", wk: "Voltage to code and back" }, { key: "colossus", theme: "icekeep", place: "Castle of the Colossus", wk: "DACs and a full reading" }],
    [{ key: "offsetogre", theme: "moor", place: "Offset Moor", wk: "Why and how we calibrate" }, { key: "slopewyrm", theme: "wyrmhill", place: "Serpent Slopes", wk: "The calibration line" }, { key: "uncalibrator", theme: "truekeep", place: "Castle of the Uncalibrator", wk: "Percent of full scale" }]
  ];
  let WS = [], ci = 0, si = 0;   // the chapter files, the chapter and the station being played
  const ST = () => STAS[ci][si], idOf = (c, k) => (WS[c] ? WS[c].missions[k].id : `w${c + 1}-s${k + 1}`);
  const val = (x, v) => (typeof x === "function" ? x(v) : x), esc = (t) => String(t == null ? "" : t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const seeded = (a) => () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const MI = () => WS[ci].missions[si], ENM = () => J.EN[ST().key], boss = () => si === 2, HMAX = () => (boss() ? 5 : 4);
  const asQ = (q) => { q = String(q).trim(); if (/[?.]$/.test(q) || /\?/.test(q)) return q; const w = q.split(/[\s,]/)[0]; return `What is ${w.length > 2 && /^[A-Z][a-z]/.test(w) ? `the ${q[0].toLowerCase()}${q.slice(1)}` : q}?`; };
  const fmtAns = (x, v) => `${x.ans(v).toFixed(x.dp).replace("-", "−")}${val(x.unit, v) ? ` ${val(x.unit, v)}` : ""}`;
  // right, "almost" (right, but fewer decimal places than asked), "sign" (right size, wrong sign) or not
  function judge(raw, x, v) {
    const n = parseFloat(raw); if (!isFinite(n)) return { err: "Type a number first." };
    const dec = (String(raw).split(".")[1] || "").length, a = x.ans(v), tol = x.fixed ? x.tol : Math.max(Math.abs(a) * 0.01, x.tol || 0);
    if (Math.abs(n - a) <= tol) return { ok: true };
    if (dec < x.dp && Math.abs(n - a) <= 0.5 * 10 ** -dec + tol) return { almost: true };
    if (a !== 0 && Math.abs(n + a) <= tol) return { sign: true };
    return {};
  }
  // question pools: a station with `ask: n` asks n of its steps, picked from the try's seed; steps marked core are always asked
  function stepsOf(m, seed) {
    const n = m.ask && m.ask < m.steps.length ? m.ask : m.steps.length; if (n === m.steps.length) return m.steps;
    const q = seeded(seed + 104729), idx = m.steps.map((x, k) => k), core = idx.filter((k) => m.steps[k].core), rest = idx.filter((k) => !m.steps[k].core);
    for (let k = rest.length - 1; k > 0; k--) { const j = Math.floor(q() * (k + 1)); [rest[k], rest[j]] = [rest[j], rest[k]]; }
    return core.concat(rest.slice(0, Math.max(0, n - core.length))).sort((a, b) => a - b).map((k) => m.steps[k]);
  }
  const code = (t) => esc(t).replace(/\b[A-Za-z]\w*(?:\.\w+)?\([^()]*\);?/g, (x) => (/^(?:pinMode|digital\w+|analog\w+|delay|Serial\w*|SerialBT\S*|WiFi\S*|dacWrite|setup|loop|ledc\w+)/.test(x) || /;$/.test(x) ? `<code>${x}</code>` : x));
  function fresh(seed) {
    const m = MI(), v = m.make(seeded(seed)), rng = seeded(seed + 7919), steps = stepsOf(m, seed), order = steps.map((x) => { if (!x.choice) return null; const o = [...Array(val(x.choice, v).length).keys()]; for (let k = o.length - 1; k > 0; k--) { const j = Math.floor(rng() * (k + 1)); [o[k], o[j]] = [o[j], o[k]]; } return o; });
    return { seed, v, order, steps, n: steps.length };   // path coins are counted in small coins: 3 = 1 coin; bank = finished runs, rs = this run
  }
  const KEEP = ["seed", "leg", "hearts", "ans", "hits", "firsts", "hp", "bank", "tries", "combo", "p2", "got", "off", "fight", "rev"];
  const NEW = (sv) => Object.assign({ leg: 0, hearts: HMAX(), ans: 0, hits: 0, firsts: 0, hp: 1, bank: 0, rs: 0, tries: 0, combo: 0, p2: false, got: [], off: [], fight: false, rev: false }, fresh((sv && sv.seed) || Math.floor(Math.random() * 2147483000) + 1), sv ? KEEP.reduce((o, k) => { o[k] = sv[k]; return o; }, {}) : {});
  const tier = () => JS.tier();   // a conquered castle makes the weapon gold
  const BEST = (c, k) => JS.bestOf(idOf(c, k)), SAVED = (c, k) => (WS[c] ? JS.saved(WS[c].missions[k]) : null);
  const keep = (n) => { if (S) JS.keep(WS[ci], MI(), S, n || 0); }, drop = () => JS.drop(MI());
  const allCoins = () => JS.total();
  const inF = () => state === "fight" || state === "win";   // the fight view (the result screen keeps it)
  const small = () => Math.min(60, S.bank + S.rs), pathC = () => Math.floor(small() / 3), total = () => S.ans + pathC();   // 20 path coins at most

  /* ---------- sound ---------- */
  let ac = null, snd = JS.ls.get("nmk-msnd") !== "0";
  const ctx = () => { if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } } if (ac.state === "suspended") ac.resume(); return ac; };
  function beep(f, d, type, vol, f2, at) { if (!snd) return; const c = ctx(); if (!c) return; const t = c.currentTime + (at || 0), o = c.createOscillator(), g = c.createGain(); o.type = type || "sine"; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(vol || 0.1, t); g.gain.exponentialRampToValueAtTime(0.0008, t + d); o.connect(g).connect(c.destination); o.start(t); o.stop(t + d + 0.02); }
  function noise(d, vol, fq) { if (!snd) return; const c = ctx(); if (!c) return; const n = Math.floor(c.sampleRate * d), b = c.createBuffer(1, n, c.sampleRate), x = b.getChannelData(0); for (let i = 0; i < n; i++) x[i] = (Math.random() * 2 - 1) * (1 - i / n); const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; f.type = "bandpass"; f.frequency.value = fq || 1200; g.gain.value = vol || 0.2; s.connect(f).connect(g).connect(c.destination); s.start(); }
  const FX = { coin: (n) => { beep(880 + (n % 6) * 60, 0.09, "triangle", 0.09); beep(1320 + (n % 6) * 60, 0.14, "triangle", 0.07, null, 0.06); }, hit: () => { noise(0.22, 0.35, 420); beep(190, 0.26, "sawtooth", 0.12, 70); }, lane: () => beep(420, 0.08, "sine", 0.05, 640), dodge: () => noise(0.22, 0.16, 2400), slash: () => { noise(0.18, 0.3, 3000); beep(260, 0.22, "square", 0.08, 900); }, boom: () => { noise(0.35, 0.4, 300); beep(120, 0.4, "sawtooth", 0.14, 40); }, ok: () => [660, 880, 1320].forEach((f, i) => beep(f, 0.16, "triangle", 0.1, null, i * 0.09)), no: () => beep(300, 0.35, "sawtooth", 0.09, 110), laugh: (big) => (big ? [0, 0.12, 0.24, 0.36, 0.48] : [0, 0.13, 0.26]).forEach((t, k) => beep((big ? 520 : 640) - k * 34, 0.1, "triangle", 0.11, (big ? 400 : 520) - k * 34, t)), roar: () => { noise(0.6, 0.3, 260); beep(90, 0.6, "sawtooth", 0.14, 50); }, nooo: () => beep(320, 0.9, "sawtooth", 0.09, 110), combo: (n) => [0, 0.06, 0.12].forEach((t, k) => beep(660 * Math.pow(1.26, k) * (1 + Math.min(n, 6) * 0.06), 0.09, "square", 0.06, null, t)), ko: () => [440, 370, 311, 262].forEach((f, i) => beep(f, 0.3, "triangle", 0.1, null, i * 0.18)), rank: () => [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => beep(f, 0.3, "square", 0.05, null, i * 0.1)), alarm: () => [520, 390, 520].forEach((f, i) => beep(f, 0.15, "square", 0.06, null, i * 0.15)) };

  /* ---------- the path of one run: same for everyone ---------- */
  // 12 small coins (5 in the centre lane) and 3 obstacles (1 in the centre). Lanes change by one at a time, so every coin can be taken.
  const PATHS = [
    { c: [1, 1, 0, 0, 0, 1, 1, 2, 2, 2, 1, 2], o: [[1, 3], [2, 5], [0, 8]] },
    { c: [0, 1, 1, 2, 2, 2, 1, 0, 0, 1, 1, 0], o: [[1, 4], [0, 4.6], [2, 8.5]] },
    { c: [1, 2, 2, 1, 1, 0, 0, 0, 1, 2, 2, 1], o: [[0, 2.4], [1, 6], [2, 6.4]] }
  ];
  const ARTS = { meadow: ["rock", "cable", "box"], forest: ["log", "shroom", "meter"], castle: ["rubble", "spike", "coil"], bay: ["box", "barrel", "cable"], pins: ["chip", "barrel", "cable"], ccity: ["chip", "coil", "spike"], dunes: ["cactus", "boulder", "box"], marsh: ["log", "relay", "shroom"], coilkeep: ["coil", "rubble", "spike"], downs: ["redrock", "resistor", "cactus"], grove: ["log", "resistor", "redrock"], canyon: ["redrock", "spike", "coil"], cove: ["buoy", "barrel", "cable"], humhill: ["hive", "speaker", "rock"], ampkeep: ["resistor", "speaker", "spike"], bazaar: ["box", "ice", "barrel"], stairs: ["steps", "ice", "rubble"], icekeep: ["ice", "chip", "steps"], moor: ["sign", "log", "boulder"], wyrmhill: ["sign", "rock", "meter"], truekeep: ["meter", "spike", "rubble"] };
  function makeRun(leg) {
    const ix = leg + si * 2, pt = PATHS[ix % 3], flip = ix % 6 > 2, L = (l) => (flip ? 2 - l : l), at = (i) => 2.1 + i * 0.78, it = [];
    pt.c.forEach((l, i) => it.push({ k: "co", t: at(i), lane: L(l) }));
    pt.o.forEach(([l, i], j) => it.push({ k: "ob", t: at(i), lane: L(l), art: ARTS[ST().theme][(leg + j) % 3] }));
    return it.sort((a, b) => a.t - b.t);
  }

  /* ---------- layout ---------- */
  function layout() {
    const w = G.clientWidth, h = G.clientHeight, port = h > w;
    if (!w || !h) return;
    const full = state === "win" && $("#win").hidden;   // portrait: the victory scene fills the screen until the result opens
    const sceneH = port && full ? h : port && state === "title" && scene === "camp" ? h * 0.68 : port ? (inF() ? h * (state === "win" ? 0.3 : 0.36) : (state === "run" || state === "ready") && G.classList.contains("touch") ? h * 0.65 : h) : h;
    dpr = Math.min(light ? 1 : 2, window.devicePixelRatio || 1);
    VH = port ? (inF() && !full ? 330 : Math.max(430, (360 * sceneH) / w)) : 360; K = sceneH / VH; W = w / K; top = VH - 360; if (port && inF() && !full) top += 14;
    cv.style.width = w + "px"; cv.style.height = sceneH + "px"; cv.width = Math.round(w * dpr); cv.height = Math.round(sceneH * dpr);
    G.classList.toggle("port", port); placeVolt();
  }
  const heroX = () => (inF() ? fightX(0) : G.classList.contains("port") ? Math.min(84, W * 0.22) : W * 0.2);
  const visW = () => (G.classList.contains("port") ? W : W * 0.47);
  const fightX = (i) => visW() * (i ? (boss() ? 0.66 : 0.73) : boss() ? 0.15 : 0.2);

  /* ---------- particles and floating text ---------- */
  let P = [], F = [], shake = 0, flash = 0;
  const spark = (x, y, n, col, v) => { if (light) n = Math.ceil(n / 3); for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, s = (0.3 + Math.random()) * (v || 120); P.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40, g: 260, l: 0.5 + Math.random() * 0.4, t: 0, r: 2 + Math.random() * 3, col }); } };
  const dust = (x, y) => P.push({ x, y, vx: -60 - Math.random() * 60, vy: -14 - Math.random() * 20, g: -10, l: 0.5, t: 0, r: 3 + Math.random() * 4, col: "rgba(255,236,206,.55)", grow: 10 });
  const float = (x, y, s, col, big) => F.push({ x, y, s, col, t: 0, big });

  /* ---------- the hero and the enemy on the canvas ---------- */
  const H = { lane: 1, y: LANE[1].y, s: LANE[1].s, from: 1, lt: 1, inv: 0, hitT: 9, x: 150, ox: 0, oy: 0, pose: null, alpha: 1, ghost: 0, flip: 0 };
  const E = { on: false, x: 900, ox: 0, oy: 0, rot: 0, hurt: 0, alpha: 1, sc: 1, cal: false, grey: 0, sit: 0, rage: 0 };
  const SP = { on: false, x: 0, y: 0, s: 1, a: 1, crack: 0 };   // the spirit that possesses the creature
  function setLane(d) { if (state !== "run" || paused) return; go(clamp(H.lane + d, 0, 2)); }
  function go(l) { if (l === H.lane) return; H.from = H.yl; H.lane = l; H.lt = 0; FX.lane(); }
  H.yl = 1;   // lane position, 0..2, moving smoothly
  const laneAt = (l) => { const i = clamp(Math.floor(l), 0, 1), k = l - i; return { y: lerp(LANE[i].y, LANE[i + 1].y, k), s: lerp(LANE[i].s, LANE[i + 1].s, k) }; };

  let run = null, scroll = 0, speed = 0, cCount = 0;
  function startRun(quiet) {
    paused = false; last = 0; state = "run"; G.className = G.className.replace(/\bs-\w+/g, ""); G.classList.add("s-run");
    layout(); run = { t: 0, items: makeRun(S.leg) }; H.lane = 1; H.yl = 1; H.from = 1; H.lt = 1; H.inv = 0; H.hitT = 9; H.pose = null; H.ox = H.oy = 0; H.alpha = 1; E.on = false;
    S.rs = 0; S.fight = false; keep(); coin(); if (!quiet) banner(S.leg === 0 ? "To the castle!" : "Keep going!", "", 1.6);
  }
  function stepRun(dt) {
    const pr = run.t; run.t += dt;
    const hx = heroX(); speed = (W - hx + 60) / (G.classList.contains("port") ? 2.1 : 2.9); speed = Math.min(speed, 330); scroll += speed * dt;
    H.lt += dt / 0.2; H.yl = lerp(H.from, H.lane, ease(H.lt)); H.inv = Math.max(0, H.inv - dt); H.hitT += dt;
    run.items.forEach((o) => {
      if (o.done || o.t > run.t + 0.07 || o.t < pr - 0.12) return;
      if (Math.abs(H.yl - o.lane) > (o.k === "ob" ? 0.42 : 0.6)) return;
      const y = laneAt(H.yl).y;
      if (o.k === "co") { o.done = true; const b = pathC(); S.rs++; cCount++; FX.coin(cCount); spark(hx + 12, y - 48, 9, "#ffe680", 110); const up = pathC() > b; if (up) { float(hx + 10, y - 88, "+1", "#ffe680", true); beep(1760, 0.18, "triangle", 0.08, null, 0.1); } coin(up ? "up" : ""); }
      else if (H.inv <= 0) {
        o.done = true; o.hit = true; H.inv = 1.6; H.hitT = 0; S.hits++; const lost = Math.min(2, S.rs); S.rs -= lost; FX.hit(); shake = reduce ? 0 : 13; flash = reduce ? 0 : 0.25;
        spark(hx + 16, y - 24, 12, "#8c8aa5", 150); for (let i = 0; i < 4 + lost * 4; i++) P.push({ x: hx + 10, y: y - 60, vx: -150 + Math.random() * 330, vy: -170 - Math.random() * 150, g: 620, l: 0.95, t: 0, r: 5 + Math.random() * 2.5, col: "#ffcf3a", coin: true });
        float(hx, y - 100, lost ? "Ouch! coins dropped" : "Ouch!", "#ff9090", true); coin("down"); if (navigator.vibrate) try { navigator.vibrate([60, 30, 60]); } catch (e) { /* no */ }
      }
    });
    if (H.hitT > 0.8 && Math.random() < dt * 14) dust(hx - 16, laneAt(H.yl).y - 2);
    road((si + (S.leg + clamp(run.t / O.sec, 0, 1)) / S.n) / 3);
    if (run.t >= O.sec) { S.bank += S.rs; S.rs = 0; S.fight = true; keep(); startFight(); }
  }

  /* ---------- fight ---------- */
  let anims = [];
  const anim = (d, fn) => new Promise((ok) => anims.push({ t: 0, d, fn, ok }));
  const wait = (d) => anim(d, () => {});
  let Q = null, PJ = null, zoom = 0, tauntN = Math.floor(Math.random() * 5);
  function arrive(x) { E.on = true; E.sc = 1; E.cal = false; E.grey = E.sit = 0; SP.on = false; E.alpha = 1; E.rot = 0; E.hurt = 0; E.x = x; E.ox = E.oy = 0; }
  async function startFight() {
    const x0 = heroX(), e = ENM(), id = winId; state = "meet"; FX.alarm(); banner(S.leg === 0 ? `${e.name} blocks the path!` : `${e.name} is back!`, S.leg === 0 ? `A glitch spirit possesses it: “${e.taunt}”` : "", S.leg === 0 ? 2.1 : 1.3);
    H.from = H.yl; H.lane = 1; H.lt = 0; arrive(W + 120); H.x = x0;
    const tx = Math.min(W - (boss() ? 130 : 70), x0 + (boss() ? 280 : 250));
    await anim(0.9, (k) => { E.x = lerp(W + 120, tx, ease(k)); E.oy = -Math.sin(k * Math.PI) * 70; speed = lerp(speed, 0, k * 0.2); H.lt += 0.08; H.yl = lerp(H.from, 1, ease(H.lt)); });
    if (id !== winId) return; shake = reduce ? 0 : 7; FX.boom(); if (boss() && S.leg === 0) FX.roar(); for (let i = 0; i < 8; i++) dust(E.x - 40 + i * 12, LANE[1].y);
    await wait(S.leg === 0 ? 0.55 : 0.2); if (id !== winId) return;
    const a = H.x / W, b = E.x / W; toFight();
    const hx = a * W, ex = b * W; await anim(0.5, (k) => { H.x = lerp(hx, fightX(0), ease(k)); E.x = lerp(ex, fightX(1), ease(k)); });
    if (id === winId && inF()) { H.x = fightX(0); E.x = fightX(1); }
  }
  function toFight() { state = "fight"; G.className = G.className.replace(/\bs-\w+/g, ""); G.classList.add("s-fight"); layout(); H.x = fightX(0); E.x = fightX(1); question(); volt(S.hearts === 1 ? "worried" : S.tries ? "alert" : ""); }
  function resumeFight() { run = null; scroll += 400; arrive(0); E.rage = S.p2 ? 1 : 0; road((si + (S.leg + 1) / S.n) / 3); toFight(); banner(`Welcome back! Question ${S.leg + 1} of ${S.n}`, "", 1.6); }   // Continue: the same question, numbers, hearts and coins
  // the circuit of a station, drawn (its own numbers where it has them)
  const FIGS = { "w1-s3": (v) => bridge([`R1 ${v.R1} kΩ`, `R2 ${v.R2} kΩ`, `R3 ${v.R3} kΩ`, "RG"], "a", "b", `+${v.Vin} V`), "w4-s2": () => bridge(["R1", "R2", "R3", "R4"], "C", "D", "+"), "w4-s3": () => bridge(["R1", "R2", "R3", "R4 (sensor)"], "C", "D", "+"), "w4-s1": (v) => divider(v), "w5-s1": () => amps(), "w5-s3": () => diffAmp(), "w7-s2": (v) => calLine([[0.22, 0.28, `${v.y1}`, `${v.x1}`], [0.8, 0.8, `${v.y2}`, `${v.x2}`]], v.sc.u, "Two calibration points with a straight line through them", `${v.sc.y} (${v.sc.u})`), "w7-s3": (v) => { const b = v.err > 0 ? 1 : -1; return calLine([[0.06, 0.12, "", "0"], [0.29, 0.31 + 0.05 * b], [0.52, 0.51 + 0.12 * b, "", `${v.xs[2]}`], [0.75, 0.7 + 0.05 * b], [0.98, 0.9, "", `${v.fs}`]], v.sc.u, "Five calibration points: the line passes through the first and the last point, and the points in the middle lie off it", `${v.sc.y} (${v.sc.u})`, "bend drawn larger"); } };
  // Chapters 5 and 7: amplifiers and calibration graphs
  const FS = (w, h, label, wires, rest) => `<svg class="f-fig" viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}"><g fill="none" stroke="#9fe9dd" stroke-width="3" stroke-linejoin="round"><path d="${wires}"/></g><g fill="#eaf3ff" font-family="Exo 2, sans-serif" font-size="14" font-weight="700">${rest}</g></svg>`;
  const rH = (x, y, t) => `<rect x="${x - 20}" y="${y - 9}" width="40" height="18" rx="4" fill="#e3c08f" stroke="#0b1430" stroke-width="2"/><text x="${x}" y="${y - 14}" text-anchor="middle">${t}</text>`, rV = (x, y, t) => `<rect x="${x - 9}" y="${y - 18}" width="18" height="36" rx="4" fill="#e3c08f" stroke="#0b1430" stroke-width="2"/><text x="${x + 15}" y="${y + 5}">${t}</text>`;
  const gnd = (x, y) => `M${x - 10} ${y}h20M${x - 6} ${y + 5}h12M${x - 2} ${y + 10}h4`, dot = (x, y) => `<circle cx="${x}" cy="${y}" r="4" fill="#ffd84d"/>`;
  const opA = (x, y, a, b) => `<path d="M${x} ${y - 30}V${y + 30}L${x + 54} ${y}Z" fill="#14305a" stroke="#ffd84d" stroke-width="3" stroke-linejoin="round"/><text x="${x + 7}" y="${y - 10}" font-size="17">${a}</text><text x="${x + 7}" y="${y + 21}" font-size="17">${b}</text>`;
  const amps = () => FS(290, 236, "Circuit A, inverting: Vin through R1 to the minus input, Rf from the output back to the minus input, the plus input to ground. Circuit B, non-inverting: Vin to the plus input, R1 from the minus input to ground, Rf from the output back to the minus input",
    `M34 56H150M112 56V22H224V71M204 71H252M150 86H138V100${gnd(138, 100)}M94 206H150M150 176H40V190${gnd(40, 190)}M112 176V142H224V191M204 191H252`,
    `<text x="4" y="16" fill="#ffd84d">A</text><text x="4" y="136" fill="#ffd84d">B</text><text x="2" y="61">Vin</text>${rH(76, 56, "R1")}${rH(168, 22, "")}<text x="194" y="16">Rf</text>${opA(150, 71, "−", "+")}${dot(112, 56)}${dot(224, 71)}<text x="256" y="76">Vout</text><text x="64" y="211">Vin</text>${rH(168, 142, "")}<text x="194" y="136">Rf</text>${opA(150, 191, "−", "+")}${rH(76, 176, "R1")}${dot(112, 176)}${dot(224, 191)}<text x="256" y="196">Vout</text>`);
  const diffAmp = () => FS(290, 190, "Differential amplifier: V2 through R3 to the minus input, R4 from the output back to the minus input, V1 through R1 to the plus input, R2 from the plus input to ground",
    `M32 68H160M122 68V26H236V83M214 83H254M32 98H160M122 98V168${gnd(122, 168)}`,
    `<text x="4" y="73">V2</text><text x="4" y="103">V1</text>${rH(76, 68, "R3")}<rect x="56" y="89" width="40" height="18" rx="4" fill="#e3c08f" stroke="#0b1430" stroke-width="2"/><text x="76" y="123" text-anchor="middle">R1</text>${rH(178, 26, "")}<text x="204" y="20">R4</text>${opA(160, 83, "−", "+")}${rV(122, 138, "R2")}${dot(122, 68)}${dot(122, 98)}${dot(236, 83)}<text x="258" y="88" font-size="13">Vout</text>`);
  function calLine(P, u, label, xl, note) {   // points as fractions of the graph; the line joins the first and the last point
    const X = (a) => 44 + a * 222, Y = (b) => 150 - b * 132, a = P[0], z = P[P.length - 1], m = (z[1] - a[1]) / (z[0] - a[0]), y0 = a[1] - m * a[0], x2 = Math.min(1.04, (1.02 - y0) / m);
    return FS(290, 190, label, "M44 10V150H280", `<path d="M${X(0)} ${Y(y0)}L${X(x2)} ${Y(y0 + m * x2)}" stroke="#ffd84d" stroke-width="3"/>${P.map(([x, y, ty, tx]) => `${ty ? `<path d="M44 ${Y(y)}H${X(x)}V150" stroke="#9fe9dd" stroke-width="1.500" stroke-dasharray="4 4" fill="none"/><text x="${X(x) - 8}" y="${Y(y) - 8}" text-anchor="end">${ty}</text>` : ""}<circle cx="${X(x)}" cy="${Y(y)}" r="5.500" fill="#ff7b6b" stroke="#0b1430" stroke-width="2"/>${tx ? `<text x="${X(x)}" y="167" text-anchor="middle" font-size="13">${tx}</text>` : ""}`).join("")}<text x="38" y="20" text-anchor="end" font-size="12">ADC</text><text x="280" y="184" text-anchor="end" font-size="13" fill="#9fe9dd">${xl}</text>${note ? `<text x="50" y="184" font-size="11" fill="#9fb3cc">${note}</text>` : ""}`);
  }
  function bridge(L, a, b, vs) {
    const R = (x, y, t) => `<rect x="${x - 11}" y="${y - 20}" width="22" height="40" rx="4" fill="#e3c08f" stroke="#0b1430" stroke-width="2"/><text x="${x + (x < 150 ? -18 : 18)}" y="${y + 5}" text-anchor="${x < 150 ? "end" : "start"}">${t}</text>`;
    return `<svg class="f-fig" viewBox="0 0 300 190" role="img" aria-label="Wheatstone bridge: ${L[0]} over ${L[1]} on the left, ${L[2]} over ${L[3]} on the right, a galvanometer between ${a} and ${b}"><g fill="none" stroke="#9fe9dd" stroke-width="3"><path d="M108 20H192M108 20V170M192 20V170M108 170H192M150 20V8M150 170v10M108 95H136M164 95H192"/></g><circle cx="150" cy="95" r="14" fill="#0b1430" stroke="#ffd84d" stroke-width="3"/><g fill="#eaf3ff" font-family="Exo 2, sans-serif" font-size="14" font-weight="700"><text x="150" y="100" text-anchor="middle" fill="#ffd84d">G</text>${R(108, 55, L[0])}${R(108, 135, L[1])}${R(192, 55, L[2])}${R(192, 135, L[3])}<text x="118" y="90">${a}</text><text x="174" y="90">${b}</text><text x="162" y="14">${vs}</text><path d="M140 180h20M144 185h12M148 190h4" stroke="#9fe9dd" stroke-width="2.500"/></g><circle cx="108" cy="95" r="4" fill="#ffd84d"/><circle cx="192" cy="95" r="4" fill="#ffd84d"/></svg>`;
  }
  function divider(v) { return `<svg class="f-fig" viewBox="0 0 300 170" role="img" aria-label="Voltage divider: the thermistor over the fixed resistor R, Vout across R"><g fill="none" stroke="#9fe9dd" stroke-width="3"><path d="M130 14V156M130 85H206"/></g><rect x="119" y="28" width="22" height="40" rx="4" fill="#e2604f" stroke="#0b1430" stroke-width="2"/><rect x="119" y="102" width="22" height="40" rx="4" fill="#e3c08f" stroke="#0b1430" stroke-width="2"/><circle cx="130" cy="85" r="4" fill="#ffd84d"/><g fill="#eaf3ff" font-family="Exo 2, sans-serif" font-size="14" font-weight="700"><text x="112" y="53" text-anchor="end">Thermistor</text><text x="112" y="127" text-anchor="end">R ${v.Rf} kΩ</text><text x="140" y="16">+${v.Vs} V</text><text x="212" y="90" fill="#ffd84d">Vout</text></g><path d="M120 156h20M124 161h12M128 166h4" stroke="#9fe9dd" stroke-width="2.500"/></svg>`; }
  // the key numbers that only the story tells, as tags beside the station's own data (a choice about the story itself needs the words first)
  const KEYN = {
    "w1-s1": (v, x) => (x.choice ? [] : [`Reading Xn = ${v.Xn.toFixed(v.dp)} ${v.u}`, `Expected Yn = ${v.Yn.toFixed(v.dp)} ${v.u}`, `Limit ±${v.spec}%`]),
    "w1-s3": (v) => [`R1 = ${v.R1} kΩ`, `R2 = ${v.R2} kΩ`, `R3 = ${v.R3} kΩ`, `Vin = ${v.Vin} V`],
    "w4-s1": (v) => [`Supply ${v.Vs} V`, `R = ${v.Rf} kΩ`, "ESP32 limit 3.3 V"],
    "w4-s2": (v) => [`Supply ${v.Vs} V`],
    "w4-s3": (v) => [`Supply ${v.Vs} V`, `R1 = ${v.R1} kΩ`, `R2 = ${v.R2} kΩ`],
    "w5-s1": (v) => [`Vin = ${v.Vin} V`, `Output limit ±${v.L} V`]
  };
  function question() {
    const x = S.steps[S.leg], v = S.v, u = val(x.unit, v) || "", m = MI(), data = m.data ? m.data(v) : null, sh = (t) => esc(t), all = (KEYN[m.id] ? KEYN[m.id](v, x) : []).concat(data || []), chips = all.length ? `<div class="f-data">${all.map((d) => `<span>${sh(d)}</span>`).join("")}</div>` : "";   // after the first question the numbers come first
    Q = { s: x, val: "", hints: Math.min(2, S.tries), busy: false, msg: "", cls: "", read: false };
    $("#fight").classList.remove("read"); $("#fight").classList.toggle("ch", !!x.choice); $("#fight").classList.toggle("hasd", !!all.length);
    $("#fight").innerHTML = `<div class="f-top"><b>${ENM().name}</b><div class="f-hp"><i id="hp" style="width:${S.hp * 100}%"></i></div><span>${S.leg + 1} of ${S.n}</span><button class="f-rd" id="fRead" aria-expanded="false">📖 Read</button></div>
      <div class="f-wrap" id="fw"><div class="f-q" id="fq" tabindex="0"><div class="f-sit">${S.leg ? chips : ""}<p>${sh(val(m.story, v))}</p>${S.leg ? "" : chips}${FIGS[m.id] ? FIGS[m.id](v) : ""}</div></div><button class="f-dn" id="fDn" aria-label="More below" hidden><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M5 9l7 7 7-7" fill="none" stroke="currentColor" stroke-width="3.500" stroke-linecap="round" stroke-linejoin="round"/></svg></button></div><div class="f-hint" id="fh"></div>
      <p class="f-ask" id="fAsk" tabindex="0">${code(asQ(val(x.q, v)))}${x.choice ? "" : ` <small>${x.dp ? `${x.dp} decimal place${x.dp === 1 ? "" : "s"}` : "whole number"}</small>`}</p><div class="f-msg" id="fm" aria-live="polite"></div>
      ${x.choice ? `<div class="f-ch" role="group" aria-label="Choose one">${S.order[S.leg].map((k) => `<button data-ch="${k}"${S.off.includes(k) ? " disabled" : ""}>${code(val(x.choice, v)[k])}</button>`).join("")}</div>`
        : `<div class="f-ans"><div class="f-box" id="fb" role="textbox" aria-label="Your answer in ${sh(u)}" tabindex="0"><span id="fv"></span><em>${sh(u)}</em></div><button class="f-go" id="go">Attack</button></div><div class="pad" id="pad">${["1", "2", "3", "4", "5", "⌫", "±", "6", "7", "8", "9", "0", ".", "C"].map((k) => `<button data-k="${k}"${/[⌫±C]/.test(k) ? ' class="fn"' : ""} aria-label="${{ "⌫": "Delete", "±": "Plus or minus", C: "Clear", ".": "Point" }[k] || k}">${k}</button>`).join("")}</div>`}<button class="f-back" id="fBack">Answer ›</button>`;
    if (!x.choice && G.classList.contains("port")) { const order = ["7", "8", "9", "⌫", "4", "5", "6", "±", "1", "2", "3", "C", "0", "."], pd = $("#pad"); order.forEach((k) => pd.appendChild(pd.querySelector(`[data-k="${k}"]`))); pd.querySelector('[data-k="0"]').style.gridColumn = "span 2"; pd.querySelector('[data-k="."]').style.gridColumn = "span 2"; }
    paintQ(); $("#fq").addEventListener("scroll", more, { passive: true });
    setTimeout(() => { if (state !== "fight") return; more(); const f = $("#fq"); if (S.leg === 0 && !S.tries && f && f.scrollHeight - f.clientHeight > 24) read(true); }, 520);   // a small screen opens on the whole situation first
  }
  function read(on) { if (!Q) return; Q.read = on; $("#fight").classList.toggle("read", on); fit(); const b = $("#fRead"); if (b) b.setAttribute("aria-expanded", on); $("#fq").scrollTop = 0; more(); if (on) { const k = $("#fBack"); if (k) k.focus({ preventScroll: true }); } }
  const more = () => { const f = $("#fq"); if (!f) return; const o = f.scrollHeight - f.clientHeight, m = o - f.scrollTop > 8; f.classList.toggle("more", m); $("#fDn").hidden = !m || f.clientHeight < 56; $("#fw").classList.toggle("tiny", !(Q && Q.read) && $("#fw").clientHeight < 30); $("#fRead").hidden = !(o > 8 || $("#fw").classList.contains("tiny") || $("#fight").classList.contains("fit1") || Q && Q.read || f.querySelector(".f-sit p").offsetParent === null); };
  function paintQ() { const h = $("#fh"); if (!h) return; const n = Q.hints; if (n !== Q.hn) { Q.hn = n; Q.hi = n - 1; } $("#fw").classList.remove("tiny"); h.classList.toggle("on", n > 0); $("#fight").classList.toggle("hinted", n > 0); h.innerHTML = n ? `<div class="f-ht"><b>⚡ Volt</b>${[...Array(n).keys()].map((i) => `<button data-hi="${i}" aria-pressed="${i === Q.hi}">Hint ${i + 1}</button>`).join("")}</div><p aria-live="polite">${esc(val(Q.s.hints[Q.hi], S.v))}</p>` : ""; const f = $("#fv"); if (f) f.innerHTML = `${Q.val.replace("-", "−")}<i class="car"></i>`; const m = $("#fm"); m.textContent = Q.msg; m.className = "f-msg " + Q.cls; $("#fight").classList.toggle("busy", Q.busy); fit(); more(); }
  // a small screen: shrink step by step until the question and its answer fit (1 the situation, 2 smaller words, 3 hints in Volt's bubble, 4 a long question slides)
  function fit() { const f = $("#fight"); ["fit1", "fit2", "fit3", "fit4", "fit5"].forEach((c) => f.classList.remove(c)); if (!Q || Q.read) return; for (const c of ["fit1", "fit2", "fit3", "fit4", "fit5"]) { if (f.scrollHeight <= f.clientHeight + 1) return; f.classList.add(c); } }
  function key(k) {
    if (!Q || Q.busy || Q.s.choice || Q.read || state !== "fight") return;
    if (/^\d$/.test(k)) { if (Q.val.replace(/\D/g, "").length < 9) Q.val += k; } else if (k === "." && !Q.val.includes(".")) Q.val += Q.val && Q.val !== "-" ? "." : (Q.val || "") + "0."; else if (k === "⌫") Q.val = Q.val.slice(0, -1); else if (k === "C") Q.val = ""; else if (k === "±") Q.val = Q.val[0] === "-" ? Q.val.slice(1) : "-" + Q.val;
    Q.msg = ""; beep(600, 0.04, "sine", 0.03); paintQ();
  }
  function say(t, ms, big) {   // the enemy speaks: a bubble above its head
    const b = $("#say"), en = A.en[ST().key], hd = -en.b[1] * en.s * (G.classList.contains("port") && inF() ? 0.9 : 1) * 0.9, w = visW() * K; b.textContent = t; b.className = "say" + (big ? " big" : ""); b.hidden = false;
    const bw = Math.min(260, w * 0.62); b.style.maxWidth = bw + "px"; b.style.left = clamp(E.x * K, bw / 2 + 6, w - bw / 2 - 6) + "px"; b.style.top = Math.max(96, (top + LANE[1].y - hd) * K) + "px"; void b.offsetWidth; b.classList.add("on"); clearTimeout(say.t); say.t = setTimeout(() => { b.hidden = true; }, ms);
  }
  const hush = () => { clearTimeout(say.t); $("#say").hidden = true; };
  async function laugh(big) { FX.laugh(big); await anim(big ? 1.1 : 0.8, (k) => { const n = big ? 5 : 3; E.oy = reduce ? 0 : -Math.abs(Math.sin(k * Math.PI * n)) * (big ? 16 : 10); E.rot = reduce ? 0 : Math.sin(k * Math.PI * n * 2) * 0.05; if (big && !reduce) zoom = Math.sin(Math.min(1, k * 1.2) * Math.PI) * 0.22; }); E.oy = E.rot = zoom = 0; }
  async function check(c) {
    if (!Q || Q.busy || state !== "fight") return;
    const x = Q.s, v = S.v, id = winId, dead = () => id !== winId || !Q; let ok = false, sign = false, almost = false;
    if (x.choice) { if (c == null) return; ok = c === x.correct; if (!ok) S.off.push(c); } else { const j = judge(Q.val, x, v); if (j.err) { Q.msg = j.err; Q.cls = ""; paintQ(); return; } ok = !!j.ok; sign = !!j.sign; almost = !!j.almost; }
    Q.busy = true; Q.msg = "…"; Q.cls = ""; paintQ(); hush(); voltTip(false); if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    if (ok) {
      const pts = [10, 6, 3][Math.min(2, S.tries)], lastOne = S.leg === S.n - 1; S.got[S.leg] = x.choice ? "" : Q.val; if (!S.tries) { S.firsts++; S.combo++; } else S.combo = 0;
      await lunge("dodge"); if (dead()) return; await strike(S.combo >= 2, lastOne); if (dead()) return;
      S.ans += pts; FX.ok(); coin("up"); float(H.x, LANE[1].y - 120, `+${pts}`, "#8dffcf", true); if (S.combo >= 2) { float(visW() * 0.48, 96, `COMBO ×${S.combo}!`, "#ffd84d", true); FX.combo(S.combo); shake = reduce ? 0 : 8; volt("cheer"); setTimeout(() => { if (id === winId && state === "fight") volt(""); }, 1300); } else volt("");
      Q.msg = `Correct!${x.choice ? "" : ` ${fmtAns(x, v)}`} +${pts} coins`; Q.cls = "ok"; paintQ(); S.tries = 0; S.off = []; S.leg++; S.fight = false; keep(1);
      const left = S.n - S.leg; if (boss() && !S.p2 && left > 0 && left <= S.n / 2) { await wait(0.5); if (dead()) return; await enrage(); if (dead()) return; }
      await wait(left ? 0.9 : 0.5); if (dead()) return; if (!left) victory(); else nextLeg(); return;
    }
    if (almost) { await lunge("dodge"); if (dead()) return; Q.msg = `Almost! Give ${x.dp} decimal place${x.dp === 1 ? "" : "s"}. You dodged: nothing lost.`; Q.cls = ""; }
    else {
      const broke = S.combo >= 2; S.combo = 0; await lunge("hit"); if (dead()) return; if (broke) float(visW() * 0.48, 96, "Combo broken!", "#c3cbe6", true);
      S.tries++; S.hearts--; const lost = Math.min(2, S.ans); S.ans -= lost; coin("down"); hearts(true); const T = ENM().taunts || [], lastH = S.hearts === 1;
      if (S.hearts <= 0) { const rv = !S.rev; if (rv) { S.rev = true; S.hearts = 2; keep(2); S.hearts = 0; } else drop(); volt("worried"); H.pose = "hit"; FX.ko(); say("Hahaha! Come back stronger!", 2600, true); await anim(0.5, (k) => { H.flip = -1.35 * ease(k); H.ox = 70 * ease(k); H.oy = -Math.sin(k * Math.PI) * 14; }); if (dead()) return; await laugh(true); if (dead()) return; await wait(0.7); if (!dead()) { if (rv) fallen(); else knock(); } return; }
      keep(1); voltTip(false); volt(lastH ? "worried" : "alert"); say(T.length ? T[tauntN++ % T.length] : "Hehe! Missed me!", lastH ? 2300 : 1900, lastH); await laugh(lastH); if (dead()) return;
      if (lastH) float(visW() * 0.5, LANE[1].y + 50, "Careful, last heart!", "#ff9c9c", false);
      Q.hints = Math.min(2, S.tries); Q.msg = `${sign ? "Right size, wrong sign." : "Not yet."} −1 heart${lost ? `, −${lost} coins` : ""}. ${S.tries <= 2 ? "Read Volt's hint." : "Check your working."}`; Q.cls = sign ? "bad sg" : "bad"; Q.val = "";
      if (x.choice) document.querySelectorAll("#fight [data-ch]").forEach((b) => { b.disabled = S.off.includes(+b.dataset.ch); });
      if (!lastH) volt("alert");
    }
    Q.busy = false; paintQ();
  }
  async function enrage() {   // the boss gets angry at half health: a roar, a flash, a red aura and faster music
    S.p2 = true; keep(); FX.roar(); flash = reduce ? 0 : 0.8; banner(`⚠ ${ENM().name} is enraged!`, "", 1.7); if (MUS) MUS.setBoost(14); await anim(0.9, (k) => { E.rage = k; E.oy = reduce ? 0 : -Math.abs(Math.sin(k * 18)) * 8; if (!reduce) shake = Math.max(shake, 9 * (1 - k)); }); E.oy = 0; E.rage = 1;
  }
  async function lunge(kind) {   // the enemy attacks: the hero dodges, or is hit
    const ex = E.x, hx = H.x;
    await anim(0.28, (k) => { E.ox = 14 * ease(k); E.rot = 0.12 * ease(k); });
    if (kind === "dodge") { FX.dodge(); H.ghost = 1; }
    await anim(0.3, (k) => { E.ox = lerp(14, -(ex - hx) * 0.62, k * k); E.rot = lerp(0.12, -0.16, k); E.oy = -Math.sin(k * Math.PI) * 18; if (kind === "dodge") { H.ox = -34 * ease(k); H.oy = -Math.sin(Math.min(1, k) * Math.PI * 0.5) * 54; H.flip = -0.5 * ease(k); } });
    if (kind === "hit") { H.pose = "hit"; FX.hit(); FX.no(); shake = reduce ? 0 : 12; flash = reduce ? 0 : 0.5; spark(H.x + 16, LANE[1].y - 46, 22, "#ff7a7a", 200); float(H.x, LANE[1].y - 110, "−1 ♥", "#ff8080", true); if (navigator.vibrate) try { navigator.vibrate([50, 40, 70]); } catch (e) { /* no */ } await anim(0.25, (k) => { H.ox = -26 * ease(k); }); }
    else spark(H.x + 40, LANE[1].y - 14, 12, "#ffe9c4", 120);
    await anim(0.45, (k) => { const e = ease(k); E.ox = lerp(-(ex - hx) * 0.62, 0, e); E.rot = lerp(-0.16, 0, e); H.ox = lerp(kind === "hit" ? -26 : -34, 0, e); H.oy = kind === "hit" ? 0 : lerp(-54, 0, k * k); H.flip = kind === "hit" ? 0 : lerp(-0.5, 0, e); });
    H.ox = H.oy = H.flip = E.ox = E.oy = E.rot = 0; H.pose = null; H.ghost = 0;
  }
  async function strike(big, end) {
    const d = E.x - H.x - 62, hy = LANE[1].y - 66, w = hero.weapon || "sword"; H.ghost = 1;
    if (w === "sword") { await anim(0.2, (k) => { H.ox = d * ease(k); H.oy = -Math.sin(k * Math.PI) * 24; }); H.pose = "slash"; FX.slash(); S.slash = 1; }
    else { H.pose = "slash"; FX.slash(); PJ = { k: w, x: H.x + 60, y: hy, big }; await anim(0.3, (k) => { PJ.x = lerp(H.x + 60, E.x - 20, k); PJ.y = hy - Math.sin(k * Math.PI) * (w === "bow" ? 34 : 8); }); PJ = null; }
    E.hurt = 1; flash = reduce ? 0 : big ? 0.55 : 0.35; shake = reduce ? 0 : big ? 15 : 10; spark(E.x - 14, hy - 4, big ? 60 : 34, "#8dffef", big ? 330 : 260); spark(E.x - 10, hy + 6, big ? 26 : 14, big ? "#ffd84d" : "#fff", 190); FX.boom();
    S.hp = Math.max(0, 1 - (S.leg + 1) / S.n); const hp = $("#hp"); if (hp) hp.style.width = S.hp * 100 + "%";
    if (end) { say("Nooo…!", 1500, true); FX.nooo(); }
    await anim(end && !reduce ? 0.8 : 0.35, (k) => { E.ox = 34 * ease(k); E.rot = 0.2 * (1 - k); S.slash = w === "sword" ? 1 - k : 0; });
    H.ghost = 0; const ox = H.ox; await anim(0.35, (k) => { H.ox = lerp(ox, 0, ease(k)); E.ox = lerp(34, 0, ease(k)); }); H.ox = H.oy = E.ox = E.rot = 0; H.pose = null;
  }
  async function nextLeg() {
    const id = winId; state = "leave"; hush(); voltTip(false); const a = E.x / W; G.className = G.className.replace(/\bs-\w+/g, ""); G.classList.add("s-run"); layout(); E.x = a * W; H.x = Math.min(H.x, heroX());
    banner(`${ENM().name} leaps back!`, "The path is open", 1.5);
    const ex = E.x, hx0 = H.x; await anim(0.9, (k) => { E.x = lerp(ex, W + 160, k * k); E.oy = -Math.abs(Math.sin(k * Math.PI * 2)) * 46; H.x = lerp(hx0, heroX2(), ease(k)); speed = lerp(0, 200, k); scroll += (speed * k) / 60; });
    if (id !== winId) return; E.on = false; startRun(true); 
  }
  const heroX2 = () => (G.classList.contains("port") ? Math.min(84, W * 0.22) : W * 0.2);
  // the first knock-out of a try: Volt can revive the hero at the same question, with 2 hearts (lecturer's choice: once a try)
  function fallen() { hush(); voltTip(false); over(`<h2>Knocked out!</h2><p>${ENM().name} knocked you down at question ${S.leg + 1}. Volt can bring you back <b>once</b> in each try: same question, same numbers, 2 hearts. A revived try earns 1 star.</p><div class="btns ko"><button class="big" data-o="revive">⚡ Revive at question ${S.leg + 1}</button><button class="line" data-o="again">↻ Start over</button><button class="line" data-o="road">🗺 Chapter road</button><button class="line" data-o="notes">📘 Chapter ${ci + 1} notes</button></div>`); }
  async function revive() {
    const id = winId; $("#over").hidden = true; volt("zap"); beep(160, 0.9, "sine", 0.1, 1300); beep(1760, 0.22, "triangle", 0.08, null, 0.85); beep(2349, 0.3, "triangle", 0.08, null, 0.95);
    await anim(0.5, (k) => { BOLT = k; if (Math.random() < 0.5) spark(H.x + (Math.random() - 0.5) * 40, LANE[1].y - 30, 3, "#ffe14d", 150); }); if (id !== winId) return; BOLT = 0; flash = reduce ? 0 : 0.6;
    await anim(0.5, (k) => { H.flip = -1.35 * (1 - ease(k)); H.ox = 70 * (1 - ease(k)); H.oy = -Math.sin(k * Math.PI) * 26; }); if (id !== winId || !Q) return; H.flip = H.oy = H.ox = 0; H.pose = "cheer"; S.hearts = 2; hearts(true); spark(H.x, LANE[1].y - 60, 34, "#8dffef", 220); await anim(0.5, () => {}); if (id !== winId || !Q) return; H.pose = null; volt("");
    Q.hints = Math.min(2, S.tries); Q.msg = "⚡ Volt revived you: 2 hearts. Same question, same numbers."; Q.cls = "ok"; Q.val = ""; Q.busy = false; document.querySelectorAll("#fight [data-ch]").forEach((b) => { b.disabled = S.off.includes(+b.dataset.ch); }); paintQ(); keep();
  }
  /* ---------- Volt: floats by the hero; in a fight a tap gives the hints ---------- */
  let BOLT = 0, vMood = "";
  function volt(m) { vMood = m; const b = $("#volt"); b.className = "volt" + (m ? " " + m : "") + (JS.ls.get("nmk-mvolt") ? "" : " new"); b.querySelector("svg").innerHTML = J.voltSvg(m === "worried" ? "worried" : m === "cheer" || m === "wave" ? "happy" : "") + '<g class="v-bang"><circle cx="18" cy="-18" r="9" fill="#f0a830" stroke="#15243a" stroke-width="2"/><text x="18" y="-14" font-size="12" font-weight="700" text-anchor="middle" fill="#15243a">!</text></g>'; b.setAttribute("aria-label", "Volt, your helper drone: tap for a hint"); }
  function placeVolt() { const b = $("#volt"), x = (inF() ? fightX(0) : 0) * K; b.style.left = x + "px"; b.style.top = Math.max(50, (top + LANE[1].y - 166) * K) + "px"; }
  function voltTip(on) {
    const t = $("#vtip"); if (!on) { t.hidden = true; return; } if (!Q) return; hush(); beep(1320, 0.08, "sine", 0.07); beep(1760, 0.1, "sine", 0.07, null, 0.09); if (!JS.ls.get("nmk-mvolt")) { JS.ls.set("nmk-mvolt", "1"); $("#volt").classList.remove("new"); } if (vMood === "alert") volt("");
    const n = Math.min(2, S.tries), b = $("#volt").getBoundingClientRect(), r = G.getBoundingClientRect(), w = visW() * K; t.innerHTML = `<button class="v-x" id="vx" aria-label="Close the hint">✕</button>${n ? Q.s.hints.slice(0, n).map((h, i) => `<p><b>Hint ${i + 1}:</b> ${esc(val(h, S.v))}</p>`).join("") : "<p><b>Volt:</b> Try it on paper first. If you miss, I'll find you a hint!</p>"}`;
    t.hidden = false; const lf = Math.min(b.right - r.left + 6, w - 150); t.style.left = lf + "px"; t.style.width = Math.min(300, w - lf - 8) + "px"; t.style.top = Math.max(50, b.top - r.top - 4) + "px"; t.style.maxHeight = cv.clientHeight - Math.max(50, b.top - r.top) - 8 + "px";
  }
  function knock() { Q = null; hush(); over(`<h2>Knocked out!</h2><p>${ENM().name} wins this round, and Volt has already revived you once. You go back to the start of ${esc(ST().place)}, with new numbers. Every place you finished before is safe.</p><div class="btns"><button class="big" data-o="again">Try again</button><button class="line" data-o="road">🗺 Chapter road</button><button class="line" data-o="notes">📘 Chapter ${ci + 1} notes</button></div>`); }
  /* ---------- the result of a station ---------- */
  const cheer = [523, 659, 784, 1047];
  let fast = 1;
  async function victory() {
    Q = null; hush(); voltTip(false); volt("wave"); drop(); if (MUS) { MUS.muffle(false); MUS.setBoost(0); } E.rage = 0; state = "win"; fast = 1; G.className = G.className.replace(/\bs-\w+/g, ""); G.classList.add("s-win"); G.classList.remove("danger"); layout(); H.x = fightX(0); E.x = G.classList.contains("port") ? W * 0.58 : fightX(1); H.ghost = 0; H.pose = null;
    const id = ++winId, live = () => id === winId && state === "win", gy = LANE[1].y, q = async (d, f) => { await anim(reduce ? 0.05 : d, f || (() => {})); if (!live()) throw 0; };
    try {
      flash = reduce ? 0 : 0.7; FX.boom(); shake = reduce ? 0 : 12; E.hurt = 1; spark(E.x, gy - 60, 34, "#ffffff", 260);
      const push = Math.min(34, visW() * 0.08);
      await q(0.42, (k) => { E.ox = push * ease(k); E.oy = -Math.sin(k * Math.PI) * 54; E.rot = 1.5 * ease(k); });   // thrown back, lands on its back
      E.oy = 0; FX.boom(); shake = reduce ? 0 : 9; for (let i = 0; i < 12; i++) P.push({ x: E.x + push - 50 + i * 9, y: gy, vx: -50 + Math.random() * 100, vy: -24, g: -10, l: 0.7, t: 0, r: 5, col: "rgba(255,236,206,.6)", grow: 14 });
      await q(0.22, (k) => { E.oy = -Math.sin(k * Math.PI) * 10; E.grey = k; }); E.grey = 1; E.oy = 0;
      await q(0.45);
      const sx = E.x + push - 18, sy0 = gy - 34, sy1 = gy - 112, big = G.classList.contains("port") ? 0.8 : 1; Object.assign(SP, { on: true, x: sx, y: sy0, s: 0.3, a: 0, crack: 0 }); beep(90, 1.0, "sawtooth", 0.1, 320); noise(0.8, 0.14, 700);
      await q(0.9, (k) => { const e = ease(k); SP.y = lerp(sy0, sy1, e); SP.s = lerp(0.3, big, e); SP.a = Math.min(1, k * 2); SP.x = sx + Math.sin(k * 26) * 4; });   // the spirit is forced out
      beep(720, 0.7, "sawtooth", 0.09, 160); beep(760, 0.7, "square", 0.04, 150);
      await q(0.85, (k) => { SP.crack = k; SP.x = sx + (Math.random() - 0.5) * 9 * k; SP.s = big * (1 + k * 0.12); if (!reduce) shake = Math.max(shake, 5 * k); });
      SP.on = false; flash = reduce ? 0 : 0.85; shake = reduce ? 0 : 15; FX.boom(); noise(0.5, 0.3, 2600);
      for (let i = 0; i < (light ? 24 : 80); i++) { const a = Math.random() * 6.283, v = 60 + Math.random() * 280; P.push({ x: sx, y: sy1, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, g: 130, l: 0.7 + Math.random() * 0.8, t: 0, r: 2 + Math.random() * 3.5, px: true, col: ["#c04bff", "#5c1a86", "#39e6ff", "#ff3048", "#24083c"][i % 5] }); }
      await q(0.9);
      cheer.forEach((f, i) => beep(f, 0.22, "triangle", 0.09, null, i * 0.13));
      await q(0.8, (k) => { const e = ease(k); E.grey = 1 - e; E.rot = 1.5 * (1 - e); E.ox = push * (1 - e); });   // the creature wakes
      E.cal = true; E.grey = 0; E.rot = E.ox = 0; spark(E.x, gy - 70, 26, "#8dffcf", 170); H.pose = "cheer"; FX.slash();
      await q(0.35, (k) => { E.sit = ease(k); H.oy = -Math.sin(k * Math.PI) * 14; }); H.oy = 0; result(id);
      await q(0.9, (k) => { E.rot = Math.sin(k * Math.PI * 2) * 0.09; }); E.rot = 0;                                   // sits, and waves once
      await q(0.9); H.pose = null;
    } catch (e) { if (e !== 0) throw e; }
  }
  let winId = 0, WIN = null;
  function result(id) {
    const st = S.rev ? 1 : S.firsts === S.n ? 3 : S.firsts >= S.n - 1 ? 2 : 1, bonus = (st === 3 ? 10 : 0) + (boss() ? 50 : 0), ans = S.ans + bonus, path = pathC(), tot = ans + path, ob = BEST(ci, si), old = ob.ans + ob.path, was = allCoins(), bs = si, work = S, first = !ob.done;
    JS.saveBest(WS[ci], MI(), { c: ans, s: st, p: path }); const nb = BEST(ci, si), now = nb.ans + nb.path, nextOk = !boss() && !JS.chapter(WS[ci], () => "") && !JS.station(WS[ci], si + 1), all = allCoins(), e = ENM();
    S.ans = ans; coin(); WIN = { st, tot, firsts: S.firsts, n: S.n, ci, si, first: first && boss() };
    const R = window.NMKLegendsArt.RANKS, r0 = window.NMKLegendsArt.rankOf(was), ri = window.NMKLegendsArt.rankOf(all), nx = R[ri + 1], pc = (v) => (nx ? clamp((v - R[ri].min) / (nx.min - R[ri].min), 0, 1) * 100 : 100);
    const star = (i) => `<svg viewBox="0 0 50 48" class="${i < st ? "full" : ""}" style="--i:${i}" aria-hidden="true"><path d="M25 2l7 14.500 16 2.200-11.600 11.200 2.800 15.900L25 38.200 10.800 45.800l2.800-15.900L2 18.700l16-2.200z"/></svg>`;
    const w = $("#win");
    w.innerHTML = `<div class="w-in"><p class="w-over">${boss() ? "The castle is conquered" : "The glitch spirit is defeated"}</p><h2>${e.name} is calibrated!</h2><div class="w-stars" role="img" aria-label="${st} of 3 stars">${[0, 1, 2].map(star).join("")}</div>
      <div class="w-coins"><div class="w-tot"><span class="ci"></span><b id="wTot">0</b></div><p class="w-br"><span>Answers <b>${ans - bonus}</b></span>${st === 3 ? "<span>3 stars <b>+10</b></span>" : ""}${boss() ? "<span>Castle <b>+50</b></span>" : ""}<span>Path <b>${path}</b> of 20</span></p></div>
      <p class="w-best">${S.firsts} of ${S.n} right on the first try. ${first ? "Your first result here!" : now > old ? `<b>New best!</b> ${old} → ${now} coins` : `Your best is still <b>${now}</b> coins`}</p>
      ${CHARGE ? "<p class=\"w-best w-ch\">⚡ Fully charged!</p>" : ""}${ri > r0 ? `<p class="w-up">⬆ New rank: <b>${R[ri].n}</b>!</p>` : ""}<div class="w-rank"><span>${R[ri].n}</span><div class="w-bar"><i style="width:${ri > r0 ? 0 : pc(was)}%" data-to="${pc(all)}"></i></div><span>${nx ? `${nx.min - all} to ${nx.n}` : "Top rank"}</span></div>
      <div class="w-btns">${boss() ? '<button class="big" data-o="map">See the world map <span aria-hidden="true">→</span></button>' : !nextOk ? '<button class="big" data-o="road">Chapter road <span aria-hidden="true">→</span></button>' : `<button class="big" data-o="next">Next: face ${J.EN[STAS[ci][si + 1].key].name} <span aria-hidden="true">→</span></button>`}<div class="w-more"><button class="line" data-o="again">↻ Play again</button><button class="line" data-o="work">📝 Working</button>${boss() ? '<button class="line" data-o="notes">📘 Notes</button>' : nextOk ? '<button class="line" data-o="road">🗺 Road</button>' : ""}<button class="line" data-o="share">📤 Share</button></div></div></div>`;
    WIN.html = work.steps.map((x, k) => `<div class="wk"><b>${k + 1}. ${code(asQ(val(x.q, work.v)))}</b>${x.choice ? `<p>Answer: ${code(val(x.choice, work.v)[x.correct])}</p>${x.why ? `<p class="dm">${esc(val(x.why, work.v))}</p>` : ""}` : `<p>${esc(val(x.formula, work.v))}</p><p>${esc(val(x.sub, work.v))} = <b>${esc(fmtAns(x, work.v))}</b>${work.got[k] ? ` <span class="dm">(you: ${esc(work.got[k].replace("-", "−"))})</span>` : ""}</p>`}</div>`).join("");
    if (first && boss()) A.heroPics(2).then(() => X.JF.loaded());
    if (ri > r0) setTimeout(() => { if (id === winId) FX.rank(); }, reduce ? 200 : 2600);
    w.hidden = false; if (G.classList.contains("port")) { layout(); H.x = fightX(0); E.x = fightX(1); } w.classList.remove("go", "done"); void w.offsetWidth; w.classList.add("go"); w.scrollTop = 0;
    const set = (v) => { const e = $("#wTot"); if (e) e.textContent = v; }, end = () => { if (id !== winId) return; set(tot); w.classList.add("done"); const b = w.querySelector(".w-bar i"); b.style.width = b.dataset.to + "%"; w.onclick = null; const f = w.querySelector(".big"); if (f && document.activeElement === document.body) f.focus({ preventScroll: true }); };
    if (reduce) { end(); return; }
    for (let i = 0; i < st; i++) setTimeout(() => { if (id === winId && !w.classList.contains("done")) beep(700 + i * 160, 0.2, "triangle", 0.09); }, 500 + i * 320);
    let sk = false; w.onclick = (e) => { if (!e.target.closest("button")) { sk = true; end(); } };
    wait(1.5).then(() => { if (sk || id !== winId) return; let lastV = -1; return anim(0.9, (k) => { if (sk || id !== winId) return; const v = Math.round(tot * ease(k)); if (v !== lastV) { lastV = v; set(v); if (v % 2) FX.coin(v); } }); }).then(() => { if (!sk) end(); });
  }
  function leaveWin() { winId++; $("#win").hidden = true; E.on = false; E.cal = false; E.sc = 1; SP.on = false; E.grey = E.sit = 0; H.pose = null; H.oy = E.oy = 0; }

  /* ---------- HUD ---------- */
  const HRT = '<svg viewBox="0 0 24 22"><path d="M12 21C4 15 1 11 1 6.8 1 3.400 3.600 1 6.600 1 8.800 1 10.900 2.300 12 4.400 13.100 2.300 15.200 1 17.400 1 20.400 1 23 3.400 23 6.800 23 11 20 15 12 21Z" fill="#ff4d6d" stroke="#5c0a1e" stroke-width="1.600"/><path d="M5 6.500C5 5 6 4 7.400 3.900" stroke="#fff" stroke-width="1.800" fill="none" stroke-linecap="round" opacity=".8"/></svg>';
  function hearts(pop) { const b = $("#hearts"); b.innerHTML = Array.from({ length: HMAX() }, (_, i) => `<span class="${i < S.hearts ? "" : "off"}${pop && i === S.hearts ? " pop" : ""}">${HRT}</span>`).join(""); b.setAttribute("aria-label", `${S.hearts} of ${HMAX()} hearts`); G.classList.toggle("danger", S.hearts === 1); if (MUS) MUS.muffle(S.hearts === 1); }
  function coin(c) { $("#coinN").textContent = total(); const b = $("#coin"); b.style.setProperty("--p", small() >= 60 ? 1 : (small() % 3) / 3); if (c) { b.classList.remove("up", "down"); void b.offsetWidth; b.classList.add(c); } }
  function road(k) { $("#rdFill").style.width = k * 100 + "%"; $("#rdHero").style.left = k * 100 + "%"; }
  function banner(t, s, d) { const b = $("#banner"); b.innerHTML = `${t}${s ? `<small>${s}</small>` : ""}`; b.style.setProperty("--d", d + "s"); b.classList.remove("on"); void b.offsetWidth; b.classList.add("on"); }
  function over(h) { const o = $("#over"); o.innerHTML = `<div class="card" role="dialog" aria-modal="true">${h}</div>`; o.hidden = false; const f = o.querySelector("button"); if (f) f.focus(); }
  function pause(on, lost) {   // lost: full screen was left during the run
    if (on && (state === "title" || state === "ready" || state === "win" || !$("#over").hidden)) return;
    X.JF.cancelCount(); paused = true;
    if (on) over(`<h2>Paused</h2>${lost ? "<p>You left full screen. Nothing is lost.</p>" : ""}<div class="btns${lost ? " ko fsl" : ""}">${lost ? '<button class="big" data-o="contfs">⛶ Continue in full screen</button><button class="line" data-o="contno">Continue without full screen</button>' : '<button class="big" data-o="cont">▶ Continue</button>'}<button class="line" data-o="snd">${snd ? "🔊 Sound on" : "🔇 Sound off"}</button>${state === "run" ? `<button class="line" data-o="restart">↻ Restart this run</button>` : ""}<button class="line" data-o="road">🗺 Leave to the chapter road</button></div>`);
    else { $("#over").hidden = true; const go = () => { paused = false; last = 0; }; if (state === "run") X.JF.count(go, () => pause(true)); else go(); }   // an obstacle may be near: Ready… Go! first
  }
  /* ---------- for the screens around the game (frame.js) ---------- */
  function clear() { hush(); voltTip(false); BOLT = 0; PJ = null; zoom = 0; E.rage = 0; if (MUS) { MUS.muffle(false); MUS.setBoost(0); } paused = false; winId++; anims = []; Q = null; P = []; F = []; run = null; E.on = E.cal = SP.on = false; E.grey = E.sit = E.rot = E.ox = E.oy = 0; E.sc = 1; H.pose = null; H.ox = H.oy = H.flip = 0; H.alpha = 1; H.inv = 0; H.hitT = 9; H.yl = H.from = H.lane = 1; H.lt = 1; H.ghost = 0; speed = shake = flash = 0; last = 0; ["#over", "#win", "#turn"].forEach((x) => { $(x).hidden = true; }); $("#banner").classList.remove("on"); G.classList.remove("danger"); }
  function show(st, cls, sc) { state = st; if (sc) scene = sc; G.className = G.className.replace(/\bs-\w+/g, ""); G.classList.add(cls); layout(); H.x = heroX(); }
  let CHARGE = false;   // the battery was low before this try
  function newGame(sv) { const bt = JS.battery(); CHARGE = !!bt && bt.st !== "charged" && !bt.paused; S = NEW(sv); hearts(); coin(); road((si + S.leg / S.n) / 3); if (S.p2 && MUS) MUS.setBoost(14); }
  const station = (c, k) => Promise.all([A.need(STAS[c][k].theme), A.needEn(STAS[c][k].key)]).then(() => { ci = c; si = k; const nx = STAS[c][k + 1]; A.only([STAS[c][k].theme, nx && nx.theme]); if (nx) setTimeout(() => A.need(nx.theme).then(() => A.needEn(nx.key)), 4000); });
  const isPort = () => innerHeight > innerWidth;
  let stay = false;   // "Continue in portrait" is asked once a visit
  function turned(next) { if (!touch || !isPort() || stay) { next(); return; } const t = $("#turn"); t.innerHTML = `<div class="ph"></div><h2 style="font:800 1.3rem var(--f1);color:var(--gd);margin:0">Turn your phone</h2><p style="margin:0 0 8px">The journey is best sideways. Switch off rotation lock if it does not turn.</p><button class="line" id="stay">Continue in portrait</button>`; t.hidden = false; const go = () => { t.hidden = true; removeEventListener("resize", chk); layout(); next(); }, chk = () => { if (t.hidden) removeEventListener("resize", chk); else if (!isPort()) go(); }; addEventListener("resize", chk); $("#stay").onclick = () => { stay = true; go(); }; }

  /* ---------- drawing ---------- */
  const tile = (im, off, y) => { const w = im.lw; let x = -(((off % w) + w) % w); for (; x < W; x += w) cx.drawImage(im, x, y, w + 0.6, im.lh); };
  function heroDraw(x, y, s, im, alpha, rot) { cx.save(); cx.globalAlpha = alpha; cx.translate(x, y); cx.rotate(rot || 0); cx.scale(s, s); cx.drawImage(im, -72, -92 - 58, 190, 168); cx.restore(); }
  const shadow = (x, y, rx) => { cx.fillStyle = "rgba(20,12,40,.28)"; cx.beginPath(); cx.ellipse(x, y, rx, rx * 0.2, 0, 0, 7); cx.fill(); };
  function draw() {
    cx.setTransform(dpr * K, 0, 0, dpr * K, 0, 0); cx.imageSmoothingQuality = "high";
    if (shake > 0.2) cx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    const th = state === "title" ? "meadow" : ST().theme, TH = A.T[th] || A.T.meadow, sky = TH.sky, o = Math.max(0, VH + 20 - 520); cx.drawImage(sky, 0, 0, sky.width, sky.height, -20, top - 160 - o, Math.max(W + 40, 1200), 520 + o); if (top > 160) { cx.fillStyle = TH.c.sky[0]; cx.fillRect(-20, -20, W + 40, top - 158 - o); }
    cx.save(); if (zoom > 0.005) { const zx = E.x, zy = top + LANE[1].y - 60; cx.translate(zx, zy); cx.scale(1 + zoom, 1 + zoom); cx.translate(-zx, -zy); } cx.translate(0, top);
    tile(TH.hills, scroll * 0.06, 0);
    const cs = Math.min(1.42, [0.75, 0.85, 1.1][state === "title" ? 0 : si] + 0.32 * (S ? (S.leg + (run ? Math.min(1, run.t / O.sec) : 0)) / (S.n || 6) : 0.2)), cxp = visW() * (inF() ? 0.6 : 0.74) - 120 * cs ; if (state === "title") { const pt = G.classList.contains("port"), bs = pt ? 1.2 : 1; cx.drawImage(TH.castle, W * (pt ? 0.5 : scene === "camp" ? 0.76 : 0.82) - 120 * bs, 206 - 200 * bs, 240 * bs, 200 * bs); } else cx.drawImage(TH.castle, cxp, 206 - 200 * cs, 240 * cs, 200 * cs);
    const fog = cx.createLinearGradient(0, 96, 0, 222); fog.addColorStop(0, `rgba(${TH.c.fog},0)`); fog.addColorStop(1, `rgba(${TH.c.fog},.34)`); cx.fillStyle = fog; cx.fillRect(-20, 96, W + 40, 126);
    tile(TH.mid, scroll * 0.22, 0); if (th === "forest" && TH.dial && !light) for (let i = 0; i < 7; i++) { const k = (T * (0.05 + i * 0.006) + i * 0.37) % 1, z = 20 + (i % 3) * 8, fx = (((i * 211 - scroll * 0.3) % (W + 120)) + W + 120) % (W + 120) - 60; cx.save(); cx.globalAlpha = Math.min(1, k * 6, (1 - k) * 5); cx.translate(fx, -10 + k * 226); cx.rotate(Math.sin(T * 1.3 + i) * 0.6); cx.drawImage(TH.dial, -z / 2, -z / 2, z, z); cx.restore(); }
    tile(TH.near, scroll * 0.55, 0); tile(TH.ground, scroll, 0);
    const EMB = { castle: ["#ffb04a", "#ff6a5a"], ccity: ["#5bffd9", "#9be8ff"], coilkeep: ["#ffc46b", "#ff8a2a"], canyon: ["#ff8a5a", "#ff4d4d"], ampkeep: ["#9cc0ff", "#ffe08a"], truekeep: ["#ff9df0", "#ffe08a"] }[th];
    if (TH.c.snow && !light) { cx.fillStyle = "#fff"; for (let i = 0; i < 26; i++) { const k = (T * (0.07 + (i % 5) * 0.012) + i * 0.287) % 1, x = (((i * 149 + Math.sin(T * 0.8 + i * 1.7) * 20 - scroll * 0.5) % (W + 40)) + W + 40) % (W + 40) - 20; cx.globalAlpha = Math.min(0.85, k * 8, (1 - k) * 4); cx.beginPath(); cx.arc(x, -30 + k * 360, 1.6 + (i % 3) * 0.8, 0, 7); cx.fill(); } cx.globalAlpha = 1; }
    if (!light && (th === "marsh" || th === "dunes" || th === "grove")) for (let i = 0; i < 16; i++) { const fx0 = i * 173, wx = (v) => ((v % (W + 60)) + W + 60) % (W + 60) - 30; if (th === "marsh") { cx.globalAlpha = 0.35 + 0.55 * Math.abs(Math.sin(T * 1.6 + i * 1.9)); cx.fillStyle = "#e8ff8a"; cx.beginPath(); cx.arc(wx(fx0 + Math.sin(T * 0.7 + i) * 24 - scroll * 0.5), 150 + (i * 37) % 110 + Math.cos(T * 0.9 + i * 2) * 10, 2.2, 0, 7); cx.fill(); } else if (th === "dunes") { cx.globalAlpha = 0.3; cx.strokeStyle = "#fff3cf"; cx.lineWidth = 2; const x = wx(fx0 - T * (120 + i * 9) - scroll * 0.8), y = 190 + (i * 41) % 150; cx.beginPath(); cx.moveTo(x, y); cx.lineTo(x + 22 + (i % 4) * 8, y - 2); cx.stroke(); } else { const k = (T * (0.06 + (i % 5) * 0.01) + i * 0.31) % 1; cx.globalAlpha = Math.min(1, (1 - k) * 4); cx.fillStyle = i % 2 ? "#e07a50" : "#f0b060"; cx.save(); cx.translate(wx(fx0 + Math.sin(T + i) * 22 - scroll * 0.6), k * 300); cx.rotate(T * 1.4 + i); cx.fillRect(-4, -2.5, 8, 5); cx.restore(); } } cx.globalAlpha = 1;
    if (EMB && !light) for (let i = 0; i < 14; i++) { const k = (T * 0.16 + i / 14) % 1; cx.globalAlpha = (1 - k) * 0.8; cx.fillStyle = EMB[i % 2]; cx.beginPath(); cx.arc((((i * 137 + Math.sin(T + i * 2) * 14 - scroll * 0.5) % (W + 40)) + W + 40) % (W + 40) - 20, 220 - k * 190, 1.8, 0, 7); cx.fill(); } cx.globalAlpha = 1;
    // mist
    if (!light) for (let i = 0; i < 3; i++) { const mx = (((i * 420 - scroll * 0.35 - T * 8) % (W + 600)) + W + 600) % (W + 600) - 300, gr = cx.createRadialGradient(0, 0, 0, 0, 0, 220); gr.addColorStop(0, "rgba(255,238,220,.30)"); gr.addColorStop(1, "rgba(255,238,220,0)"); cx.save(); cx.translate(mx, 206); cx.scale(1, 0.2); cx.fillStyle = gr; cx.fillRect(-220, -220, 440, 440); cx.restore(); }
    if (state === "title" && scene === "camp") X.JF.drawCamp(cx, { W, VH, T, light, A, hl: laneAt(1), hero: heroDraw, shadow, port: G.classList.contains("port") });
    // things on the path, back to front
    const list = [], menu = state === "title", hx = state === "run" || menu || state === "ready" ? heroX() : H.x, running = state === "run" || menu || state === "leave" || (state === "meet" && speed > 60);
    if (run && (state === "run" || state === "meet")) run.items.forEach((it) => { const x = hx + (it.t - run.t) * speed0(); if (x < -80 || x > W + 80 || (it.k === "co" && it.done)) return; const L = LANE[it.lane]; list.push({ z: L.y - (it.k === "co" ? 0.5 : 0.2), f: () => { if (it.k === "co") { const im = A.coin[Math.floor(T * 9 + it.t * 3) % 6], yy = L.y - 30 * L.s + Math.sin(T * 4 + it.t * 2) * 3, z = 36 * L.s; shadow(x, L.y, 11 * L.s); cx.drawImage(im, x - z / 2, yy - z / 2, z, z); } else { shadow(x, L.y + 1, 38 * L.s); cx.save(); cx.translate(x, L.y); if (it.hit) { cx.globalAlpha = 0.55; cx.rotate(0.25); } cx.scale(L.s, L.s); cx.drawImage(A["ob_" + it.art], -60, -72, 120, 84); cx.restore(); } } }); });
    const hl = laneAt(inF() || state === "leave" ? 1 : H.yl), jump = state === "run" && H.lt < 1 ? -Math.sin(clamp(H.lt, 0, 1) * Math.PI) * 9 : 0;
    if (!menu || scene === "open") list.push({ z: hl.y, f: () => {
      const x = hx + H.ox, y = hl.y + H.oy + jump; shadow(x, hl.y, 27 * hl.s);
      let im = running ? A.hero[Math.floor(T * 13) % 8] : A.hero_stand, rot = H.flip; if (H.pose) im = A["hero_" + H.pose]; const st = state === "run" && H.hitT < 0.8; let hy = 0; if (st) { im = A.hero_hit; const k = H.hitT / 0.8; rot = -0.5 * Math.sin(k * Math.PI) + Math.sin(k * 22) * 0.07; hy = -Math.abs(Math.sin(k * Math.PI * 2)) * 20 * (1 - k); }
      const br = running || H.pose ? 0 : Math.sin(T * 3) * 1.4, al = H.inv > 0 && Math.floor(T * 14) % 2 ? 0.45 : 1;
      if (H.ghost && !light) [26, 48].forEach((g, i) => heroDraw(x - g * Math.sign(H.ox || -1), y, 1.02 * hl.s, im, 0.22 - i * 0.08, rot));
      heroDraw(x, y + br + hy, 1.02 * hl.s, im, al, rot);
    } });
    if (E.on) list.push({ z: LANE[1].y + 0.3, f: () => {
      const en = A.en[ST().key], eb = en.b, x = E.x + E.ox, y = LANE[1].y + E.oy, s = en.s * (G.classList.contains("port") && inF() ? 0.9 : 1) * E.sc, b = 1 + Math.sin(T * 2.6) * 0.018; shadow(x, LANE[1].y, 44); if (!E.cal && !E.grey && state !== "leave") aura(x, y - 70, s, boss() ? 1.15 : 1); cx.save(); cx.globalAlpha = E.alpha; cx.translate(x, y); cx.rotate(E.rot); cx.scale(s * (2 - b) * (1 + E.sit * 0.06), s * b * (1 - E.sit * 0.12)); if (E.cal && !light) cx.filter = "brightness(1.1) saturate(1.15)"; else if (E.hurt > 0.05 && !light) cx.filter = `brightness(${1 + E.hurt * 1.6})`; cx.drawImage(en.im, eb[0], eb[1], eb[2], eb[3]); if (E.grey > 0.02) { cx.globalAlpha = E.alpha * E.grey; cx.filter = "none"; cx.drawImage(en.grey, eb[0], eb[1], eb[2], eb[3]); } cx.restore(); if (E.cal) { cx.save(); cx.font = '800 17px "Exo 2", sans-serif'; cx.textAlign = "center"; cx.lineWidth = 6; cx.lineJoin = "round"; cx.strokeStyle = "#0a3d2c"; cx.fillStyle = "#8dffcf"; const ty = y + eb[1] * s * b * 0.8 - 2; cx.strokeText("✓ Calibrated", x, ty); cx.fillText("✓ Calibrated", x, ty); cx.restore(); }
      if (S && S.slash > 0) { cx.save(); cx.globalAlpha = S.slash; cx.strokeStyle = "#eafffb"; cx.lineWidth = 9; cx.lineCap = "round"; cx.shadowColor = "#38e1c9"; cx.shadowBlur = 24; cx.beginPath(); cx.arc(E.x - 18, LANE[1].y - 66, 62, -1.9, 1.1); cx.stroke(); cx.restore(); }
    } });
    if (state === "run" || state === "meet" || state === "leave" || state === "ready") list.push({ z: hl.y - 0.4, f: () => { const vx = hx - 52 + Math.sin(T * 1.7) * 5, vy = hl.y - 128 * hl.s + Math.sin(T * 3.1) * 5, st2 = state === "run" && H.hitT < 0.8; cx.save(); cx.translate(vx, vy); if (st2) cx.rotate(Math.sin(H.hitT * 26) * 0.3); cx.drawImage(A.volt, -27, -30, 54, 52); cx.restore(); } });
    if (BOLT) list.push({ z: 950, f: () => { const x0 = H.x + 20, y0 = LANE[1].y - 130, y1 = LANE[1].y - 20; cx.save(); cx.strokeStyle = "#ffe14d"; cx.lineWidth = 6; cx.lineJoin = "round"; cx.shadowColor = "#ffe14d"; cx.shadowBlur = light ? 0 : 22; cx.beginPath(); cx.moveTo(x0, y0); for (let i = 1; i < 6; i++) cx.lineTo(x0 + (reduce ? 0 : (Math.random() - 0.5) * 34), y0 + ((y1 - y0) * i) / 6); cx.lineTo(x0, y1); cx.stroke(); cx.restore(); } });
    if (PJ) list.push({ z: 900, f: () => { const c = { blaster: "#39ff9a", bow: "#6cc4ff", staff: "#ff8a2a" }[PJ.k] || "#8dffef", rr = PJ.big ? 17 : 12; cx.save(); cx.shadowColor = c; cx.shadowBlur = light ? 0 : 20; cx.fillStyle = c; cx.beginPath(); cx.arc(PJ.x, PJ.y, rr, 0, 7); cx.fill(); cx.globalAlpha = 0.45; cx.beginPath(); cx.arc(PJ.x - 24, PJ.y, rr * 0.7, 0, 7); cx.fill(); cx.globalAlpha = 1; cx.fillStyle = "#fff"; cx.beginPath(); cx.arc(PJ.x, PJ.y, rr * 0.45, 0, 7); cx.fill(); cx.restore(); } });
    if (SP.on) list.push({ z: 999, f: () => spirit(SP.x, SP.y, SP.s, SP.a, SP.crack) });
    list.sort((a, b) => a.z - b.z).forEach((z) => z.f());
    P.forEach((p) => { cx.globalAlpha = clamp(1 - p.t / p.l, 0, 1); cx.fillStyle = p.col; cx.beginPath(); if (p.px) { cx.fillRect(p.x - p.r, p.y - p.r, p.r * 2, p.r * 2); return; } cx.arc(p.x, p.y, p.r + (p.grow || 0) * p.t, 0, 7); cx.fill(); if (p.coin) { cx.lineWidth = 1.6; cx.strokeStyle = "#8a5a00"; cx.stroke(); } }); cx.globalAlpha = 1;
    if (!inF() && !(menu && scene === "camp")) tile(TH.front, scroll * 1.35, 0);
    cx.textAlign = "center"; F.forEach((f) => { cx.globalAlpha = clamp(1.6 - f.t * 1.6, 0, 1); cx.font = `800 ${f.big ? 30 : 21}px "Exo 2", sans-serif`; cx.lineWidth = 6; cx.lineJoin = "round"; cx.strokeStyle = "rgba(10,16,48,.9)"; const yy = f.y - ease(f.t) * 34; cx.strokeText(f.s, f.x, yy); cx.fillStyle = f.col; cx.fillText(f.s, f.x, yy); }); cx.globalAlpha = 1;
    cx.restore();
    if (flash > 0.02) { cx.fillStyle = `rgba(255,255,255,${flash * 0.7})`; cx.fillRect(-20, -20, W + 40, VH + 40); }
  }
  function aura(x, y, s, z) {   // the spirit shows faintly behind the creature, with red eyes
    const k = 0.75 + Math.sin(T * 3.1) * 0.15; cx.save(); const g = cx.createRadialGradient(x, y, 10, x, y, 104 * s * 1.5); const rg = E.rage, mix = (a, b) => Math.round(a + (b - a) * rg); g.addColorStop(0, `rgba(${mix(38, 120)},4,${mix(62, 20)},${(0.62 + rg * 0.2) * k})`); g.addColorStop(0.6, `rgba(${mix(86, 220)},${mix(10, 20)},${mix(96, 30)},${(0.32 + rg * 0.2) * k})`); g.addColorStop(1, `rgba(${mix(86, 220)},10,${mix(96, 30)},0)`); cx.fillStyle = g; cx.fillRect(x - 170, y - 170, 340, 340);
    if (!light) spirit(x + 6, y - 46 * (z || 1) * (z > 1 ? 1.5 : 1) + Math.sin(T * (2 + E.rage * 5)) * 4, 0.72 * (z || 1) * (1 + E.rage * 0.12), (0.5 + E.rage * 0.25) * k, 0); cx.restore();
  }
  function spirit(x, y, s, a, crack) {
    cx.save(); cx.translate(x, y); cx.scale(s, s); cx.globalAlpha = a;
    const j = (i) => Math.sin(T * 7 + i * 2.1) * 5;
    cx.beginPath(); cx.moveTo(-34, 44); cx.quadraticCurveTo(-62, 0 + j(1), -44, -38); cx.lineTo(-54 + j(2), -78); cx.lineTo(-24, -58); cx.lineTo(-8 + j(3), -96); cx.lineTo(12, -60); cx.lineTo(44 + j(4), -86); cx.lineTo(42, -36); cx.quadraticCurveTo(64, 4 + j(5), 34, 44); cx.lineTo(22, 26 + j(6)); cx.lineTo(8, 52); cx.lineTo(-8, 28 + j(7)); cx.lineTo(-20, 50); cx.closePath();
    const g = cx.createLinearGradient(0, -90, 0, 50); g.addColorStop(0, "#5c1a86"); g.addColorStop(0.5, "#24083c"); g.addColorStop(1, "rgba(18,4,34,.15)"); cx.fillStyle = g; cx.fill(); cx.lineWidth = 3; cx.strokeStyle = "#c04bff"; cx.stroke();
    cx.fillStyle = "#ff3048"; cx.shadowColor = "#ff3048"; cx.shadowBlur = light ? 0 : 14; cx.beginPath(); cx.moveTo(-28, -30); cx.lineTo(-6, -18); cx.lineTo(-24, -12); cx.closePath(); cx.moveTo(28, -30); cx.lineTo(6, -18); cx.lineTo(24, -12); cx.closePath(); cx.fill();
    if (crack >= 0.01 || a > 0.9) { cx.beginPath(); cx.ellipse(0, 8, 13, 5 + crack * 15, 0, 0, 7); cx.fill(); }
    cx.shadowBlur = 0; cx.strokeStyle = "#39e6ff"; cx.lineWidth = 2; for (let i = 0; i < 3; i++) { const yy = -70 + ((T * 90 + i * 43) % 110); cx.globalAlpha = a * 0.55; cx.beginPath(); cx.moveTo(-40 + j(i) * 3, yy); cx.lineTo(-8 + j(i + 4) * 3, yy); cx.stroke(); }
    if (crack > 0.05) { cx.globalAlpha = a; cx.strokeStyle = "#f4feff"; cx.lineWidth = 3.5; cx.shadowColor = "#8dffef"; cx.shadowBlur = light ? 0 : 16; [[[0, -90], [8, -58], [-10, -34], [6, -4], [-4, 40]], [[-44, -40], [-18, -30], [-10, -34]], [[42, -50], [20, -26], [6, -4]], [[-34, 20], [-12, 10], [6, -4]]].forEach((l, i) => { if (crack * 4 < i) return; cx.beginPath(); l.forEach((q, n) => (n ? cx.lineTo(q[0], q[1]) : cx.moveTo(q[0], q[1]))); cx.stroke(); }); }
    cx.restore();
  }
  const speed0 = () => Math.min(330, (W - heroX2() + 60) / (G.classList.contains("port") ? 2.1 : 2.9));

  /* ---------- loop ---------- */
  let slow = 0, frames = 0;
  function frame(now) {
    requestAnimationFrame(frame); if (!A) return;
    if (state === "title" && scene === "none") { last = now; return; }   // the map and the road cover the canvas
    const raw = last ? (now - last) / 1000 : 0.016; last = now; if (paused) { return; }
    const dt = Math.min(0.05, raw);
    if (state === "run" && raw < 0.3) { frames++; if (raw > 0.03) slow++; if (frames > 150) { if (slow > 75 && !light) { light = true; layout(); } frames = slow = 0; } }
    T += dt; shake *= Math.pow(0.002, dt); flash *= Math.pow(0.01, dt); E.hurt *= Math.pow(0.02, dt);
    if (state === "title" && scene === "open") { scroll += 70 * dt; H.yl = 1; }
    if (state === "run") stepRun(dt);
    const cur = anims; anims = []; cur.forEach((a) => { a.t += dt * (state === "win" ? fast : 1); a.fn(clamp(a.t / a.d, 0, 1)); if (a.t >= a.d) a.ok(); else anims.push(a); });
    P.forEach((p) => { p.t += dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; }); P = P.filter((p) => p.t < p.l); F.forEach((f) => { f.t += dt; }); F = F.filter((f) => f.t < 1);
    draw();
  }

  /* ---------- controls ---------- */
  addEventListener("keydown", (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (state === "win" && !$("#over").hidden) { if (e.key === "Escape") $("#over").hidden = true; return; }
    if (state === "win") { if (e.key === "Enter" || e.key === " ") { if ($("#win").hidden) { e.preventDefault(); fast = 8; } else if (!$("#win").classList.contains("done")) { e.preventDefault(); $("#win").click(); } } return; }
    if (X.JF.key(e)) return;
    if (!$("#over").hidden || !$("#turn").hidden) { if (e.key === "Escape" && paused && !document.querySelector("#over [data-o=contfs]")) pause(false); return; }
    if (state === "run") { if (e.key === "ArrowUp" || e.key === "w") { e.preventDefault(); if (!e.repeat) setLane(-1); } else if (e.key === "ArrowDown" || e.key === "s") { e.preventDefault(); if (!e.repeat) setLane(1); } }
    if (e.key === "Escape" && !$("#vtip").hidden) { voltTip(false); return; }
    if (state === "fight" && Q && (e.key === "h" || e.key === "v")) { voltTip($("#vtip").hidden); return; }
    if (e.key === "Escape" && state === "fight" && Q && Q.read) { read(false); return; }
    if (e.key === "Escape" || (e.key === "p" && state === "run")) { pause(true); return; }
    if (state === "fight" && Q && Q.read) { if (e.key === "Enter" && !(document.activeElement && document.activeElement.id)) { e.preventDefault(); read(false); } return; }
    if (state === "fight") { if (Q && Q.s.choice) { if (/^[1-4]$/.test(e.key)) { const b = document.querySelectorAll("#fight [data-ch]")[+e.key - 1]; if (b && !b.disabled) check(+b.dataset.ch); } return; } if (/^[0-9.]$/.test(e.key)) { e.preventDefault(); key(e.key); } else if (e.key === ",") key("."); else if (e.key === "-" || e.key === "−") key("±"); else if (e.key === "Backspace") { e.preventDefault(); key("⌫"); } else if (e.key === "Enter" && !(document.activeElement && document.activeElement.dataset.k)) { e.preventDefault(); check(); } }
  });
  let ts = null;
  G.addEventListener("pointerdown", (e) => { if (!$("#vtip").hidden && !e.target.closest("#vtip, #volt")) voltTip(false); }, true);   // a tap outside closes the hint
  G.addEventListener("pointerdown", (e) => { if (state === "win" && $("#win").hidden) fast = 8; });   // tap: skip the scene
  G.addEventListener("pointerdown", (e) => { if (state === "run" && e.pointerType === "mouse" && !e.target.closest("button")) { const by = cv.getBoundingClientRect().top + (top + laneAt(H.lane).y - 44) * K; setLane(e.clientY < by ? -1 : 1); return; }   // mouse: click above or below the hero
    if (state === "run" && !e.target.closest("button")) ts = { y: e.clientY, x: e.clientX, id: e.pointerId, done: false }; });
  G.addEventListener("pointermove", (e) => { if (!ts || ts.done || e.pointerId !== ts.id) return; const d = e.clientY - ts.y; if (Math.abs(d) > 26 && Math.abs(d) > Math.abs(e.clientX - ts.x)) { setLane(d > 0 ? 1 : -1); ts.done = true; } });
  G.addEventListener("wheel", (e) => { if (state !== "run") return; const n = performance.now(); if (n - wheelAt < 220 || Math.abs(e.deltaY) < 8) return; wheelAt = n; setLane(e.deltaY > 0 ? 1 : -1); }, { passive: true });
  let wheelAt = 0;
  ["pointerup", "pointercancel"].forEach((n) => G.addEventListener(n, () => { ts = null; }));
  [["#bUp", -1], ["#bDn", 1]].forEach(([s, d]) => $(s).addEventListener("pointerdown", (e) => { e.preventDefault(); setLane(d); }));
  $("#bPause").addEventListener("click", () => pause(true));
  G.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (X.JF.click(b)) return;
    if (b.dataset.hi != null) { Q.hi = +b.dataset.hi; paintQ(); if ($("#fight").classList.contains("fit3")) voltTip(true); return; } if (b.id === "fDn") { const f = $("#fq"); f.scrollBy({ top: f.clientHeight * 0.7, behavior: reduce ? "auto" : "smooth" }); return; }
    if (b.id === "volt") { voltTip($("#vtip").hidden); return; } if (b.id === "vx") { voltTip(false); return; }
    if (b.dataset.k) key(b.dataset.k); else if (b.id === "go") check(); else if (b.dataset.ch != null) check(+b.dataset.ch); else if (b.id === "fRead") read(!(Q && Q.read)); else if (b.id === "fBack") read(false);
    else if (b.dataset.o === "contfs") { X.JF.yesFs(); pause(false); } else if (b.dataset.o === "contno") { X.JF.noFs(); pause(false); }
    else if (b.dataset.o === "cont") { X.JF.full(); pause(false); }
    else if (b.dataset.o === "snd") { sound(!snd, !snd); b.textContent = snd ? "🔊 Sound on" : "🔇 Sound off"; }
    else if (b.dataset.o === "revive") { X.JF.full(); revive(); } else if (b.dataset.o === "again") { X.JF.full(); drop(); X.JF.ready(); }
    else if (b.dataset.o === "road") X.JF.road(); else if (b.dataset.o === "notes") { JS.flush(); location.href = `chapter-${ci + 1}.html`; }
    else if (b.dataset.o === "next") { X.JF.full(); X.JF.play(ci, si + 1); }  else if (b.dataset.o === "map") X.JF.map(ci, false, WIN && WIN.first); else if (b.dataset.o === "share") X.JF.share(WIN);
    else if (b.dataset.o === "work") over(`<h2>Full working</h2><p class="dm">Compare with your paper.</p><div class="wks sl" tabindex="0">${WIN.html}</div><div class="btns"><button class="big" data-o="hide">Close</button></div>`), X.JR.fades(); else if (b.dataset.o === "hide") $("#over").hidden = true;
    else if (b.dataset.o === "restart") { const lose = S.rs; if (lose > 0 && !b.dataset.sure) { b.dataset.sure = "1"; b.textContent = `Lose this run's ${lose} small coin${lose > 1 ? "s" : ""}? Tap again`; return; } $("#over").hidden = true; startRun(true); draw(); paused = true; X.JF.count(() => { paused = false; last = 0; }, () => pause(true)); }
  });
  document.addEventListener("visibilitychange", () => { if (document.hidden && (state === "run" || state === "meet")) pause(true); });
  addEventListener("resize", () => { layout(); if (state === "win" && $("#win").hidden && G.classList.contains("port")) { H.x = fightX(0); E.x = W * 0.58; } else if (inF()) { H.x = fightX(0); E.x = fightX(1); } else if (state === "ready") H.x = heroX(); if (state === "fight" && Q) { fit(); more(); } X.JF.resize(); if (A && paused) draw(); });
  document.addEventListener("contextmenu", (e) => { if (e.target === cv) e.preventDefault(); });

  let mus = JS.ls.get("nmk-mus") !== "0", vol = Math.max(0, Math.min(100, +(JS.ls.get("nmk-musv") || 60))) / 100;   // kept on this device, as in the game before
  function sound(fx, m, v) { snd = fx; mus = m; if (v != null) vol = v; JS.ls.set("nmk-msnd", snd ? "1" : "0"); JS.ls.set("nmk-mus", mus ? "1" : "0"); if (v != null) JS.ls.set("nmk-musv", String(Math.round(vol * 100))); if (MUS) { try { if (mus) { ctx(); MUS.init(ctx); MUS.setStyle("synth"); MUS.setMood(0); MUS.setVolume(vol * 0.75); MUS.start(); } else MUS.stop(); } catch (e) { /* no sound */ } } }
  function quiet(k) { if (MUS && mus) try { MUS.setVolume(vol * 0.75 * k); } catch (e) { /* no sound */ } }   // softer on the menu and Ready screens
  window.JGAME = { $, G, X, JS, reduce, touch, hero, HERO0, BEST, SAVED, tier, redraw: () => A.heroPics(tier()), STAS, station, resumeFight, allCoins, drop: (c, k) => JS.drop(WS[c].missions[k]), get si() { return si; }, get ci() { return ci; }, get WS() { return WS; }, W: () => W, H, MUS, beep, FX, clear, show, newGame, startRun, turned, isPort, layout, sound, quiet, pause, draw, get S() { return S; }, get A() { return A; }, get state() { return state; }, get scene() { return scene; }, get snd() { return snd; }, get mus() { return mus; }, get vol() { return vol; }, get paused() { return paused; },
    boot: (gate, done) => JS.start(gate, async (ws) => {
      WS = ws; Object.assign(hero, HERO0, JS.parse(JS.ls.get("nmk-hero"), {}));
      if (hero.name && JS.banned(JS.uid(), hero.name)) { hero.name = ""; hero.at = new Date().toISOString(); JS.nameRemoved = true; JS.saveHero(hero); }   // removed by a lecturer: the nickname shows until a new name is saved
      const a = await J.load(hero, clamp((G.clientHeight / 360) * Math.min(2, devicePixelRatio || 1), 1, 2.4), tier()); A = a; X.JF.loaded(); requestAnimationFrame(frame); G.dataset.ready = "1"; done();
    }) };
})();
