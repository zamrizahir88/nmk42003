/* NMK42003 Lab 4: Local Data Acquisition (DAQ), virtual lab: the tank level data logger.
   A 10 kΩ variable resistor plays the part of a tank's level sensor. The page rehearses sending numbers to Excel with
   Data Streamer (the COM port, the ribbon, the channels), wiring and calibrating the sensor, recording and plotting a CSV
   file; then a pre-lab check, the Lab Task rehearsal and a printable plan.
   Block programs are real TUNIOT pictures; the Excel screens that can be clicked are drawn and marked "Simulation".
   Shared lab pieces are in labkit.js; the page engine is in lab.js. */
(function () {
  "use strict";
  const { esc, stepsHtml, reduceMotion, store, chips, wireChips, codeBlock, fold, player } = Lab;
  const { $, T, clamp, every, pinXY, board, serialBox, shot, SER, where, HEAD } = LabKit;
  const BIMG = "assets/img/lab-4/blocks/", XIMG = "assets/img/lab-4/excel/";
  const f1 = (x) => x.toFixed(1), f2 = (x) => x.toFixed(2);
  const TALL = window.matchMedia("(max-width: 640px)");
  const SIM = '<span class="sim-tag">Simulation</span>', REAL = '<span class="real-tag">Real picture</span>';
  const see = (h) => `<div class="see4"><strong>You should see:</strong> ${h}</div>`;
  const checkBox = (items) => `<div class="callout info"><strong>Checkpoint</strong><ul class="chk4">${items.map((x) => `<li>${x}</li>`).join("")}</ul></div>`;
  const fixBox = (rows) => `<div class="callout warn"><strong>If it doesn't work</strong><table class="fix4"><tbody>${rows.map(([a, b]) => `<tr><th scope="row">${a}</th><td>${b}</td></tr>`).join("")}</tbody></table></div>`;
  // one frame round every simulation: the tag on the left, its own small controls on the right
  const sim = (body, tools = "") => `<div class="sim4"><div class="sim4-h">${SIM}${tools ? `<div class="sim4-t">${tools}</div>` : ""}</div>${body}</div>`;
  // steps with a real picture beside each one: [text, picture html]
  const picSteps = (items) => `<ol class="do4 pics">${items.map(([t, p]) => `<li><div class="ps4${p ? "" : " solo"}"><div>${t}</div>${p ? `<div>${p}</div>` : ""}</div></li>`).join("")}</ol>`;
  const blockTable = (head, rows) => `<table class="t4 blk"><thead><tr><th scope="col">${head}</th><th scope="col">Drawer</th><th scope="col">What it does</th></tr></thead><tbody>${rows.map((r) => `<tr><th scope="row">${r[0]}</th><td><span class="blk-l">Drawer: </span>${r[1]}</td><td>${r[2]}</td></tr>`).join("")}</tbody></table>`;
  const steps = (items, start) => `<ol class="do4"${start ? ` start="${start}"` : ""}>${items.map((x) => `<li>${x}</li>`).join("")}</ol>`;

  /* =====================================================================
     The virtual level sensor. The knob gives 0 to 3.3 V; the sensor is "empty" at 0.30 V and "full" at 2.70 V.
     The ADC model follows a typical ESP32: nothing near 0 V, a straight line in the middle, steeper near the top.
     Each device gets a slightly different line, as real boards do.
     ===================================================================== */
  const SENSOR = (() => {
    let s = store.get("nmk-lab4-sensor", null);
    if (!s || !(s.g >= 1236 && s.g <= 1266) || !(s.o >= 0.11 && s.o <= 0.14)) { s = { g: 1238 + Math.round(Math.random() * 26), o: Math.round((0.112 + Math.random() * 0.024) * 1000) / 1000 }; store.set("nmk-lab4-sensor", s); }
    return s;
  })();
  const V0 = 0.3, V1 = 2.7, levelOf = (v) => ((v - V0) / (V1 - V0)) * 100, voltOf = (lv) => V0 + (lv / 100) * (V1 - V0);
  const adcOf = (v) => { const k = 2.78, y = SENSOR.g * (k - SENSOR.o); return clamp(v <= SENSOR.o ? 0 : v <= k ? SENSOR.g * (v - SENSOR.o) : y + ((4095 - y) * (v - k)) / (3.16 - k), 0, 4095); };
  const jitter = (n = 9) => (Math.random() + Math.random() + Math.random() - 1.5) * n;
  const readAdc = (v, quiet) => { const b = adcOf(v); return Math.round(clamp(b + (quiet || b <= 0 || b >= 4095 ? 0 : jitter()), 0, 4095)); };

  /* =====================================================================
     Drawings: the tank and the bench (tank, knob, three wires, ESP32)
     ===================================================================== */
  function tank(x, y, w, h, lv, label = true) {
    const L = clamp(lv, 0, 100), top = y + h - 6 - ((h - 16) * L) / 100;
    let s = `<rect class="tk-water" x="${x + 4}" y="${f1(top)}" width="${w - 8}" height="${f1(y + h - 4 - top)}" rx="4"/><path class="tk-top" d="M${x + 6},${f1(top)}q${(w - 12) / 4},-5 ${(w - 12) / 2},0t${(w - 12) / 2},0"/>`;
    s += `<path class="tk-wall" d="M${x},${y}V${y + h - 8}q0,8 8,8H${x + w - 8}q8,0 8,-8V${y}"/>`;
    [0, 50, 100].forEach((p) => { const yy = y + h - 6 - ((h - 16) * p) / 100; s += `<path class="tk-line" d="M${x + w},${f1(yy)}h8"/>${T(x + w + 11, f1(yy + 4), p + "%", "start", "tk-s")}`; });
    if (label) s += T(x + w / 2, y + h / 2 + 6, `${Math.round(L)}%`, "middle", "tk-p") + T(x + w / 2, y + h + 20, "Water tank", "middle", "tk-s");
    return s;
  }
  function geo(tall) {
    const g = tall ? { tall, VW: 380, VH: 482, RX: 270, RY: 186, BX: 24, BY: 322, BK: 0.92, TX: 18, TY: 34, TW: 100, TH: 170 }
      : { tall, VW: 690, VH: 318, RX: 280, RY: 178, BX: 408, BY: 104, BK: 0.74, TX: 18, TY: 34, TW: 118, TH: 226 };
    [g.VPX, g.VPY] = pinXY(g.BX, g.BY, g.BK, "top", "VP"); [g.GX, g.GY] = pinXY(g.BX, g.BY, g.BK, "bot", "GND"); [g.PX, g.PY] = pinXY(g.BX, g.BY, g.BK, "bot", "3V3"); [g.IX, g.IY] = pinXY(g.BX, g.BY, g.BK, "top", "VIN");
    return g;
  }
  let G = geo(TALL.matches);
  const RIGS = [];
  TALL.addEventListener("change", () => { G = geo(TALL.matches); RIGS.forEach((f) => f()); });
  const dash = (p) => (p >= 1 ? "" : ` pathLength="1" stroke-dasharray="1" stroke-dashoffset="${(1 - p).toFixed(3)}"`);
  const wire = (cls, d, p = 1) => (p <= 0 ? "" : `<path class="wire-c" d="${d}"${dash(p)}/><path class="wire ${cls}" d="${d}"${dash(p)}/>`);
  const kdeg = (k) => -135 + 270 * k;   // knob 0..1
  // o: { k: knob 0..1, v: volts at the middle pin, prog: {r, k, y}, r1, r2, dead, mode: "ok" | "vin" | "swap" }
  function rigSvg(o) {
    const { tall, VW, VH, RX, RY, BX, BY, BK, VPX, VPY, GX, GY, PX, PY, TX, TY, TW, TH, IX, IY } = G, pg = o.prog || { r: 1, k: 1, y: 1 }, L = RX - 25, Rt = RX + 25, ly = RY + 64, vin = o.mode === "vin", swap = o.mode === "swap";
    let s = tank(TX, TY, TW, TH, o.dead ? 0 : levelOf(o.v));
    s += `<path class="tk-line" stroke-dasharray="4 5" d="M${TX + TW + 46},${RY}H${RX - 42}"/>`;
    s += `<path class="leg" d="M${L},${RY + 46}V${ly}M${RX},${RY + 46}V${ly}M${Rt},${RY + 46}V${ly}"/><rect class="pot4" x="${RX - 38}" y="${RY - 36}" width="76" height="86" rx="10"/>`;
    s += T(L, RY + 45, "1", "middle", "leg-n") + T(RX, RY + 45, "2", "middle", "leg-n") + T(Rt, RY + 45, "3", "middle", "leg-n") + T(RX, RY - 64, "10 kΩ variable", "middle", "tk-s") + T(RX, RY - 46, "resistor", "middle", "tk-s");
    s += board(BX, BY, { k: BK, pwr: pg.r >= 1, hi: ["t:VP", "b:GND"].concat(vin ? ["t:VIN"] : ["b:3V3"]) }) + T(VPX + 8, BY - 5, "VP", "start", "wl") + (vin ? T(IX + 8, BY - 5, "VIN", "start", "wl") : T(PX - 5, BY + 120 * BK + 16, "3V3", "end", "wl")) + T(GX + 6, BY + 120 * BK + 16, "GND", "start", "wl");
    const rx = swap ? L : Rt, kx = swap ? Rt : L;
    if (vin) s += tall ? wire("r", `M${Rt},${ly}V${ly + 14}H370V302H${IX}V${IY}`, pg.r) : wire("r", `M${Rt},${ly}V${ly + 14}H364V80H${IX}V${IY}`, pg.r);
    else s += tall ? wire("r", `M${rx},${ly}V${ly + 14}H368V456H${PX}V${PY}`, pg.r) : wire("r", `M${rx},${ly}V${ly + 14}H${PX}V${PY}`, pg.r);
    s += tall ? wire("k", `M${kx},${ly}V${ly + 24}H12V471H${GX}V${GY}`, pg.k) : wire("k", `M${kx},${ly}V${ly + 48}H${GX}V${GY}`, pg.k);
    s += wire("y", tall ? `M${RX},${ly}V${ly + 36}H${VPX}V${VPY}` : `M${RX},${ly}V${ly + 31}H378V64H${VPX}V${VPY}`, pg.y);
    s += `<g class="rig-k" transform="rotate(${kdeg(o.k)} ${RX} ${RY})"><circle class="kn4" cx="${RX}" cy="${RY}" r="27"/><path class="kn4-m" d="M${RX},${RY - 6}V${RY - 22}"/></g>`;
    if (o.dead) { const [dx, dy, dw] = tall ? [174, 18, 200] : [396, 6, 284]; s += `<circle class="burn-pin" cx="${VPX}" cy="${VPY}" r="8"/><path class="burn-x" d="M${VPX - 6},${VPY - 6}l12,12m0,-12l-12,12"/><g class="dead-banner"><rect x="${dx}" y="${dy}" width="${dw}" height="40" rx="8"/>${T(dx + dw / 2, dy + 26, "⚡ VP PIN DAMAGED", "middle", "db-t")}</g>`; }
    else if (o.r1) { const [x, y, w] = tall ? [188, 18, 188] : [408, 4, 200]; s += `<g class="rd"><rect x="${x}" y="${y}" width="${w}" height="50" rx="6"/>${T(x + 10, y + 20, esc(o.r1), "start", "rd-l")}${T(x + 10, y + 40, esc(o.r2 || ""), "start", "rd-v hi")}</g>`; }
    let VB = VH;
    if (o.mm) {   // the multimeter: black probe on pin 1, red probe on pin 2
      const w = 168, x = tall ? 106 : 500, y = tall ? 494 : 224, h = 78; VB = tall ? 580 : 352;
      s += `<circle class="pb k" cx="${L}" cy="${ly - 2}" r="5"/><circle class="pb r" cx="${RX}" cy="${ly - 2}" r="5"/>`;
      if (!tall) s += `<path class="lead c" d="M${L},${ly - 2}H${L - 16}V340H${x + 30}V${y + h}"/><path class="lead k" d="M${L},${ly - 2}H${L - 16}V340H${x + 30}V${y + h}"/><path class="lead c" d="M${RX},${ly + 10}V326H${x - 14}V${y + 40}H${x}"/><path class="lead r" d="M${RX},${ly + 10}V326H${x - 14}V${y + 40}H${x}"/>`;
      s += `<rect class="mm4" x="${x}" y="${y}" width="${w}" height="${h}" rx="10"/><rect class="mm4-s" x="${x + 12}" y="${y + 10}" width="${w - 24}" height="34" rx="5"/>${T(x + w / 2, y + 35, `${f2(o.v)} V`, "middle", "mm4-t")}${T(x + w / 2, y + 66, "Multimeter (DC V)", "middle", "mm4-l")}`;
      if (tall) s += T(98, 526, "Black: pin 1", "end", "tk-s") + T(98, 548, "Red: pin 2", "end", "tk-s");
    }
    return `<svg class="scene rig${tall ? " tall" : ""}" viewBox="0 0 ${VW} ${VB}" role="img" aria-label="${esc(o.aria || `A water tank at ${Math.round(levelOf(o.v))} percent, imitated by a variable resistor wired to the ESP32: pin 1 to GND, pin 2 to VP, pin 3 to 3V3.`)}">${s}</svg>`;
  }
  // an interactive bench: drag the knob or use the slider
  let RN = 0;
  function makeRig(host, o = {}) {
    const id = `rig4-${++RN}`, st = Object.assign({ k: 0.35, mode: "ok" }, o.state);
    host.innerHTML = `<figure class="scene-box rig-box"><div class="rig-svg"></div><figcaption>${o.caption || "Drag the knob, or use the slider. Turning it up is like filling the tank."}</figcaption></figure>
      <div class="slider-field rig-knob"><label for="${id}">Turn the knob: <output></output></label><div class="fine4">${o.fine ? `<button type="button" class="btn ghost small" data-f="-1" aria-label="A little down">−</button>` : ""}<input type="range" id="${id}" min="0" max="1000" step="1" value="${st.k * 1000}">${o.fine ? `<button type="button" class="btn ghost small" data-f="1" aria-label="A little up">+</button>` : ""}</div></div>`;
    const box = $(".rig-svg", host), sl = $("input", host), out = $("output", host);
    const volts = () => { const top = st.mode === "vin" ? 5 : 3.3; return top * (st.mode === "swap" ? 1 - st.k : st.k); };
    const draw = () => { const v = volts(); out.textContent = `${f2(v)} V`; box.innerHTML = rigSvg(Object.assign({}, st, { v }, o.read ? o.read(v, st) : {})); };
    const set = (k) => { st.k = clamp(k, 0, 1); sl.value = Math.round(st.k * 1000); draw(); if (o.onChange) o.onChange(volts(), st); };
    sl.addEventListener("input", () => { const k = +sl.value / 1000; set(k); });
    host.addEventListener("click", (e) => { const b = e.target.closest("[data-f]"); if (b) set((Math.round(st.k * 330) + +b.dataset.f) / 330); });
    let drag = false;
    const at = (e) => { const r = box.querySelector("svg").getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * G.VW - G.RX, y = ((e.clientY - r.top) / r.height) * box.querySelector("svg").viewBox.baseVal.height - G.RY; return clamp(((clamp((Math.atan2(x, -y) * 180) / Math.PI, -135, 135)) + 135) / 270, 0, 1); };
    box.addEventListener("pointerdown", (e) => { if (!e.target.closest(".kn4")) return; drag = true; e.preventDefault(); try { box.setPointerCapture(e.pointerId); } catch (x) { /* older browsers */ } set(at(e)); });
    box.addEventListener("pointermove", (e) => { if (drag) set(at(e)); });
    ["pointerup", "pointercancel"].forEach((n) => box.addEventListener(n, () => { drag = false; }));
    RIGS.push(draw); draw();
    return { st, volts, set, draw, upd(p) { Object.assign(st, p); draw(); } };
  }
  function logBox(el, max = 12) { const o = $(".serial-o", el), l = []; return { add(t) { l.push(t); if (l.length > max) l.shift(); o.textContent = l.join("\n") + "\n"; }, clear() { l.length = 0; o.textContent = ""; } }; }
  const JUNK = "⸮x�~øÿ¿⸮þ`\\u⸮".split(""), junk = (n) => Array.from({ length: n }, () => JUNK[Math.floor(Math.random() * JUNK.length)]).join("");

  /* =====================================================================
     BEFORE YOU START
     ===================================================================== */
  const KIT = [
    ["ESP32 Wi-Fi module and micro-USB data cable", "It must be a data cable. Some cables only charge."],
    ["10 kΩ variable resistor", "The same one as in Lab 2. No protractor and no pointer this time."],
    ["Multimeter", "The standard for the calibration."],
    ["Breadboard and 5 male-female jumper wires", "Three wires for the sensor, two more for the Lab Task LED."],
    ["LED and resistor (220 Ω to 1 kΩ)", "The alarm light of the Lab Task."],
    ["Windows computer", "Data Streamer works only in Excel for Windows (desktop), not in the browser or on a Mac."]
  ];
  const SOFT = [
    ["TUNIOT for ESP32", "Build the programs from blocks.", "http://easycoding.tn/esp32/demos/code/"],
    ["Arduino IDE", "Uploads the code and shows the Serial Monitor.", "https://www.arduino.cc/en/software"],
    ["Microsoft Excel (Microsoft 365, Windows)", "With the Data Streamer add-in. Lesson 1 shows how to turn it on.", ""],
    ["A web browser", "For TUNIOT and this page.", ""]
  ];
  const FLOW = [["l1", "1", "Send", "Numbers from the ESP32 to Excel, with no wiring"], ["l2", "2", "Connect", "Wire the level sensor and send two channels"], ["l3", "3", "Calibrate", "Five points against the multimeter"], ["l4", "4", "Record", "Save a CSV file and plot it"], ["exercises", "✓", "Check", "Pass the Pre-Lab Check to unlock the task"], ["labtask", "★", "Plan", "Rehearse the Lab Task and print your plan"]];
  function mountFlow(el) {
    const live = (h) => document.getElementById(h);
    el.innerHTML = `<ol class="flow">${FLOW.map(([h, n, t, d]) => `<li><a href="#${live(h) ? h : "kit"}"><span class="fl-n" aria-hidden="true">${n}</span><strong>${t}</strong><small>${d}</small></a></li>`).join("")}</ol>
      <table class="t4"><caption class="vh">Time plan for the 2-hour session</caption><thead><tr><th scope="col">Part</th><th scope="col">What you do</th><th scope="col">Time</th></tr></thead><tbody>
      ${[["Lesson 1", "Send numbers to Excel (no wiring)", 25], ["Lesson 2", "Connect the level sensor", 10], ["Lesson 3", "Calibrate the sensor", 20], ["Lesson 4", "Record and plot the level", 20], ["Lab Task", "Tank Incident Recorder", 30]].map(([a, b, c]) => `<tr><th scope="row">${a}</th><td>${b}</td><td class="n">${c} min</td></tr>`).join("")}</tbody></table>
      <p class="small-note">If time is short, do all the recordings in the lab and draw the charts at home for your report. The Lab Task must be shown in the lab.</p>`;
  }
  /* ---------- the path of one reading, from the sensor to the analysis ---------- */
  const PATH = [
    ["Sensor", "1.50 V", "The variable resistor plays the level sensor. Turning it up raises the voltage, like water filling a tank."],
    ["ESP32", "1725", "The ESP32's ADC measures the voltage at pin VP and turns it into a whole number from 0 to 4095."],
    ["USB cable", "12.03,1725", "The ESP32 sends each reading as one line of text. The commas separate the values."],
    ["Excel", "CH1 · CH2", "Data Streamer puts each value in its own channel: one column of the sheet. You watch it live."],
    ["CSV file", "saved", "Record Data writes every line into a file on the computer, so the readings are not lost."],
    ["Analysis", "chart", "Later you open the file and draw charts. The same data can be studied again and again."]
  ];
  const DQ = window.matchMedia("(max-width: 800px)");   // the snake, so that its words stay readable
  DQ.addEventListener("change", () => RIGS.forEach((f) => f()));
  function pathSvg(t) {
    const tall = DQ.matches, W = 138, H = 84, P = PATH.map((_, i) => (tall ? [i % 2 ? 222 : 20, 14 + Math.floor(i / 2) * 122] : [10 + i * 160, 14])), n = clamp(Math.floor(t), 0, 5), k = t - Math.floor(t);
    if (tall) { P[2] = [222, 136]; P[3] = [20, 136]; }   // a snake: 1 → 2, down, 4 ← 3, down, 5 → 6
    const mid = (i) => [P[i][0] + W / 2, P[i][1] + H / 2];
    let s = "";
    for (let i = 0; i < 5; i++) {
      const [ax, ay] = mid(i), [bx, by] = mid(i + 1), on = i === n && k > 0.45, c = on ? " on" : "";
      if (ay === by) { const d = bx > ax ? 1 : -1, x0 = ax + d * (W / 2 + 2), x1 = bx - d * (W / 2 + 9); s += `<path class="dq-a${c}" d="M${x0},${ay}H${x1}"/><path class="dq-h${c}" d="M${x1},${ay - 6}l${8 * d},6l${-8 * d},6z"/>`; }
      else { const y0 = ay + H / 2 + 2, y1 = by - H / 2 - 9; s += `<path class="dq-a${c}" d="M${ax},${y0}V${y1}"/><path class="dq-h${c}" d="M${ax - 6},${y1}l6,8l6,-8z"/>`; }
    }
    PATH.forEach(([a, v], i) => { const [x, y] = P[i]; s += `<g class="dq${i === n ? " on" : ""}" data-i="${i}" tabindex="0" role="button" aria-label="${a}: show what happens here"><rect x="${x}" y="${y}" width="${W}" height="${H}" rx="12"/>${T(x + 10, y + 19, i + 1, "start", "dq-n")}${T(x + W / 2, y + 44, a, "middle", "dq-t")}${T(x + W / 2, y + 69, i <= n ? v : "", "middle", "dq-v")}</g>`; });
    if (n < 5 && k > 0.45) { const q = (k - 0.45) / 0.55, [ax, ay] = mid(n), [bx, by] = mid(n + 1); s += `<circle class="dq-ball" cx="${f1(ax + (bx - ax) * q)}" cy="${f1(ay + (by - ay) * q)}" r="9"/>`; }
    return `<svg class="scene daq${tall ? " tall" : ""}" viewBox="0 0 ${tall ? "380 360" : "960 112"}" role="group" aria-label="The path of one reading: sensor, ESP32, USB cable, Excel, CSV file, analysis">${s}</svg>`;
  }
  function mountPath(el) {
    el.innerHTML = `<figure class="scene-box frame4"><div class="dq-host"></div><figcaption>The path of one reading. Tap a box to see what happens there.</figcaption><div class="pv-pl"></div><p class="pv-read" aria-live="polite"></p></figure>`;
    const host = $(".dq-host", el), read = $(".pv-read", el);
    let last = -1, cur = 5;
    const draw = (t) => { cur = t; const n = clamp(Math.floor(t), 0, 5); host.innerHTML = pathSvg(t); if (n !== last) { last = n; read.innerHTML = `<strong>${n + 1}. ${PATH[n][0]}.</strong> ${PATH[n][2]}`; } };
    player($(".pv-pl", el), el, { dur: 12, loop: false, draw: (t) => draw(t / 2), still: 10.2, label: "Path of one reading" });
    const go = (i) => { const r = $(".pl-s", el); r.value = Math.round(((i * 2 + 0.2) / 12) * 1000); r.dispatchEvent(new Event("input", { bubbles: true })); draw(i + 0.1); };
    host.addEventListener("click", (e) => { const g = e.target.closest("[data-i]"); if (g) go(+g.dataset.i); });
    host.addEventListener("keydown", (e) => { const g = e.target.closest("[data-i]"); if (g && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); const i = +g.dataset.i; go(i); const b = host.querySelector(`[data-i="${i}"]`); if (b) b.focus(); } });
    RIGS.push(() => draw(cur));
  }
  const wordsHtml = `<table class="t4"><thead><tr><th scope="col">Word</th><th scope="col">Meaning</th></tr></thead><tbody>
    ${[["Sample", "One reading taken at one moment."], ["Sampling interval", "The time between two readings. It is set by the <strong>Delay Ms</strong> block."], ["Channel (CH)", "One column of data in Excel: CH1, CH2, CH3 and so on."], ["Comma (,)", "Tells Excel to move to the next channel."], ["CSV file", "A simple data file. CSV means comma-separated values."], ["COM port", "The name of the USB connection, for example COM6."]].map(([a, b]) => `<tr><th scope="row">${a}</th><td>${b}</td></tr>`).join("")}</tbody></table>`;

  /* =====================================================================
     LESSON 1: sending numbers to Excel
     ===================================================================== */
  const code = (body) => HEAD + "\n\n" + body;
  const P1 = code(`long  Count;
void setup()
{
Count = 0;
Serial.begin(9600);

  Serial.begin(115200);

}


void loop()
{

    Count = Count + 1;
    Serial.println(Count);
    delay(1000);

}`);
  const WIDE = window.matchMedia("(min-width: 901px)");   // blocks and code side by side; below that the code is folded
  WIDE.addEventListener("change", () => { if (WIDE.matches) document.querySelectorAll("details.code4, details.ds-all").forEach((d) => { d.open = true; }); });
  const blocksAndCode = (pic, c, file) => `<div class="bc-grid"><div>${pic}</div><details class="code4"${WIDE.matches ? " open" : ""}><summary>See the Code</summary>${codeBlock(c, file)}</details></div>`;
  function mountP1(el) {
    el.innerHTML = steps(["Open <a href=\"http://easycoding.tn/esp32/demos/code/\" target=\"_blank\" rel=\"noopener\">TUNIOT for ESP32 ↗</a> in the web browser. Close the welcome message.", "Build the blocks in the picture. The list under it tells you which drawer each block comes from."]) +
      blocksAndCode(shot(BIMG + "p1-counter.png", 358, 247, "TUNIOT blocks of program 1: Setup has Arduino Code Serial.begin(115200); and Declare Count type long Value 0. Main loop has set Count to Count + 1, Print on new line Count, and Delay Ms 1000.", `<p><strong>Program 1: the counter</strong> (a real TUNIOT picture; tap to open it full size).</p>` + SER), P1, "counter.ino (from TUNIOT)") +
      blockTable("Block", [["Arduino Code <code>Serial.begin(115200);</code>", "Various", "Sets the speed of the USB connection. Type the text exactly, with the semicolon."], ["Declare <strong>Count</strong> type long Value 0", "Variables", "Makes a memory named Count that starts at 0."], ["0 (a number)", "Math", "A number. Click it to type another value."], ["set Count to / Count", "Variables", "These two appear in the drawer after you declare Count."], ["+", "Math", "Calculates. Click + to change it to ×, − or ÷."], ["Print on new line", "Serial", "Sends a value, then ends the line."], ["Delay Ms 1000", "Various", "Waits 1000 ms = 1 second."]]) + `
      <div class="callout info"><strong>Tip: naming a variable</strong>Drag out Declare, click the name <strong>i</strong>, choose <strong>New variable…</strong>, type Count and click OK. If a block doesn't join, check its shape and colour against the picture.</div>` +
      fold("See the Drawers", `<div class="drawers4">${[["serial", "Serial", 392, 360], ["various", "Various", 497, 400], ["variables", "Variables", 440, 280], ["math", "Math", 456, 280]].map(([k, t, w, h]) => shot(`${BIMG}drawer-${k}.png`, w, h, `The ${t} drawer in TUNIOT`, `The <strong>${t}</strong> drawer.`)).join("")}</div>`);
  }
  function mountUpload(el) {
    el.innerHTML = steps(["Click the <strong>CODE</strong> tab in TUNIOT. Select all the code and copy it.", "In the Arduino IDE, open a new sketch, delete everything in it and paste the code.", "Connect the ESP32. Choose your ESP32 board and its port in the <strong>Tools</strong> menu. Write down the port: <strong class='nw'>COM ___</strong>.", "Click <strong>Upload</strong> and wait for “Done uploading”.", "Open the <strong>Serial Monitor</strong> and choose <strong>115200 baud</strong>.", "Close the Serial Monitor window. <strong>Excel can't connect while it is open.</strong>"]) +
      see("1, 2, 3, 4, … with a new number every second.") +
      sim(`<p class="sim4-p">Choose the Serial Monitor's speed. The program sends at 115200.</p>${chips("Serial Monitor speed", [["9600", "9600 baud"], ["115200", "115200 baud"]], "9600")}${serialBox("Serial Monitor · 9600 baud")}<p class="pv-read" aria-live="polite"></p>`);
    const log = logBox($(".serial", el), 8), h = $(".serial-h", el), read = $(".pv-read", el);
    let baud = "9600", n = 0;
    const say = () => { read.innerHTML = baud === "115200" ? "The speeds match: the numbers are clear. Now close the Serial Monitor before you go to Excel." : "<span class=\"warn-t\">Strange symbols.</span> The Serial Monitor listens at 9600, but the ESP32 talks at 115200. Choose 115200."; };
    wireChips($(".chips-row", el), (v) => { baud = v; h.textContent = `Serial Monitor · ${v} baud`; log.clear(); say(); });
    every(el, 1000, () => { n++; log.add(baud === "115200" ? String(n) : junk(3 + (n % 3))); }); say();
  }
  /* ---------- COM port tug-of-war ---------- */
  function mountCom(el) {
    let owner = "", mission = 0, uploaded = false, excelOnce = false;
    const MIS = ["Upload the program to the ESP32.", "Open the Serial Monitor and check the numbers.", "Now connect Excel.", "Change the program: upload it again.", "Connect Excel once more."];
    el.innerHTML = sim(`<div class="com4"><p class="com-goal" aria-live="polite"></p><div class="com-port"><i></i><b>COM6</b><span></span></div>
      <div class="com-row">${[["ide", "Arduino IDE: Upload", "Upload"], ["mon", "Serial Monitor", "Open"], ["xl", "Excel Data Streamer", "Connect a Device"]].map(([k, t, b]) => `<div class="com-p" data-p="${k}"><div><strong>${t}</strong><small></small></div><button type="button" class="btn" data-a="${k}">${b}</button></div>`).join("")}</div>
      <p class="com-msg" role="status"></p></div>`, `<button type="button" class="btn ghost small" data-a="reset">Start again</button>`);
    const msg = $(".com-msg", el), goal = $(".com-goal", el), NAME = { mon: "the Serial Monitor", xl: "Excel" };
    const say = (t, c = "") => { msg.innerHTML = t; msg.className = `com-msg ${c}`; };
    const card = (k) => el.querySelector(`[data-p="${k}"]`);
    const paint = (bad) => {
      goal.innerHTML = mission < MIS.length ? `Job ${mission + 1} of ${MIS.length}: ${MIS[mission]}` : "All five jobs done. You know the Golden Rule.";
      $(".com-port", el).classList.toggle("busy", !!owner); $(".com-port span", el).textContent = owner ? `in use by ${NAME[owner]}` : "free";
      ["ide", "mon", "xl"].forEach((k) => { card(k).classList.toggle("on", owner === k); card(k).classList.toggle("no", bad === k); });
      $("small", card("ide")).textContent = uploaded ? "The program is in the ESP32." : "No program in the ESP32 yet.";
      $("small", card("mon")).textContent = owner === "mon" ? "1, 2, 3, 4, …" : "Closed."; $("small", card("xl")).textContent = owner === "xl" ? "Connected. CH1 is filling." : "Not connected.";
      card("mon").querySelector("button").textContent = owner === "mon" ? "Close" : "Open"; card("xl").querySelector("button").textContent = owner === "xl" ? "Stop Data, then Disconnect Device" : "Connect a Device";
    };
    const done = (n) => { if (mission === n) mission++; };
    el.addEventListener("click", (e) => {
      const b = e.target.closest("[data-a]"); if (!b) return; const a = b.dataset.a; let bad = "";
      if (a === "reset") { owner = ""; mission = 0; uploaded = excelOnce = false; say("The port is free. Start with job 1."); }
      else if (a === "ide") {
        if (owner === "xl") { bad = "ide"; say("<strong>Upload failed: could not open port COM6.</strong> Excel is still connected. In Excel click <strong>Stop Data</strong>, then <strong>Disconnect Device</strong>, and upload again.", "bad"); }
        else { uploaded = true; if (owner === "mon") owner = ""; done(0); if (excelOnce) done(3); say("<strong>Done uploading.</strong> The Arduino IDE gives the port back by itself when it has finished.", "ok"); }
      } else if (a === "mon") {
        if (owner === "mon") { owner = ""; say("The Serial Monitor is closed, so COM6 is free.", "ok"); }
        else if (owner === "xl") { bad = "mon"; say("<strong>Port COM6 is busy.</strong> Excel is using it. Disconnect Excel first.", "bad"); }
        else { owner = "mon"; if (uploaded) { done(1); say("The Serial Monitor shows the numbers. It now <strong>holds COM6</strong>.", "ok"); } else say("The Serial Monitor is open, but there is no program in the ESP32 yet."); }
      } else if (a === "xl") {
        if (owner === "xl") { owner = ""; say("Excel has let go of COM6.", "ok"); }
        else if (owner === "mon") { bad = "xl"; say("<strong>Unable to connect: COM6 is already in use.</strong> The Serial Monitor is still open. Close it, then connect again.", "bad"); }
        else { owner = "xl"; excelOnce = true; done(2); if (mission === 4) mission = 5; say("Excel is connected. It now <strong>holds COM6</strong>.", "ok"); }
      }
      paint(bad);
    });
    say("The port is free. Start with job 1."); paint();
  }
  function mountAddin(el) {
    el.innerHTML = picSteps([
      ["Open Excel with a blank workbook. Look for the <strong>Data Streamer</strong> tab at the top. If it is already there, go on to the next part."],
      ["Click <strong>File › Options › Add-ins</strong>. At the bottom, choose <strong>COM Add-ins</strong> next to Manage and click <strong>Go…</strong>", shot(XIMG + "manage-com-add-ins.png", 355, 160, "Excel Options: the Manage list is open with COM Add-ins chosen, and the Go button beside it", `<p>${REAL}Your colours may be different.</p>`)],
      ["Tick <strong>Microsoft Data Streamer for Excel</strong> and click <strong>OK</strong>.", shot(XIMG + "tick-data-streamer.png", 340, 55, "The COM Add-ins list with Microsoft Data Streamer for Excel ticked", `<p>${REAL}Part of the list. Yours may show other add-ins.</p>`)]]) +
      `<div class="callout info"><strong>Only once on each computer</strong>The tab stays in Excel after this. It works only in Excel for Windows (the desktop version).</div>`;
  }
  /* =====================================================================
     The Data Streamer simulator (used again in later lessons)
     o: { line(n) → the text the ESP32 sends, ms, steps, settings: true, goals }
     ===================================================================== */
  function streamer(el, o) {
    const LIST = [["bt", "Standard Serial over Bluetooth link (COM4)"], ["usb", "USB-SERIAL CH340 (COM6)"]];
    let dev = "", run = false, baud = "9600", rows = 15, sheet = "in", menu = false, dlg = false, hist = [], n = 0, tag = "", monOpen = false, wrongOnce = {}, msg = ["Do the step marked in yellow. The next button glows.", ""];
    el.innerHTML = sim(`<div class="ds4"><details class="ds-all"${WIDE.matches ? " open" : ""}><summary>All the Steps</summary><ol class="ds-steps">${["Connect a Device: choose the USB port", "Advanced › Settings: Baud Rate 115200", "Start Data", "Settings sheet: Data rows 60", "Watch CH1 in the Data In sheet", "Stop Data", "Disconnect Device"].map((t) => `<li>${t}</li>`).join("")}</ol></details>
      <div class="ds-main"><p class="ds-now"></p><div class="xl" role="group" aria-label="Simulated Excel window with the Data Streamer tab"><div class="xl-up"></div><p class="ds-msg" role="status"></p><div class="xl-dn"></div></div></div></div>`,
      `<label class="ds-mon"><input type="checkbox" data-mon> Try a mistake: the Serial Monitor is still open</label><button type="button" class="btn ghost small" data-again>Start again</button>`);
    const X = $(".xl", el), M = $(".ds-msg", el), UP = $(".xl-up", el), DN = $(".xl-dn", el), NOW = $(".ds-now", el);
    const SHORT = window.matchMedia("(max-width: 640px), (max-height: 860px)");
    // the step the student is on (0-based); later steps stay done
    let top = 0; const stepNow = () => { let s = 0; if (dev === "usb") s = 1; if (dev === "usb" && baud === "115200") s = 2; if (s === 2 && run) s = 3; if (s === 3 && rows >= 60) s = 4; if (s === 4 && hist.length > 6) s = 5; if (top >= 5 && dev === "usb" && !run) s = 6; if (top >= 6 && !dev) s = 7; top = Math.max(top, s); return top >= 5 ? Math.max(s, dev ? (run ? 5 : 6) : 7) : s; };
    const btn = (k, ic, t, on, hint) => `<button type="button" class="xl-b${hint ? " hint" : ""}" data-b="${k}"${on ? "" : " disabled"}><span aria-hidden="true">${ic}</span>${t}</button>`;
    const cell = (v, bad) => `<td${bad ? ' class="bad"' : ""}>${v == null ? "" : esc(v)}</td>`;
    let CH = 5;
    function rowHtml(r, cls) { return `<tr${cls ? ` class="${cls}"` : ""}><td>${r ? r.t : ""}</td>${Array.from({ length: CH }, (_, i) => cell(r ? r.v[i] : "", r && r.bad)).join("")}</tr>`; }
    let lastS = -1;
    function paint(tick) {
      const s = stepNow(), full = !tick || s !== lastS; lastS = s;
      paintAll(s, full);
    }
    function paintAll(s, full) {
      const NR = SHORT.matches ? 4 : 6; CH = TALL.matches ? 3 : 5;
      const cur = el.querySelectorAll(".ds-steps li")[s]; NOW.innerHTML = cur ? `<b>Step ${s + 1} of 7</b> ${cur.textContent}` : "<b>All 7 steps done</b>";
      const focusKey = document.activeElement && X.contains(document.activeElement) ? document.activeElement.dataset.b || "" : "";
      el.querySelectorAll(".ds-steps li").forEach((li, i) => { li.classList.toggle("now", i === s); if (i === s) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current"); });
      const upH = `<div class="xl-tabs"><span>File</span><span>Home</span><span>Insert</span><span>Formulas</span><span>Data</span><b>Data Streamer</b></div>
        <div class="xl-rib">
          <div class="xl-grp"><div>${dev ? btn("off", "🔌", "Disconnect<br>Device", true, s === 6) : btn("con", "🔌", "Connect a<br>Device ▾", true, s === 0)}${btn("imp", "📥", "Import<br>Data File", !dev)}</div><small>Data Sources</small></div>
          <div class="xl-grp"><div>${btn("start", "▶", "Start<br>Data", dev && !run, s === 2)}${btn("stop", "■", "Stop<br>Data", run, s === 5)}</div><small>Data Streaming</small></div>
          <div class="xl-grp"><div>${btn("rec", "⏺", "Record<br>Data", run)}${btn("srec", "⏹", "Stop<br>Recording", false)}</div><small>Data Recording</small></div>
          <div class="xl-grp"><div>${btn("adv", "⚙", "Advanced", true, s === 1)}</div><small>Advanced</small></div></div>`;
      if (UP._h !== upH) { UP._h = upH; UP.innerHTML = upH; }
      const dnH = `${menu ? `<div class="xl-menu" role="menu">${LIST.map(([k, t]) => `<button type="button" role="menuitem" data-dev="${k}"${k === "usb" && s === 0 ? ' class="hint"' : ""}>${t}</button>`).join("")}</div>` : ""}
        ${dlg ? `<div class="xl-dlg" role="dialog" aria-label="Advanced, Data Streamer"><strong>Advanced · Data Streamer: Settings</strong><label>COM Port <span>${dev === "usb" ? "COM6" : dev === "bt" ? "COM4" : "not connected"}</span></label><label>Data bits <span>8</span></label><label>Parity <span>None</span></label><label>Baud Rate <select data-baud>${["9600", "19200", "57600", "115200"].map((b) => `<option${b === baud ? " selected" : ""}>${b}</option>`).join("")}</select></label><label>Handshake <span>None</span></label><button type="button" class="btn" data-b="ok">Apply, then OK</button></div>` : ""}
        <div class="xl-body">${sheet === "in" ? `<h5>Data In${dev ? ` (From ${dev === "usb" ? "USB-SERIAL CH340 (COM6)" : "Standard Serial over Bluetooth link (COM4)"})` : ""}</h5><p>Data coming from the current data source will appear below as it is received.</p>
          <table class="xl-t"><caption>Current Data</caption><thead><tr><th>TIME</th>${Array.from({ length: CH }, (_, i) => `<th>CH${i + 1}</th>`).join("")}</tr></thead><tbody>${rowHtml(hist[hist.length - 1])}</tbody></table>
          <table class="xl-t"><caption>Historical Data (the newest ${NR} of ${rows} rows are drawn here)</caption><thead><tr><th>TIME</th>${Array.from({ length: CH }, (_, i) => `<th>CH${i + 1}</th>`).join("")}</tr></thead><tbody>${Array.from({ length: NR }, (_, i) => { const r = hist.slice(-NR)[i]; return rowHtml(r, r && r === hist[hist.length - 1] ? "new" : ""); }).join("")}</tbody></table>`
          : `<h5>Settings</h5><p>Where Data Streamer keeps its sheet settings.</p><div class="xl-set"><label>Data interval (ms) <input type="number" value="150" readonly></label><label>Data rows <input type="number" data-rows min="15" max="100" value="${rows}"${s === 3 ? ' class="hint"' : ""}></label></div><p style="margin-top:10px">Leave Data interval at 150 ms.</p>`}</div>
        <div class="xl-foot"><button type="button" data-sh="in" aria-pressed="${sheet === "in"}"${s === 4 && sheet !== "in" ? ' class="hint"' : ""}>Data In</button><button type="button" data-sh="set" aria-pressed="${sheet === "set"}"${s === 3 && sheet !== "set" ? ' class="hint"' : ""}>Settings</button></div>`;
      if (full) DN.innerHTML = dnH; else { const tmp = document.createElement("div"); tmp.innerHTML = dnH; $(".xl-body", DN).innerHTML = $(".xl-body", tmp).innerHTML; }
      M.innerHTML = msg[0]; M.className = `ds-msg ${msg[1]}`;
      if (focusKey) { const f = X.querySelector(`[data-b="${focusKey}"]:not(:disabled)`); if (f) f.focus({ preventScroll: true }); }
    }
    const say = (t, c = "") => { msg = [t, c]; };
    X.addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return;
      if (b.dataset.sh) { sheet = b.dataset.sh; if (sheet === "set") say("Change <strong>Data rows</strong> from 15 to 60, so that more readings stay on the screen. If your Excel has no Settings sheet, keep 15 rows and go on."); }
      else if (b.dataset.dev) {
        menu = false;
        if (monOpen) say("<strong>Unable to connect: the port is already in use.</strong> The Serial Monitor is still open. Close it (untick the box), then connect again.", "bad");
        else if (b.dataset.dev === "bt") { dev = "bt"; say("<strong>This is the computer's Bluetooth link,</strong> not your ESP32. No data will come. Click Disconnect Device and choose USB-SERIAL.", "bad"); }
        else { dev = "usb"; say("Connected to the ESP32. Now set the speed: <strong>Advanced</strong>, Settings tab, Baud Rate 115200.", "ok"); }
      } else if (b.dataset.b === "con") { menu = !menu; dlg = false; if (menu) say("Choose the port you wrote down, for example <strong>USB-SERIAL CH340 (COM6)</strong>. Don't choose a Bluetooth link."); }
      else if (b.dataset.b === "adv") { dlg = !dlg; menu = false; }
      else if (b.dataset.b === "ok") { baud = X.querySelector("[data-baud]").value; dlg = false; say(baud === "115200" ? "Baud Rate 115200: the same as the program. Click <strong>Start Data</strong>." : `<strong>${baud} is not the program's speed.</strong> The ESP32 sends at 115200.`, baud === "115200" ? "ok" : "bad"); }
      else if (b.dataset.b === "start") { run = true; hist = []; say(dev === "bt" ? "Nothing arrives: this is the Bluetooth link, not your ESP32." : baud === "115200" ? "Data is streaming. The newest numbers appear in <strong>CH1</strong>. Open the <strong>Settings</strong> sheet at the bottom of the workbook." : "<strong>Strange symbols.</strong> The Baud Rate is not 115200. Click Stop Data, open Advanced and correct it.", dev === "usb" && baud === "115200" ? "ok" : "bad"); }
      else if (b.dataset.b === "stop") { run = false; say("Streaming has stopped, but Excel still holds COM6. Click <strong>Disconnect Device</strong> before you upload a new program."); }
      else if (b.dataset.b === "off") { const was = dev; dev = ""; run = false; say(was === "usb" && top >= 5 ? "<strong>Well done.</strong> You can connect, stream, stop and disconnect. COM6 is free again, so you can upload a new program." : "Disconnected. COM6 is free again.", "ok"); }
      else if (b.dataset.b === "imp") say("<strong>Import Data File</strong> only plays back an old recording. To analyse numbers, you will open the CSV file instead (Lesson 4).");
      else if (b.dataset.b === "rec") say("<strong>Record Data</strong> saves the readings in a CSV file. You will use it in Lesson 4.");
      paint();
    });
    X.addEventListener("change", (e) => { if (e.target.matches("[data-rows]")) { rows = clamp(Math.round(+e.target.value) || 15, 15, 100); say(rows >= 60 ? "Sixty rows will stay on the screen. Go back to the <strong>Data In</strong> sheet." : "Type 60 in Data rows.", rows >= 60 ? "ok" : ""); paint(); } });
    X.addEventListener("keydown", (e) => { if (e.key === "Escape" && (menu || dlg)) { menu = dlg = false; paint(); } if (e.key === "Enter" && e.target.matches("[data-rows]")) e.target.blur(); });
    el.querySelector("[data-mon]").addEventListener("change", (e) => { monOpen = e.target.checked; if (monOpen && dev === "usb") { e.target.checked = monOpen = false; say("<strong>Port COM6 is busy.</strong> Excel is using it, so the Serial Monitor can't open. Disconnect Excel first.", "bad"); } else say(monOpen ? "The Serial Monitor now holds COM6. Try to connect Excel." : "The Serial Monitor is closed. COM6 is free."); paint(); });
    el.querySelector("[data-again]").addEventListener("click", () => { dev = ""; run = false; baud = "9600"; rows = 15; sheet = "in"; menu = dlg = false; hist = []; top = 0; monOpen = false; el.querySelector("[data-mon]").checked = false; say("Do the step marked in yellow. The next button glows."); paint(); });
    const clock = () => { const d = new Date(); return d.toTimeString().slice(0, 8); };
    every(el, o.ms || 1000, () => { n++; if (!run || dev !== "usb") return; const good = baud === "115200"; hist.push(good ? { t: clock(), v: o.line(n).split(",") } : { t: clock(), v: [junk(4)], bad: true }); if (hist.length > 100) hist.shift(); if (!menu && !dlg && !(sheet === "set" && X.contains(document.activeElement) && document.activeElement.matches("[data-rows]"))) paint(true); });
    SHORT.addEventListener("change", () => paint()); TALL.addEventListener("change", () => paint());
    paint();
  }
  function mountStream(el) {
    el.innerHTML = picSteps([
      ["Click the <strong>Data Streamer</strong> tab, then <strong>Connect a Device</strong>. Choose the port you wrote down, for example <strong>USB-SERIAL CH340 (COM6)</strong>. Don't choose a Bluetooth link.", shot(XIMG + "connect-a-device.png", 620, 330, "Excel's Data Streamer tab: Connect a Device is open, with two Bluetooth links and USB-SERIAL CH340 (COM6)", `<p>${REAL}Your COM number may be different.</p>`)],
      ["Click <strong>Advanced</strong>, open the <strong>Settings</strong> tab and set Baud Rate <strong>115200</strong>, Data bits 8, Parity None, Handshake None. Click <strong>Apply</strong>, then <strong>OK</strong>.", shot(XIMG + "advanced-settings.png", 814, 711, "Data Streamer's Advanced window: COM6, 8 data bits, no parity, 115200 baud, no handshake", `<p>${REAL}Use your own COM port.</p>`)],
      ["Click <strong>Start Data</strong>. The newest numbers appear in column <strong>CH1</strong> of the Data In sheet.", shot(XIMG + "data-in.png", 559, 486, "The Data In sheet with one channel of numbers", `<p>${REAL}In this lesson your CH1 shows the counter.</p>`)],
      ["Open the <strong>Settings</strong> sheet at the bottom of the workbook. Change <strong>Data rows</strong> from 15 to <strong>60</strong>. Leave Data interval at 150 ms."]]) +
      `<h4 class="sub-h">Try It: Connect, Stream and Disconnect</h4><div class="st-host"></div>`;
    let c = 0; streamer($(".st-host", el), { line: () => String(++c) });
  }

  /* =====================================================================
     LESSON 2: the tank level sensor
     ===================================================================== */
  const WIRES = `<table class="t4"><thead><tr><th scope="col">Variable resistor</th><th scope="col">ESP32 pin</th><th scope="col">Wire</th></tr></thead><tbody><tr><th scope="row">Pin 1 (outer pin)</th><td>GND</td><td>Black</td></tr><tr><th scope="row">Pin 2 (middle pin)</th><td>VP (GPIO36)</td><td>Yellow</td></tr><tr><th scope="row">Pin 3 (outer pin)</th><td>3V3</td><td>Red</td></tr></tbody></table>`;
  function mountWiring(el) {
    el.innerHTML = steps(["In Excel, click <strong>Stop Data</strong> and <strong>Disconnect Device</strong>. Unplug the USB cable.", "Wire the variable resistor with three wires."]) + WIRES +
      `<figure class="scene-box rig-box frame4"><div class="rig-svg"></div><figcaption>The level sensor and its three wires. Follow the pin names on your own board.</figcaption><div class="pv-pl"></div><p class="pv-read" aria-live="polite"></p></figure>`;
    const box = $(".rig-svg", el), read = $(".pv-read", el), seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
    let cur = 11, phase = "";
    const draw = (t) => {
      cur = t; const sweep = t >= 8, k = sweep ? 0.48 - 0.4 * Math.cos(((t - 8) / 4) * Math.PI * 2) : 0.08, v = 3.3 * k;
      box.innerHTML = rigSvg({ k, v: sweep ? v : V0, prog: { r: seg(t, 0.6, 2.6), k: seg(t, 3, 5), y: seg(t, 5.4, 7.6) }, r1: sweep ? `VP = ${f2(v)} V` : "", r2: sweep ? `ADC count: ${readAdc(v, true)}` : "" });
      const p = t < 3 ? "<strong>Red wire.</strong> Pin 3 goes to <strong>3V3</strong>." : t < 5.4 ? "<strong>Black wire.</strong> Pin 1 goes to <strong>GND</strong>." : t < 8 ? "<strong>Yellow wire.</strong> The middle pin goes to <strong>VP</strong> (GPIO36)." : "<strong>Turn the knob.</strong> Turning it one way fills the tank, the other way empties it. The voltage follows, and the ESP32 turns it into the ADC count.";
      if (p !== phase) { phase = p; read.innerHTML = p; }
    };
    player($(".pv-pl", el), el, { dur: 12, loop: false, draw, still: 10.4, label: "Wiring the level sensor" });
    RIGS.push(() => draw(cur));
  }
  function mountPower(el) {
    el.innerHTML = sim(`<p class="sim4-p">What if a wire goes to the wrong pin? Choose a wiring, then turn the knob all the way up.</p>${chips("Wiring", [["ok", "Pin 3 to 3V3 (correct)"], ["swap", "Pins 1 and 3 swapped"], ["vin", "Pin 3 to VIN (5 V)"]], "ok")}<div class="task-sim"><div class="pw-host"></div><div class="task-side"><p class="pv-read" aria-live="polite"></p><button type="button" class="btn ghost" data-new hidden>Use a new board</button></div></div>`);
    const read = $(".pv-read", el), nb = $("[data-new]", el);
    let dead = false;
    const rig = makeRig($(".pw-host", el), { state: { k: 0.35 }, read: (v) => ({ dead, r1: `VP = ${f2(v)} V`, r2: `ADC count: ${readAdc(v, true)}` }), onChange: (v, st) => tell(v, st) });
    function tell(v, st) {
      if (!dead && v > 3.6) { dead = true; rig.draw(); }
      nb.hidden = !dead;
      read.innerHTML = dead ? "<strong class=\"warn-t\">The VP pin is damaged.</strong> With pin 3 on VIN the sensor can send up to 5 V, and the ESP32's pins accept 3.3 V at most. Use the 3V3 pin only."
        : st.mode === "swap" ? "Swapped outer wires are safe, but the level <strong>falls</strong> when you turn the knob up. Correct the wires, or turn the knob the other way." : st.mode === "vin" ? "<span class=\"warn-t\">Danger.</span> VIN is 5 V. Turn the knob up and see what reaches pin VP." : "Correct: the voltage at VP never goes above 3.3 V, so the ESP32 is safe.";
    }
    wireChips($(".chips-row", el), (m) => { if (dead) { dead = false; } rig.upd({ mode: m, k: 0.35 }); rig.set(0.35); });
    nb.addEventListener("click", () => { dead = false; rig.set(0.35); });
    tell(rig.volts(), rig.st);
  }
  const P2 = code(`float  Time;
long  ADC;
void setup()
{
Time = 0;
ADC = 0;
Serial.begin(9600);

  Serial.begin(115200);

}


void loop()
{

    Time = (millis()) * 0.001;
    ADC = analogRead(36);
    Serial.print(Time);
    Serial.print(",");
    Serial.println(ADC);
    delay(1000);

}`);
  function mountP2(el) {
    el.innerHTML = steps(["Build the program in the picture. Then copy, paste and upload it as in Lesson 1."]) +
      blocksAndCode(shot(BIMG + "p2-time-adc.png", 567, 362, "TUNIOT blocks of program 2: Setup has Arduino Code Serial.begin(115200);, Declare Time type float Value 0 and Declare ADC type long Value 0. Main loop sets Time to Program started since Millisecond times 0.001, sets ADC to AnalogRead PIN# D36, prints Time on the same line, prints a comma on the same line, prints ADC on a new line, then Delay Ms 1000.", `<p><strong>Program 2: the time and the ADC count</strong> (a real TUNIOT picture).</p>` + SER), P2, "time_adc.ino (from TUNIOT)") +
      blockTable("New block", [["Program started since Millisecond", "Various", "The time since the ESP32 started, in ms. Multiply it by 0.001 to get seconds."], ["AnalogRead PIN# D36", "IN/OUT › Analog", "Reads pin VP. The result is from 0 to 4095. Choose D36 in the list."], ["Print on same line", "Serial", "Sends a value and stays on the same line."], ["“ , ”", "Text", "A comma with no space. It separates the channels."]]) + `
      <div class="callout info"><strong>Only the last value ends the line</strong>Use <strong>Print on new line</strong> only for the last value. Each line then holds one complete reading, for example <code>12.03,1712</code>. Declare Time as type <strong>float</strong> so that it can hold decimals.</div>
      <div class="callout info"><strong>Why send the time?</strong>Excel doesn't save the time of each reading in the CSV file. This is why our program sends the time itself.</div>` +
      fold("See the Drawers", `<div class="drawers4">${[["various", "Various", 497, 400], ["analog", "IN/OUT › Analog", 398, 300], ["serial", "Serial", 392, 360], ["text", "Text", 244, 360]].map(([k, t, w, h]) => shot(`${BIMG}drawer-${k}.png`, w, h, `The ${t} drawer in TUNIOT`, `The <strong>${t}</strong> drawer.`)).join("")}</div>`);
  }
  function mountRead(el) {
    el.innerHTML = steps(["Open the Serial Monitor. Turn the knob slowly from one end to the other.", "Close the Serial Monitor when you have finished."]) + see("Lines such as <code>12.03,1712</code>. The first number is the time in seconds, the second is the ADC count. The count changes from about 0 to 4095 when you turn the knob.") +
      sim(`<div class="task-sim"><div class="rd-host"></div><div class="task-side">${serialBox()}<p class="pv-read">Hold the knob still: the last digits still change a little. Every real sensor does this.</p></div></div>`);
    const log = logBox($(".serial", el), 10); let t = 9.03;
    const rig = makeRig($(".rd-host", el), { state: { k: 0.4 }, read: (v) => ({ r1: `VP = ${f2(v)} V`, r2: `ADC count: ${readAdc(v, true)}` }) });
    every(el, 1000, () => { t += 1; log.add(`${f2(t)},${readAdc(rig.volts())}`); });
  }
  /* ---------- comma lab: what reaches which channel ---------- */
  function mountComma(el) {
    const S = { comma: "y", nl: "y", order: "ta", time: "f" };
    const Q = [["comma", "Between the two values", [["y", "A comma"], ["n", "Nothing"]]], ["nl", "The last value (ADC) is printed", [["y", "on a new line"], ["n", "on the same line"]]], ["order", "Print order", [["ta", "Time, then ADC"], ["at", "ADC, then Time"]]], ["time", "How Time is made", [["f", "× 0.001 in a float"], ["l", "÷ 1000 in a long"]]]];
    el.innerHTML = sim(`<div class="cm4"><div>${Q.map(([k, t, o]) => `<div class="cm-q" data-q="${k}"><span>${t}</span>${chips(t, o, S[k])}</div>`).join("")}</div>
      <div>${serialBox("What the ESP32 sends")}<table class="xl-t own"><caption>What Excel shows</caption><thead><tr><th>TIME</th><th>CH1</th><th>CH2</th><th>CH3</th></tr></thead><tbody></tbody></table><p class="ds-msg" role="status"></p></div></div>`);
    const R = [[12.03, 1712], [13.03, 2016], [14.03, 2320], [15.03, 2567]], out = $(".serial-o", el), tb = $("tbody", el), M = $(".ds-msg", el);
    function paint() {
      const line = ([t, a]) => { const tt = S.time === "f" ? f2(t) : String(Math.floor(t)), v = S.order === "ta" ? [tt, a] : [a, tt]; return v.join(S.comma === "y" ? "," : ""); };
      const L = R.map(line), one = S.nl === "n"; out.textContent = one ? L.join("") + "…" : L.join("\n");
      const rows = one ? [["", "", "", ""]] : L.map((x, i) => { const c = x.split(","); return [`14:20:0${3 + i}`, c[0], c[1] || "", ""]; });
      tb.innerHTML = rows.concat(Array.from({ length: 4 - rows.length }, () => ["", "", "", ""])).map((r) => `<tr>${r.map((c, i) => `<td${i === 1 && S.comma === "n" && c ? ' class="bad"' : ""}>${c}</td>`).join("")}</tr>`).join("");
      const bad = one ? "<strong>Everything is in one long line.</strong> The line never ends, so Excel waits for ever. The last print block must be <strong>Print on new line</strong>." : S.comma === "n" ? "<strong>Both values are stuck together in CH1.</strong> The comma is missing, so Excel doesn't know where one value stops." : S.order === "at" ? "<strong>The channels are swapped:</strong> CH1 has the ADC count and CH2 has the time. Excel only follows the order of your print blocks." : S.time === "l" ? "<strong>Whole seconds only.</strong> A long can't hold decimals, and ÷ 1000 throws them away. With fast readings many rows would show the same time." : "";
      M.innerHTML = bad || "<strong>Correct.</strong> Each comma moves to the next channel: CH1 is the time and CH2 is the ADC count. Each line is one complete reading."; M.className = `ds-msg ${bad ? "bad" : "ok"}`;
    }
    Q.forEach(([k]) => wireChips(el.querySelector(`[data-q="${k}"] .chips-row`), (v) => { S[k] = v; paint(); })); paint();
  }

  /* =====================================================================
     LESSON 3: calibrating the level sensor
     ===================================================================== */
  const { poly, svg: svgBox } = Lab, axes = (o) => Lab.axes(TALL.matches ? Object.assign({}, o, { W: Math.min(o.W, 340), H: Math.min(o.H, o.W > 600 ? 270 : 280) }) : o);
  const minus = (s) => String(s).replace("-", "−");
  const CALV = [0.3, 0.9, 1.5, 2.1, 2.7], CALL = [0, 25, 50, 75, 100], EXA = [221, 966, 1725, 2480, 3222];
  let CAL = store.get("nmk-lab4-cal", null);
  if (!Array.isArray(CAL) || CAL.length !== 5) CAL = [null, null, null, null, null];
  const calDone = () => CAL.every((a) => Number.isFinite(a));
  const line = (x, y) => {   // least squares, as Excel's linear trendline
    const n = x.length, mx = x.reduce((a, b) => a + b, 0) / n, my = y.reduce((a, b) => a + b, 0) / n;
    let sxy = 0, sxx = 0, syy = 0; x.forEach((v, i) => { sxy += (v - mx) * (y[i] - my); sxx += (v - mx) ** 2; syy += (y[i] - my) ** 2; });
    const m = sxx ? sxy / sxx : 0; return { m, c: my - m * mx, r2: sxx && syy ? (sxy * sxy) / (sxx * syy) : 0 };
  };
  const MC = () => { const f = line(calDone() ? CAL : EXA, CALL); return { m: Math.round(f.m * 1e5) / 1e5, c: Math.round(f.c * 100) / 100, r2: f.r2, own: calDone() }; };
  const PLOTS = [], CALLS = [];   // redraw when the calibration changes
  const calChanged = () => { store.set("nmk-lab4-cal", CAL); CALLS.forEach((f) => f()); };
  TALL.addEventListener("change", () => PLOTS.forEach((f) => f()));

  function mountRange(el) {
    el.innerHTML = sim(`<div class="task-sim"><div class="plot-host"></div><div class="task-side rg-side"><div class="slider-field"><label for="rg4">Sensor voltage: <output></output></label><input type="range" id="rg4" min="0" max="3.3" step="0.01" value="1.2"></div><div class="eq4" role="status"></div><p class="pv-read"></p></div></div>`);
    const host = $(".plot-host", el), sl = $("input", el), out = $("output", el), eq = $(".eq4", el), rd = $(".pv-read", el);
    const draw = () => {
      const v = +sl.value, A = axes({ W: 520, H: 330, x: [0, 3.3], y: [0, 4095], xt: [0.3, 1, 2, 2.7, 3.3], yt: [0, 1000, 2000, 3000, 4095], xl: "Voltage at pin VP (V)", yl: "ADC count", l: 62, b: 48 }), pts = [];
      for (let k = 0; k <= 132; k++) pts.push([A.X(k * 0.025), A.Y(adcOf(k * 0.025))]);
      const a = adcOf(v);
      host.innerHTML = svgBox(A.W, A.H, "ADC count against voltage: a straight line between 0.30 V and 2.70 V, curved near the two ends", `<rect class="band" x="${A.X(0.3)}" y="${A.t}" width="${A.X(2.7) - A.X(0.3)}" height="${A.ph}"/>` + A.s + poly(pts, "trace-a") + `<path class="mk" d="M${f1(A.X(v))},${A.t + A.ph}V${f1(A.Y(a))}H${A.l}"/><circle class="pt" cx="${f1(A.X(v))}" cy="${f1(A.Y(a))}" r="6"/>`);
      out.textContent = `${f2(v)} V`;
      const L = levelOf(v); eq.innerHTML = `Level = (V − 0.30) ÷ 2.40 × 100<br>= (${f2(v)} − 0.30) ÷ 2.40 × 100<br>= <strong>${minus(f1(L))} %</strong>`;
      rd.innerHTML = v < 0.3 ? "<span class=\"warn-t\">Below 0.30 V.</span> Near 0 V the ESP32 can't see small voltages, so this part isn't used." : v > 2.7 ? "<span class=\"warn-t\">Above 2.70 V.</span> Near the top the line bends, so this part isn't used." : "<strong>Good range.</strong> Here the ADC count follows the voltage in a straight line.";
    };
    sl.addEventListener("input", draw); PLOTS.push(draw); draw();
  }
  // a bench with a multimeter: the student sets each voltage in turn and records it
  // o: { targets: [V], read(v) → [line 1, line 2], rec(i, v) , state() → html of the table, done(i) }
  function bench(el, o) {
    el.innerHTML = sim(`<div class="task-sim"><div class="bn-rig"></div><div class="task-side bn-side"><p class="bn-goal" role="status"></p><button type="button" class="btn" data-rec>Record this point</button><p class="bn-msg" aria-live="polite"></p></div></div><div class="bn-tab"></div>`, `${o.fill ? `<button type="button" class="btn ghost small" data-fill hidden>Fill the rest for me</button>` : ""}<button type="button" class="btn ghost small" data-again>Start again</button>`);
    const goal = $(".bn-goal", el), msg = $(".bn-msg", el), tab = $(".bn-tab", el), bt = $("[data-rec]", el), fill = $("[data-fill]", el);
    const rig = makeRig($(".bn-rig", el), { state: { k: 0.02, mm: true }, fine: true, caption: "Turn the knob with the slider. Use − and + for the last step.", read: (v) => { const [a, b] = o.read(v); return { r1: a, r2: b }; }, onChange: () => say("") });
    const next = () => o.targets.findIndex((_, i) => !o.done(i));
    const say = (t, c = "") => { msg.innerHTML = t; msg.className = `bn-msg ${c}`; };
    const paint = () => { const i = next(); goal.innerHTML = i < 0 ? `<b>All ${o.targets.length} points recorded.</b> ${o.end || ""}` : `<b>Point ${i + 1} of ${o.targets.length}</b> Turn the knob until the multimeter shows <strong>${f2(o.targets[i])} V</strong>.`; bt.disabled = i < 0; tab.innerHTML = o.table(); if (fill) fill.hidden = i < 2; };
    bt.addEventListener("click", () => {
      const i = next(), v = rig.volts(), t = o.targets[i];
      if (i < 0) return;
      if (Math.abs(v - t) > 0.0201) return say(`The multimeter shows ${f2(v)} V. Turn the knob ${v < t ? "up" : "down"} a little: ${f2(t - 0.02)} V to ${f2(t + 0.02)} V is acceptable.`, "bad");
      o.rec(i, v); say(`Recorded at ${f2(v)} V.`, "ok"); paint();
    });
    $("[data-again]", el).addEventListener("click", () => { o.clear(); say(""); rig.set(0.02); paint(); });
    if (fill) fill.addEventListener("click", () => { o.targets.forEach((t, i) => { if (!o.done(i)) o.rec(i, t); }); say("The rest is filled in. In the lab you measure all five yourself.", "ok"); paint(); });
    every(el, 1000, () => rig.draw());
    paint(); return { paint };
  }
  function mountCal(el) {
    el.innerHTML = steps(["Set the multimeter to DC volts. Put the black probe on GND (pin 1) and the red probe on the middle pin (pin 2).", "Keep Program 2 running. Read the ADC count in the Serial Monitor.", "Turn the knob until the multimeter shows <strong>0.30 V</strong> (0.28 V to 0.32 V is acceptable). Wait 5 seconds and write the ADC count. If it keeps changing, write the middle value.", "Repeat for 0.90 V, 1.50 V, 2.10 V and 2.70 V."]) + `<div class="cal-host"></div>`;
    bench($(".cal-host", el), {
      targets: CALV, fill: true, read: (v) => ["Serial Monitor", `ADC count: ${readAdc(v)}`], done: (i) => Number.isFinite(CAL[i]),
      rec: (i, v) => { CAL[i] = readAdc(v, true) + Math.round(jitter(8)); calChanged(); }, clear: () => { CAL = [null, null, null, null, null]; calChanged(); }, end: "Go on to the straight line.",
      table: () => `<table class="t4 tn"><thead><tr><th scope="col">Multimeter (V)</th><th scope="col">Tank level (%)</th><th scope="col">ADC count (yours)</th><th scope="col">Example only</th></tr></thead><tbody>${CALV.map((v, i) => `<tr><th scope="row">${f2(v)}</th><td>${CALL[i]}</td><td class="own">${Number.isFinite(CAL[i]) ? CAL[i] : "–"}</td><td class="dim">${EXA[i]}</td></tr>`).join("")}</tbody></table>`
    });
  }
  function mountFit(el) {
    el.innerHTML = steps(["In a new Excel sheet, type <strong>ADC</strong> in column A and <strong>Level</strong> in column B, and enter your five pairs.", "Select the two columns. Click <strong>Insert › Scatter</strong> (the one with dots only).", "Right-click one dot and choose <strong>Add Trendline</strong>. Choose <strong>Linear</strong>. Tick <strong>Display Equation on chart</strong> and <strong>Display R-squared value on chart</strong>.", "Right-click the equation, choose <strong>Format Trendline Label › Number</strong>, and set <strong>5 decimal places</strong>.", "Add a chart title and the axis titles <strong>ADC count</strong> (x-axis) and <strong>Tank level (%)</strong> (y-axis)."]) +
      `<div class="pic-one">${shot(XIMG + "chart-calibration.png", 561, 301, "An Excel chart of tank level against ADC count: five dots on a straight line, y = 0.03326x − 7.30359, R squared 0.99999", `<p>${REAL}Example data. Your numbers will be different.</p>`)}</div>
      <h4 class="sub-h">Try It: Your Straight Line</h4>` +
      sim(`${chips("What happens if", [["ok", "My five points"], ["bad", "One reading typed wrong"], ["swap", "ADC and Level swapped"], ["sign", "The minus sign of c lost"]], "ok")}<div class="task-sim"><div class="plot-host"></div><div class="task-side"><div class="eq4" role="status"></div><p class="pv-read"></p></div></div>`);
    const host = $(".plot-host", el), eq = $(".eq4", el), rd = $(".pv-read", el); let mode = "ok";
    const draw = () => {
      const own = calDone(), base = own ? CAL : EXA, x = base.slice(), y = CALL.slice(); if (mode === "bad") x[3] = Math.round(x[3] / 10);
      const sw = mode === "swap", X0 = sw ? y : x, Y0 = sw ? x : y, f = line(X0, Y0), good = line(base, CALL), c = mode === "sign" ? -f.c : f.c;
      const A = axes(sw ? { W: 520, H: 340, x: [0, 105], y: [0, 4000], xt: [0, 25, 50, 75, 100], yt: [0, 1000, 2000, 3000, 4000], xl: "Tank level (%)", yl: "ADC count", l: 62, b: 48 } : { W: 520, H: 340, x: [0, 3600], y: [-20, 130], xt: [0, 1000, 2000, 3000], yt: [0, 25, 50, 75, 100], xl: "ADC count", yl: "Tank level (%)", l: 62, b: 48 });
      const seg = (m, k, cls) => { const [x0, x1] = sw ? [0, 105] : [0, 3600]; return poly([[A.X(x0), A.Y(A.clipY(m * x0 + k))], [A.X(x1), A.Y(A.clipY(m * x1 + k))]], cls); };
      host.innerHTML = svgBox(A.W, A.H, "Your calibration points and the straight line through them", A.s + (mode === "sign" || mode === "bad" ? seg(good.m, good.c, "ghost") : "") + seg(f.m, c, mode === "sign" ? "trace-d" : "trace-a") + X0.map((a, i) => `<circle class="pt" cx="${f1(A.X(a))}" cy="${f1(A.Y(Y0[i]))}" r="6"/>`).join(""));
      eq.innerHTML = `${own ? "" : "<small>Example data: record your five points above first.</small>"}y = ${f.m.toFixed(5)}x ${c < 0 ? "−" : "+"} ${Math.abs(c).toFixed(5)}<br>R² = ${f.r2.toFixed(5)}<hr><strong>m = ${f.m.toFixed(5)}</strong><br><strong>c = ${minus(c.toFixed(2))}</strong>`;
      rd.innerHTML = mode === "ok" ? "The five points lie on a straight line and R² is above 0.99. Write m with 5 decimal places and c <strong>with its sign</strong>." : mode === "bad" ? "<span class=\"warn-t\">R² is below 0.99.</span> One point is far from the line: its ADC count was typed without the last digit. Measure that point again." : sw ? "<span class=\"warn-t\">m is very large (about 30).</span> ADC and Level are swapped. ADC must be the x-axis." : `<span class="warn-t">Every level is wrong by the same amount.</span> The line has moved up by ${f1(2 * Math.abs(f.c))} %. An empty tank would show about ${f1(2 * Math.abs(f.c))} % instead of 0 %.`;
    };
    wireChips($(".chips-row", el), (v) => { mode = v; draw(); }); CALLS.push(draw); PLOTS.push(draw); draw();
  }

  /* =====================================================================
     LESSON 4: recording and plotting the level
     ===================================================================== */
  const P3 = () => { const q = MC(); return code(`float  Time;
long  ADC;
float  Level;
void setup()
{
Time = 0;
ADC = 0;
Level = 0;
Serial.begin(9600);

  Serial.begin(115200);

}


void loop()
{

    Time = (millis()) * 0.001;
    ADC = analogRead(36);
    Level = 0.03326 * ADC + -7.3;
    Serial.print(Time);
    Serial.print(",");
    Serial.print(ADC);
    Serial.print(",");
    Serial.println(Level);
    delay(1000);

}`); };
  function mountP3(el) {
    el.innerHTML = steps(["Add the Level blocks to your program as in the picture.", "Replace <strong>0.03326</strong> and <strong>−7.3</strong> with your own m and c. Upload it."]) + `<div class="see4 own-mc"></div>` +
      blocksAndCode(shot(BIMG + "p3-time-adc-level.png", 567, 499, "TUNIOT blocks of program 3: as program 2, with Declare Level type float Value 0, set Level to 0.03326 times ADC plus −7.3, and the prints Time, comma, ADC, comma on the same line and Level on a new line, then Delay Ms 1000.", `<p><strong>Program 3: the time, the ADC count and the level</strong> (a real TUNIOT picture). The m and c shown are examples.</p>` + SER), P3(), "time_adc_level.ino (from TUNIOT)") +
      blockTable("New block", [["Declare <strong>Level</strong> type float Value 0", "Variables", "A float keeps the decimals of the level."], ["□ × □ inside □ + □", "Math", "Put one Math block inside the other: first m × ADC, then + c."], ["−7.3 (your c)", "Math", "Type c with its minus sign, after the +."], ["Print on same line / Print on new line", "Serial", "ADC is now on the <strong>same line</strong>. Only Level, the last value, is on a new line."]]);
    const box = $(".own-mc", el), p = () => { const q = MC(); box.innerHTML = q.own ? `<strong>Your virtual sensor:</strong> m = ${q.m.toFixed(5)} and c = ${minus(q.c.toFixed(2))}. In the lab, use the values of your real sensor.` : `<strong>Not calibrated yet:</strong> record your five points in Lesson 3. Until then the page uses the example, m = 0.03326 and c = −7.30.`; };
    CALLS.push(p); p();
  }
  const CHKV = [0.78, 1.2, 2.22]; let CHK = [null, null, null];
  const r1f = (x) => Math.round(x * 100) / 100;
  function mountCheck(el) {
    const lv = (v, quiet) => { const q = MC(); return q.m * readAdc(v, quiet) + q.c; };
    el.innerHTML = steps(["Set each voltage with the multimeter.", "Read the level in the Serial Monitor and complete the table. The error is the level from the ESP32 minus the expected level.", "The level should be within <strong>±5 %</strong> of the expected level."]) + `<div class="cal-host"></div>`;
    const b = bench($(".cal-host", el), {
      targets: CHKV, read: (v) => { const a = readAdc(v), q = MC(); return [`ADC count: ${a}`, `Level: ${minus(f2(q.m * a + q.c))} %`]; }, done: (i) => CHK[i] != null,
      rec: (i, v) => { CHK[i] = lv(v, true); }, clear: () => { CHK = [null, null, null]; }, end: "Your equation is checked.",
      table: () => `<table class="t4 tn"><thead><tr><th scope="col">Multimeter (V)</th><th scope="col">Expected level (%)</th><th scope="col">Level from ESP32 (%)</th><th scope="col">Error (%)</th></tr></thead><tbody>${CHKV.map((v, i) => { const e = CHK[i] == null ? null : Math.round((CHK[i] - levelOf(v)) * 100) / 100 || 0; return `<tr><th scope="row">${f2(v)}</th><td>${r1f(levelOf(v))}</td><td class="own">${e == null ? "–" : minus(f2(CHK[i]))}</td><td>${e == null ? "–" : `${e > 0.004 ? "+" : ""}${minus(f2(e))} ${Math.abs(e) <= 5 ? "✓" : "✗ above ±5"}`}</td></tr>`; }).join("")}</tbody></table>`
    });
    CALLS.push(() => { CHK = [null, null, null]; b.paint(); });
  }
  /* ---------- the recorder: three channels, the live chart and Record Data (time runs 5 times faster) ---------- */
  const RKEY = "nmklab4rec";   // kept on this device only
  let REC = {}; try { REC = JSON.parse(localStorage.getItem(RKEY)) || {}; } catch (e) { REC = {}; }
  const keepRec = () => { try { localStorage.setItem(RKEY, JSON.stringify(REC)); } catch (e) { /* private window */ } CALLS.forEach((f) => f()); };
  const EXREC = () => { const q = MC(), out = []; for (let i = 0; i <= 60; i++) { const L = 50 + 40 * Math.sin((2 * Math.PI * i) / 24), a = Math.round(adcOf(voltOf(L)) + Math.sin(i * 12.9898 + 2) * 5 + Math.sin(i * 4.1) * 3); out.push([f2(12.03 + i), a, f2(q.m * a + q.c)]); } return out; };
  const getRec = (kind) => (REC[kind] && REC[kind].length ? REC[kind] : EXREC());
  const setH = (el, h) => { if (el._h !== h) { el._h = h; el.innerHTML = h; } };
  function mountRecord(el) {
    const ST = ["Connect a Device: choose the USB port", "Start Data", "Live chart: tap CH3 (cells D8 to D67), then Insert › Line", "Record Data. Fill and empty the tank for 60 s", "Stop Recording and save", "Stop Data, then Disconnect Device"];
    el.innerHTML = steps(["Close the Serial Monitor. In Excel: <strong>Connect a Device</strong>, then <strong>Start Data</strong>. You now have three channels.", "Make a live chart: select cells <strong>D8 to D67</strong> in the Data In sheet (the CH3 column under Historical Data), then click <strong>Insert › Line</strong> chart. Turn the knob and watch the line move.", "Click <strong>Record Data</strong>. For 60 seconds, slowly fill and empty the tank two or three times between about 10 % and 90 %. Click <strong>Stop Recording</strong> and save as <code>Lab4_move_YourMatric.csv</code>.", "Click <strong>Stop Data</strong> and <strong>Disconnect Device</strong>."]) +
      `<table class="t4 tn"><caption class="vh">What you should see in the Data In sheet (example)</caption><thead><tr><th scope="col">TIME</th><th scope="col">CH1</th><th scope="col">CH2</th><th scope="col">CH3</th></tr></thead><tbody><tr><td>added by Excel</td><td>Time (s)</td><td>ADC</td><td>Level (%)</td></tr><tr><td>14:20:03</td><td>12.03</td><td>1712</td><td>49.64</td></tr><tr><td>14:20:04</td><td>13.03</td><td>2016</td><td>59.75</td></tr></tbody></table>
      <h4 class="sub-h">Try It: Record the Level</h4>` +
      sim(`<p class="sim4-p">Time runs <strong>5 times faster</strong> here: 60 seconds of recording take 12 seconds.</p><div class="ds4"><details class="ds-all"${WIDE.matches ? " open" : ""}><summary>All the Steps</summary><ol class="ds-steps">${ST.map((t) => `<li>${t}</li>`).join("")}</ol></details><div class="ds-main"><p class="ds-now"></p><div class="xl" role="group" aria-label="Simulated Excel window with three channels"><div class="xl-up"></div><p class="ds-msg" role="status"></p><div class="xl-dn"><div class="rc-pop"></div><div class="xl-body"><h5>Data In</h5><div class="rc-grid"><div><table class="xl-t"><caption></caption><thead></thead><tbody></tbody></table></div><div class="rc-chart"></div></div></div></div></div>
        <div class="rc-knob"><div class="slider-field"><label for="rk4">Tank level: <output></output></label><input type="range" id="rk4" min="0" max="100" step="1" value="20"></div><label class="ds-mon"><input type="checkbox" data-auto> Turn the knob for me (slow fill and empty)</label></div></div></div>`, `<button type="button" class="btn ghost small" data-again>Start again</button>`);
    const UP = $(".xl-up", el), M = $(".ds-msg", el), POP = $(".rc-pop", el), TB = $("tbody", $(".rc-grid", el)), TH = $("thead", $(".rc-grid", el)), CP = $("caption", $(".rc-grid", el)), CH = $(".rc-chart", el), NOW = $(".ds-now", el), sl = $("#rk4", el), out = $("output", el), auto = $("[data-auto]", el), X = $(".xl", el);
    let dev, run, rec, buf, hist, t, menu, tab, sel, chart, got, dlg, msg, ph;
    const init = () => { dev = ""; run = false; rec = false; buf = []; hist = []; t = 11.03; menu = false; tab = "ds"; sel = false; chart = false; got = {}; dlg = ""; ph = 0; msg = ["Do the step marked in yellow. The next button glows.", ""]; auto.checked = false; sl.value = 20; };
    const say = (a, c = "") => { msg = [a, c]; };
    const stepNow = () => (!dev ? (got.move ? 6 : 0) : !run ? (got.move ? 5 : 1) : !chart ? 2 : !got.move ? (rec && buf.length >= 51 ? 4 : 3) : 5);
    const b = (k, ic, n, on, hint) => `<button type="button" class="xl-b${hint ? " hint" : ""}" data-b="${k}"${on ? "" : " disabled"}><span aria-hidden="true">${ic}</span>${n}</button>`;
    function paint() {
      const s = stepNow(), lis = el.querySelectorAll(".ds-steps li"); lis.forEach((li, i) => { li.classList.toggle("now", i === s); if (i === s) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current"); });
      setH(NOW, s < ST.length ? `<b>Step ${s + 1} of ${ST.length}</b> ${ST[s]}` : "<b>All steps done</b>");
      const insHint = s === 2 && sel && tab !== "ins";
      setH(UP, `<div class="xl-tabs"><span>File</span><span>Home</span><button type="button" data-tab="ins" class="${tab === "ins" ? "on" : ""}${insHint ? " hint" : ""}">Insert</button><span>Formulas</span><span>Data</span><button type="button" data-tab="ds" class="${tab === "ds" ? "on" : ""}${tab === "ins" && chart ? " hint" : ""}">Data Streamer</button></div>` + (tab === "ins"
        ? `<div class="xl-rib"><div class="xl-grp"><div>${b("line", "📈", "Line", true, s === 2 && sel)}${b("scat", "⁙", "Scatter", true)}</div><small>Charts</small></div></div>`
        : `<div class="xl-rib"><div class="xl-grp"><div>${dev ? b("off", "🔌", "Disconnect<br>Device", true, s === 5 && !run) : b("con", "🔌", "Connect a<br>Device ▾", true, s === 0)}${b("imp", "📥", "Import<br>Data File", !dev)}</div><small>Data Sources</small></div><div class="xl-grp"><div>${b("start", "▶", "Start<br>Data", dev && !run, s === 1)}${b("stop", "■", "Stop<br>Data", run, s === 5 && run)}</div><small>Data Streaming</small></div><div class="xl-grp"><div>${b("rec", "⏺", "Record<br>Data", run && !rec, s === 3 && !rec)}${b("srec", "⏹", "Stop<br>Recording", rec, rec && s === 4)}</div><small>Data Recording</small></div><div class="xl-grp"><div>${b("adv", "⚙", "Advanced", true)}</div><small>Advanced</small></div></div>`));
      setH(M, msg[0]); M.className = `ds-msg ${msg[1]}`;
      setH(POP, menu ? `<div class="xl-menu" role="menu"><button type="button" role="menuitem" data-dev="bt">Standard Serial over Bluetooth link (COM4)</button><button type="button" role="menuitem" data-dev="usb" class="hint">USB-SERIAL CH340 (COM6)</button></div>` : dlg ? `<div class="xl-dlg" role="dialog" aria-label="Save the recording"><strong>Save the recording</strong><label>File name <span>Lab4_${dlg}_YourMatric.csv</span></label><label>Readings <span>${buf.length}</span></label><button type="button" class="btn" data-b="save">Save</button></div>` : "");
      setH(CP, "Historical Data (the newest rows)"); setH(TH, `<tr><th>TIME</th><th>CH1</th><th>CH2</th><th class="xl-h3"><button type="button" data-sel aria-pressed="${sel}"${s === 2 && !sel ? ' class="hint"' : ""}>CH3</button></th></tr>`);
      data();
    }
    function data() {
      const NR = 5; setH(TB, Array.from({ length: NR }, (_, i) => { const r = hist.slice(-NR)[i]; return `<tr${r && i === Math.min(NR, hist.length) - 1 ? ' class="new"' : ""}><td>${r ? r.k : ""}</td><td>${r ? r.v[0] : ""}</td><td>${r ? r.v[1] : ""}</td><td${sel ? ' class="seld"' : ""}>${r ? r.v[2] : ""}</td></tr>`; }).join(""));
      if (chart) { const A = axes({ W: 420, H: 230, x: [0, 60], y: [0, 100], xt: [], yt: [0, 25, 50, 75, 100], xl: "The newest 60 readings (D8 to D67)", yl: "Level (%)", l: 52, b: 34 }), h = hist.slice(-60); setH(CH, svgBox(A.W, A.H, "Live line chart of the level", A.s + (h.length > 1 ? poly(h.map((r, i) => [A.X(60 - h.length + i + 1), A.Y(A.clipY(+r.v[2]))]), "trace-a") : "")) + (rec ? `<p class="rc-on">⏺ Recording: ${buf.length ? buf.length - 1 : 0} s, ${buf.length} readings</p>` : "")); }
      else setH(CH, rec ? `<p class="rc-on">⏺ Recording: ${buf.length} readings</p>` : "");
      setH(out, `${sl.value} %`);
    }
    X.addEventListener("click", (e) => {
      const n = e.target.closest("button"); if (!n) return; const k = n.dataset.b;
      if (n.dataset.tab) { tab = n.dataset.tab; if (tab === "ins" && !sel) say("Select the cells first: on the Data Streamer sheet, tap <strong>CH3</strong> (D8 to D67)."); }
      else if ("sel" in n.dataset) { sel = !sel; say(sel ? "Cells <strong>D8 to D67</strong> are selected. Now open the <strong>Insert</strong> tab and click <strong>Line</strong>. If your sheet still has 15 rows, select D8 to D22." : "Nothing is selected."); }
      else if (n.dataset.dev) { menu = false; if (n.dataset.dev === "bt") say("That is the computer's Bluetooth link. Choose <strong>USB-SERIAL CH340 (COM6)</strong>.", "bad"); else { dev = "usb"; say("Connected at 115200 baud, as in Lesson 1. Click <strong>Start Data</strong>.", "ok"); } }
      else if (k === "con") menu = !menu;
      else if (k === "start") { run = true; say("Three channels: CH1 = Time, CH2 = ADC, CH3 = Level. Tap <strong>CH3</strong> to select its cells.", "ok"); }
      else if (k === "line") { if (!sel) say("Nothing is selected, so Excel doesn't know what to draw. Select D8 to D67 (tap <strong>CH3</strong>) first.", "bad"); else { chart = true; tab = "ds"; say("The live chart follows CH3. Move the level slider and watch the line. Then click <strong>Record Data</strong>.", "ok"); } }
      else if (k === "scat") say("For a live chart of one column, choose <strong>Line</strong>. Scatter is used later, with the Time column.");
      else if (k === "rec") { rec = true; buf = []; say("Recording. Fill and empty the tank slowly, two or three times, between about 10 % and 90 %, for 60 seconds.", "ok"); }
      else if (k === "srec") {
        rec = false; const lv = buf.map((r) => +r[2]);
        if (buf.length < 51) say(`Only ${buf.length} readings. Record for about 60 seconds, then stop.`, "bad");
        else if (Math.max(...lv) < 80 || Math.min(...lv) > 20) say("The level must go up to about 90 % and down to about 10 %. Record again and move the knob further.", "bad");
        else { dlg = "move"; say("Save the file. Use your own matric number in the name."); }
      } else if (k === "save") { REC = { move: buf.slice() }; got.move = true; dlg = ""; keepRec(); say("Saved <strong>Lab4_move_YourMatric.csv</strong>. Click <strong>Stop Data</strong>, then <strong>Disconnect Device</strong>.", "ok"); }
      else if (k === "stop") { run = false; if (rec) { rec = false; say("Streaming stopped before the recording was saved. Click Start Data and record again.", "bad"); } else say("Click <strong>Disconnect Device</strong> to free the COM port."); }
      else if (k === "off") { dev = ""; run = rec = false; say(got.move ? "<strong>Well done.</strong> You have a CSV file. The next part opens and cleans it." : "Disconnected.", "ok"); }
      else if (k === "imp") say("<strong>Import Data File</strong> only plays back a recording. To analyse the numbers, open the CSV file with File › Open.");
      else if (k === "adv") say("Baud Rate 115200 was set in Lesson 1.");
      paint();
    });
    X.addEventListener("keydown", (e) => { if (e.key === "Escape" && menu) { menu = false; paint(); } });
    sl.addEventListener("input", () => { auto.checked = false; data(); });
    auto.addEventListener("change", () => { ph = Math.asin(clamp((+sl.value - 50) / 40, -1, 1)); });
    $("[data-again]", el).addEventListener("click", () => { init(); paint(); });
    every(el, 200, () => {
      if (!run) return; t += 1;
      if (auto.checked) { ph += (2 * Math.PI) / 24; sl.value = Math.round(50 + 40 * Math.sin(ph)); }
      const q = MC(), a = readAdc(voltOf(+sl.value)), r = [f2(t), a, f2(q.m * a + q.c)], d = new Date(Date.UTC(2026, 0, 1, 14, 20, 0) + t * 1000);
      hist.push({ k: d.toISOString().slice(11, 19), v: r }); if (hist.length > 100) hist.shift();
      if (rec) { buf.push(r); if (buf.length === 61) say("60 seconds. Click <strong>Stop Recording</strong>.", "ok"); if (buf.length === 51 || buf.length === 61) return paint(); }
      data();
    });
    init(); paint();
  }
  /* ---------- open and clean the CSV ---------- */
  function mountClean(el) {
    el.innerHTML = steps(["In Excel, click <strong>File › Open › Browse</strong>. Change the file type to <strong>All Files</strong> and open your CSV file. The first three rows start with <code>#!</code>.", "Delete rows 1 to 3. Insert one new row at the top and type the headings <strong>Time (s)</strong>, <strong>ADC</strong> and <strong>Level (%)</strong>.", "Save as an <strong>Excel Workbook (.xlsx)</strong>. A CSV file can't keep charts and formulas."]) +
      sim(`<div class="cl-row" role="group" aria-label="What to do"></div><p class="ds-msg" role="status"></p><div class="cl-sheet"></div>`, `<button type="button" class="btn ghost small" data-again>Start again</button>`);
    const row = $(".cl-row", el), M = $(".ds-msg", el), sh = $(".cl-sheet", el);
    let open, hash, head, saved, msg;   // hash: how many #! rows are left
    const init = () => { open = saved = ""; hash = 3; head = false; msg = ["Your file is <strong>Lab4_move_YourMatric.csv</strong>. How do you open it?", ""]; };
    const B = (k, t, on = true) => `<button type="button" class="btn ghost small" data-c="${k}"${on ? "" : " disabled"}>${t}</button>`;
    const paint = () => {
      row.innerHTML = !open ? B("open", "File › Open, All Files") + B("imp", "Import Data File") : B("del", hash === 1 && !head ? "Delete row 1" : "Delete rows 1 to 3", hash > 0) + B("head", "Insert a row and type the headings", !head) + B("csv", "Save as CSV") + B("xlsx", "Save as Excel Workbook (.xlsx)");
      M.innerHTML = msg[0]; M.className = `ds-msg ${msg[1]}`;
      const d = getRec("move").slice(0, 4).map((r) => r.map(String)), R = [];
      if (head) R.push(["Time (s)", "ADC", "Level (%)", "h"]);
      R.push(...[["#!", "Workbook:", "Custom", ""], ["#!", "To play this data back: …", "", ""], ["#!", "For more information …", "", ""]].slice(3 - hash));
      d.forEach((r) => R.push([...r, ""]));
      sh.innerHTML = open ? `<table class="xl-t own cl-t"><caption>${saved === "xlsx" ? "Lab4_move_YourMatric.xlsx" : "Lab4_move_YourMatric.csv"}</caption><thead><tr><th></th><th>A</th><th>B</th><th>C</th></tr></thead><tbody>${R.map((r, i) => `<tr><th>${i + 1}</th>${r.slice(0, 3).map((c) => `<td class="${r[0] === "#!" ? "bad tx" : r[3] ? "hd tx" : ""}">${c}</td>`).join("")}</tr>`).join("")}<tr><th>…</th><td></td><td></td><td></td></tr></tbody></table>` : "";
    };
    el.addEventListener("click", (e) => {
      const b = e.target.closest("[data-c],[data-again]"); if (!b) return; const c = b.dataset.c;
      if (!c) init();
      else if (c === "open") { open = "y"; msg = ["The file is open. Rows 1 to 3 start with <code>#!</code>: they are notes from Data Streamer, not readings.", ""]; }
      else if (c === "imp") msg = ["<strong>Import Data File</strong> only plays the recording back, as if it were live. It doesn't give you a sheet to calculate with.", "bad"];
      else if (c === "del") { if (head) { head = false; hash = 1; msg = ["<strong>Your headings were row 1, so they were deleted too,</strong> and one <code>#!</code> row is left. Delete the notes first, then type the headings.", "bad"]; } else { hash = 0; msg = ["The notes are gone. The first reading is now in row 1, so insert one row for the headings.", "ok"]; } }
      else if (c === "head") { head = true; msg = hash ? ["The headings are there, but the <code>#!</code> notes are still between them and the readings. The formulas and the chart would be wrong.", "bad"] : ["<strong>Clean.</strong> Headings in row 1, readings from row 2. Now save it as an Excel Workbook.", "ok"]; }
      else if (c === "csv") msg = ["<strong>A CSV file keeps only the numbers.</strong> Your charts and formulas would be lost when you close it. Save as .xlsx.", "bad"];
      else if (c === "xlsx") { if (hash || !head) msg = ["Clean the sheet first: no <code>#!</code> rows, and one row of headings.", "bad"]; else { saved = "xlsx"; msg = ["<strong>Saved as Lab4_move_YourMatric.xlsx.</strong> You can add formulas and charts now.", "ok"]; } }
      paint();
    });
    CALLS.push(paint); init(); paint();
  }
  function mountChart(el) {
    el.innerHTML = steps(["Select the <strong>Time</strong> column, hold Ctrl and select the <strong>Level</strong> column. Click <strong>Insert › Scatter with Straight Lines</strong>.", "Add a title and the axis titles <strong>Time (s)</strong> and <strong>Tank level (%)</strong>."]) +
      `<div class="pic-one">${shot(XIMG + "chart-level-time.png", 561, 301, "An Excel chart of tank level against time: three slow waves between 10 and 90 percent", `<p>${REAL}Example data.</p>`)}</div>` +
      sim(`<p class="sim4-p">Tick what your chart has. A chart without units can't be read.</p><div class="ck-row">${[["t", "Title"], ["x", "Time (s)"], ["y", "Tank level (%)"]].map(([k, t]) => `<label class="ds-mon"><input type="checkbox" data-k="${k}"> ${t}</label>`).join("")}</div><div class="plot-host wide"></div><p class="pv-read" role="status"></p>`);
    const host = $(".plot-host", el), rd = $(".pv-read", el), on = (k) => el.querySelector(`[data-k="${k}"]`).checked;
    const draw = () => {
      const r = getRec("move"), x = r.map((a) => +a[0]), y = r.map((a) => +a[2]), x0 = Math.floor(x[0] / 10) * 10, x1 = Math.ceil(x[x.length - 1] / 10) * 10, xt = []; for (let v = x0; v <= x1; v += Math.max(TALL.matches ? 20 : 10, Math.ceil((x1 - x0) / 70) * 10)) xt.push(v);
      const A = axes({ W: 620, H: 320, x: [x0, x1], y: [0, 100], xt, yt: [0, 25, 50, 75, 100], xl: on("x") ? "Time (s)" : "", yl: on("y") ? "Tank level (%)" : "", l: 62, t: 36, b: 48 });
      host.innerHTML = svgBox(A.W, A.H, "Your recording: level against time", A.s + (on("t") ? T(A.W / 2, 22, "Tank Level against Time", "middle", "ttl4") : "") + poly(x.map((v, i) => [A.X(v), A.Y(A.clipY(y[i]))]), "trace-a") + x.map((v, i) => `<circle class="pt4" cx="${f1(A.X(v))}" cy="${f1(A.Y(A.clipY(y[i])))}" r="3"/>`).join(""));
      const miss = [["t", "the title"], ["x", "Time (s) on the x-axis"], ["y", "Tank level (%) on the y-axis"]].filter(([k]) => !on(k)).map((a) => a[1]);
      rd.innerHTML = (REC.move ? "This is the file you recorded above. " : "Example data: make the recording above to see your own. ") + (miss.length ? `Still missing: ${miss.join(", ")}.` : "<strong>Complete:</strong> a title and both axis titles with units.");
    };
    el.addEventListener("change", (e) => { if (e.target.matches("[data-k]")) draw(); }); CALLS.push(draw); PLOTS.push(draw); draw();
  }

  /* =====================================================================
     LAB TASK: the brief, a rehearsal bench and the printable plan. The limits and the interval start empty: each group's
     values are given on the day. The bench shows only what the finished system does, never blocks or code.
     ===================================================================== */
  const ledSvg = (on) => `<svg class="scene led4${on ? " on" : ""}" viewBox="0 0 380 150" role="img" aria-label="GPIO32 to a resistor of 220 ohm to 1 kilo-ohm, to the long leg of the LED; the short leg goes to GND">
    <path class="wire-c" d="M84,66H300"/><path class="wire g4" d="M84,66H300"/><rect class="l4-pin" x="6" y="44" width="78" height="44" rx="8"/><rect class="l4-pin" x="300" y="44" width="74" height="44" rx="8"/>${T(45, 72, "GPIO32", "middle", "l4-pt")}${T(337, 72, "GND", "middle", "l4-pt")}
    <rect class="l4-r" x="112" y="52" width="70" height="28" rx="9"/><path class="l4-b" d="M128,52v28M143,52v28M159,52v28"/>${T(147, 106, "220 Ω to 1 kΩ", "middle", "l4-t")}
    <circle class="l4-glow" cx="244" cy="66" r="34"/><path class="l4-d" d="M226,48V84L258,66z"/><path class="l4-k" d="M260,47V85"/>${T(244, 124, "LED", "middle", "l4-t")}${T(226, 34, "long leg", "middle", "l4-s")}${T(290, 34, "short leg", "middle", "l4-s")}</svg>`;
  const TASK_KEY = "nmk4task", STN = ["LOW", "NORMAL", "HIGH"];   // kept on this device only, and only after the student types it
  function mountTask(el) {
    el.innerHTML = `<div class="golden gv4"><strong>Your values are given on the day</strong><p>Each group gets its own <strong>low limit</strong>, <strong>high limit</strong> and <strong>sampling interval</strong> from the instructor in the lab.</p></div>
      <div class="demo-grid">
        <div class="task-card wide"><h4>What Your System Must Do</h4><ol>
          <li>Add the <strong>LED</strong> and its resistor between GPIO32 (D32) and GND. Keep the sensor wiring.</li>
          <li>Add a new variable <strong>Status</strong> (type long) to Program 3. The program sets Status and the LED as in the table below.</li>
          <li>Send <strong>four channels</strong> in this order: Time, ADC, Level, Status.</li>
          <li>Use your own <strong>sampling interval</strong> (type it in Delay Ms).</li>
          <li>Show a <strong>live chart</strong> of the level in Excel while data is streaming.</li>
          <li>Record one <strong>incident of 60 seconds</strong> and save it as <code>Lab4_task_YourMatric.csv</code>.</li>
          <li>Complete the <strong>incident report</strong> from your CSV file.</li></ol></div></div>
      <div class="two4 tk4"><div><h4 class="sub-h">Status and LED</h4><table class="t4"><thead><tr><th scope="col">Condition</th><th scope="col">Meaning</th><th scope="col">Status</th><th scope="col">LED</th></tr></thead><tbody><tr><th scope="row">Below your low limit</th><td>LOW</td><td>0</td><td>ON</td></tr><tr><th scope="row">Between the limits</th><td>NORMAL</td><td>1</td><td>OFF</td></tr><tr><th scope="row">Above your high limit</th><td>HIGH</td><td>2</td><td>ON</td></tr></tbody></table><figure class="scene-box led-box">${ledSvg(false)}<figcaption>The long leg of the LED is on the resistor side.</figcaption></figure></div>
      <div><h4 class="sub-h">The 60-Second Incident</h4><table class="t4"><thead><tr><th scope="col">Time</th><th scope="col">What you do with the knob</th></tr></thead><tbody>${[["0 to 10 s", "<strong>NORMAL:</strong> keep the level between your limits"], ["10 to 25 s", "<strong>HIGH:</strong> go above your high limit and stay there"], ["25 to 40 s", "<strong>NORMAL:</strong> return between your limits"], ["40 to 50 s", "<strong>LOW:</strong> go below your low limit and stay there"], ["50 to 60 s", "<strong>NORMAL:</strong> return between your limits"]].map(([a, b]) => `<tr><th scope="row" class="nw">${a}</th><td>${b}</td></tr>`).join("")}</tbody></table></div></div>
      <div class="demo-grid">
        <div class="task-card"><h4>Test Before You Record</h4><p>Set the level to each value. Check Status (CH4) and the LED.</p><ol><li>10 % below your low limit</li><li>50 %</li><li>10 % above your high limit</li></ol></div>
        <div class="task-card"><h4>Show Your Instructor</h4><ol><li>the wiring, the live data in four channels and the live chart;</li><li>the level at three voltages chosen by the instructor, within ±5&nbsp;%;</li><li>the Status and the LED when the level is LOW, NORMAL and HIGH;</li><li>your CSV file, level-time chart and incident report;</li><li>your answer to one question about your own system.</li></ol></div></div>
      <h4 class="sub-h">The Incident Report</h4>
      <p class="explain-p">Level is in column C and Status is in column D. Replace 122 with your last row.</p>
      <table class="t4 rp4"><thead><tr><th scope="col">Quantity</th><th scope="col">How to find it</th></tr></thead><tbody>${[["Highest level (%)", "<code>=MAX(C2:C122)</code>"], ["Lowest level (%)", "<code>=MIN(C2:C122)</code>"], ["Mean level (%)", "<code>=AVERAGE(C2:C122)</code>"], ["Number of HIGH readings", "<code>=COUNTIF(D2:D122,2)</code>"], ["Number of LOW readings", "<code>=COUNTIF(D2:D122,0)</code>"], ["Time in HIGH (s)", "HIGH readings × sampling interval in s"], ["Time in LOW (s)", "LOW readings × sampling interval in s"], ["Number of alarms", "Count on your chart how many times the level left NORMAL"]].map(([a, b]) => `<tr><th scope="row">${a}</th><td>${b}</td></tr>`).join("")}</tbody></table>
      <h4 class="sub-h">Rehearse It: What the Finished System Should Do</h4>
      <div class="rh-host"></div>`;
    mountRehearse($(".rh-host", el));
  }
  function mountRehearse(el) {
    let V = {}; try { V = JSON.parse(localStorage.getItem(TASK_KEY)) || {}; } catch (e) { V = {}; }
    const inp = (k, l, u, min, max, st) => `<div class="mc-f"><label for="rh${k}">${l} <span class="hint">${u}</span></label><input id="rh${k}" data-v="${k}" type="number" min="${min}" max="${max}" step="${st}" inputmode="numeric" value="${V[k] != null ? V[k] : ""}"></div>`;
    el.innerHTML = sim(`<p class="sim4-p">Type any limits and interval to practise. This bench shows the <strong>behaviour</strong> you have to build. The blocks are for you to work out.</p>
      <div class="mc-form rh-form">${inp("lo", "Low limit", "%", 5, 90, 1)}${inp("hi", "High limit", "%", 10, 95, 1)}${inp("ms", "Sampling interval", "ms", 150, 2000, 10)}<p class="mc-note" aria-live="polite"></p></div>
      <div class="rh-off"><div class="task-sim"><div><div class="rh-rig"></div></div><div class="task-side"><div class="rh-st"></div><div class="rh-led"></div>${serialBox("Sent to Excel: Time, ADC, Level, Status")}</div></div>
      <div class="rh-inc"><h5>The 60-Second Incident</h5><p class="sim4-p">Time runs <strong>5 times faster</strong> here: the incident takes 12 seconds.</p><div class="cl-row"><button type="button" class="btn" data-go>Start the incident</button><label class="ds-mon"><input type="checkbox" data-auto> Turn the knob for me</label></div><p class="ds-msg" role="status"></p><div class="plot-host wide"></div><div class="rh-rep"></div></div></div>`, `<button type="button" class="btn ghost small" data-again>Start again</button>`);
    const note = $(".mc-note", el), off = $(".rh-off", el), st = $(".rh-st", el), led = $(".rh-led", el), log = logBox($(".serial", el), 6), M = $(".ds-msg", el), host = $(".plot-host", el), rep = $(".rh-rep", el), go = $("[data-go]", el), auto = $("[data-auto]", el);
    let ok = false, t = 12.03, run = false, rt = 0, next = 0, buf = [], lastK = -1;
    const lvl = (v) => { const q = MC(), a = readAdc(v); return { a, L: q.m * a + q.c }; }, stat = (L) => (L < V.lo ? 0 : L > V.hi ? 2 : 1);
    const rig = makeRig($(".rh-rig", el), { state: { k: voltOf(50) / 3.3 }, caption: "Drag the knob, or use the slider.", read: (v) => ({ r1: `VP = ${f2(v)} V`, r2: `Level: ${minus(f1(lvl(v).L))} %` }), onChange: () => { if (ok) show(); } });
    function show() { const { L } = lvl(rig.volts()), s = stat(L); const h = `<div class="rh-tile s${s}"><span>Status</span><strong>${s} · ${STN[s]}</strong></div><div class="rh-tile ${s === 1 ? "" : "on"}"><span>LED</span><strong>${s === 1 ? "OFF" : "ON"}</strong></div>`; setH(st, h); setH(led, ledSvg(s !== 1)); }
    const phase = (x) => (x < 10 ? 1 : x < 25 ? 2 : x < 40 ? 1 : x < 50 ? 0 : 1), target = (s) => (s === 1 ? (V.lo + V.hi) / 2 : s === 2 ? Math.min(98, V.hi + Math.max(5, (100 - V.hi) * 0.5)) : Math.max(2, V.lo - Math.max(5, V.lo * 0.5)));
    const say = (a, c = "") => { setH(M, a); M.className = `ds-msg ${c}`; };
    function chart() {
      const A = axes({ W: 620, H: 320, x: [0, 60], y: [0, 100], xt: [0, 10, 25, 40, 50, 60], yt: [0, 25, 50, 75, 100], xl: "Time (s)", yl: "Level (%)", l: 62, b: 48 }), ln = (v, txt) => `<path class="ref" d="M${A.l},${f1(A.Y(v))}h${A.pw}"/>${T(A.l + A.pw - 4, f1(A.Y(v) - 5), txt, "end", "reflab")}`;
      setH(host, svgBox(A.W, A.H, "The level during the incident, with the two limits", A.s + ln(V.hi, `High ${V.hi} %`) + ln(V.lo, `Low ${V.lo} %`) + (buf.length > 1 ? poly(buf.map((r) => [A.X(Math.min(60, r.x)), A.Y(A.clipY(r.L))]), "trace-a") : "")));
    }
    function report() {
      if (!buf.length || run) return setH(rep, "");
      const L = buf.map((r) => r.L), n = L.length, hi = buf.filter((r) => r.s === 2).length, lo = buf.filter((r) => r.s === 0).length, e = n + 1, d = V.ms / 1000;
      setH(rep, `<table class="t4 tn stat4"><thead><tr><th scope="col">Quantity</th><th scope="col">How</th><th scope="col">This run</th></tr></thead><tbody>${[["Highest level (%)", `<code>=MAX(C2:C${e})</code>`, f2(Math.max(...L))], ["Lowest level (%)", `<code>=MIN(C2:C${e})</code>`, minus(f2(Math.min(...L)))], ["Mean level (%)", `<code>=AVERAGE(C2:C${e})</code>`, f2(L.reduce((a, b) => a + b, 0) / n)], ["HIGH readings", `<code>=COUNTIF(D2:D${e},2)</code>`, hi], ["LOW readings", `<code>=COUNTIF(D2:D${e},0)</code>`, lo], ["Time in HIGH (s)", `${hi} × ${d}`, r1f(hi * d)], ["Time in LOW (s)", `${lo} × ${d}`, r1f(lo * d)], ["Number of alarms", "Count on the chart", "you count"]].map(([a, b, c]) => `<tr><th scope="row">${a}</th><td>${b}</td><td class="own">${c}</td></tr>`).join("")}</tbody></table>`);
    }
    function check() {
      const g = (k) => { const x = el.querySelector(`[data-v="${k}"]`).value.trim(); return x === "" ? NaN : +x; };
      const lo = g("lo"), hi = g("hi"), ms = g("ms"), any = [lo, hi, ms].some(Number.isFinite), all = [lo, hi, ms].every(Number.isFinite);
      let m = "Type the three values to start the bench.", was = ok;
      ok = false;
      if (all) { if (lo < 5 || hi > 95) m = "Use limits between 5 % and 95 %."; else if (hi - lo < 10) m = "The high limit must be at least 10 % above the low limit."; else if (ms < 150 || ms > 2000) m = "Use an interval between 150 ms and 2000 ms."; else { ok = true; m = `NORMAL is from ${lo} % to ${hi} %.`; } }
      const changed = ok && (V.lo !== lo || V.hi !== hi || V.ms !== ms || !was);
      if (ok) { V = { lo, hi, ms }; try { localStorage.setItem(TASK_KEY, JSON.stringify(V)); } catch (e) { /* private window */ } }
      note.textContent = m; note.classList.toggle("warn-t", all && !ok); off.hidden = !ok; if (!any) note.textContent = "Type the three values to start the bench.";
      if (changed) { stop(); buf = []; rt = 0; log.clear(); next = 0; say("Press <strong>Start the incident</strong>, then follow the instruction here."); show(); chart(); report(); rig.draw(); }
      if (!ok) stop();
    }
    function stop() { run = false; go.textContent = "Start the incident"; go.disabled = false; }
    el.addEventListener("input", (e) => { if (e.target.matches("[data-v]")) check(); });
    $("[data-again]", el).addEventListener("click", () => { V = {}; try { localStorage.removeItem(TASK_KEY); } catch (e) { /* private window */ } el.querySelectorAll("[data-v]").forEach((i) => { i.value = ""; }); auto.checked = false; stop(); buf = []; check(); rig.set(voltOf(50) / 3.3); });
    go.addEventListener("click", () => { const { L } = lvl(rig.volts()); if (!auto.checked && stat(L) !== 1) return say("Start from NORMAL: set the level between your limits first.", "bad"); if (auto.checked) rig.set(voltOf(target(1)) / 3.3); run = true; rt = 0; buf = []; next = 0; lastK = -1; go.disabled = true; go.textContent = "Recording…"; report(); });
    every(el, 100, () => {
      if (!ok) return;
      const d0 = run ? 0.5 : 0.1; t += d0;
      if (run) {
        rt += d0; const ph = phase(rt);
        if (auto.checked) { const cur = levelOf(rig.volts()), to = target(ph), s = clamp(to - cur, -14, 14); rig.set(clamp(voltOf(cur + s) / 3.3, 0, 1)); }
        if (ph !== lastK || Math.floor(rt) % 2 === 0) { lastK = ph; const s = stat(lvl(rig.volts()).L); say(`<strong>${Math.min(60, Math.floor(rt))} s: ${STN[ph]}.</strong> ${ph === 1 ? "Keep the level between your limits." : ph === 2 ? `Go above ${V.hi} % and stay there.` : `Go below ${V.lo} % and stay there.`}`, s === ph ? "ok" : "bad"); }
        while (next <= rt + 1e-9 && next <= 60 + 1e-9) { const { a, L } = lvl(rig.volts()); buf.push({ x: next, L, s: stat(L) }); log.add(`${f2(12.03 + next)},${a},${minus(f2(L)).replace("−", "-")},${stat(L)}`); next += V.ms / 1000; }
        chart();
        if (rt >= 60) { stop(); report(); say(buf.some((r) => r.s === 2) && buf.some((r) => r.s === 0) ? "<strong>60 seconds recorded.</strong> The report below is worked out from this run." : "60 seconds recorded, but the level never reached both HIGH and LOW. Try again.", buf.some((r) => r.s === 2) && buf.some((r) => r.s === 0) ? "ok" : "bad"); }
      } else { next += 0.1; if (next >= V.ms / 1000) { next = 0; const { a, L } = lvl(rig.volts()); log.add(`${f2(t)},${a},${f2(L)},${stat(L)}`); show(); } }
    });
    TALL.addEventListener("change", () => { if (ok) chart(); });
    check();
  }
  // My Lab Plan: the module's plan table. The page never checks or completes it.
  const PLAN_KEY = "nmk-lab4-plan", PLAN = Object.assign({ c1: "", s1: "", l1: "", c2: "", s2: "", l2: "", s3: "", l3: "", p1: "", p2: "", p3: "", p4: "", nl: "", notes: "" }, store.get(PLAN_KEY, {}));
  function mountPlan(el) {
    const sel = (k, label, opts) => `<label class="vh" for="pn-${k}">${label}</label><select id="pn-${k}" data-k="${k}"><option value="">…</option>${opts.map((o) => `<option${PLAN[k] === o ? " selected" : ""}>${esc(o)}</option>`).join("")}</select>`;
    const ST = ["0", "1", "2"], LD = ["ON", "OFF"], CM = ["<", ">"], CHN = ["Time", "ADC", "Level", "Status"];
    el.innerHTML = `<div class="plan">
      <div class="plan-card wide pn4"><h4>1. Plan Your Blocks</h4><p class="small-note">Fill in the blanks. The page doesn't check your plan: test it on your own board.</p>
        <p><b>1</b> if Level ${sel("c1", "Step 1: less than or greater than", CM)} <em>(your low limit)</em> do: set Status to ${sel("s1", "Step 1: Status", ST)}, LED ${sel("l1", "Step 1: LED", LD)}</p>
        <p><b>2</b> else if Level ${sel("c2", "Step 2: less than or greater than", CM)} <em>(your high limit)</em> do: set Status to ${sel("s2", "Step 2: Status", ST)}, LED ${sel("l2", "Step 2: LED", LD)}</p>
        <p><b>3</b> else: set Status to ${sel("s3", "Step 3: Status", ST)}, LED ${sel("l3", "Step 3: LED", LD)}</p>
        <p><b>4</b> Print order: ${[1, 2, 3, 4].map((i) => sel("p" + i, `Print order ${i}`, CHN)).join(" , ")} &nbsp; On a new line: ${sel("nl", "Which one is on a new line", CHN)}</p></div>
      <div class="plan-card wide"><h4>2. Where Do These Blocks Go?</h4><label for="pn-notes">Write, in your own words, the order of the steps in your loop.</label><textarea id="pn-notes" data-k="notes" rows="4" maxlength="600" placeholder="e.g. 1. Read the time. 2. …">${esc(PLAN.notes)}</textarea></div>
      <div class="plan-card wide"><h4>3. From the Simulation</h4><div class="plan-sim" aria-live="polite"></div></div></div>
      <div class="wf-row"><button type="button" class="btn" data-print>Print my plan</button><span class="small-note">One page, with blank columns for what you measure in the lab.</span></div>`;
    const ps = $(".plan-sim", el), paint = () => { const n = CAL.filter(Number.isFinite).length, q = MC(); ps.innerHTML = `<ul class="plan-list"><li>${n === 5 ? "✓" : "○"} Calibration: <strong>${n} of 5</strong> points recorded${n < 5 ? ` (<a href="#cal">Lesson 3</a>)` : ""}</li><li>${q.own ? "✓" : "○"} Equation: <strong>${q.own ? `Level = ${q.m.toFixed(5)} × ADC ${q.c < 0 ? "−" : "+"} ${Math.abs(q.c).toFixed(2)}` : "not yet"}</strong></li><li>${REC.move ? "✓" : "○"} Recording: <strong>${REC.move ? `${REC.move.length} readings` : "not yet"}</strong>${REC.move ? "" : ` (<a href="#record">Lesson 4</a>)`}</li></ul><p class="small-note">These numbers belong to this page's virtual sensor. Your real sensor will give different ones.</p>`; };
    el.addEventListener("input", (e) => { const k = e.target.dataset.k; if (k) { PLAN[k] = e.target.value; store.set(PLAN_KEY, PLAN); } });
    $("[data-print]", el).addEventListener("click", printPlan); CALLS.push(paint); paint();
  }
  function printPlan() {
    const P = PLAN, u = (v, n = 6) => (v ? `<strong>${esc(v)}</strong>` : "_".repeat(n)), q = MC();
    let sheet = $("#printSheet"); if (!sheet) { sheet = document.createElement("div"); sheet.id = "printSheet"; document.body.appendChild(sheet); }
    sheet.innerHTML = `<h1>NMK42003 Lab 4: My Lab Plan</h1><p class="ps-meta">Name: ______________________ &nbsp; Matric: ______________ &nbsp; Group: ____ &nbsp; Date: ________</p>
      <h2>1. Calibration (0.30 V = 0 %, 2.70 V = 100 %)</h2><div class="ps-two"><table><thead><tr><th>Multimeter (V)</th><th>Level (%)</th><th>Simulation ADC</th><th>Lab ADC</th></tr></thead><tbody>${CALV.map((v, i) => `<tr><td>${f2(v)}</td><td>${CALL[i]}</td><td>${Number.isFinite(CAL[i]) ? CAL[i] : ""}</td><td></td></tr>`).join("")}</tbody></table>
      <div><p>Simulation: ${q.own ? `m = ${q.m.toFixed(5)}, c = ${minus(q.c.toFixed(2))}` : "not calibrated yet"}</p><p>Lab: m = ______________ (5 decimals)</p><p>c = ______________ (with its sign)</p><p>R² = __________ &nbsp; ☐ above 0.99</p><p>Port: COM____ &nbsp; ☐ Serial Monitor closed</p></div></div>
      <h2>2. Lab Task: Values Given on the Day</h2><p>Low limit: ________ % &nbsp; High limit: ________ % &nbsp; Sampling interval: ________ ms</p><p>☐ LED and resistor between GPIO32 and GND, long leg on the resistor side</p>
      <h2>3. My Blocks</h2><p>1. if Level ${u(P.c1, 3)} (low limit) do: set Status to ${u(P.s1, 3)}, LED ${u(P.l1, 4)}</p><p>2. else if Level ${u(P.c2, 3)} (high limit) do: set Status to ${u(P.s2, 3)}, LED ${u(P.l2, 4)}</p><p>3. else: set Status to ${u(P.s3, 3)}, LED ${u(P.l3, 4)}</p><p>4. Print order: ${[P.p1, P.p2, P.p3, P.p4].map((v) => u(v)).join(" , ")} &nbsp; On a new line: ${u(P.nl)}</p><div class="ps-notes ps4">${esc(P.notes || "")}</div>
      <h2>4. Tests</h2><div class="ps-two"><table><thead><tr><th>Multimeter (V)</th><th>Expected (%)</th><th>ESP32 (%)</th><th>Within ±5?</th></tr></thead><tbody>${"<tr><td></td><td></td><td></td><td></td></tr>".repeat(3)}</tbody></table><table><thead><tr><th>Set the level to</th><th>Status</th><th>LED</th></tr></thead><tbody>${["10 % below low limit", "50 %", "10 % above high limit"].map((x) => `<tr><td>${x}</td><td></td><td></td></tr>`).join("")}</tbody></table></div>
      <h2>5. Incident Report (60 s)</h2><div class="ps-two"><table><tbody>${["Highest level (%)", "Lowest level (%)", "Mean level (%)", "Number of alarms"].map((x) => `<tr><td>${x}</td><td style="width:40%"></td></tr>`).join("")}</tbody></table><table><tbody>${["HIGH readings", "LOW readings", "Time in HIGH (s)", "Time in LOW (s)"].map((x) => `<tr><td>${x}</td><td style="width:40%"></td></tr>`).join("")}</tbody></table></div>`;
    document.documentElement.classList.add("print-plan");
    const done = () => { document.documentElement.classList.remove("print-plan"); removeEventListener("afterprint", done); };
    addEventListener("afterprint", done); window.print();
  }

  /* =====================================================================
     Pre-Lab Check questions (the first option is the right one; the order is shuffled on screen)
     ===================================================================== */
  const BANK = [
    { q: "Why must the Serial Monitor be closed before Excel connects?", opts: ["Only one program can use the COM port at a time", "Excel is slower than the Serial Monitor", "It changes the baud rate", "It deletes the data"], a: 0, why: "The Serial Monitor and Excel need the same COM port, and only one program can hold it." },
    { q: "You want to upload a new program, but Excel is connected. What do you do first?", opts: ["Stop Data, then Disconnect Device", "Close TUNIOT", "Press the EN button", "Restart Excel and connect again"], a: 0, why: "Excel holds the COM port until you disconnect, so the upload can't open it." },
    { q: "What does each comma in a line do in Excel?", opts: ["It moves to the next channel", "It starts a new row", "It ends the recording", "It adds the time"], a: 0, why: "Each comma separates two values, so the next value goes into the next channel (column)." },
    { q: "The ESP32 sends <code>12.03,1712,49.64</code> (time, ADC, level). What is in CH2?", opts: ["1712", "12.03", "49.64", "Nothing"], a: 0, why: "CH1 is the first value, CH2 is the second value: 1712." },
    { q: "Which print block must be “Print on new line”?", opts: ["Only the last one", "Only the first one", "All of them", "None of them"], a: 0, why: "The new line ends one complete reading, so it belongs to the last value only." },
    { q: "Why does our program send the time?", opts: ["The saved CSV file has no time column", "Excel has no clock", "The ADC needs it", "To slow the program down"], a: 0, why: "Excel shows the time on the screen but doesn't save it with each reading, so the ESP32 sends it." },
    { q: "Which one gives the time in seconds with decimals?", opts: ["millis × 0.001 in a float", "millis ÷ 1000 in a long", "millis × 1000", "delay × 1000"], a: 0, why: "A float keeps the decimals. A long can only hold whole numbers." },
    { q: "Which baud rate is set in Data Streamer for this lab?", opts: ["115200", "9600", "4095", "150"], a: 0, why: "It must be the same as in the program: <code>Serial.begin(115200);</code>" },
    { q: "What replaces the protractor as the standard in this lab?", opts: ["The multimeter", "The LED", "Excel", "The Serial Monitor"], a: 0, why: "The multimeter measures the sensor's voltage, and the voltage tells the true level." },
    { q: "The sensor gives 0.30 V at 0 % and 2.70 V at 100 %. What is the level at 1.50 V?", opts: ["50 %", "45 %", "55 %", "62.5 %"], a: 0, why: "(1.50 − 0.30) ÷ 2.40 × 100 = 50 %." },
    { q: "Why do we use 0.30 V to 2.70 V and not the full range?", opts: ["The ESP32's ADC is less accurate near its two ends", "The variable resistor can't go lower", "Excel can't show 0", "To protect the LED"], a: 0, why: "Near 0 V and near the top the ADC doesn't follow a straight line, so we use the middle part." },
    { q: "m = 0.03326, c = −7.30 and ADC = 2000. What is the level?", opts: ["59.2 %", "66.5 %", "73.8 %", "52.4 %"], a: 0, why: "0.03326 × 2000 − 7.30 = 66.52 − 7.30 = 59.2 %." },
    { q: "Delay Ms is 500. About how many readings are there in 30 s?", opts: ["60", "30", "15", "500"], a: 0, why: "500 ms = 0.5 s, and 30 ÷ 0.5 = 60." },
    { q: "How do you work with a saved recording in Excel?", opts: ["Open the CSV with File › Open and delete the #! rows", "Use Import Data File", "Use Connect a Device", "Use Capture Screen"], a: 0, why: "Import Data File only plays the recording back. File › Open gives you the numbers." },
    { q: "All three values appear together in CH1. What is the cause?", opts: ["The commas are missing", "The COM port is wrong", "m is wrong", "The cable only charges"], a: 0, why: "Without commas, Excel sees one long value and puts it all in CH1." },
    { q: "Where is the middle pin of the variable resistor connected?", opts: ["VP (GPIO36)", "3V3", "GND", "GPIO32"], a: 0, why: "The middle pin carries the changing voltage, and VP is the analog input that reads it." }
  ];

  /* =====================================================================
     Lab 4 Review exercises
     ===================================================================== */
  const X4 = (t, f, s, r) => ({ t, f, s, r }), W4 = (a) => LabKit.W_(a);
  const exPlot = (o, inner, lab) => { const A = Lab.axes(Object.assign(TALL.matches ? { W: 300, H: 230, l: 54, b: 46, r: 18 } : { W: 420, H: 250, l: 58, b: 46, r: 18 }, o)); return svgBox(A.W, A.H, lab, A.s + inner(A), "plot ex4"); };
  const exPts = (A, pts) => pts.map(([x, y]) => `<circle class="pt" cx="${f1(A.X(x))}" cy="${f1(A.Y(y))}" r="6"/>`).join("");
  const exercises = [
    { id: "l4-q1", title: "Exercise 1: Level from a Voltage",
      q: `<p>Another tank has a sensor that gives <strong>0.50 V when the tank is empty</strong> and <strong>2.50 V when it is full</strong>. The line between is straight.</p>`,
      fig: () => exPlot({ x: [0, 3], y: [0, 110], xt: [0, 0.5, 1, 1.5, 2, 2.5, 3], yt: [0, 25, 50, 75, 100], xl: "Sensor voltage (V)", yl: "Level (%)" }, (A) => poly([[A.X(0.5), A.Y(0)], [A.X(2.5), A.Y(100)]], "trace-a") + exPts(A, [[0.5, 0], [2.5, 100]]), "Level against voltage: 0 percent at 0.50 volts and 100 percent at 2.50 volts"),
      ans: [{ l: "Level when the multimeter shows 1.30 V", u: "%", v: 40, tol: 0.3 }, { l: "Voltage when the tank is 75 % full", u: "V", v: 2, tol: 0.02 }],
      hints: ["How many volts are there between empty and full? The level is how far the reading is above the empty voltage, as a part of that span.", "For the second answer, work backwards: take that part of the span, then add the voltage of the empty tank."],
      working: () => W4([X4("Span", "Span = full − empty", "2.50 − 0.50", "Span = <strong>2.00 V</strong>"), X4("Level at 1.30 V", "Level = (V − empty) ÷ span × 100", "(1.30 − 0.50) ÷ 2.00 × 100", "Level = <strong>40 %</strong>"), X4("Voltage at 75 %", "V = empty + (Level ÷ 100) × span", "0.50 + 0.75 × 2.00", "V = <strong>2.00 V</strong>")]) },
    { id: "l4-q2", title: "Exercise 2: Level from the ADC Count",
      q: `<p>A calibrated sensor has <strong>m = 0.03412</strong> and <strong>c = −6.85</strong>.</p>`,
      fig: `<table class="t4 tn"><thead><tr><th scope="col">Reading</th><th scope="col">ADC count</th><th scope="col">Level (%)</th></tr></thead><tbody><tr><th scope="row">A</th><td>1500</td><td>?</td></tr><tr><th scope="row">B</th><td>2750</td><td>?</td></tr></tbody></table>`,
      ans: [{ l: "Level of reading A", u: "%", v: 44.33, tol: 0.1 }, { l: "Level of reading B", u: "%", v: 86.98, tol: 0.1 }, { l: "Level shown for reading A if the minus sign of c is forgotten", u: "%", v: 58.03, tol: 0.1 }],
      hints: ["Level = m × ADC + c. Multiply first, then add c. Adding a negative number makes the result smaller.", "If the sign is forgotten, c is added as a positive number. Everything else stays the same."],
      working: () => W4([X4("Reading A", "Level = m × ADC + c", "0.03412 × 1500 + (−6.85) = 51.18 − 6.85", "Level = <strong>44.33 %</strong>"), X4("Reading B", "Level = m × ADC + c", "0.03412 × 2750 + (−6.85) = 93.83 − 6.85", "Level = <strong>86.98 %</strong>"), X4("Minus sign forgotten", "Level = m × ADC + 6.85", "51.18 + 6.85", "Level = <strong>58.03 %</strong>, which is 13.70 % too high")]) },
    { id: "l4-q3", title: "Exercise 3: A Line from Two Points",
      q: `<p>Two points of a calibration are measured. Find the equation <strong>Level = m × ADC + c</strong>.</p>`,
      fig: () => exPlot({ x: [0, 3000], y: [0, 100], xt: [0, 400, 1000, 2000, 2400, 3000].filter((v) => v !== 2000), yt: [0, 10, 40, 70, 100], xl: "ADC count", yl: "Level (%)" }, (A) => poly([[A.X(400), A.Y(10)], [A.X(2400), A.Y(70)]], "trace-a") + exPts(A, [[400, 10], [2400, 70]]), "Two calibration points: ADC 400 at 10 percent and ADC 2400 at 70 percent"),
      ans: [{ l: "m", u: "% per count", v: 0.03, tol: 0.0003 }, { l: "c", u: "%", v: -2, tol: 0.05 }, { l: "ADC count when the level is 55 %", u: "", v: 1900, tol: 10 }],
      hints: ["m is the slope: the change in level divided by the change in ADC count between the two points.", "Put one point into Level = m × ADC + c to find c. For the last answer, rearrange: ADC = (Level − c) ÷ m, and mind the sign of c."],
      working: () => W4([X4("Slope", "m = change in level ÷ change in ADC", "(70 − 10) ÷ (2400 − 400) = 60 ÷ 2000", "m = <strong>0.03 % per count</strong>"), X4("Offset", "c = Level − m × ADC", "10 − 0.03 × 400 = 10 − 12", "c = <strong>−2 %</strong>"), X4("ADC count at 55 %", "ADC = (Level − c) ÷ m", "(55 − (−2)) ÷ 0.03 = 57 ÷ 0.03", "ADC = <strong>1900</strong>")]) },
    { id: "l4-q4", title: "Exercise 4: Rows in a Recording",
      q: `<p>A program has <strong>Delay Ms 400</strong>. You record for <strong>48 seconds</strong>. The saved CSV file starts with three <code>#!</code> rows, as in the table. You delete them and insert one row of headings.</p>`,
      fig: `<table class="xl-t own ex4t"><thead><tr><th></th><th>A</th><th>B</th><th>C</th></tr></thead><tbody><tr><th>1</th><td class="tx">#!</td><td class="tx">Workbook:</td><td></td></tr><tr><th>2</th><td class="tx">#!</td><td class="tx">To play …</td><td></td></tr><tr><th>3</th><td class="tx">#!</td><td class="tx">For more …</td><td></td></tr><tr><th>4</th><td>8.40</td><td>1204</td><td>33.90</td></tr><tr><th>5</th><td>8.80</td><td>1229</td><td>34.74</td></tr><tr><th>…</th><td></td><td></td><td></td></tr></tbody></table>`,
      ans: [{ l: "Number of readings", u: "", v: 120, tol: 1 }, { l: "Last row of the readings after cleaning", u: "", v: 121, tol: 1 }, { l: "Which formula gives the highest level (column C)?", opts: ["=MAX(C2:C121)", "=MAX(C1:C120)", "=MAX(C4:C123)"], v: 0 }],
      hints: ["Readings = recording time ÷ interval, both in seconds. 400 ms is less than half a second.", "After cleaning there is one row of headings, and the readings start in row 2."],
      working: () => W4([X4("Interval in seconds", "400 ÷ 1000", "400 ms", "<strong>0.4 s</strong>"), X4("Number of readings", "time ÷ interval", "48 ÷ 0.4", "<strong>120 readings</strong>"), X4("Last row", "1 heading row + readings", "1 + 120", "row <strong>121</strong>"), X4("Formula", "first reading in row 2, last in row 121", "column C holds the level", "<strong>=MAX(C2:C121)</strong>")]) },
    { id: "l4-q5", title: "Exercise 5: Time in an Alarm",
      q: `<p>A tank is recorded for 60 seconds with a sampling interval of <strong>250 ms</strong>. Status is 0 for LOW, 1 for NORMAL and 2 for HIGH. The chart shows Status against time.</p>`,
      fig: () => exPlot({ x: [0, 60], y: [-0.2, 2.3], xt: [0, 60], yt: [0, 1, 2], xl: "Time (s)", yl: "Status" }, (A) => poly([[0, 1], [14, 1], [14, 2], [32, 2], [32, 1], [41, 1], [41, 0], [50, 0], [50, 1], [60, 1]].map(([x, y]) => [A.X(x), A.Y(y)]), "trace-a"), "Status against time: NORMAL, then HIGH, NORMAL, LOW and NORMAL again") + `<table class="t4 tn"><thead><tr><th scope="col">Formula</th><th scope="col">Result</th></tr></thead><tbody><tr><td><code>=COUNTIF(D2:D241,2)</code></td><td>72</td></tr><tr><td><code>=COUNTIF(D2:D241,0)</code></td><td>36</td></tr></tbody></table>`,
      ans: [{ l: "Time in HIGH", u: "s", v: 18, tol: 0.1 }, { l: "Time in LOW", u: "s", v: 9, tol: 0.1 }, { l: "Number of alarms (times the level left NORMAL)", u: "", v: 2, tol: 0.1 }],
      hints: ["Each reading stands for one sampling interval. Change 250 ms to seconds, then multiply by the number of readings.", "For the alarms, follow the chart from left to right and count each time the line leaves 1."],
      working: () => W4([X4("Interval in seconds", "250 ÷ 1000", "250 ms", "<strong>0.25 s</strong>"), X4("Time in HIGH", "HIGH readings × interval", "72 × 0.25", "<strong>18 s</strong>"), X4("Time in LOW", "LOW readings × interval", "36 × 0.25", "<strong>9 s</strong>"), X4("Alarms", "times the line leaves 1 (NORMAL)", "once to HIGH, once to LOW", "<strong>2 alarms</strong>")]) }
  ];

  /* =====================================================================
     Sections
     ===================================================================== */
  const sections = [
    { id: "equipment", group: "kit", title: "Equipment and Software", toc: "Equipment", intro: `<p>Tick each item as you get it ready.</p>`, mount: LabKit.kit("nmk-lab4-kit", KIT, SOFT) },
    { id: "flow", group: "kit", title: "The Lab at a Glance", toc: "At a Glance", intro: `<p>The order of the work, and about how long each part takes in the 2-hour session.</p>`, mount: mountFlow },
    { id: "what", group: "kit", title: "What Is Data Acquisition?", toc: "Data Acquisition", intro: `<p>Data acquisition (DAQ) means measuring something, turning it into numbers, and saving the numbers so that they can be studied later.</p>`, mount: mountPath, after: wordsHtml },
    { id: "golden", group: "kit", title: "The Golden Rule", toc: "Golden Rule", intro: "", mount: (el) => { el.innerHTML = `<div class="golden"><strong>Only ONE program can use the COM port at a time.</strong><p>Most problems in this lab come from this rule.</p><p><strong>To use Excel:</strong> close the Serial Monitor first.</p><p><strong>To upload a new program:</strong> in Excel click <strong>Stop Data</strong>, then <strong>Disconnect Device</strong> first.</p></div>`; } },

    { id: "p1", group: "l1", title: "Build the Counter Program", toc: "Blocks and Code", intro: "", mount: mountP1 },
    { id: "upload", group: "l1", title: "Upload and Check", toc: "Upload and Check", intro: "", mount: mountUpload },
    { id: "com", group: "l1", title: "COM Port Tug-of-War", toc: "COM Port", intro: `<p>Three programs want the same port. Do the five jobs in order, and see who has to let go first.</p>`, mount: mountCom },
    { id: "addin", group: "l1", title: "Turn on Data Streamer", toc: "Data Streamer", intro: "", mount: mountAddin },
    { id: "stream", group: "l1", title: "Connect Excel to the ESP32", toc: "Connect Excel", intro: "", mount: mountStream,
      after: checkBox(["The numbers in CH1 increase by 1 every second.", "I know how to start: close the Serial Monitor, Connect a Device, Start Data.", "I know how to stop: Stop Data, then Disconnect Device."]) +
        fixBox([["No port in the list", "Use another USB cable (some only charge), then plug in again."], ["“Already in use”", "The Serial Monitor is still open. Close it."], ["Strange symbols or no numbers", "The Baud Rate is not 115200."], ["Upload fails", "Excel is still connected. Click Stop Data and Disconnect Device."], ["No Settings sheet, or Data rows looks different", "Keep the 15 rows you have and go on. In Lesson 4 you will make the live chart from cells D8 to D22."]]) },

    { id: "wiring", group: "l2", title: "Wire the Level Sensor", toc: "Wiring", intro: "", mount: mountWiring,
      after: `<div class="callout warn"><strong>Use the 3V3 pin only, never VIN or 5 V</strong>A voltage above 3.3 V at pin VP can damage the ESP32. Ask your instructor to check the wiring before you plug in the USB cable.</div>` },
    { id: "power", group: "l2", title: "Try It: A Wrong Wire", toc: "A Wrong Wire", intro: "", mount: mountPower },
    { id: "p2", group: "l2", title: "Build Program 2", toc: "Blocks and Code", intro: "", mount: mountP2 },
    { id: "comma", group: "l2", title: "Comma Lab", toc: "Comma Lab", intro: `<p>Change how the program prints, and see what Excel makes of it.</p>`, mount: mountComma },
    { id: "read", group: "l2", title: "Check It on the Serial Monitor", toc: "Check It", intro: "", mount: mountRead,
      after: checkBox(["The ADC count changes smoothly when I turn the knob.", "I have closed the Serial Monitor."]) +
        fixBox([["ADC always 0 or always 4095", "Check the GND wire and the 3V3 wire."], ["ADC jumps when you don't touch it", "The yellow wire (middle pin to VP) is loose."], ["Everything is in one long line", "The last print block must be Print on new line."]]) },

    { id: "range", group: "l3", title: "Why 0.30 V to 2.70 V?", toc: "The Range", intro: `<p>Our level sensor gives <strong>0.30 V</strong> when the tank is empty (0 %) and <strong>2.70 V</strong> when it is full (100 %). The ESP32's ADC is less accurate near its two ends, so we use the middle part only. Many industrial sensors also start above zero, for example 4 to 20 mA.</p>`, mount: mountRange },
    { id: "cal", group: "l3", title: "Measure Five Points", toc: "Five Points", intro: "", mount: mountCal },
    { id: "fit", group: "l3", title: "The Straight-Line Equation", toc: "Equation", intro: `<p>The equation has the form <strong>Level = m × ADC + c</strong>.</p>`, mount: mountFit,
      after: `<div class="callout info"><strong>Keep the minus sign</strong>c is normally a negative number, for example −7.30. In the example, m = 0.03326 and c = −7.30.</div>` + checkBox(["My five points lie on a straight line and R² is above 0.99.", "I have written m with 5 decimal places and c with its sign."]) + fixBox([["R² below 0.99", "One point is wrong. Measure that point again."], ["m is very large (about 30)", "ADC and Level are swapped. ADC must be the x-axis."]]) },

    { id: "p3", group: "l4", title: "Build Program 3", toc: "Blocks and Code", intro: "", mount: mountP3 },
    { id: "check3", group: "l4", title: "Check the Calibration", toc: "Check", intro: "", mount: mountCheck },
    { id: "record", group: "l4", title: "Three Channels, a Live Chart and a Recording", toc: "Record", intro: "", mount: mountRecord,
      after: fixBox([["The live chart doesn't move", "Check that Start Data is on. Delete the chart, select the cells again and insert the Line chart again."], ["Data rows is still 15", "Use cells D8 to D22 for the live chart. The recording isn't affected."], ["All values are in CH1", "The commas are missing between the values."], ["A value is in the wrong column", "Check the order of your print blocks."], ["Time shows 0.00 or whole numbers only", "Declare Time as float and multiply by 0.001. Don't divide by 1000."], ["Level is always wrong", "Check m, c and the minus sign. Small values such as −3 % are normal below 0.30 V."]]) },
    { id: "clean", group: "l4", title: "Open and Clean the CSV File", toc: "Clean the File", intro: "", mount: mountClean },
    { id: "chart", group: "l4", title: "Draw Level against Time", toc: "Chart", intro: "", mount: mountChart,
      after: checkBox(["I have one CSV file and one .xlsx file.", "My chart has a title and both axis titles with units."]) + fixBox([["The file has no charts after you reopen it", "Save it as an Excel Workbook (.xlsx), not as CSV."]]) },

    { id: "task", group: "task", title: "Tank Incident Recorder", toc: "The Task", intro: `<p>A water tank must never be too low (the pump runs dry) or too high (the water overflows). Build a recorder with an alarm that shows the level live, records an incident and reports what happened. Build it <strong>on your own</strong>: it uses what you learnt in Lessons 1 to 4 and there is no worked solution here.</p>`, mount: mountTask },
    { id: "plan", group: "task", title: "My Lab Plan", toc: "My Lab Plan", intro: `<p>Fill in this plan before you come to the lab. It becomes your blocks. Print it and bring it with you.</p>`, mount: mountPlan }
  ];
  Lab.page({ lab: 4, collapseWorking: true, sections, groups: [{ key: "kit", list: "#kitList", toc: "#kitToc" }, { key: "l1", list: "#l1List", toc: "#l1Toc" }, { key: "l2", list: "#l2List", toc: "#l2Toc" }, { key: "l3", list: "#l3List", toc: "#l3Toc" }, { key: "l4", list: "#l4List", toc: "#l4Toc" }, { key: "task", list: "#taskList" }], exercises, exList: "#exList", exerciseCarousel: true });
  const GATE = LabKit.gate(BANK, "nmk-lab4-prelab");
  GATE.mount($("#quizBox"));
  GATE.setLock(GATE.passed());
  LabKit.stepCaption();
  // a link straight to a locked part lands on the lock notice instead
  if (!GATE.passed() && /^#(task|plan)$/.test(location.hash)) setTimeout(() => $("#labtask").scrollIntoView(), 0);
})();
