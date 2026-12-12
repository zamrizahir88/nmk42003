/* NMK42003 Chapter 9: Smart/Embedded Sensors
   Interactive notes: what makes a sensor smart, the five interface types with one real sensor each (IR range finder,
   photointerrupter, GPS and sonic range finder, Pmod TMP3, Pmod ALS), the ESP32's input modes, an object indicator built in
   three steps (LED, Bluetooth, webpage), delay() against millis(), and where data lives (SRAM, flash / SD, cloud).
   The calculator, exercise and animation engine is in lab.js; scenes share the c8-* styles of chapter8.css. */
(function () {
  "use strict";

  const { esc, num, F, step, stepsHtml, reduceMotion, chips, codeBlock, quiz, fold, player, axes, poly, svg, curve, dot, label, pick } = Lab;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const T = (x, y, t, a = "middle", c = "") => `<text x="${x}" y="${y}" text-anchor="${a}"${c ? ` class="${c}"` : ""}>${t}</text>`;
  const TALL = "(max-width: 640px)";
  const tall = () => window.matchMedia(TALL).matches;
  const onTall = (fn) => { const mq = window.matchMedia(TALL); if (mq.addEventListener) mq.addEventListener("change", fn); else if (mq.addListener) mq.addListener(fn); };
  const scene = (w, h, lab, body, cls = "") => `<svg class="scene c8${cls ? " " + cls : ""}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(lab)}">${body}</svg>`;
  const tog = (k, on, txt) => `<button type="button" class="c8-tog" data-t="${k}" aria-pressed="${on}"><i aria-hidden="true"></i><span>${txt}</span></button>`;
  const monitor = (id, title, right = "") => `<div class="c8-mon"><div class="c8-mon-h"><span>${title}</span><span>${right}</span></div><pre class="${id}"></pre></div>`;
  const verdict = (ok, html) => `<div class="c8-verdict${ok ? "" : " bad"}">${html}</div>`;
  const rect = (x, y, w, h, c = "box", r = 8) => `<rect class="${c}" x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"/>`;
  const L = (d, c = "") => `<path class="ln${c ? " " + c : ""}" d="${d}"/>`;
  const espBox = (x, y, w, h, t = "ESP32", s = "") => rect(x, y, w, h, "esp") + T(x + w / 2, y + h / 2 + (s ? -2 : 5), t, "middle", "espt") + (s ? T(x + w / 2, y + h / 2 + 15, s, "middle", "esps") : "");
  const table = (head, rows) => `<table class="c8-tbl"><thead><tr>${head.map((h) => `<th scope="col">${h}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr><th scope="row">${r[0]}</th>${r.slice(1).map((c, i) => `<td data-l="${head[i + 1]}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  const ro = (list) => `<div class="c8-ro">${list.map(([k, v, c]) => `<div${c ? ` class="${c}"` : ""}><span>${k}</span><b>${v}</b></div>`).join("")}</div>`;
  const slider = (id, txt, min, max, st, v) => `<div class="slider-field"><label for="${id}">${txt}: <strong class="${id}-v"></strong></label><input type="range" id="${id}" min="${min}" max="${max}" step="${st}" value="${v}"></div>`;
  const bits = (v, n) => v.toString(2).padStart(n, "0");
  const hx = (v, n = 2) => v.toString(16).toUpperCase().padStart(n, "0");
  // calls fn every ms while the widget is on screen and the tab is open
  function ticker(el, fn, ms) {
    let id = 0, seen = false;
    const go = () => { if (seen && !document.hidden && !id) id = setInterval(fn, ms); else if ((!seen || document.hidden) && id) { clearInterval(id); id = 0; } };
    if ("IntersectionObserver" in window) new IntersectionObserver((es) => { seen = es[es.length - 1].isIntersecting; go(); }, { threshold: 0.1 }).observe(el); else { seen = true; go(); }
    document.addEventListener("visibilitychange", go);
  }
  const ch = (n, id, t) => `<a href="chapter-${n}.html${id ? "#" + id : ""}">${t}</a>`;

  /* =====================================================================
     1. What is a smart sensor? the sensors inside a phone
     ===================================================================== */
  const PH = {
    light: ["Light sensor", "brightness around the phone", "dims or brightens the screen", 60, 26, "Light"],
    prox: ["Proximity sensor", "an object very close to the screen", "turns the screen off during a call", 128, 26, "Near"],
    acc: ["Accelerometer", "acceleration, including gravity", "turns the picture when you turn the phone, and counts steps", 60, 100, "Motion"],
    gyro: ["Gyroscope", "how fast the phone is turning", "keeps videos steady and controls games", 128, 100, "Turning"],
    mag: ["Magnetometer", "the Earth's magnetic field", "works the compass in a map", 60, 174, "Compass"],
    baro: ["Barometer", "air pressure", "estimates height, such as which floor you're on", 128, 174, "Pressure"]
  };
  function mountPhone(el) {
    const S = { k: "acc" };
    el.innerHTML = `<div class="pv"><div class="c8-two"><figure class="scene-box"><div class="c8-d"></div></figure><div><h4 class="sub-h">Tap a Sensor</h4>${chips("Sensor in the phone", Object.entries(PH).map(([k, v]) => [k, v[0]]), S.k)}<div class="out" aria-live="polite"></div></div></div></div>`;
    const paint = () => {
      const K = PH[S.k];
      let s = `<rect x="18" y="4" width="152" height="250" rx="20" fill="#222b33"/>${rect(25, 14, 138, 230, "box", 12)}`;
      Object.entries(PH).forEach(([k, v]) => { s += rect(v[3] - 30, v[4] + 2, 60, 56, k === S.k ? "box on" : "box", 8) + T(v[3], v[4] + 28, v[5], "middle", k === S.k ? "ta" : "small") + `<circle class="${k === S.k ? "mv" : "dot"}" cx="${v[3]}" cy="${v[4] + 44}" r="${k === S.k ? 5 : 3}"/>`; });
      s += L(`M170,${K[4] + 30}H196`, "a") + [["1 Sense", K[4]], ["2 Process", 0], ["3 Communicate", 0]].map(([t], i) => rect(196, 28 + i * 70, 138, 52, i === 0 ? "box on" : "box") + T(265, 59 + i * 70, t, "middle", "tt") + (i < 2 ? L(`M265,${80 + i * 70}V${98 + i * 70}`) : "")).join("");
      if (K[4] + 30 !== 54) s += L(`M183,${K[4] + 30}V54H196`, "a");
      el.querySelector(".c8-d").innerHTML = scene(340, 260, `A phone with six sensors; ${K[0]} is selected. It senses, processes and communicates.`, s);
      el.querySelector(".out").innerHTML = `<dl class="defs"><div><dt>Sense</dt><dd>The ${K[0].toLowerCase()} detects ${K[1]}.</dd></div><div><dt>Process</dt><dd>Circuits in the same chip amplify the signal and turn it into a number.</dd></div><div><dt>Communicate</dt><dd>The number goes to the phone's processor, usually by I²C or SPI. The phone then ${K[2]}.</dd></div></dl>`;
    };
    pick(el, (k) => { S.k = k; paint(); }); paint();
  }
  const TYPE_QUIZ = [
    { q: "A sensor gives 0.4 V to 2.3 V, depending on distance.", opts: ["Analog", "Digital I/O", "UART", "I²C", "SPI"], a: 0, why: "The voltage changes smoothly, so the ESP32 needs an ADC pin." },
    { q: "A beam sensor gives only HIGH (blocked) or LOW (clear).", opts: ["Analog", "Digital I/O", "UART", "I²C", "SPI"], a: 1, why: "There are only two states, so one digital pin is enough." },
    { q: "A module sends lines of text at 9600 baud on its TX pin.", opts: ["Analog", "Digital I/O", "UART", "I²C", "SPI"], a: 2, why: "A baud rate and a TX pin mean UART. GPS modules work like this." },
    { q: "A temperature sensor has SDA and SCL pins and the address 0x48.", opts: ["Analog", "Digital I/O", "UART", "I²C", "SPI"], a: 3, why: "SDA, SCL and an address mean I²C." },
    { q: "A light sensor has SCLK, SDO and CS pins.", opts: ["Analog", "Digital I/O", "UART", "I²C", "SPI"], a: 4, why: "A clock and a chip-select pin mean SPI. SDO is the sensor's data output (MISO)." }
  ];

  /* =====================================================================
     2. Analog: the IR range finder
     ===================================================================== */
  const irD = (v) => 28.2 / v + 1.26, irV = (d) => 28.2 / (d - 1.26);
  function mountIr(el, sec) {
    const S = { d: 30 };
    el.innerHTML = `<div class="pv">${slider("ir-d", "Distance to the object", 15, 80, 1, 30)}<div class="c8-two"><figure class="scene-box"><div class="c8-d"></div></figure><div class="pv-graph"></div></div><div class="res"></div><p class="pv-read"></p></div>`;
    const paint = () => {
      const v = irV(S.d), code = Math.round((v / 3.3) * 4095), x = 70 + ((S.d - 10) / 70) * 210;
      el.querySelector(".ir-d-v").textContent = `${S.d} cm`;
      const s = rect(8, 40, 46, 100, "esp") + `<circle cx="31" cy="66" r="11" fill="#5a2230"/><circle cx="31" cy="114" r="11" fill="#39434c"/>` + T(31, 30, "sensor", "middle", "small") +
        L(`M44,66L${x},90`, "b") + L(`M${x},90L44,114`, "a dash") + rect(x, 50, 18, 80, "box on", 4) + T(x + 9, 44, "object", "middle", "small") + T(62, 158, "infrared out (amber), reflected back (green)", "start", "small");
      el.querySelector(".c8-d").innerHTML = scene(340, 168, `IR range finder with an object ${S.d} cm away`, s);
      const A = axes({ W: 360, H: 230, x: [0, 2.5], y: [0, 90], xt: [0, 0.5, 1, 1.5, 2, 2.5], yt: [0, 20, 40, 60, 80], xl: "sensor output (V)", yl: "distance (cm)" });
      el.querySelector(".pv-graph").innerHTML = svg(360, 230, "Distance falls along a curve as the output voltage rises", A.s + poly(curve(A, irD, irV(80), irV(15)), "c8-rx") + dot(A.X(v), A.Y(S.d)) + label(A.X(v) + (v > 1.5 ? -8 : 9), A.Y(S.d) - 10, `${v.toFixed(2)} V, ${S.d} cm`, v > 1.5 ? "end" : "start"));
      el.querySelector(".res").innerHTML = ro([["Sensor output", `${v.toFixed(2)} V`], ["ESP32 ADC code", code], ["Distance from the formula", `${irD(v).toFixed(1)} cm`]]);
      el.querySelector(".pv-read").innerHTML = S.d < 25 ? "Close up, the voltage changes a lot for each centimetre, so small movements are easy to see." : S.d > 60 ? "Far away, the voltage hardly changes from one centimetre to the next, so the reading is less certain." : "The <strong>closer</strong> the object, the <strong>higher</strong> the voltage. The line is a curve, so doubling the distance doesn't simply halve the voltage.";
    };
    el.querySelector("input").addEventListener("input", (e) => { S.d = +e.target.value; paint(); }); paint();
  }
  const IR_CODE = `void setup() {
  Serial.begin(115200);
}

void loop() {
  int raw = analogRead(36);             // 0 to 4095
  float v = raw * 3.3 / 4095;           // volts
  float d = 28.2 / v + 1.26;            // centimetres
  Serial.println(d);
  delay(500);
}`;

  /* =====================================================================
     3. Digital: the photointerrupter
     ===================================================================== */
  function mountPhoto(el) {
    const S = { n: 4, rpm: 60 };
    el.innerHTML = `<div class="pv"><div class="c8-two">${slider("ph-n", "Slots in the disc", 1, 12, 1, 4)}${slider("ph-r", "Wheel speed", 10, 180, 10, 60)}</div><div class="c8-two"><figure class="scene-box"><div class="c8-d"></div></figure><div class="pv-graph"></div></div><div class="pv-pl"></div><div class="res"></div></div>`;
    const turns = (t) => (S.rpm / 60) * t, high = (t) => { const p = (turns(t) * S.n) % 1; return p < 0.5; };   // a slot lets the beam through for half of each pitch
    const draw = (t) => {
      const a0 = turns(t) * 360;
      let s = `<circle class="box" cx="120" cy="110" r="88"/>`;
      for (let i = 0; i < S.n; i++) { const a = ((i / S.n) * 360 - a0) * Math.PI / 180, w = Math.PI / S.n / 1; const p = (r, q) => `${(120 + r * Math.cos(q)).toFixed(1)},${(110 + r * Math.sin(q)).toFixed(1)}`, big = w > Math.PI ? 1 : 0; s += `<path class="slot" d="M${p(58, a)}L${p(82, a)}A82,82 0 ${big} 1 ${p(82, a + w)}L${p(58, a + w)}A58,58 0 ${big} 0 ${p(58, a)}Z"/>`; }
      const on = high(t);
      s += `<circle class="dot" cx="120" cy="110" r="5"/>` + rect(186, 84, 60, 52, "esp", 6) + `<circle cx="190" cy="110" r="6" fill="${on ? "#ffb21f" : "#55616b"}"/>` + T(252, 106, on ? "beam through" : "beam blocked", "start", on ? "tb" : "small") + T(252, 124, on ? "HIGH" : "LOW", "start", on ? "ta" : "small");
      el.querySelector(".c8-d").innerHTML = scene(340, 218, `A disc with ${S.n} slots turning through a light beam`, s);
      const A = axes({ W: 360, H: 200, x: [0, 6], y: [-0.3, 1.4], xt: [0, 1, 2, 3, 4, 5, 6], yt: [0, 1], fy: (v) => (v ? "HIGH" : "LOW"), xl: "time (s)", l: 50 }), pts = [];
      let c = 0, last = false;
      for (let q = 0; q <= t + 1e-9; q += 0.01) { const h = high(q); if (h && !last) c++; if (h !== last) pts.push([A.X(q), A.Y(last ? 1 : 0)]); pts.push([A.X(q), A.Y(h ? 1 : 0)]); last = h; }
      el.querySelector(".pv-graph").innerHTML = svg(360, 200, "The sensor's output, HIGH each time a slot passes", A.s + (pts.length > 1 ? poly(pts, "c8-rx") : ""));
      el.querySelector(".res").innerHTML = ro([["Pulses so far", c], ["Pulses in one second", num((S.rpm / 60) * S.n)], ["Wheel speed", `${S.rpm} rpm`]]);
    };
    const pl = player(el.querySelector(".pv-pl"), el, { dur: 6, hold: 1, draw, still: 3, label: "Time", clock: (t) => `${t.toFixed(1)} s` });
    const say = () => { el.querySelector(".ph-n-v").textContent = S.n; el.querySelector(".ph-r-v").textContent = `${S.rpm} rpm`; pl.redraw(); };
    el.querySelector("#ph-n").addEventListener("input", (e) => { S.n = +e.target.value; say(); });
    el.querySelector("#ph-r").addEventListener("input", (e) => { S.rpm = +e.target.value; say(); }); say();
  }
  const COUNT_CODE = `const int BEAM = 32;
int last = LOW;
long count = 0;

void setup() {
  Serial.begin(115200);
  pinMode(BEAM, INPUT);
}

void loop() {
  int now = digitalRead(BEAM);
  if (now == HIGH && last == LOW) {   // it has just changed
    count++;                          // so count it once
    Serial.println(count);
  }
  last = now;
}`;

  /* =====================================================================
     4. UART: GPS and the sonic range finder
     ===================================================================== */
  const sum = (body) => hx([...body].reduce((a, c) => a ^ c.charCodeAt(0), 0));
  const GPS = (() => { const b = "GPGGA,062730.00,0310.8500,N,10142.1200,E,1,08,0.9,61.2,M,-4.1,M,,"; return { f: b.split(","), cs: sum(b), full: `$${b}*${sum(b)}` }; })();
  const GF = {
    0: ["Type of sentence", "GGA carries the position. A GPS module sends several kinds of sentence, each starting with $."],
    1: ["Time (UTC)", "062730 means 06:27:30 UTC. Malaysia is 8 hours ahead: <strong>14:27:30</strong>."],
    2: ["Latitude", "0310.8500 means 3 degrees and 10.85 minutes. In degrees: 3 + 10.85 ÷ 60 = <strong>3.1808°</strong>."],
    3: ["North or south", "N means north of the Equator."],
    4: ["Longitude", "10142.1200 means 101 degrees and 42.12 minutes. In degrees: 101 + 42.12 ÷ 60 = <strong>101.7020°</strong>."],
    5: ["East or west", "E means east of Greenwich."],
    6: ["Fix", "1 means the position is valid. <strong>0 means no fix yet</strong>, so ignore the position."],
    7: ["Satellites used", "8 satellites. A 3-D position needs at least 4."],
    9: ["Height above sea level", "61.2 metres."]
  };
  function mountGps(el) {
    const S = { tab: "gps", k: 2, d: 78 };
    el.innerHTML = `<div class="pv">${chips("UART sensor", [["gps", "GPS module"], ["son", "Sonic range finder"]], "gps")}<div class="body"></div></div>`;
    const body = el.querySelector(".body");
    const gps = () => {
      body.innerHTML = `<p class="small-note">This is one line from a GPS module. Tap a part to see what it means. (The position is an example.)</p><div class="c9-nmea" role="group" aria-label="GPS sentence">${"$"}${GPS.f.map((v, i) => (GF[i] ? `<button type="button" data-g="${i}" aria-pressed="${i === S.k}">${v}</button>` : `<span>${v}</span>`)).join("<b>,</b>")}<b>*</b><span>${GPS.cs}</span></div><div class="gout" aria-live="polite"></div>`;
      const say = () => { body.querySelector(".gout").innerHTML = verdict(S.k !== 99, `<strong>${GF[S.k][0]}.</strong> ${GF[S.k][1]}`); };
      body.querySelector(".c9-nmea").addEventListener("click", (e) => { const b = e.target.closest("[data-g]"); if (!b) return; S.k = +b.dataset.g; body.querySelectorAll("[data-g]").forEach((x) => x.setAttribute("aria-pressed", x === b)); say(); }); say();
    };
    const son = () => {
      body.innerHTML = `${slider("so-d", "Distance", 6, 254, 1, S.d)}<div class="c8-two"><figure class="scene-box"><div class="c8-d"></div></figure>${monitor("mo", "Text from the sensor", "9600 baud")}</div><div class="res"></div>`;
      const paint = () => {
        const x = 90 + ((S.d - 6) / 248) * 200, cm = S.d * 2.54, txt = `R${String(S.d).padStart(3, "0")}`;
        let s = rect(10, 45, 50, 80, "esp") + `<circle cx="46" cy="85" r="16" fill="#9aa6b1"/>` + T(35, 36, "sensor", "middle", "small");
        for (let i = 0; i < 4; i++) { const px = 66 + ((i + 1) / 5) * (x - 70), r = 10 + i * 6; s += `<path class="arc" d="M${px},${85 - r}q${r * 0.6},${r} 0,${2 * r}"/>`; }
        s += rect(x, 40, 16, 90, "box on", 4) + T(clamp(x + 8, 40, 300), 152, `${num(cm)} cm`, "middle", "ta");
        body.querySelector(".c8-d").innerHTML = scene(340, 164, `Sonic range finder with an object ${num(cm)} cm away`, s);
        body.querySelector(".so-d-v").textContent = `${S.d} inches`; body.querySelector(".mo").textContent = `${txt}\n${txt}\n${txt}\n`;
        body.querySelector(".res").innerHTML = ro([["Text received", txt], ["Distance in inches", S.d], ["× 2.54", `${num(cm)} cm`]]);
      };
      body.querySelector("input").addEventListener("input", (e) => { S.d = +e.target.value; paint(); }); paint();
    };
    pick(el, (k) => { S.tab = k; (k === "gps" ? gps : son)(); }); gps();
  }
  const GPS_CODE = `void setup() {
  Serial.begin(115200);
  Serial2.begin(9600, SERIAL_8N1, 16, 17);   // GPS TX to GPIO16
}

void loop() {
  while (Serial2.available())
    Serial.write(Serial2.read());            // show each line
}`;

  /* =====================================================================
     5. I²C: Pmod TMP3, two bytes to a temperature
     ===================================================================== */
  function mountTmp(el) {
    const S = { t: 27.5, r: 0.5 };
    el.innerHTML = `<div class="pv">${chips("Resolution", [["0.5", "9-bit (0.5 °C)"], ["0.0625", "12-bit (0.0625 °C)"]], "0.5")}${slider("tm-t", "Real temperature", -20, 60, 0.1, 27.5)}<div class="c9-bytes"></div><div class="res"></div><div class="out" aria-live="polite"></div></div>`;
    const paint = () => {
      const steps = Math.floor(S.t / S.r + 1e-9), raw = Math.round(steps * S.r * 256), u = raw < 0 ? raw + 65536 : raw, hi = u >> 8, lo = u & 255, used = S.r === 0.5 ? 1 : 4;
      const row = (v, n, off) => `<div class="c9-byte"><h4>${n} <span>0x${hx(v)} = ${v}</span></h4><div>${[...bits(v, 8)].map((b, i) => `<i class="${b === "1" ? "on" : ""}${off + i === 0 ? " sg" : ""}${off + i >= 8 + used ? " un" : ""}">${b}</i>`).join("")}</div></div>`;
      el.querySelector(".tm-t-v").textContent = `${S.t.toFixed(1).replace("-", "−")} °C`;
      el.querySelector(".c9-bytes").innerHTML = row(hi, "First byte (hi)", 0) + row(lo, "Second byte (lo)", 8);
      el.querySelector(".res").innerHTML = ro([["Joined: hi × 256 + lo", u.toLocaleString("en")], ...(raw < 0 ? [["As a signed number", raw.toLocaleString("en").replace("-", "−")]] : []), ["÷ 256", `${String(raw / 256).replace("-", "−")} °C`]]);
      el.querySelector(".out").innerHTML = raw < 0 ? verdict(true, `The first bit is <strong>1</strong>, which means the temperature is <strong>below zero</strong>. Take away 65,536 before dividing: ${u.toLocaleString("en")} − 65,536 = ${raw.toLocaleString("en").replace("-", "−")}. In the sketch, <code>int16_t</code> does this for you.`)
        : verdict(true, `The first byte is the whole degrees (<strong>${hi}</strong>) and the second byte is the fraction (${lo} ÷ 256 = <strong>${lo / 256}</strong>). Dividing the joined number by 256 gives both at once. Now try a temperature below zero.`);
    };
    pick(el, (k) => { S.r = +k; paint(); }); el.querySelector("input").addEventListener("input", (e) => { S.t = +e.target.value; paint(); }); paint();
  }
  const TMP_CODE = `#include <Wire.h>

void setup() {
  Serial.begin(115200);
  Wire.begin(21, 22);                        // SDA, SCL
}

void loop() {
  Wire.beginTransmission(0x48);              // the sensor's address
  Wire.write(0x00);                          // its temperature register
  if (Wire.endTransmission(false) == 0) {
    if (Wire.requestFrom(0x48, 2) == 2) {    // ask for 2 bytes
      int hi = Wire.read();
      int lo = Wire.read();
      int16_t raw = (hi << 8) | lo;          // join them
      Serial.println(raw / 256.0);           // degrees Celsius
    }
  }
  delay(1000);
}`;

  /* =====================================================================
     6. SPI: Pmod ALS
     ===================================================================== */
  function mountAls(el) {
    const S = { v: 90 };
    el.innerHTML = `<div class="pv">${slider("al-v", "Light on the sensor", 0, 255, 1, 90)}<div class="c9-frame"></div><div class="res"></div><p class="pv-read">The ESP32 pulls CS LOW and sends 16 clock pulses. The sensor answers with <strong>3 zeros</strong>, then the <strong>8 data bits</strong>, then zeros. Shifting right by 5 places removes the zeros at the end.</p></div>`;
    const paint = () => {
      const f = S.v << 5, b = bits(f, 16);
      el.querySelector(".al-v-v").textContent = S.v < 40 ? "dark" : S.v < 130 ? "dim room" : S.v < 215 ? "bright room" : "very bright";
      el.querySelector(".c9-frame").innerHTML = [...b].map((c, i) => `<i class="${i >= 3 && i < 11 ? "da" : "ze"}">${c}</i>`).join("") + `<span class="g1">3 zeros</span><span class="g2">8 data bits</span><span class="g3">zeros</span>`;
      el.querySelector(".res").innerHTML = ro([["All 16 bits", f.toLocaleString("en")], ["Shifted right by 5 (÷ 32)", S.v], ["Share of full scale", `${num((S.v / 255) * 100, 3)} %`]]);
    };
    el.querySelector("input").addEventListener("input", (e) => { S.v = +e.target.value; paint(); }); paint();
  }
  const ALS_CODE = `#include <SPI.h>
const int CS = 5;

void setup() {
  Serial.begin(115200);
  SPI.begin(18, 19, 23, CS);          // SCLK, MISO, MOSI, CS
  pinMode(CS, OUTPUT);
  digitalWrite(CS, HIGH);
}

void loop() {
  SPI.beginTransaction(SPISettings(1000000, MSBFIRST, SPI_MODE0));
  digitalWrite(CS, LOW);
  int raw = SPI.transfer16(0);        // 16 clock pulses
  digitalWrite(CS, HIGH);
  SPI.endTransaction();
  Serial.println((raw >> 5) & 0xFF);  // 0 (dark) to 255 (bright)
  delay(500);
}`;

  /* =====================================================================
     7. Input modes
     ===================================================================== */
  const MODES = {
    f: ["INPUT", "a switch to 3.3 V", "Nothing holds the pin when the switch is open. It <strong>floats</strong> and picks up noise, so the reading jumps about. Use plain INPUT only when the sensor itself drives the pin HIGH and LOW."],
    up: ["INPUT_PULLUP", "a switch to GND", "A resistor inside the ESP32 pulls the pin to 3.3 V. Open reads <strong>HIGH</strong>; pressed reads <strong>LOW</strong>."],
    dn: ["INPUT_PULLDOWN", "a switch to 3.3 V", "A resistor inside the ESP32 pulls the pin to GND. Open reads <strong>LOW</strong>; pressed reads <strong>HIGH</strong>."]
  };
  function mountModes(el) {
    const S = { m: "f", on: false, hist: [] };
    el.innerHTML = `<div class="pv">${chips("Input mode", [["f", "INPUT"], ["up", "INPUT_PULLUP"], ["dn", "INPUT_PULLDOWN"]], "f")}<div class="c8-ctl">${tog("sw", false, "Switch open")}</div><div class="c8-two"><figure class="scene-box"><div class="c8-d"></div></figure>${monitor("mo", "digitalRead()", "latest first")}</div><div class="out" aria-live="polite"></div></div>`;
    let seed = 7; const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280 > 0.5 ? 1 : 0; };
    const read = () => (S.on ? (S.m === "up" ? 0 : 1) : S.m === "up" ? 1 : S.m === "dn" ? 0 : rnd());
    const draw = () => {
      const up = S.m === "up", v = S.hist[0], fl = S.m === "f" && !S.on;
      // the pin node is at (150,100); the switch goes to GND (below) for pull-up, to 3.3 V (above) otherwise
      let s = rect(190, 16, 142, 168, "esp") + T(261, 40, "ESP32", "middle", "espt") + T(200, 105, "GPIO26", "start", "espt") + L("M150,100H190", "a") + `<circle class="dot" cx="150" cy="100" r="4"/>`;
      const sw = up ? [100, 128, 158, "GND", 184] : [100, 72, 42, "3.3 V", 28];
      s += L(`M150,100H70V${sw[1]}`, "a") + `<circle class="term" cx="70" cy="${sw[1]}" r="4"/><circle class="term" cx="70" cy="${sw[2]}" r="4"/>` + L(S.on ? `M70,${sw[1]}V${sw[2]}` : `M70,${sw[1]}L92,${sw[2] + (up ? -2 : 2)}`, S.on ? "b" : "") + L(`M70,${sw[2]}V${up ? 168 : 32}`) + T(70, sw[4], sw[3], "middle", "tt") + T(58, 104, "switch", "end", "small");
      if (S.m !== "f") { const y = up ? 72 : 128; s += L(`M300,100H246`, "c") + L(`M300,100V${up ? 84 : 116}`, "c") + `<rect x="293" y="${up ? 60 : 116}" width="14" height="24" rx="2" class="box"/>` + T(288, y + 4, "45 kΩ", "end", "esps") + T(300, up ? 54 : 156, up ? "3.3 V" : "GND", "middle", "esps"); }
      s += T(261, 176, fl ? "floating" : v ? "reads HIGH" : "reads LOW", "middle", "espt");
      el.querySelector(".c8-d").innerHTML = scene(340, 192, `${MODES[S.m][0]} with ${MODES[S.m][1]}, switch ${S.on ? "closed" : "open"}`, s);
      const mo = el.querySelector(".mo"); mo.className = `mo${fl ? " bad" : ""}`; mo.textContent = S.hist.slice(0, 5).map((x) => `${x}  ${x ? "HIGH" : "LOW"}`).join("\n");
    };
    const fill = () => { S.hist = Array.from({ length: 5 }, read); draw(); el.querySelector(".out").innerHTML = verdict(!(S.m === "f" && !S.on), `<strong>${MODES[S.m][0]}</strong>, with ${MODES[S.m][1]}. ${MODES[S.m][2]}`); };
    pick(el, (k) => { S.m = k; fill(); });
    el.querySelector("[data-t=sw]").addEventListener("click", (e) => { S.on = !S.on; const b = e.currentTarget; b.setAttribute("aria-pressed", S.on); b.lastChild.textContent = S.on ? "Switch pressed" : "Switch open"; fill(); });
    ticker(el, () => { if (reduceMotion) return; S.hist.unshift(read()); S.hist.length = 5; draw(); }, 700);
    fill();
  }
  const E12 = [1, 1.2, 1.5, 1.8, 2.2, 2.7, 3.3, 3.9, 4.7, 5.6, 6.8, 8.2];
  const nextE12 = (r) => { for (let d = 1; d < 1e7; d *= 10) for (const m of E12) if (m * d >= r * 0.9999) return Math.round(m * d * 100) / 100; return r; };

  /* =====================================================================
     8. Build it in three steps: an object indicator on a conveyor
     ===================================================================== */
  function mountBuild(el) {
    const S = { k: "1", on: false, wifi: true, page: "CLEAR", app: ["CLEAR"], age: 0 };
    el.innerHTML = `<div class="pv">${chips("Step", [["1", "Step 1: LED"], ["2", "Step 2: Bluetooth"], ["3", "Step 3: Webpage"], ["4", "All together"]], "1")}<div class="c8-ctl">${tog("ob", false, "No object at the sensor")}<span class="wf">${tog("wf", true, "WiFi on")}</span></div>
      <div class="c8-two wide-l"><figure class="scene-box"><div class="c8-d"></div></figure><div class="scr"></div></div><div class="out" aria-live="polite"></div><div class="cd"></div></div>`;
    const st = () => (S.on ? "DETECTED" : "CLEAR");
    const draw = () => {
      const ox = S.on ? 150 : 52;
      let s = rect(34, 118, 298, 16, "belt", 8) + [48, 110, 182, 252, 318].map((x) => `<circle cx="${x}" cy="126" r="5" fill="#9aa6b1"/>`).join("") + rect(ox, 78, 44, 40, "obj", 4) + rect(160, 12, 24, 22, "esp", 4) + L("M172,34V78", S.on ? "b" : "b dash") + T(192, 28, `sensor: ${S.on ? "HIGH" : "LOW"}`, "start", S.on ? "ta" : "small") + L("M160,23H18V188H96", "a") + T(57, 180, "GPIO26", "middle", "small");
      s += espBox(96, 160, 124, 56, "ESP32") + L("M220,188H274") + `<circle class="led9${S.on ? " on" : ""}" cx="290" cy="188" r="16"/>` + T(290, 226, `LED ${S.on ? "ON" : "OFF"}`, "middle", S.on ? "tb" : "small") + T(247, 180, "GPIO25", "middle", "small");
      el.querySelector(".c8-d").innerHTML = scene(340, 236, `Conveyor with ${S.on ? "an object" : "no object"} at the sensor; LED ${S.on ? "on" : "off"}`, s);
      const sc = el.querySelector(".scr");
      const phone = `<div class="c8-phone"><h4>ESP32_Conveyor</h4><p>● Connected by Bluetooth</p><ul>${S.app.slice(0, S.k === "4" ? 3 : 5).map((x) => `<li>${x}</li>`).join("")}</ul></div>`, web = `<div class="c9-web"><div class="bar9">http://192.168.1.50</div><div class="pg">${S.page}</div><p>${S.wifi ? "The page reloads every second." : `<strong>Can't reload.</strong> This is the last page it received.`}</p></div>`;
      sc.className = `scr${S.k === "4" ? " all" : ""}`;
      sc.innerHTML = S.k === "1" ? table(["Input on GPIO26", "Meaning", "LED"], [["LOW", "No object", "OFF"], ["HIGH", "Object detected", "ON"]]) : S.k === "2" ? phone : S.k === "3" ? web : phone + web;
    };
    const say = () => {
      el.querySelector(".wf").hidden = S.k < "3";
      el.querySelector(".out").innerHTML = S.k === "1" ? verdict(true, `<code>setup()</code> runs once and <code>loop()</code> repeats. The LED always follows the input: the input is <strong>${S.on ? "HIGH" : "LOW"}</strong>, so the LED is <strong>${S.on ? "ON" : "OFF"}</strong>.`)
        : S.k === "2" ? verdict(true, `The LED works as before, and the same status is now sent to a phone as text. Compare the sketch with Step 1: only the Bluetooth lines are new.`)
          : S.k === "4" ? (S.wifi ? verdict(true, `One sensor reading now goes to <strong>three places</strong>: the LED, the phone and the webpage. Turn WiFi off, then move the object.`) : verdict(true, `<strong>Only the webpage stops.</strong> The LED and the phone still follow the sensor, because nothing in the sketch waits for WiFi.`))
          : S.wifi ? verdict(true, `The ESP32 is now a small <strong>web server</strong>. Any browser on the same network can open its address. The page shows the status at the moment it was loaded, so it must reload to stay up to date.`)
            : verdict(false, `<strong>The webpage is out of date, but the LED still works</strong>, because the LED doesn't depend on WiFi. Change the object and compare the two.`);
      el.querySelector(".cd").innerHTML = S.k === "4" ? `<p class="explain">The program for this is in <a href="#complete">The Complete Sketch</a>.</p>` : `<h4 class="sub-h">The Sketch for This Step</h4>` + codeBlock(STEP_CODE[S.k], ["Step 1: read the input and control the LED", "Step 2: add Bluetooth", "Step 3: show the status on a webpage"][+S.k - 1]);
    };
    pick(el, (k) => { S.k = k; S.page = S.wifi ? st() : S.page; S.app = [st()]; draw(); say(); });
    el.querySelector("[data-t=ob]").addEventListener("click", (e) => { S.on = !S.on; const b = e.currentTarget; b.setAttribute("aria-pressed", S.on); b.lastChild.textContent = S.on ? "Object at the sensor" : "No object at the sensor"; S.app.unshift(st()); draw(); if (S.k === "1") say(); });
    el.querySelector("[data-t=wf]").addEventListener("click", (e) => { S.wifi = !S.wifi; const b = e.currentTarget; b.setAttribute("aria-pressed", S.wifi); b.lastChild.textContent = S.wifi ? "WiFi on" : "WiFi off"; draw(); say(); });
    ticker(el, () => { S.app.unshift(st()); S.app.length = Math.min(S.app.length, 5); const p = S.page; if (S.wifi) S.page = st(); if (S.k === "2" || S.k === "4" || (S.k === "3" && p !== S.page)) draw(); }, 1000);
    draw(); say();
  }
  const STEP_CODE = {
    1: `const int SENSOR = 26;
const int LED = 25;

void setup() {
  pinMode(SENSOR, INPUT_PULLDOWN);
  pinMode(LED, OUTPUT);
}

void loop() {
  int state = digitalRead(SENSOR);
  if (state == HIGH) {
    digitalWrite(LED, HIGH);      // object: LED on
  } else {
    digitalWrite(LED, LOW);       // no object: LED off
  }
}`,
    2: `#include <BluetoothSerial.h>
BluetoothSerial SerialBT;

void setup() {
  pinMode(26, INPUT_PULLDOWN);
  pinMode(25, OUTPUT);
  SerialBT.begin("ESP32_Conveyor");
}

void loop() {
  int state = digitalRead(26);
  digitalWrite(25, state);
  SerialBT.println(state == HIGH ? "DETECTED" : "CLEAR");
  delay(200);
}`,
    3: `#include <WiFi.h>
#include <WebServer.h>
WebServer server(80);

// runs each time a browser asks for the page
void showPage() {
  String text = digitalRead(26) == HIGH ? "DETECTED" : "CLEAR";
  server.send(200, "text/html",
    "<meta http-equiv='refresh' content='1'>" + text);
}

void setup() {
  Serial.begin(115200);
  pinMode(26, INPUT_PULLDOWN);
  WiFi.begin("YOUR_WIFI", "YOUR_PASSWORD");
  while (WiFi.status() != WL_CONNECTED) delay(500);  // fine for a page-only test
  Serial.println(WiFi.localIP());                    // type this in the browser
  server.on("/", showPage);
  server.begin();
}

void loop() {
  server.handleClient();          // answer browsers, again and again
}`
  };
  const FULL = [
    ["1", "Part 1: Declarations", `#include <WiFi.h>
#include <WebServer.h>
#include <BluetoothSerial.h>

BluetoothSerial SerialBT;
WebServer server(80);

const int SENSOR = 26, LED = 25;
const char* ssid = "YOUR_WIFI";
const char* password = "YOUR_PASSWORD";

String statusText = "CLEAR";      // shared by the phone and the page
unsigned long lastSend = 0;`, ["The three libraries give you WiFi, the web server and Bluetooth.", "<code>statusText</code> is declared here, above <code>setup()</code>, so Bluetooth and the webpage use the <strong>same</strong> status.", "Type your own WiFi name and password. Use a network you trust, such as the lab's."]],
    ["2", "Part 2: setup()", `void setup() {
  Serial.begin(115200);
  pinMode(SENSOR, INPUT_PULLDOWN);
  pinMode(LED, OUTPUT);

  SerialBT.begin("ESP32_Conveyor");

  WiFi.mode(WIFI_STA);
  WiFi.begin(ssid, password);
  WiFi.setAutoReconnect(true);

  server.on("/", []() {
    server.send(200, "text/html",
      "<meta http-equiv='refresh' content='1'>"
      + statusText);
  });
  server.begin();
}`, ["It sets up the pins, then starts both wireless links.", "It starts WiFi but <strong>doesn't wait</strong> for it, so the LED and Bluetooth work even with no network.", "<code>server.on()</code> says what to send when a browser asks for the page. The page reloads itself every second."]],
    ["3", "Part 3: loop()", `void loop() {
  int state = digitalRead(SENSOR);
  digitalWrite(LED, state);
  statusText = state == HIGH ? "DETECTED" : "CLEAR";

  if (WiFi.status() == WL_CONNECTED)
    server.handleClient();

  if (millis() - lastSend >= 1000) {
    lastSend = millis();
    SerialBT.println(statusText);
    if (WiFi.status() == WL_CONNECTED)
      Serial.println(WiFi.localIP());
  }
}`, ["The sensor is read <strong>once</strong> each time round, and the LED follows it at once.", "<code>millis()</code> sends one Bluetooth message a second without stopping the loop.", "Open the address shown in the Serial Monitor in a browser on the same network."]]
  ];
  function mountFull(el) {
    let k = "1";
    el.innerHTML = `${chips("Part of the sketch", FULL.map((f) => [f[0], f[1]]).concat([["all", "Whole sketch"]]), k)}<div class="cd"></div>`;
    const paint = () => {
      const f = FULL.find((x) => x[0] === k);
      el.querySelector(".cd").innerHTML = f ? `${codeBlock(f[2], f[1])}<h4 class="sub-h">What It Does</h4><ul class="tight">${f[3].map((t) => `<li>${t}</li>`).join("")}</ul>` : codeBlock(FULL.map((x) => x[2]).join("\n\n"), "The complete conveyor sketch");
    };
    pick(el, (v) => { k = v; paint(); }); paint();
  }
  const COMBINE_QUIZ = [
    { q: "You combine all three steps, and WiFi then fails. What should the LED do?", opts: ["Keep following the sensor", "Stay as it was when WiFi failed", "Turn off"], a: 0, why: "The LED depends only on the sensor and the ESP32, as long as no line in the sketch waits for WiFi." },
    { q: "In the combined sketch, why is Step 3's line <code>while (WiFi.status() != WL_CONNECTED) delay(500);</code> a problem?", opts: ["It uses too much memory", "Without WiFi, the sketch never reaches loop()", "It disconnects Bluetooth"], a: 1, why: "The sketch waits there for ever, so the LED and Bluetooth never start. Start WiFi, then carry on." },
    { q: "Where must <code>server.handleClient()</code> go?", opts: ["Once, in setup()", "In loop(), so it runs again and again", "Inside showPage()"], a: 1, why: "A browser can ask for the page at any moment, so the ESP32 must keep checking." },
    { q: "The page shows CLEAR, but an object has just arrived. Why?", opts: ["The page shows the status from its last reload", "The sensor is broken", "The phone isn't paired"], a: 0, why: "A webpage doesn't change by itself. It shows the new status at the next reload." }
  ];

  /* =====================================================================
     9. delay() against millis()
     ===================================================================== */
  const PASS = [[0.7, 1.0], [2.3, 2.7], [3.6, 3.8], [5.2, 5.6], [7.1, 7.3], [8.6, 9.0]];
  function mountMillis(el) {
    const S = { k: "delay", w: 1.5 };
    el.innerHTML = `<div class="pv">${chips("Timing method", [["delay", "delay()"], ["millis", "millis()"]], "delay")}${slider("ml-w", "Send the status every", 0.5, 3, 0.5, 1.5)}<figure class="scene-box"><div class="c8-d"></div></figure><div class="res"></div><div class="out" aria-live="polite"></div><div class="cd"></div></div>`;
    const paint = () => {
      const v = tall(), W = v ? 340 : 720, x0 = v ? 12 : 96, u = (W - x0 - 14) / 10, X = (t) => x0 + t * u, at = [], dl = S.k === "delay";
      for (let t = 0; t <= 10 + 1e-9; t += S.w) at.push(t);
      const seen = PASS.map(([a, b]) => !dl || at.some((t) => t >= a && t <= b)), n = seen.filter(Boolean).length;
      const lab = (y, t) => (v ? T(x0, { 62: 13, 128: 144, 190: 167 }[y], t, "start", "small") : T(8, y - 6, t, "start", "small"));
      let s = lab(62, "Object") + L(`M${X(0)},62H${X(10)}`) + PASS.map(([a, b], i) => `<rect class="${seen[i] ? "c9-hit" : "c9-miss"}" x="${X(a)}" y="36" width="${Math.max(4, (b - a) * u)}" height="26" rx="2"/>` + T((X(a) + X(b)) / 2, 30, seen[i] ? "✓" : "✗", "middle", seen[i] ? "ta" : "bad-t")).join("");
      s += lab(128, "Reads sensor") + L(`M${X(0)},128H${X(10)}`) + (dl ? at.map((t) => `<line class="samp" x1="${X(t)}" x2="${X(t)}" y1="62" y2="128"/><circle class="sd" cx="${X(t)}" cy="118" r="4.5"/>`).join("") : `<rect class="c9-hit" x="${X(0)}" y="110" width="${10 * u}" height="16" rx="3"/>`);
      s += lab(190, "Sends status") + L(`M${X(0)},190H${X(10)}`) + at.map((t) => `<circle class="mv" cx="${X(t)}" cy="180" r="5"/>`).join("") + [0, 2, 4, 6, 8, 10].map((t) => T(X(t), 210, `${t} s`, t === 10 ? "end" : t ? "middle" : "start", "small")).join("");
      el.querySelector(".c8-d").innerHTML = scene(W, 218, `Timeline of 10 seconds: ${n} of 6 objects noticed using ${dl ? "delay" : "millis"}`, s, v ? "tall" : "");
      el.querySelector(".ml-w-v").textContent = `${S.w} s`;
      el.querySelector(".res").innerHTML = ro([["Objects that passed", 6], ["Objects noticed", n, n < 6 ? "alarm" : ""], ["Status messages sent", at.length]]);
      el.querySelector(".out").innerHTML = dl ? verdict(n === 6, `During <code>delay()</code> the ESP32 does <strong>nothing at all</strong>. It reads the sensor only at the amber dots, so ${n === 6 ? "it was lucky this time" : `it missed <strong>${6 - n} object${6 - n > 1 ? "s" : ""}</strong>`}.`) : verdict(true, `<code>loop()</code> never stops. It reads the sensor thousands of times a second, and checks the clock to see whether ${S.w} s have passed. It sends just as often, and <strong>misses nothing</strong>.`);
      el.querySelector(".cd").innerHTML = codeBlock(dl ? `void loop() {
  readSensor();
  sendStatus();
  delay(${S.w * 1000});          // stuck here: nothing else can run
}` : `unsigned long lastSend = 0;

void loop() {
  readSensor();                        // every time round
  if (millis() - lastSend >= ${S.w * 1000}) {   // time to send?
    lastSend = millis();
    sendStatus();
  }
}`, dl ? "Using delay()" : "Using millis()");
    };
    pick(el, (k) => { S.k = k; paint(); }); el.querySelector("input").addEventListener("input", (e) => { S.w = +e.target.value; paint(); }); onTall(paint); paint();
  }

  /* =====================================================================
     10. Where data lives
     ===================================================================== */
  function mountStore(el) {
    let S;
    const fresh = () => ({ t: 0, ram: [], sd: [], cl: [], wifi: true, msg: "Take a few readings, then cut the power." });
    el.innerHTML = `<div class="pv"><div class="c8-btns"><button type="button" class="btn" data-a="add">Take a reading</button><button type="button" class="btn cutb" data-a="cut">Cut the power</button><button type="button" class="btn ghost" data-a="again">Start again</button>${tog("wf", true, "WiFi on")}</div><div class="c9-st"></div><div class="out" aria-live="polite"></div></div>`;
    const paint = () => {
      const card = (t, note, a, c) => `<div class="c9-sc ${c}"><h4>${t}</h4><p>${note}</p><div>${a.length ? a.slice(-12).map((x) => `<i>${x}</i>`).join("") : `<em>empty</em>`}</div></div>`;
      el.querySelector(".c9-st").innerHTML = card("SRAM", "inside the ESP32, fast, temporary", S.ram, "r") + card("Flash or SD card", "on the board, kept without power", S.sd, "s") + card("Cloud", "a server on the internet", S.cl, "c");
      el.querySelector(".out").innerHTML = verdict(!/lost/.test(S.msg), S.msg);
    };
    S = fresh();
    el.addEventListener("click", (e) => {
      const b = e.target.closest("[data-a],[data-t]"); if (!b) return; const a = b.dataset.a;
      if (a === "add") { S.t++; S.ram.push(S.t); S.sd.push(S.t); if (S.wifi) S.cl.push(S.t); S.msg = S.wifi ? `Reading ${S.t} is now in all three places.` : `Reading ${S.t} is in SRAM and on the SD card. It can't reach the cloud without WiFi.`; }
      if (a === "cut") { const n = S.ram.length; S.ram = []; S.msg = n ? `The power went off and came back. The <strong>${n} reading${n > 1 ? "s" : ""} in SRAM ${n > 1 ? "are" : "is"} lost</strong>. The SD card and the cloud still have what they received.` : "SRAM was already empty."; }
      if (a === "again") { const w = S.wifi; S = fresh(); S.wifi = w; }
      if (b.dataset.t) { S.wifi = !S.wifi; b.setAttribute("aria-pressed", S.wifi); b.lastChild.textContent = S.wifi ? "WiFi on" : "WiFi off"; const miss = S.sd.filter((x) => !S.cl.includes(x)); if (S.wifi && miss.length) { S.cl = S.sd.slice(); S.msg = `WiFi is back, so the ${miss.length} reading${miss.length > 1 ? "s" : ""} missing from the cloud ${miss.length > 1 ? "were" : "was"} uploaded from the SD card.`; } else S.msg = S.wifi ? "WiFi is on." : "WiFi is off. Take some readings and see where they go."; }
      paint();
    });
    paint();
  }
  const STORE_QUIZ = [
    { q: "A soil-moisture station averages its last 10 samples before showing a value. Where should the 10 samples be?", opts: ["SRAM", "SD card", "Cloud"], a: 0, why: "They're used at once and replaced all the time. SRAM is fast and doesn't wear out." },
    { q: "A weather balloon records data with no network, and its battery may fail. Where should the records go?", opts: ["SRAM", "SD card", "Cloud"], a: 1, why: "An SD card keeps its data without power and needs no network." },
    { q: "Three schools want to compare a full year of rainfall on their own computers.", opts: ["SRAM", "SD card in one school", "Cloud"], a: 2, why: "The cloud keeps a long history that all three can open." },
    { q: "An ESP32 shows its newest reading on a webpage. Does that save a history?", opts: ["Yes, every reload is stored", "No, the page only shows the current value"], a: 1, why: "A page displays data. To keep a history the readings must be written to an SD card, flash or a cloud service." }
  ];

  /* =====================================================================
     Sections
     ===================================================================== */
  const whole = (x) => (x !== Math.round(x) ? "Enter a whole number." : "");
  const SECTIONS = [
    { id: "smart", group: "intro", title: "How Does Your Phone Know What's Happening?", toc: "Smart Sensors",
      intro: `<p>A plain sensor, such as an LDR, only changes its resistance. A <strong>smart</strong> (or embedded) sensor has its own electronics in the same small package, so it does three jobs:</p><ol class="tight"><li><strong>Sense</strong> a physical quantity.</li><li><strong>Process</strong> the signal: amplify it, and often convert it to a number.</li><li><strong>Communicate</strong> the result to a controller.</li></ol><p>Your phone has many of them.</p>`, mount: mountPhone },
    { id: "types", group: "intro", title: "Five Ways a Sensor Connects", toc: "Five Interfaces",
      mount(el) { el.innerHTML = table(["Interface", "What the ESP32 receives", "Example in this chapter"], [["Analog", "A voltage that changes smoothly", "IR range finder"], ["Digital I/O", "HIGH or LOW", "Photointerrupter"], ["UART", "Text or bytes, with no clock", "GPS module, sonic range finder"], ["I²C", "Bytes on SDA and SCL, from an address", "Pmod TMP3 temperature sensor"], ["SPI", "Bytes with a clock and chip select", "Pmod ALS light sensor, RFID reader"]]) + `<p class="explain">${ch(8, "wired", "Chapter 8")} explains UART, I²C and SPI. This chapter uses them with real sensors.</p><h4 class="sub-h">Quick Check: Which Interface?</h4><div class="qz"></div>`; quiz(el.querySelector(".qz"), TYPE_QUIZ); } },

    { id: "ir", group: "sensors", title: "Analog: The IR Range Finder", toc: "IR Range Finder",
      intro: `<p>This sensor sends out infrared light and measures how it comes back from an object. Its output is a <strong>voltage</strong>, so it connects to an ADC pin. It's used to detect obstacles and measure position.</p><p>The course formula turns the voltage into a distance:</p><p class="formula">d = 28.2 ÷ V<sub>o</sub> + 1.26</p><ul class="where"><li>d: distance in cm</li><li>V<sub>o</sub>: the sensor's output in volts</li></ul>`, mount: mountIr,
      after: `${codeBlock(IR_CODE, "Read the distance")}<div class="callout warn"><strong>Use it within its range</strong>This type of sensor is made for about 10 to 80 cm. The formula is an approximation, so calibrate your own sensor as in ${ch(7, "sensors-g", "Chapter 7")}. Many of these sensors also need a 5 V supply: check the datasheet, and check that the output stays below 3.3 V.</div>` },
    { id: "ircalc", group: "sensors", title: "From ADC Code to Distance", toc: "IR Calculator",
      intro: `<p>The ESP32 gives you a code, not a distance. Two steps are needed.</p>`,
      inputs: [F("raw", "num", 1241, "0 to 4095", { unit: "", positive: true, label: "ADC code", name: "ADC code", validate: (x) => whole(x) || (x > 4095 ? "The largest 12-bit code is 4095." : "") })],
      compute(v) { const V = (v.raw * 3.3) / 4095, d = irD(V), bad = d > 80 || d < 10; return { sum: `Distance = ${num(d)} cm`, notes: bad ? [{ type: "warn", title: "Outside the sensor's range", html: "The formula still gives a number, but the sensor is only made for about 10 to 80 cm." }] : [], steps: [step("Code to voltage", "V<sub>o</sub> = code × 3.3 ÷ 4095", `= ${num(v.raw)} × 3.3 ÷ 4095`, `= ${num(V)} V`), step("Voltage to distance", "d = 28.2 ÷ V<sub>o</sub> + 1.26", `= 28.2 ÷ ${num(V)} + 1.26`, `= ${num(d)} cm`)] }; } },
    { id: "photo", group: "sensors", title: "Digital: The Photointerrupter", toc: "Photointerrupter",
      intro: `<p>A photointerrupter is a light beam across a small gap. When something enters the gap the beam is blocked and the output changes between <strong>HIGH</strong> and <strong>LOW</strong>. It can count objects, find a position or measure speed.</p><p>Here a disc with slots turns through the gap. Count the pulses.</p>`, mount: mountPhoto,
      after: `${codeBlock(COUNT_CODE, "Count pulses")}<p class="explain">The sketch remembers the last state and counts only the <strong>change</strong> from LOW to HIGH. Without this, one slow slot would be counted thousands of times.</p><div class="callout info"><strong>Good to know</strong>Some photointerrupters work the other way round and go LOW when the beam passes. Check yours before writing the sketch.</div>` },
    { id: "rpm", group: "sensors", title: "Speed from Pulses", toc: "Speed Calculator",
      intro: `<p>One turn of the disc gives one pulse for each slot.</p><p class="formula">speed (rpm) = pulses ÷ slots ÷ time × 60</p>`,
      inputs: [F("p", "num", 120, null, { unit: "", positive: true, label: "Pulses counted", name: "Pulses", validate: whole }), F("n", "num", 8, null, { unit: "", positive: true, label: "Slots in the disc", name: "Slots", validate: whole }), F("t", "num", 3, null, { unit: "s", positive: true, label: "Counting time", name: "Time" })],
      compute(v) { const tr = v.p / v.n, ps = tr / v.t; return { sum: `Speed = ${num(ps * 60)} rpm`, notes: [], steps: [step("Turns", "pulses ÷ slots", `= ${num(v.p)} ÷ ${num(v.n)}`, `= ${num(tr)} turns`), step("Turns each second", "turns ÷ time", `= ${num(tr)} ÷ ${num(v.t)}`, `= ${num(ps)} per second`), step("Turns each minute", "× 60", `= ${num(ps)} × 60`, `= ${num(ps * 60)} rpm`)] }; } },
    { id: "uartsen", group: "sensors", title: "UART: GPS and Sonic Range Finder", toc: "GPS and Sonar",
      intro: `<p>Some sensors do all the work themselves and send the answer as <strong>text</strong>.</p><ul class="tight"><li>A <strong>GPS module</strong> (such as the NEO-6M) works out its position and the time from satellites, and sends sentences in a format called NMEA.</li><li>A <strong>sonic range finder</strong> (such as the MB1010) times an ultrasonic echo and sends the distance in inches.</li></ul>`, mount: mountGps,
      after: `${codeBlock(GPS_CODE, "Show everything the GPS sends")}<div class="callout info"><strong>Good to know</strong>The MB1010's serial signal is upside down compared with the ESP32's. Tell the ESP32 to invert it by adding <code>true</code>: <code>Serial2.begin(9600, SERIAL_8N1, 16, 17, true);</code></div>` },
    { id: "tmp", group: "sensors", title: "I²C: Pmod TMP3 Temperature Sensor", toc: "Pmod TMP3",
      intro: `<p>This sensor (address <strong>0x48</strong>) measures temperature and stores it in a <strong>register</strong>, a small numbered memory inside the chip. The ESP32 asks for register 0x00 and receives <strong>two bytes</strong>.</p><p class="formula">temperature = (hi × 256 + lo) ÷ 256</p><p>Change the temperature and watch the bytes.</p>`, mount: mountTmp,
      after: codeBlock(TMP_CODE, "Read the Pmod TMP3") },
    { id: "als", group: "sensors", title: "SPI: Pmod ALS Light Sensor", toc: "Pmod ALS",
      intro: `<p>The Pmod ALS measures the light around it with a small sensor and an 8-bit ADC. It's <strong>read-only</strong>, so it needs just SCLK, SDO (MISO) and CS. It can dim a display or switch on lights in the evening.</p>`, mount: mountAls,
      after: `${codeBlock(ALS_CODE, "Read the Pmod ALS")}<div class="callout info"><strong>Another SPI sensor: RFID</strong>An RFID reader such as the RC522 uses radio waves to read the number stored in a nearby card or tag. It's used for door access and for tracking items. You can try one in the <a href="lab-3.html">Lab 3 virtual lab</a>.</div>` },

    { id: "modes", group: "gpio", title: "Three Input Modes", toc: "Input Modes",
      intro: `<p>A GPIO pin can be an <strong>input</strong> (reads a switch or digital sensor) or an <strong>output</strong> (drives an LED). The ESP32 uses <strong>3.3 V</strong> for HIGH. Never connect 5 V straight to a pin.</p><p>For an input there's one more question: what does the pin read when nothing is connected to it? Try each mode with the switch open.</p>`, mount: mountModes,
      after: table(["Mode", "Switch open", "Switch pressed", "Connect the switch to"], [["INPUT", "Random (floating)", "Depends on the wiring", "Use only with a sensor that drives the pin"], ["INPUT_PULLUP", "HIGH", "LOW", "GND"], ["INPUT_PULLDOWN", "LOW", "HIGH", "3.3 V"]]) + `<div class="callout info"><strong>Good to know</strong>GPIO34, 35, 36 and 39 are input-only and have no pull-up or pull-down inside. Add your own resistor if you need one there.</div>` },
    { id: "led", group: "gpio", title: "The Resistor for an LED", toc: "LED Resistor",
      intro: `<p>An LED needs a resistor in series, or too much current flows and damages the LED or the pin.</p><p class="formula">R = (3.3 − V<sub>LED</sub>) ÷ I</p>`,
      inputs: [F("v", "num", 2, "about 1.8 to 2.2 V for red", { unit: "V", positive: true, label: "LED voltage", name: "LED voltage", validate: (x) => (x >= 3.3 ? "A 3.3 V pin can't light this LED." : "") }), F("i", "num", 4, "keep it under 12 mA for an ESP32 pin", { unit: "mA", positive: true, label: "Current", name: "Current" })],
      compute(v) { const r = (3.3 - v.v) / (v.i / 1000), e = nextE12(r), ia = ((3.3 - v.v) / e) * 1000; return { sum: `R = ${num(r)} Ω, so use ${num(e)} Ω`, notes: v.i > 12 ? [{ type: "warn", title: "High current for a pin", html: "Use a transistor to switch bigger loads." }] : [], steps: [step("Voltage left for the resistor", "3.3 − V<sub>LED</sub>", `= 3.3 − ${num(v.v)}`, `= ${num(3.3 - v.v)} V`), step("Resistance", "R = V ÷ I", `= ${num(3.3 - v.v)} ÷ ${num(v.i / 1000)} A`, `= ${num(r)} Ω`), step("Next standard value (E12), rounded up", "", "Rounding up keeps the current at or below your target.", `${num(e)} Ω gives ${num(ia)} mA`)] }; } },

    { id: "build", group: "make", title: "An Object Indicator on a Conveyor", toc: "Three Steps",
      intro: `<p>A conveyor must show when an object reaches the sensor. Build it in three small steps, and <strong>test each step</strong> before adding the next.</p><p>On your breadboard, a push button can stand in for the sensor: connect it between 3.3 V and GPIO26. Connect the LED to GPIO25 through a 330 Ω resistor.</p>`, mount: mountBuild },
    { id: "millis", group: "make", title: "delay() or millis()?", toc: "delay() or millis()",
      intro: `<p>An instrument must often do two things at once, such as watch a sensor and send a status every second or so. Six objects pass the sensor in these 10 seconds. How many does each sketch notice?</p>`, mount: mountMillis },
    { id: "combine", group: "make", title: "Now Combine Them Yourself", toc: "Combine Them",
      intro: `<p>Your turn: put the LED, the phone and the webpage into <strong>one</strong> sketch. Use this checklist, and test after each line. When you finish, compare your work with the complete sketch below.</p>`,
      mount(el) {
        el.innerHTML = `<ol class="c9-check">${["Copy the working Step 2 sketch and give it a new name.", "Add the WiFi and WebServer lines from Step 3, one part at a time.", "Read the sensor in <strong>one</strong> place, and let the LED, the phone and the page all use that result.", "Make sure nothing waits for WiFi.", "Change the timing so the sensor is read all the time but the phone gets one message a second."].map((t) => `<li>${t}</li>`).join("")}</ol>
          ${fold("Hint 1: sharing the status", `<p>Keep the status in a variable declared <strong>above</strong> setup(). Then both loop() and the page function can use it.</p>`)}${fold("Hint 2: not waiting for WiFi", `<p>Which line of Step 3 stops the sketch until WiFi connects? Start WiFi without it, and check the connection inside loop() instead.</p>`)}${fold("Hint 3: one message a second", `<p>Look at the millis() pattern above. Which part goes inside the if, and which part stays outside?</p>`)}
          <h4 class="sub-h">How to Test It</h4>${table(["Test", "LED", "Phone", "Webpage"], [["No object", "OFF", "CLEAR", "CLEAR"], ["Object at the sensor", "ON", "DETECTED", "DETECTED"], ["WiFi turned off", "Still follows the sensor", "Still follows the sensor", "Stops updating"], ["WiFi back on", "Still follows the sensor", "Still follows the sensor", "Correct again after a reload"]])}
          <h4 class="sub-h">Quick Check: Before You Combine</h4><div class="qz"></div>`;
        quiz(el.querySelector(".qz"), COMBINE_QUIZ);
      } },

    { id: "complete", group: "make", title: "The Complete Sketch", toc: "Complete Sketch",
      intro: `<p>This is the whole conveyor program in three parts. Put them one after another in <strong>one</strong> sketch, or copy the whole sketch from the last tab.</p>`, mount: mountFull,
      after: `<div class="callout info"><strong>If it doesn't fit</strong>WiFi and Bluetooth together make a large program. If the Arduino IDE says the sketch is too big, choose <strong>Tools → Partition Scheme → Huge APP</strong> and upload again.</div>` },

    { id: "store", group: "memory", title: "Three Places to Keep Data", toc: "SRAM, SD, Cloud",
      intro: `<p>Take some readings, then see what happens when the power or the WiFi fails.</p>`, mount: mountStore,
      after: table(["", "SRAM", "Flash or SD card", "Cloud"], [["Speed", "Very fast", "Slower", "Slowest, needs the internet"], ["Without power", "Everything is lost", "Data is kept", "Data is kept"], ["Good for", "Samples in use now", "A record on the instrument", "Long history, seen from anywhere"], ["Watch out for", "Small size", "Flash wears out if rewritten too often", "Needs a connection"]]) },
    { id: "size", group: "memory", title: "How Much Space Will It Need?", toc: "Storage Size",
      intro: `<p>Work this out before you choose where to store your data.</p><p class="formula">records = total time ÷ time between readings</p>`,
      inputs: [F("s", "num", 60, null, { unit: "s", positive: true, label: "Time between readings", name: "Time between readings" }), F("b", "num", 24, "e.g. one CSV line", { unit: "bytes", positive: true, label: "Bytes per record", name: "Bytes", validate: whole }), F("d", "num", 30, null, { unit: "days", positive: true, label: "Keep for", name: "Days" })],
      compute(v) { const pd = 86400 / v.s, n = Math.floor(pd * v.d + 1e-6), B = n * v.b, big = B > 100000; return { sum: `${n.toLocaleString("en")} records, about ${B >= 1e6 ? `${num(B / 1e6, 3)} MB` : `${num(B / 1000, 3)} KB`}`, notes: [{ type: "info", title: big ? "Too much for SRAM" : "Good to know", html: big ? "The ESP32 has 520 KB of SRAM, shared with the program. Use an SD card or the cloud." : "This is small enough for SRAM, but SRAM is cleared when the power goes off." }], steps: [step("Records in a day", "86,400 s ÷ time between readings", `= 86400 ÷ ${num(v.s)}`, `= ${num(pd, 6)}`), step("Total records", "× days", `= ${num(pd, 6)} × ${num(v.d)}`, `= ${n.toLocaleString("en")}`), step("Space", "records × bytes per record", `= ${n.toLocaleString("en")} × ${num(v.b)}`, `= ${B.toLocaleString("en")} bytes`)] }; } },
    { id: "where", group: "memory", title: "Quick Check: Where Should It Go?", toc: "Where Should It Go?", mount(el) { quiz(el, STORE_QUIZ); } }
  ];

  /* =====================================================================
     Exercises
     ===================================================================== */
  const X = (t, why, lines, r) => step(t, why ? `<span class="st-why">${why}</span>` : "", lines.join("<br>"), r || "");
  const W_ = (list) => `<div class="working"><h4>Working</h4><ol class="steps">${stepsHtml(list)}</ol></div>`;
  const tb = (rows) => `<div class="tbl-wrap"><table>${rows.map((r, i) => `<tr>${r.map((c, j) => (j === 0 || (i === 0 && r.length > 2) ? `<th>${c}</th>` : `<td>${c}</td>`)).join("")}</tr>`).join("")}</table></div>`;
  const G2 = "GPGGA,031520.00,0524.6000,N,10018.3000,E,1,07,1.1,12.0,M,-9.0,M,,";
  const FIG = {
    ir: () => { const W = tall() ? 310 : 420, A = axes({ W, H: 220, x: [0, 2.5], y: [0, 90], xt: [0, 0.5, 1, 1.5, 2, 2.5], yt: [0, 20, 40, 60, 80], xl: "sensor output (V)", yl: "distance (cm)" }); return `<div class="plot-box c9-fig">${svg(W, 220, "Curve of distance against output voltage", A.s + poly(curve(A, irD, irV(80), irV(15)), "c8-rx") + T(A.X(1.25), A.Y(58), "d = 28.2 ÷ Vo + 1.26", tall() ? "middle" : "start", "axl"))}</div>`; },
    disc: scene(440, 150, "A disc with 20 slots, a photointerrupter and an ESP32", `<circle class="box" cx="80" cy="75" r="60"/>${Array.from({ length: 20 }, (_, i) => { const a = (i / 20) * 2 * Math.PI; return `<line class="ln a" x1="${(80 + 42 * Math.cos(a)).toFixed(1)}" y1="${(75 + 42 * Math.sin(a)).toFixed(1)}" x2="${(80 + 55 * Math.cos(a)).toFixed(1)}" y2="${(75 + 55 * Math.sin(a)).toFixed(1)}"/>`; }).join("")}<circle class="dot" cx="80" cy="75" r="4"/>` + T(80, 98, "20 slots", "middle", "small") + rect(128, 55, 70, 40, "esp") + T(164, 46, "beam", "middle", "small") + L("M198,75H300", "a") + T(249, 66, "pulses", "middle", "ta") + espBox(300, 45, 120, 60, "ESP32", "counts"), "exfig"),
    gps: `<div class="c8-mon"><div class="c8-mon-h"><span>GPS module</span><span>9600 baud</span></div><pre>$${G2}*${sum(G2)}</pre></div>`,
    tmp: tb([["Reading", "First byte (hi)", "Second byte (lo)"], ["A", "0x16", "0x40"], ["B", "0xF6", "0x00"]]),
    als: scene(440, 92, "Sixteen bits received: 0001 0010 1100 0000", [..."0001001011000000"].map((b, i) => rect(12 + i * 26, 30, 23, 30, "cellb", 4) + T(23.5 + i * 26, 50, b, "middle", "mono")).join("") + T(12, 20, "first bit", "start", "small") + T(428, 20, "last bit", "end", "small") + T(220, 82, "one 16-bit reading", "middle", "small"), "exfig"),
    led: scene(440, 120, "GPIO25, a resistor R, a red LED and GND in series", espBox(8, 32, 110, 56, "ESP32", "GPIO25") + L("M118,60H170") + rect(170, 46, 70, 28, "box") + T(205, 65, "R = ?", "middle", "tt") + L("M240,60H290") + `<path class="ledt" d="M290,44L318,60L290,76Z"/>` + L("M318,44V76") + T(304, 98, "1.8 V", "middle", "ta") + L("M318,60H390V76M376,76H404M382,83H398M387,90H393") + T(390, 112, "GND", "middle", "small"), "exfig"),
    modes: tb([["Circuit", "pinMode", "Switch connects GPIO26 to"], ["1", "INPUT_<wbr>PULLUP", "GND"], ["2", "INPUT_<wbr>PULLDOWN", "3.3 V"], ["3", "INPUT", "3.3 V"]]),
    code: () => codeBlock(`const int DOOR = 26;
const int LAMP = 25;

void setup() {
  pinMode(DOOR, INPUT_PULLUP);
  pinMode(LAMP, OUTPUT);
}

void loop() {
  int state = digitalRead(DOOR);
  digitalWrite(LAMP, state);
}`, "Greenhouse door lamp"),
    size: tb([["Time between readings", "30 s"], ["Size of one record", "20 bytes"], ["Keep for", "7 days"]])
  };
  const EXERCISES = [
    { id: "c9-q1", title: "Exercise 1: IR Range Finder", q: `<p>An IR range finder follows <strong>d = 28.2 ÷ V<sub>o</sub> + 1.26</strong> (d in cm). It's read by the ESP32's 12-bit ADC with a 3.3 V range.</p>`, fig: FIG.ir,
      ans: [{ l: "Distance when V<sub>o</sub> = 0.80 V", u: "cm", v: 36.51 }, { l: "V<sub>o</sub> when the ADC code is 1489", u: "V", v: 1.2 }, { l: "Distance when the ADC code is 1489", u: "cm", v: 24.76 }, { l: "When an object moves closer, V<sub>o</sub>", opts: ["rises", "falls", "stays the same"], v: 0 }],
      hints: ["Divide first, then add 1.26.", "Change the code to a voltage with code × 3.3 ÷ 4095, then use the same formula again."],
      working: () => W_([X("Distance at 0.80 V", "", ["28.2 ÷ 0.80 = 35.25", "35.25 + 1.26"], "<strong>36.51 cm</strong>"), X("Code 1489 to voltage", "", ["1489 × 3.3 ÷ 4095"], "<strong>1.20 V</strong>"), X("Distance at code 1489", "", ["28.2 ÷ 1.20 = 23.50", "23.50 + 1.26"], "<strong>24.76 cm</strong>"), X("Moving closer", "A smaller d needs a larger V<sub>o</sub>. The curve shows the same thing.", [], "<strong>V<sub>o</sub> rises</strong>")]) },
    { id: "c9-q2", title: "Exercise 2: Speed from a Photointerrupter", q: `<p>A disc with <strong>20 slots</strong> turns with a wheel. The ESP32 counts <strong>450 pulses in 5 s</strong>.</p>`, fig: FIG.disc,
      ans: [{ l: "Pulses in one second", u: "", v: 90 }, { l: "Wheel speed", u: "rpm", v: 270 }, { l: "Pulses in one second at 60 rpm", u: "", v: 20 }],
      hints: ["One full turn gives 20 pulses.", "Turns per second × 60 gives turns per minute (rpm). For the last part, 60 rpm is one turn each second."],
      working: () => W_([X("Pulses each second", "", ["450 ÷ 5"], "<strong>90</strong>"), X("Wheel speed", "", ["90 ÷ 20 = 4.5 turns per second", "4.5 × 60"], "<strong>270 rpm</strong>"), X("At 60 rpm", "60 rpm is one turn per second.", ["1 × 20"], "<strong>20 pulses</strong>")]) },
    { id: "c9-q3", title: "Exercise 3: Read a GPS Sentence", q: `<p>A GPS module sends the sentence below. The fields after GPGGA are: time (UTC), latitude, N or S, longitude, E or W, fix, and number of satellites.</p>`, fig: FIG.gps,
      ans: [{ l: "Satellites used", u: "", v: 7, tol: 0 }, { l: "Latitude in degrees", u: "°", v: 5.41, tol: 0.005 }, { l: "Hour in Malaysia (24-hour clock)", u: "", v: 11, tol: 0 }, { l: "If the fix were 0, you should", opts: ["use the position as normal", "ignore the position", "add 8 to the latitude"], v: 1 }],
      hints: ["Count the commas. The latitude is written as degrees (2 digits), then minutes.", "There are 60 minutes in a degree, so divide the minutes by 60. Malaysia is 8 hours ahead of UTC."],
      working: () => W_([X("Satellites", "The second field after E.", ["1 is the fix, 07 is the number of satellites"], "<strong>7</strong>"), X("Latitude", "0524.6000 is 5 degrees and 24.6 minutes.", ["24.6 ÷ 60 = 0.41", "5 + 0.41"], "<strong>5.41° north</strong>"), X("Time in Malaysia", "031520 is 03:15:20 UTC.", ["3 + 8"], "<strong>11</strong> (11:15:20)"), X("Fix = 0", "The module doesn't know where it is yet.", [], "<strong>Ignore the position</strong>")]) },
    { id: "c9-q4", title: "Exercise 4: Two Bytes to a Temperature", q: `<p>A Pmod TMP3 sends two bytes for each reading. The temperature is the joined, <strong>signed</strong> 16-bit number divided by 256.</p>`, fig: FIG.tmp,
      ans: [{ l: "Reading A: joined number (decimal)", u: "", v: 5696, tol: 0 }, { l: "Reading A: temperature", u: "°C", v: 22.25, tol: 0.01 }, { l: "Reading B: temperature", u: "°C", v: -10, tol: 0.01 }],
      hints: ["0x16 is 1 × 16 + 6 = 22, and 0x40 is 4 × 16 = 64. Joined number = hi × 256 + lo.", "In reading B the first byte is 0x80 or more, so the temperature is below zero. Take 65,536 away from the joined number first."],
      working: () => W_([X("Reading A: join the bytes", "", ["hi = 0x16 = 22, lo = 0x40 = 64", "22 × 256 + 64"], "<strong>5696</strong>"), X("Reading A: temperature", "", ["5696 ÷ 256"], "<strong>22.25 °C</strong>"), X("Reading B: temperature", "0xF6 is 246, which is more than 127, so the number is negative.", ["246 × 256 + 0 = 62976", "62976 − 65536 = −2560", "−2560 ÷ 256"], "<strong>−10 °C</strong>")]) },
    { id: "c9-q5", title: "Exercise 5: Decode an SPI Light Reading", q: `<p>A Pmod ALS sends <strong>3 zeros, 8 data bits, then zeros</strong> to fill 16 bits.</p>`, fig: FIG.als,
      ans: [{ l: "Light value (decimal)", u: "", v: 150, tol: 0 }, { l: "Share of full scale (255)", u: "%", v: 58.82 }, { l: "Which three signal wires does this read-only sensor need?", opts: ["SCLK, MISO, CS", "SCLK, MOSI, CS", "SDA, SCL, CS"], v: 0 }],
      hints: ["Cross out the first three bits. The next eight are the data, with the most significant bit first.", "The weights of the eight bits are 128, 64, 32, 16, 8, 4, 2, 1."],
      working: () => W_([X("Pick out the data bits", "", ["000 | 10010110 | 00000"], "10010110"), X("Convert to decimal", "", ["128 + 16 + 4 + 2"], "<strong>150</strong>"), X("Share of full scale", "", ["150 ÷ 255 × 100"], "<strong>58.8 %</strong>"), X("Wires", "The sensor never receives data, so MOSI isn't needed.", [], "<strong>SCLK, MISO and CS</strong>")]) },
    { id: "c9-q6", title: "Exercise 6: A Resistor for the LED", q: `<p>A red LED drops <strong>1.8 V</strong>. You want <strong>5 mA</strong> from a 3.3 V pin.</p>`, fig: FIG.led,
      ans: [{ l: "Voltage across the resistor", u: "V", v: 1.5 }, { l: "Resistance needed", u: "Ω", v: 300 }, { l: "Safest choice from these", opts: ["220 Ω", "270 Ω", "330 Ω"], v: 2 }, { l: "Actual current with your choice", u: "mA", v: 4.545 }],
      hints: ["The pin's 3.3 V is shared between the LED and the resistor.", "Choose the standard value just above your answer, so the current stays at or below 5 mA."],
      working: () => W_([X("Voltage across R", "", ["3.3 − 1.8"], "<strong>1.5 V</strong>"), X("Resistance", "", ["1.5 V ÷ 0.005 A"], "<strong>300 Ω</strong>"), X("Standard value", "220 Ω and 270 Ω would let more than 5 mA flow.", [], "<strong>330 Ω</strong>"), X("Actual current", "", ["1.5 ÷ 330 = 0.004545 A"], "<strong>4.55 mA</strong>")]) },
    { id: "c9-q7", title: "Exercise 7: What Does the Pin Read?", q: `<p>Each circuit joins a switch to GPIO26. Decide what <code>digitalRead(26)</code> returns.</p>`, fig: FIG.modes,
      ans: [{ l: "Circuit 1, switch open", opts: ["HIGH", "LOW", "can't be predicted"], v: 0 }, { l: "Circuit 1, switch pressed", opts: ["HIGH", "LOW", "can't be predicted"], v: 1 }, { l: "Circuit 2, switch open", opts: ["HIGH", "LOW", "can't be predicted"], v: 1 }, { l: "Circuit 3, switch open", opts: ["HIGH", "LOW", "can't be predicted"], v: 2 }],
      hints: ["With the switch open, only the resistor inside the ESP32 decides the level. Which way does each one pull?", "With the switch pressed, the pin is joined directly to whatever the switch connects to."],
      working: () => W_([X("Circuit 1, open", "The pull-up resistor holds the pin at 3.3 V.", [], "<strong>HIGH</strong>"), X("Circuit 1, pressed", "The switch joins the pin to GND.", [], "<strong>LOW</strong>"), X("Circuit 2, open", "The pull-down resistor holds the pin at GND.", [], "<strong>LOW</strong>"), X("Circuit 3, open", "Nothing holds the pin, so it floats.", [], "<strong>Can't be predicted</strong>")]) },
    { id: "c9-q8", title: "Exercise 8: Read the Sketch", q: `<p>A door switch joins GPIO26 to <strong>GND when the greenhouse door is closed</strong>. The lamp is on GPIO25.</p>`, fig: FIG.code,
      ans: [{ l: "Door closed: the lamp is", opts: ["ON", "OFF"], v: 1 }, { l: "Door open: the lamp is", opts: ["ON", "OFF"], v: 0 }, { l: "To use GPIO32 for the door and GPIO33 for the lamp, change", opts: ["only the first two lines", "only pinMode", "every line with a number in it"], v: 0 }, { l: "To make the lamp light when the door is closed, write", opts: ["digitalWrite(LAMP, !state);", "digitalRead(LAMP);", "pinMode(DOOR, OUTPUT);"], v: 0 }],
      hints: ["Find what the pin reads in each position. With INPUT_PULLUP, a switch joined to GND reads LOW.", "DOOR and LAMP are names for the pin numbers. In C++ the symbol ! swaps HIGH and LOW."],
      working: () => W_([X("Door closed", "The switch joins the pin to GND, so state is LOW, and the lamp gets LOW.", [], "<strong>OFF</strong>"), X("Door open", "The pull-up makes state HIGH.", [], "<strong>ON</strong>"), X("New pins", "The rest of the sketch uses the names, so nothing else changes.", ["const int DOOR = 32;", "const int LAMP = 33;"], "<strong>Only the first two lines</strong>"), X("Opposite action", "!LOW is HIGH, so a closed door now lights the lamp.", [], "<strong>digitalWrite(LAMP, !state);</strong>")]) },
    { id: "c9-q9", title: "Exercise 9: Storing a Week of Readings", q: `<p>A fish-pond monitor saves one record every <strong>30 s</strong>. The owner wants to keep one week.</p>`, fig: FIG.size,
      ans: [{ l: "Records in one day", u: "", v: 2880, tol: 0 }, { l: "Records in 7 days", u: "", v: 20160, tol: 0 }, { l: "Space needed", u: "bytes", v: 403200, tol: 0 }, { l: "Best place at the pond if the power often fails", opts: ["SRAM", "SD card", "the webpage"], v: 1 }, { l: "Best place for relatives in another state to see the history", opts: ["SRAM", "SD card", "cloud"], v: 2 }],
      hints: ["One day is 24 × 60 × 60 = 86,400 s.", "Which kinds of storage keep their data without power? Which one can be opened from anywhere?"],
      working: () => W_([X("Records in a day", "", ["86400 ÷ 30"], "<strong>2880</strong>"), X("Records in 7 days", "", ["2880 × 7"], "<strong>20,160</strong>"), X("Space", "", ["20160 × 20"], "<strong>403,200 bytes</strong> (about 403 KB)"), X("At the pond", "SRAM is cleared when the power fails, and a webpage stores nothing.", [], "<strong>SD card</strong>"), X("From another state", "It must be reached through the internet.", [], "<strong>Cloud</strong>")]) }
  ];

  Lab.page({
    topic: 9,
    collapseWorking: true,
    exerciseCarousel: true,
    sections: SECTIONS,
    groups: [
      { key: "intro", list: "#introList", toc: "#introToc" },
      { key: "sensors", list: "#senList", toc: "#senToc" },
      { key: "gpio", list: "#gpioList", toc: "#gpioToc" },
      { key: "make", list: "#makeList", toc: "#makeToc" },
      { key: "memory", list: "#memList", toc: "#memToc" }
    ],
    exercises: EXERCISES
  });
})();
