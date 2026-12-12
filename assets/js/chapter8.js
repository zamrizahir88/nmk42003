/* NMK42003 Chapter 8: Data Transmission Techniques
   Interactive notes: the six ways a reading travels, the 4–20 mA loop, noise on analog and digital links, serial and
   parallel, synchronous and asynchronous, UART between two ESP32s, the I²C shared bus, SPI chip select, choosing a link,
   Bluetooth, WiFi, and keeping an instrument working when WiFi fails (local warning, buffer, upload later).
   The calculator, exercise and animation engine is in lab.js. */
(function () {
  "use strict";

  const { esc, num, F, step, stepsHtml, reduceMotion, chips, codeBlock, quiz, player, axes, poly, svg, curve, dot, label, pick } = Lab;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const T = (x, y, t, a = "middle", c = "") => `<text x="${x}" y="${y}" text-anchor="${a}"${c ? ` class="${c}"` : ""}>${t}</text>`;
  const TALL = "(max-width: 640px)";
  const tall = () => window.matchMedia(TALL).matches;
  const onTall = (fn) => { const mq = window.matchMedia(TALL); if (mq.addEventListener) mq.addEventListener("change", fn); else if (mq.addListener) mq.addListener(fn); };
  const scene = (w, h, lab, body, cls = "") => `<svg class="scene c8${cls ? " " + cls : ""}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(lab)}">${body}</svg>`;
  const tog = (k, on, txt) => `<button type="button" class="c8-tog" data-t="${k}" aria-pressed="${on}"><i aria-hidden="true"></i>${txt}</button>`;
  const monitor = (id, title, baud) => `<div class="c8-mon"><div class="c8-mon-h"><span>${title}</span><span class="${id}-b">${baud}</span></div><pre class="${id}"></pre></div>`;
  const verdict = (ok, html) => `<div class="c8-verdict${ok ? "" : " bad"}">${html}</div>`;
  const rect = (x, y, w, h, c = "box", r = 8) => `<rect class="${c}" x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"/>`;
  const L = (d, c = "") => `<path class="ln${c ? " " + c : ""}" d="${d}"/>`;
  const espBox = (x, y, w, h, t = "ESP32", s = "") => rect(x, y, w, h, "esp") + T(x + w / 2, y + h / 2 + (s ? -2 : 5), t, "middle", "espt") + (s ? T(x + w / 2, y + h / 2 + 15, s, "middle", "esps") : "");
  const table = (head, rows) => `<table class="c8-tbl"><thead><tr>${head.map((h) => `<th scope="col">${h}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr><th scope="row">${r[0]}</th>${r.slice(1).map((c, i) => `<td data-l="${head[i + 1]}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table>`;

  /* =====================================================================
     1. The big picture: one reading, six ways to send it
     ===================================================================== */
  const LINKS = {
    analog: { n: "Analog wire", to: "ADC input", w: [["Signal", "the voltage", 1]], t: "An <strong>analog</strong> link sends a continuous voltage or current. The wire carries the value itself, so anything added on the way changes the reading." },
    uart: { n: "UART", to: "Second board", w: [["TX → RX", "ESP32 sends", 1], ["RX ← TX", "ESP32 receives", -1]], t: "<strong>UART</strong> sends the bits one after another on TX and RX, with no clock wire. It usually joins two devices, such as an ESP32 and a GPS module." },
    i2c: { n: "I²C", to: "LCD display", w: [["SDA", "data, both ways", 0], ["SCL", "clock", 1]], t: "<strong>I²C</strong> shares two wires, SDA and SCL, among many devices. Each device answers to its own address." },
    spi: { n: "SPI", to: "SD card", w: [["SCLK", "clock", 1], ["MOSI", "data to the device", 1], ["MISO", "data back", -1], ["CS", "selects the device", 1]], t: "<strong>SPI</strong> uses a clock, two data lines and a chip-select line for each device. It's the fastest of the three wired serial links." },
    bt: { n: "Bluetooth", to: "Phone", w: [], t: "<strong>Bluetooth</strong> sends readings by radio straight to a nearby phone. It needs no router and no internet." },
    wifi: { n: "WiFi", to: "Web or cloud", w: [], t: "<strong>WiFi</strong> joins a network through a router. Readings can go to a webpage in the same building or, with internet, to the cloud." }
  };
  function mountChain(el) {
    const S = { k: "uart" };
    el.innerHTML = `<div class="pv">${chips("Kind of link", Object.entries(LINKS).map(([k, v]) => [k, v.n]), S.k)}<figure class="scene-box"><div class="c8-d"></div></figure><div class="pv-pl"></div><p class="pv-read"></p></div>`;
    const d = el.querySelector(".c8-d"), read = el.querySelector(".pv-read");
    const draw = (t) => {
      const K = LINKS[S.k], v = tall(), n = K.w.length, W = v ? 340 : 780, H = v ? 246 : 176;
      // the sensor sits above the ESP32 on a phone and to its left on a computer; the link always runs across
      const bw = v ? 88 : 140, ex = v ? 6 : 190, rx = W - bw - (v ? 6 : 10), y0 = v ? 92 : 36, bh = v ? 146 : 126, cy = y0 + bh / 2, x0 = ex + bw, x1 = rx, p = (t % 2) / 2;
      const two = (x, w) => { const q = K.to.split(" "), l = v && q.length > 1 ? [q[0], q.slice(1).join(" ")] : [K.to]; return l.map((z, i) => T(x + w / 2, cy - (l.length > 1 ? 14 : 4) + i * 18, z, "middle", "tt")).join("") + T(x + w / 2, cy + (l.length > 1 ? 24 : 16), v ? "shows" : "shows or stores", "middle", "small"); };
      let s = v ? rect(ex, 8, bw, 46) + T(ex + bw / 2, 28, "Sensor", "middle", "tt") + T(ex + bw / 2, 45, "measures", "middle", "small") + L(`M${ex + bw / 2},54V${y0}`)
        : rect(10, cy - 30, bw, 60) + T(10 + bw / 2, cy - 3, "Sensor", "middle", "tt") + T(10 + bw / 2, cy + 16, "measures", "middle", "small") + L(`M150,${cy}H${ex}`);
      if (p < 0.5) s += v ? `<circle class="mv" cx="${ex + bw / 2}" cy="${56 + p * 2 * (y0 - 58)}" r="5"/>` : `<circle class="mv" cx="${152 + p * 2 * (ex - 154)}" cy="${cy}" r="6"/>`;
      s += espBox(ex, y0, bw, bh, "ESP32", "processes") + rect(rx, y0, bw, bh, "box on") + two(rx, bw);
      const mid = (x0 + x1) / 2;
      s += T(mid, v ? 72 : 22, n ? `${K.n}: ${n} signal wire${n > 1 ? "s" : ""}` : `${K.n}: no wires`, "middle", "tt");
      K.w.forEach(([nm, role, dir], i) => {
        const gap = v ? 34 : 30, y = cy + 6 + (i - (n - 1) / 2) * gap, c = ["a", "b", "c", "d"][i], A = x0 + 5, B = x1 - 5;
        if (S.k === "analog") { const pts = []; for (let j = 0; j <= 70; j++) pts.push([A + (j / 70) * (B - A), y + 10 * Math.sin(j / 6 - t * 3)]); s += poly(pts, "wave"); } else s += L(`M${A},${y}H${B}`, c);
        const head = (x, d) => `<path class="ln ${c}" d="M${x - 6 * d},${y - 5}L${x},${y}L${x - 6 * d},${y + 5}"/>`;
        if (S.k !== "analog") s += (dir >= 0 ? head(B, 1) : "") + (dir <= 0 ? head(A, -1) : "");
        s += T(mid, y - (S.k === "analog" ? 18 : 8), v ? nm : `${nm} · ${role}`, "middle", `t${c}`);
        const q = (p + i * 0.27) % 1, back = dir < 0 || (dir === 0 && Math.floor(t / 2 + i * 0.27) % 2), f = back ? 1 - q : q;
        if (S.k !== "analog") s += `<circle class="mv" cx="${A + 10 + f * (B - A - 20)}" cy="${y}" r="4.5"/>`;
      });
      if (!n) for (let i = 0; i < 4; i++) { const f = 0.08 + ((i / 4 + t * 0.25) % 1) * 0.8, x = x0 + f * (x1 - x0), q = 10 + f * 24; s += `<path class="arc" style="opacity:${(1 - f * 0.7).toFixed(2)}" d="M${x},${cy - q}q${q * 0.7},${q} 0,${2 * q}"/>`; }
      d.innerHTML = scene(W, H, `A sensor sends a reading to the ESP32, which sends it on by ${K.n} to: ${K.to}. ${n ? "Wires: " + K.w.map((z) => `${z[0]}, ${z[1]}`).join("; ") : "No wires"}`, s, v ? "tall" : "");
    };
    const pl = player(el.querySelector(".pv-pl"), el, { dur: 12, hold: 0, draw, still: 1.4, label: "Animation position" });
    const say = () => { const K = LINKS[S.k]; read.innerHTML = K.t + (K.w.length ? " The two sides also share a <strong>GND</strong> wire." : ""); };
    pick(el, (k) => { S.k = k; say(); pl.redraw(); });
    onTall(() => pl.redraw()); say();
  }

  /* =====================================================================
     2. The 4–20 mA loop
     ===================================================================== */
  const QTY = { level: ["Water level", "m", 5, 2], press: ["Pressure", "bar", 10, 1], flow: ["Flow", "L/min", 200, 0] };
  function mountLoop(el, sec) {
    const S = { q: "level", f: 0.6, len: 1000, cut: false };
    el.innerHTML = `<div class="pv">${chips("Measured quantity", Object.entries(QTY).map(([k, v]) => [k, v[0]]), S.q)}
      <div class="c8-two"><div class="slider-field"><label for="${sec.id}-v"><span class="q-n"></span>: <strong class="q-v"></strong></label><input type="range" id="${sec.id}-v" min="0" max="100" step="1" value="60"></div>
      <div class="slider-field"><label for="${sec.id}-l">Cable length: <strong class="q-l"></strong></label><input type="range" id="${sec.id}-l" min="0" max="2000" step="50" value="1000"></div></div>
      <div class="c8-ctl">${tog("cut", false, "Cut the wire")}</div>
      <figure class="scene-box"><div class="c8-d"></div></figure><div class="q-out" aria-live="polite"></div></div>`;
    const q = (s) => el.querySelector(s);
    const paint = () => {
      const [n, u, max, dp] = QTY[S.q], val = S.f * max, i = S.cut ? 0 : 4 + 16 * S.f, v = i * 0.15, code = Math.round((v / 3.3) * 4095);
      const Rw = S.len * 0.1, vs = 3.3 * S.f, vr = S.cut ? 0 : (vs * 10000) / (10000 + Rw), back = (vr / 3.3) * max;
      q(".q-n").textContent = n; q(".q-v").textContent = `${val.toFixed(dp)} ${u}`; q(".q-l").textContent = `${S.len.toLocaleString("en")} m`;
      const tl = tall();
      let s;
      const cutM = (x, y) => (S.cut ? `<path class="cut" d="M${x - 9},${y - 9}l18,18M${x + 9},${y - 9}l-18,18"/>` : "");
      if (tl) {
        s = rect(20, 12, 300, 56) + T(170, 35, "Sensor + transmitter", "middle", "tt") + T(170, 55, `${val.toFixed(dp)} ${u} → ${S.cut ? "no current" : i.toFixed(2) + " mA"}`, "middle", "ta");
        s += L("M60,68V232", S.cut ? "dim" : "a") + L("M280,68V232", S.cut ? "dim" : "a") + cutM(60, 150);
        s += T(68, 92, "current out ↓", "start", "ta") + T(272, 92, "current back ↑", "end", "ta") + T(170, 124, `${S.len.toLocaleString("en")} m of cable`, "middle", "small") + T(170, 154, `${i.toFixed(2)} mA`, "middle", S.cut ? "num bad" : "num") + T(170, 176, S.cut ? "the loop is open" : "the same all the way round", "middle", "small");
        s += rect(20, 232, 300, 56, "box on") + T(170, 255, "Receiver: 150 Ω resistor", "middle", "tt") + T(170, 275, `${i.toFixed(2)} mA × 150 Ω = ${v.toFixed(2)} V`, "middle", "ta");
        s += L("M170,288V316") + espBox(95, 316, 150, 54, "ESP32 ADC", `code ${code}`);
      } else {
        s = rect(10, 40, 170, 100) + T(95, 75, "Sensor +", "middle", "tt") + T(95, 93, "transmitter", "middle", "tt") + T(95, 120, `${val.toFixed(dp)} ${u}`, "middle", "ta");
        s += L("M180,62H420", S.cut ? "dim" : "a") + L("M180,118H420", S.cut ? "dim" : "a") + cutM(230, 62);
        s += T(300, 52, "current out →", "middle", "ta") + T(300, 137, "← current back", "middle", "ta") + T(300, 88, `${i.toFixed(2)} mA`, "middle", S.cut ? "num bad" : "num") + T(300, 107, S.cut ? "the loop is open" : `the same along ${S.len.toLocaleString("en")} m of cable`, "middle", "small");
        s += rect(420, 40, 150, 100, "box on") + T(495, 70, "Receiver", "middle", "tt") + T(495, 91, "150 Ω resistor", "middle") + T(495, 120, `${v.toFixed(2)} V`, "middle", "ta");
        s += L("M570,90H610") + espBox(610, 55, 130, 70, "ESP32 ADC", `code ${code}`);
      }
      q(".c8-d").innerHTML = scene(tl ? 340 : 750, tl ? 380 : 160, "A two-wire current loop from a transmitter to a 150 ohm resistor at the ESP32", s, tl ? "tall" : "");
      q(".q-out").innerHTML = `<div class="c8-ro"><div${S.cut ? ' class="alarm"' : ""}><span>Received by 4–20 mA loop</span><b>${S.cut ? "Wire fault" : `${val.toFixed(dp)} ${u}`}</b></div>
        <div${!S.cut && back < val * 0.995 ? ' class="alarm"' : ""}><span>Received as a 0–3.3 V signal</span><b>${back.toFixed(dp + 1)} ${u}</b></div><div><span>Cable resistance</span><b>${num(Rw)} Ω</b></div></div>` +
        (S.cut ? verdict(false, `<strong>0 mA can't be a real reading</strong>, because the lowest real reading sends 4 mA. The receiver knows the wire is broken. The 0–3.3 V signal just reads 0 ${u}, which looks like a normal empty or stopped process.`)
          : verdict(true, `The transmitter sets the current, so <strong>${i.toFixed(2)} mA</strong> arrives however long the cable is. The voltage signal loses a little in the cable's resistance${back < val * 0.995 ? `: it reads ${back.toFixed(dp + 1)} ${u} instead of ${val.toFixed(dp)} ${u}` : ""}.`));
    };
    pick(el, (k) => { S.q = k; paint(); });
    q(`#${sec.id}-v`).addEventListener("input", (e) => { S.f = +e.target.value / 100; paint(); });
    q(`#${sec.id}-l`).addEventListener("input", (e) => { S.len = +e.target.value; paint(); });
    q("[data-t=cut]").addEventListener("click", (e) => { S.cut = !S.cut; const b = e.currentTarget; b.setAttribute("aria-pressed", S.cut); paint(); });
    onTall(paint); paint();
  }

  function loopRender(box, res, v) {
    if (!res) { box.innerHTML = ""; return; }
    const W = tall() ? 330 : 420, A = axes({ W, H: 230, x: [v.lo, v.hi], y: [0, 22], xt: [0, 0.25, 0.5, 0.75, 1].map((k) => v.lo + k * (v.hi - v.lo)), yt: [0, 4, 8, 12, 16, 20], fx: (x) => num(x, 3), xl: "measured value", yl: "current (mA)" });
    const right = res.x > v.lo + 0.7 * (v.hi - v.lo);
    box.innerHTML = `<div class="plot-box">${svg(W, 230, "Straight line from 4 mA at the lowest value to 20 mA at the highest", A.s + poly([[A.X(v.lo), A.Y(4)], [A.X(v.hi), A.Y(20)]], "c8-rx") + dot(A.X(res.x), A.Y(res.i)) + label(A.X(res.x) + (right ? -9 : 9), A.Y(res.i) + 18, `${num(res.x)} → ${num(res.i)} mA`, right ? "end" : "start"))}</div>`;
  }

  /* =====================================================================
     3. Noise: analog against digital
     ===================================================================== */
  const BITS = [1, 0, 1, 1, 0, 0, 1, 0];
  const hiss = (x) => 0.42 * Math.sin(x * 9.1 + 1) + 0.33 * Math.sin(x * 23.7 + 2.2) + 0.25 * Math.sin(x * 41.3 + 0.4);
  function mountNoise(el, sec) {
    const S = { n: 0.5 };
    el.innerHTML = `<div class="pv"><div class="slider-field"><label for="${sec.id}-n">Noise picked up by the wire: <strong class="nv"></strong></label><input type="range" id="${sec.id}-n" min="0" max="3" step="0.1" value="0.5"></div>
      <div class="c8-two"><div><h4 class="sub-h">Analog: 2.00 V Sent</h4><div class="pv-graph ga"></div></div><div><h4 class="sub-h">Digital: 1011 0010 Sent</h4><div class="pv-graph gd"></div></div></div><div class="out" aria-live="polite"></div></div>`;
    const paint = () => {
      const N = S.n, rx = 2 + N * hiss(4.3);
      el.querySelector(".nv").textContent = `up to ${N.toFixed(1)} V`;
      const o = { W: 360, H: 210, x: [0, 8], y: [-2, 5], yt: [0, 1.65, 3.3], fy: (y) => num(y, 3), yl: "volts", b: 26 };
      const A = axes(o);
      el.querySelector(".ga").innerHTML = svg(360, 210, "The analog signal with noise added", A.s + poly([[A.X(0), A.Y(2)], [A.X(8), A.Y(2)]], "c8-raw") + poly(curve(A, (x) => 2 + N * hiss(x), 0, 8, 220), "c8-rx") + dot(A.X(4.3), A.Y(A.clipY(rx))) + T(A.l + A.pw / 2, 204, "the receiver samples at the dot", "middle", "axis"));
      const B = axes(o), sig = (x) => BITS[clamp(Math.floor(x), 0, 7)] * 3.3, got = BITS.map((b, i) => (b * 3.3 + N * hiss(i + 0.5) > 1.65 ? 1 : 0)), bad = got.filter((b, i) => b !== BITS[i]).length;
      el.querySelector(".gd").innerHTML = svg(360, 210, "The digital signal with noise added, and the bits received", B.s + `<line class="c8-th" x1="${B.X(0)}" x2="${B.X(8)}" y1="${B.Y(1.65)}" y2="${B.Y(1.65)}"/>` + poly(curve(B, (x) => sig(x) + N * hiss(x), 0, 7.999, 240), "c8-rx") + got.map((b, i) => T(B.X(i + 0.5), 204, b, "middle", `c8-bit${b !== BITS[i] ? " no" : ""}`)).join(""));
      const e = Math.abs(rx - 2);
      el.querySelector(".out").innerHTML = `<div class="c8-ro"><div${e > 0.05 ? ' class="alarm"' : ""}><span>Analog value received</span><b>${rx.toFixed(2)} V</b></div><div${bad ? ' class="alarm"' : ""}><span>Digital byte received</span><b>${got.join("")}</b></div></div>` +
        (bad ? verdict(false, `The noise is now big enough to push a bit across the dashed line (1.65 V), so <strong>${bad} bit${bad > 1 ? "s are" : " is"} wrong</strong>. A digital link is perfect up to a limit, then it makes errors.`)
          : N > 0.05 ? verdict(true, `The analog reading has moved by <strong>${e.toFixed(2)} V</strong>, and the receiver can't tell. The digital receiver only asks “above or below 1.65 V?”, so <strong>every bit is still right</strong>.`)
            : verdict(true, `No noise: both links deliver exactly what was sent. Move the slider.`));
    };
    el.querySelector("input").addEventListener("input", (e) => { S.n = +e.target.value; paint(); });
    paint();
  }

  /* =====================================================================
     4. Serial and parallel
     ===================================================================== */
  function mountSerial(el) {
    const S = { k: "ser" };
    const SAY = { ser: "The byte <strong>1011 0010</strong> goes down <strong>one wire</strong>, one bit at a time. It takes <strong>8 steps</strong>. Now open the Parallel tab and send the same byte.", par: "Each bit of <strong>1011 0010</strong> has <strong>its own wire</strong>, D7 to D0, so the whole byte arrives in <strong>1 step</strong>. The price is 8 wires." };
    el.innerHTML = `<div class="pv">${chips("Method", [["ser", "Serial (1 wire)"], ["par", "Parallel (8 wires)"]], S.k)}<figure class="scene-box"><div class="c8-d"></div></figure><div class="pv-pl"></div><p class="pv-read"></p>
      ${table(["", "Serial", "Parallel"], [["Data wires", "1", "8 (one for each bit)"], ["Steps to send one byte", "8", "1"], ["Typical use", "UART, I²C, SPI, USB", "Character LCD, buses inside a computer"]])}</div>`;
    const d = el.querySelector(".c8-d"), read = el.querySelector(".pv-read");
    const draw = (t0) => {
      const v = tall(), W = v ? 340 : 700, ser = S.k === "ser", t = ser ? Math.min(8, t0) : Math.min(1, t0 / 3), n = ser ? Math.min(8, Math.floor(t)) : t >= 1 ? 8 : 0, f = ser ? t - Math.floor(t) : t;
      const x0 = v ? 74 : 130, x1 = v ? 266 : 570, bw = v ? 68 : 120, A = x0 + 12, B = x1 - 12, h = ser ? 70 : 250, y0 = 14, ty = ser ? y0 + h / 2 + 5 : y0 + 22;
      const bit = (x, y, b) => `<circle class="mv" cx="${x}" cy="${y}" r="10"/>${T(x, y + 4, b, "middle", "mvt")}`;
      let s = rect(x0 - bw, y0, bw, h) + T(x0 - bw / 2, ty, "sender", "middle", "tt") + rect(x1, y0, bw, h, "box on") + T(x1 + bw / 2, ty, "receiver", "middle", "tt");
      if (ser) { s += L(`M${x0},${y0 + 42}H${x1}`, "a") + T((x0 + x1) / 2, y0 + 22, "Data", "middle", "ta"); if (t < 8) s += bit(A + f * (B - A), y0 + 42, BITS[n]); }
      else BITS.forEach((b, i) => { const y = y0 + 48 + i * 26; s += L(`M${x0},${y}H${x1}`, "b") + T(x0 - 8, y + 5, `D${7 - i}`, "end", "tb") + T(x1 + 8, y + 5, `D${7 - i}`, "start", "tb"); if (t < 1) s += bit(A + f * (B - A), y, b); });
      const y = y0 + h + 28, cw = v ? 36 : 42, xs = (W - 8 * cw) / 2;
      s += T(W / 2, y, n === 8 ? `All 8 bits received after ${ser ? "8 steps" : "1 step"}` : `${n} of 8 bits received`, "middle", n === 8 ? "ta" : "small");
      BITS.forEach((b, i) => { const x = xs + i * cw; s += rect(x, y + 10, cw - 4, 30, `cellb${i < n ? " on" : ""}`, 4) + (i < n ? T(x + (cw - 4) / 2, y + 30, b, "middle", "mono") : ""); });
      d.innerHTML = scene(W, y + 48, ser ? "A byte sent on one wire in eight steps" : "A byte sent on eight wires, D7 to D0, in one step", s, v ? "tall" : "");
    };
    // the two methods use their own length, so each tab has its own player
    let pl = null;
    const open = () => { read.innerHTML = SAY[S.k]; const ser = S.k === "ser"; if (pl) pl.pause(); const host = document.createElement("div"); el.querySelector(".pv-pl").replaceChildren(host); pl = player(host, el, { dur: ser ? 8 : 4, hold: 2, draw, still: ser ? 3.5 : 1.5, label: "Steps sent", clock: (t) => (ser ? `step ${Math.min(8, Math.floor(t))} of 8` : `step ${t >= 3 ? 1 : 0} of 1`) }); };
    pick(el, (k) => { S.k = k; open(); });
    onTall(() => pl.redraw()); open();
  }

  /* =====================================================================
     5. Synchronous and asynchronous: the baud-rate error
     ===================================================================== */
  function mountSync(el, sec) {
    const S = { k: "async", e: 2 };
    el.innerHTML = `<div class="pv">${chips("Timing", [["sync", "Synchronous (with a clock)"], ["async", "Asynchronous (UART)"]], S.k)}
      <div class="slider-field"><label for="${sec.id}-e">Receiver's timing error: <strong class="ev"></strong></label><input type="range" id="${sec.id}-e" min="-10" max="10" step="0.5" value="2"></div>
      <figure class="scene-box"><div class="c8-d"></div></figure><div class="out" aria-live="polite"></div></div>`;
    const DATA = [1, 0, 1, 0, 1, 0, 1, 0];                       // 'U' = 0x55, least significant bit first
    const paint = () => {
      const v = tall(), W = v ? 340 : 720, sy = S.k === "sync", frame = sy ? DATA : [0, ...DATA, 1], n = frame.length;
      el.querySelector(".slider-field").hidden = sy;
      el.querySelector(".ev").textContent = `${S.e > 0 ? "+" : S.e < 0 ? "−" : ""}${Math.abs(S.e)} %`;
      const x0 = v ? 16 : 84, bw = (W - x0 - (v ? 14 : 34)) / (n + (sy ? 0 : 1)), X = (b) => x0 + (b + (sy ? 0 : 0.6)) * bw, hi = 52, lo = 92;
      const wave = (bits, h, l, half) => { let p = `M${x0},${half ? l : h}H${X(0)}`; bits.forEach((b, i) => { p += `V${b ? h : l}H${X(i + 1)}`; }); return p + (half ? "" : `V${h}H${W - 8}`); };
      let s = T(v ? x0 : 8, v ? 20 : 76, v ? "Data wire" : "Data", "start", "ta"), bad = 0, got = [];
      s += `<path class="wave" d="${wave(frame, hi, lo, sy)}"/>`;
      frame.forEach((b, i) => { const lab = sy ? b : i === 0 ? "start" : i === 9 ? "stop" : b; s += T((X(i) + X(i + 1)) / 2, 42, lab, "middle", !sy && (i === 0 || i === 9) ? "tb" : "mono"); });
      if (sy) {
        let p = `M${x0},182`; frame.forEach((b, i) => { p += `H${X(i + 0.5)}V142H${X(i + 1)}V182`; });
        s += T(v ? x0 : 8, v ? 130 : 166, v ? "Clock wire" : "Clock", "start", "tc") + `<path class="wave clk" d="${p}"/>`;
        frame.forEach((b, i) => { const x = X(i + 0.5); s += `<line class="samp" x1="${x}" x2="${x}" y1="52" y2="182"/><circle class="sd" cx="${x}" cy="${b ? hi : lo}" r="4.5"/>`; got.push(b); });
      } else {
        for (let i = 0; i < 10; i++) {
          const pos = (i + 0.5) * (1 + S.e / 100), idx = Math.floor(pos), r = idx >= 10 ? 1 : frame[idx], no = r !== frame[i];
          if (i > 0 && i < 9) { got.push(r); if (no) bad++; }
          if (i === 9 && no) bad++;
          const x = X(pos); s += `<line class="samp${no ? " no" : ""}" x1="${x}" x2="${x}" y1="${r ? hi : lo}" y2="126"/><circle class="sd${no ? " no" : ""}" cx="${x}" cy="${r ? hi : lo}" r="4.5"/>` + T(x, 144, i === 0 ? "▲" : r, "middle", no ? "bad-t" : "mono");
        }
        s += T(W / 2, 168, "dashed lines: when the receiver reads the wire", "middle", "small");
      }
      el.querySelector(".c8-d").innerHTML = scene(W, sy ? 194 : 178, sy ? "Data and clock waveforms; the receiver reads the data at each rising clock edge" : "A UART frame and the moments the receiver samples it", s, v ? "tall" : "");
      el.querySelector(".out").innerHTML = sy ? verdict(true, `The sender drives a <strong>clock wire</strong>, and the receiver reads one bit at each rising edge. The two can't drift apart, at any speed. The price is one more wire. I²C and SPI work this way.`)
        : bad ? verdict(false, `The receiver's own timing has slipped by half a bit before the end of the frame, so it <strong>reads the wrong bit</strong>. Received: ${got.join("")}; sent: ${DATA.join("")}.`)
          : verdict(true, `There is <strong>no clock wire</strong>. The falling edge of the start bit (▲) tells the receiver to begin, and it then counts time by itself. With ${Math.abs(S.e)} % error every sample still lands inside the right bit. Find the error where it fails.`);
    };
    pick(el, (k) => { S.k = k; paint(); });
    el.querySelector("input").addEventListener("input", (e) => { S.e = +e.target.value; paint(); });
    onTall(paint); paint();
  }

  /* =====================================================================
     6. UART between two ESP32s: a real bit-by-bit decode, so the wrong baud rate gives real garbage
     ===================================================================== */
  function uartDecode(str, A, B) {
    const bits = []; [...str].forEach((c) => { const k = c.charCodeAt(0); bits.push(0); for (let i = 0; i < 8; i++) bits.push((k >> i) & 1); bits.push(1); });
    const lv = (t) => { const i = Math.floor(t * A + 1e-9); return i < 0 || i >= bits.length ? 1 : bits[i]; }, end = bits.length / A, dt = 1 / (A * 8);
    let t = 0, out = "", guard = 0;
    while (t < end && out.length < 120 && guard++ < 4000) {
      while (t < end && lv(t) === 0 && out.length) t += dt;       // wait for the line to rest at 1 before the next start bit
      while (t < end && lv(t) === 1) t += dt;
      if (t >= end) break;
      if (lv(t + 0.5 / B) === 1) { t += 0.5 / B; continue; }      // too short to be a start bit
      let k = 0; for (let i = 0; i < 8; i++) k |= lv(t + (i + 1.5) / B) << i;
      out += k === 10 || k === 13 || (k > 31 && k < 127) ? String.fromCharCode(k) : "⸮";
      t += 9.5 / B;
    }
    return out;
  }
  function mountUart(el) {
    const S = { w: "cross", g: true, a: 115200, b: 115200 };
    el.innerHTML = `<div class="pv"><div class="c8-ctl"><div class="grp"><span>Data wires</span>${chips("Data wires", [["cross", "TX to RX"], ["same", "TX to TX"]], "cross")}</div>
      <div class="grp"><span>Sender's baud rate</span>${chips("Sender's baud rate", [["9600", "9600"], ["115200", "115200"]], "115200")}</div><div class="grp"><span>Receiver's baud rate</span>${chips("Receiver's baud rate", [["9600", "9600"], ["115200", "115200"]], "115200")}</div>${tog("g", true, "GND joined")}</div>
      <div class="c8-two wide-l"><figure class="scene-box"><div class="c8-d"></div></figure>${monitor("mo", "Receiver's Serial Monitor", "")}</div><div class="out" aria-live="polite"></div></div>`;
    const rows = el.querySelectorAll(".chips-row");
    const paint = () => {
      const v = tall(), W = v ? 340 : 460, bx = v ? 92 : 120, x1 = bx + 6, x2 = W - bx - 6, cr = S.w === "cross";
      let s = espBox(6, 14, bx, 172, v ? "" : "", "") + T(6 + bx / 2, 38, "ESP32 A", "middle", "espt") + T(6 + bx / 2, 55, "sender", "middle", "esps") + espBox(W - bx - 6, 14, bx, 172, "", "") + T(W - 6 - bx / 2, 38, "ESP32 B", "middle", "espt") + T(W - 6 - bx / 2, 55, "receiver", "middle", "esps");
      [["TX 17", 84], ["RX 16", 122], ["GND", 162]].forEach(([n, y]) => { s += T(bx - 2, y + 5, n, "end", "espt") + T(W - bx + 2, y + 5, n, "start", "espt"); });
      const m1 = x1 + 26, m2 = x2 - 26;
      s += cr ? L(`M${x1},84H${m1}L${m2},122H${x2}`, "a") + L(`M${x1},122H${m1}L${m2},84H${x2}`, "b") : L(`M${x1},84H${x2}`, "a") + L(`M${x1},122H${x2}`, "b");
      s += S.g ? L(`M${x1},162H${x2}`, "gnd") : L(`M${x1},162H${x1 + 30}M${x2 - 30},162H${x2}`, "gnd") + T(W / 2, 167, "not joined", "middle", "bad-t");
      el.querySelector(".c8-d").innerHTML = scene(W, 200, `Two ESP32 boards joined by UART: ${cr ? "TX to RX, crossed" : "TX to TX, not crossed"}; GND ${S.g ? "joined" : "not joined"}`, s);
      const mo = el.querySelector(".mo"), vals = [1834, 1841, 1827, 1902, 1896];
      el.querySelector(".mo-b").textContent = `${S.b} baud`;
      const ok = cr && S.g && S.a === S.b;
      mo.className = `mo${ok ? "" : " bad"}`;
      if (!cr) mo.innerHTML = `<span class="dim">(nothing arrives)</span>`;
      else if (!S.g) mo.innerHTML = `<span class="dim">(nothing, or random characters)</span>`;
      else mo.textContent = vals.map((x) => uartDecode(`${x}\r\n`, S.a, S.b).replace(/\r/g, "")).join("");
      el.querySelector(".out").innerHTML = !cr ? verdict(false, `Both boards are talking on one wire, and nobody is listening. <strong>Cross the wires</strong>: A's TX goes to B's RX, and A's RX to B's TX.`)
        : !S.g ? verdict(false, `Each board measures HIGH and LOW against its own GND. With no <strong>common ground</strong> the receiver has nothing to compare with, so the result is unreliable.`)
          : S.a !== S.b ? verdict(false, `The wiring is right, but the receiver reads the wire at the wrong moments. <strong>Strange characters usually mean the baud rates don't match.</strong> The characters above were worked out bit by bit from what the receiver would really sample.`)
            : verdict(true, `<strong>It works.</strong> The wires are crossed, the grounds are joined, and both boards use ${S.a} baud with the same 8N1 frame.`);
    };
    Lab.wireChips(rows[0], (k) => { S.w = k; paint(); });
    Lab.wireChips(rows[1], (k) => { S.a = +k; paint(); });
    Lab.wireChips(rows[2], (k) => { S.b = +k; paint(); });
    el.querySelector("[data-t=g]").addEventListener("click", (e) => { S.g = !S.g; e.currentTarget.setAttribute("aria-pressed", S.g); paint(); });
    onTall(paint); paint();
  }
  const UART_TX = `void setup() {
  // baud, frame, RX pin, TX pin
  Serial2.begin(115200, SERIAL_8N1, 16, 17);
}

void loop() {
  int light = analogRead(36);   // LDR circuit on GPIO36
  Serial2.println(light);       // sent on TX (GPIO17)
  delay(1000);
}`;
  const UART_RX = `void setup() {
  Serial.begin(115200);         // to the PC
  Serial2.begin(115200, SERIAL_8N1, 16, 17);
}

void loop() {
  if (Serial2.available()) {    // has a character arrived?
    Serial.write(Serial2.read());
  }
}`;

  /* =====================================================================
     7. The I²C shared bus
     ===================================================================== */
  const DEV = { lcd: ["LCD display", 0x27], t1: ["Temperature sensor 1", 0x48], t2: ["Temperature sensor 2", 0x48], bme: ["Humidity sensor", 0x76], rtc: ["Clock chip", 0x68] };
  const hx = (a) => a.toString(16).toUpperCase();
  function mountI2c(el) {
    const S = { on: { lcd: true, t1: true, t2: false, bme: false, rtc: false }, a2: 0x48, pu: true, scan: false };
    el.innerHTML = `<div class="pv"><p class="small-note">Tap the devices to connect or remove them.</p><div class="c8-ctl">${Object.entries(DEV).map(([k, v]) => tog(k, S.on[k], v[0])).join("")}</div>
      <div class="c8-ctl">${tog("pu", true, "Pull-up resistors")}<div class="grp a2g"><span>Sensor 2's address</span>${chips("Sensor 2's address", [["72", "0x48"], ["73", "0x49"]], "72")}</div></div>
      <figure class="scene-box"><div class="c8-d"></div></figure>
      <div class="c8-two"><div><button type="button" class="btn" data-scan>Scan the bus</button><div class="out" aria-live="polite"></div></div>${monitor("mo", "Serial Monitor", "115200 baud")}</div></div>`;
    const addr = (k) => (k === "t2" ? S.a2 : DEV[k][1]), list = () => Object.keys(DEV).filter((k) => S.on[k]);
    const paint = () => {
      const ks = list(), v = tall(), clash = S.on.t1 && S.on.t2 && S.a2 === 0x48;
      el.querySelector(".a2g").hidden = !S.on.t2;
      let s, W, H;
      if (v) {
        W = 340; H = 112 + Math.max(1, ks.length) * 62;
        const yb = H - 14;
        s = espBox(8, 10, 120, 46, "ESP32", "controller") + L(`M40,56V${yb}`, `a${S.pu ? "" : " dash"}`) + L(`M62,56V${yb}`, `b${S.pu ? "" : " dash"}`) + T(34, 78, "SDA", "end", "ta") + T(68, 78, "SCL", "start", "tb");
        s += S.pu ? T(142, 30, "3.3 V through", "start", "small") + T(142, 46, "pull-up resistors", "start", "small") : T(142, 38, "no pull-ups", "start", "bad-t");
        ks.forEach((k, i) => { const y = 92 + i * 62, bad = clash && (k === "t1" || k === "t2"); s += L(`M40,${y + 16}H130`, "a") + L(`M62,${y + 32}H130`, "b") + `<circle class="dot" cx="40" cy="${y + 16}" r="3.5"/><circle class="dot" cx="62" cy="${y + 32}" r="3.5"/>` + rect(130, y, 202, 48, `box${bad ? " bad" : ""}`) + T(231, y + 20, DEV[k][0], "middle", "tt") + T(231, y + 38, `0x${hx(addr(k))}`, "middle", bad ? "bad-t" : "mono"); });
      } else {
        W = 760; H = 226;
        const n = Math.max(1, ks.length), bw = Math.min(150, (W - 150 - 8 * n) / n), gap = 8;
        s = espBox(8, 30, 110, 76, "ESP32", "controller") + L(`M118,52H${W - 10}`, `a${S.pu ? "" : " dash"}`) + L(`M118,84H${W - 10}`, `b${S.pu ? "" : " dash"}`) + T(124, 46, "SDA", "start", "ta") + T(124, 78, "SCL", "start", "tb") + T(W - 12, 22, S.pu ? "both lines held at 3.3 V by pull-up resistors" : "no pull-up resistors", "end", S.pu ? "small" : "bad-t");
        ks.forEach((k, i) => { const x = 150 + i * (bw + gap), c = x + bw / 2, bad = clash && (k === "t1" || k === "t2"), nm = DEV[k][0].split(" "); const l2 = nm.length > 2 ? [nm[0], nm.slice(1).join(" ")] : nm;
          s += L(`M${c - 12},52V140`, "a") + L(`M${c + 12},84V140`, "b") + `<circle class="dot" cx="${c - 12}" cy="52" r="3.5"/><circle class="dot" cx="${c + 12}" cy="84" r="3.5"/>` + rect(x, 140, bw, 78, `box${bad ? " bad" : ""}`) + T(c, 161, l2[0], "middle", "tt") + T(c, 178, l2[1] || "", "middle", "tt") + T(c, 203, `0x${hx(addr(k))}`, "middle", bad ? "bad-t" : "mono"); });
      }
      if (!ks.length) s += T(v ? 220 : 400, v ? 120 : 180, "No devices connected", "middle", "small");
      el.querySelector(".c8-d").innerHTML = scene(W, H, `I²C bus with ${ks.length} device${ks.length === 1 ? "" : "s"}: ${ks.map((k) => `${DEV[k][0]} at 0x${hx(addr(k))}`).join(", ")}`, s, v ? "tall" : "");
      const mo = el.querySelector(".mo"), found = S.pu ? [...new Set(ks.map(addr))].sort((a, b) => a - b) : [];
      mo.className = `mo${S.scan && !S.pu ? " bad" : ""}`;
      mo.innerHTML = !S.scan ? `<span class="dim">(press Scan the bus)</span>` : found.length ? found.map((a) => `${hx(a)}   <span class="dim">= ${a} in decimal</span>`).join("\n") : `<span class="dim">(no address answers)</span>`;
      el.querySelector(".out").innerHTML = !S.pu ? verdict(false, `I²C devices can only pull a line LOW. Without <strong>pull-up resistors</strong> nothing brings it back to HIGH, so no message gets through.`)
        : clash ? verdict(false, `<strong>Address clash.</strong> Two sensors both answer to 0x48, so the scan shows one address and their readings get mixed. Change sensor 2's address with its address pins.`)
          : verdict(true, `${ks.length} device${ks.length === 1 ? "" : "s"}, still only <strong>2 signal wires</strong>. The ESP32 starts each message with an address, and only the device with that address replies.`);
    };
    el.addEventListener("click", (e) => {
      const b = e.target.closest(".c8-tog"), k = b && b.dataset.t;
      if (k) { if (k === "pu") S.pu = !S.pu; else S.on[k] = !S.on[k]; b.setAttribute("aria-pressed", k === "pu" ? S.pu : S.on[k]); S.scan = false; paint(); }
      if (e.target.closest("[data-scan]")) { S.scan = true; paint(); }
    });
    Lab.wireChips(el.querySelector(".chips-row"), (k) => { S.a2 = +k; S.scan = false; paint(); });
    onTall(paint); paint();
  }
  const I2C_SCAN = `#include <Wire.h>

void setup() {
  Serial.begin(115200);
  Wire.begin(21, 22);                  // SDA, SCL
  for (int a = 8; a < 120; a++) {      // try every address
    Wire.beginTransmission(a);
    if (Wire.endTransmission() == 0)   // 0 = a device answered
      Serial.println(a, HEX);
  }
}

void loop() {}`;

  /* =====================================================================
     8. SPI chip select
     ===================================================================== */
  function mountSpi(el) {
    const N = ["Light sensor", "SD card", "Display"], S = { low: [true, false, false] };
    el.innerHTML = `<div class="pv"><p class="small-note">Tap a chip-select line to change it.</p><div class="c8-ctl">${N.map((n, i) => `<button type="button" class="c8-tog" data-i="${i}" aria-pressed="${S.low[i]}"><i aria-hidden="true"></i><span></span></button>`).join("")}</div><figure class="scene-box"><div class="c8-d"></div></figure><div class="out" aria-live="polite"></div></div>`;
    const paint = () => {
      const v = tall(), n = S.low.filter(Boolean).length;
      el.querySelectorAll("[data-i]").forEach((b, i) => { b.setAttribute("aria-pressed", S.low[i]); b.querySelector("span").textContent = `CS${i + 1} ${S.low[i] ? "LOW" : "HIGH"}`; });
      const W = v ? 340 : 720, H = 296, ex = v ? 84 : 130, dx = v ? 218 : 520, dw = v ? 116 : 190, bus = v ? [112, 128, 144] : [210, 240, 270], cls = ["c", "a", "b"], nm = ["SCLK", "MOSI", "MISO"];
      let s = espBox(6, 12, ex, 272, "", "") + T(6 + ex / 2, 34, "ESP32", "middle", "espt");
      nm.forEach((t, i) => { const y = 64 + i * 26; s += T(ex - 2, y + 5, t, "end", "espt") + L(`M${ex + 6},${y}H${bus[i]}M${bus[i]},${34 + i * 14}V${218 + i * 14}`, cls[i]); });
      N.forEach((t, i) => {
        const y = 20 + i * 92, on = S.low[i], cy = 166 + i * 34;
        s += rect(dx, y, dw, 76, `box${on ? (n > 1 ? " bad" : " on") : " off"}`) + T(dx + dw / 2, y + 24, t, "middle", "tt") + T(dx + dw / 2, y + 66, on ? "selected" : "ignores the bus", "middle", on ? "ta" : "small");
        bus.forEach((bx, j) => { const yy = y + 14 + j * 14; s += L(`M${bx},${yy}H${dx}`, cls[j] + (on ? "" : " dim")) + `<circle class="dot" cx="${bx}" cy="${yy}" r="2.6"/>`; });
        const tx = (v ? 162 : 320) + i * (v ? 13 : 44);
        s += T(ex - 2, cy + 5, `CS${i + 1}`, "end", "espt") + L(`M${ex + 6},${cy}H${tx}V${y + 60}H${dx}`, "d" + (on ? "" : " dim")) + T(dx + 6, y + 48, "", "start");
      });
      el.querySelector(".c8-d").innerHTML = scene(W, H, `SPI bus with three devices sharing SCLK, MOSI and MISO. ${N.map((t, i) => `${t}: CS${i + 1} ${S.low[i] ? "LOW" : "HIGH"}`).join("; ")}`, s, v ? "tall" : "");
      el.querySelector(".out").innerHTML = n === 1 ? verdict(true, `<strong>CS${S.low.indexOf(true) + 1} is LOW</strong>, so only the ${N[S.low.indexOf(true)].replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())} listens and replies. The others share the same clock and data lines but ignore them.`)
        : n === 0 ? verdict(true, `All chip-select lines are HIGH, so <strong>no device is selected</strong>. This is the resting state between messages.`)
          : verdict(false, `<strong>${n} devices are selected at once.</strong> They all drive the MISO line together, so the ESP32 reads nonsense. Only one CS line should be LOW at a time.`);
    };
    el.addEventListener("click", (e) => { const b = e.target.closest("[data-i]"); if (b) { S.low[+b.dataset.i] = !S.low[+b.dataset.i]; paint(); } });
    onTall(paint); paint();
  }
  const SPI_CODE = `#include <SPI.h>

void setup() {
  Serial.begin(115200);
  SPI.begin(18, 19, 23, 5);       // SCLK, MISO, MOSI, CS
  pinMode(5, OUTPUT);
  digitalWrite(5, HIGH);          // not selected
}

void loop() {
  SPI.beginTransaction(SPISettings(1000000, MSBFIRST, SPI_MODE0));
  digitalWrite(5, LOW);           // select the device
  byte data = SPI.transfer(0x00); // send a byte, receive a byte
  digitalWrite(5, HIGH);          // release it
  SPI.endTransaction();
  Serial.println(data);
  delay(1000);
}`;

  /* =====================================================================
     9. How many wires? and which interface?
     ===================================================================== */
  function mountWires(el, sec) {
    const S = { n: 3 };
    el.innerHTML = `<div class="pv"><div class="slider-field"><label for="${sec.id}-n">Number of devices: <strong class="nv"></strong></label><input type="range" id="${sec.id}-n" min="1" max="8" step="1" value="3"></div><figure class="scene-box"><div class="c8-d"></div></figure><p class="pv-read"></p></div>
      ${table(["", "UART", "I²C", "SPI"], [["Timing", "Asynchronous", "Synchronous", "Synchronous"], ["Signal wires", "TX, RX", "SDA, SCL", "SCLK, MOSI, MISO, CS"], ["Picks a device by", "Its own pair of wires", "Address", "Chip select (CS)"], ["Both ways at once?", "Yes (full duplex)", "No (half duplex)", "Yes (full duplex)"], ["Common use", "GPS module, PC link", "Temperature sensor, small display", "SD card, light sensor"]])}
      <h4 class="sub-h">Quick Check: Which Interface?</h4><div class="qz"></div>`;
    const paint = () => {
      const n = S.n, v = tall(), W = v ? 340 : 640, run = (f) => (n < 4 ? Array.from({ length: n }, (_, i) => f(i + 1)).join(", ") : `${f(1)} … ${f(n)}`), R = [["UART", 2 * n, "c8-b u", run((i) => `TX${i}, RX${i}`)], ["I²C", 2, "c8-b", "SDA, SCL (shared by all)"], ["SPI", 3 + n, "c8-b s", `SCLK, MOSI, MISO + ${run((i) => `CS${i}`)}`]], x0 = 52, u = (W - x0 - (v ? 30 : 190)) / 16;
      el.querySelector(".nv").textContent = n;
      let s = ""; R.forEach(([t, k, c, why], i) => { const y = 10 + i * (v ? 56 : 42); s += T(x0 - 8, y + 20, t, "end", "tt") + `<rect class="${c}" x="${x0}" y="${y}" width="${k * u}" height="28" rx="4"/>` + T(x0 + k * u + 8, y + 20, k, "start", "tt") + (v ? T(x0, y + 44, why, "start", "small") : T(x0 + k * u + 32, y + 19, why, "start", "small")); });
      el.querySelector(".c8-d").innerHTML = scene(W, v ? 176 : 134, `Signal wires for ${n} devices: UART ${2 * n}, I²C 2, SPI ${3 + n}`, s, v ? "tall" : "");
      el.querySelector(".pv-read").innerHTML = `For <strong>${n} device${n > 1 ? "s" : ""}</strong>: UART needs 2 × ${n} = ${2 * n} wires, I²C needs 2, and SPI needs 3 + ${n} = ${3 + n}. ${n > 3 ? "The ESP32 has only 3 UARTs, so it can't join this many devices by UART." : "Power and GND wires are extra."}`;
    };
    el.querySelector("input").addEventListener("input", (e) => { S.n = +e.target.value; paint(); });
    onTall(paint); paint();
    quiz(el.querySelector(".qz"), BUS_QUIZ);
  }
  const BUS_QUIZ = [
    { q: "Three sensors must share only two signal wires. Which interface fits best?", opts: ["UART", "I²C", "SPI"], a: 1, why: "I²C shares SDA and SCL, and each sensor has its own address." },
    { q: "A data logger must write a lot of data quickly to an SD card.", opts: ["UART", "I²C", "SPI"], a: 2, why: "SPI has the fastest clock of the three and full-duplex data lines. SD cards support it directly." },
    { q: "A GPS module sends lines of text on one wire, with no clock.", opts: ["UART", "I²C", "SPI"], a: 0, why: "No clock wire and a set baud rate: that's UART." },
    { q: "An I²C scan shows only 48, but two identical sensors are connected. What's the likely cause?", opts: ["Both sensors use address 0x48", "The baud rates don't match", "Both CS lines are LOW"], a: 0, why: "Both answer to the same address, so the scan can't tell them apart. Change one address. (Baud rates belong to UART, and CS lines to SPI.)" },
    { q: "On an SPI bus, how does the ESP32 choose which device to talk to?", opts: ["It sends the device's address", "It pulls that device's CS line LOW", "It changes the baud rate"], a: 1, why: "Each device has its own chip-select line, usually active LOW." }
  ];

  /* =====================================================================
     10. Bluetooth and WiFi
     ===================================================================== */
  const lightAt = (i) => Math.round(1850 + 160 * Math.sin(i / 2.2) + 35 * Math.sin(i * 1.9));
  function mountBt(el, sec) {
    const S = { d: 4, net: true };
    el.innerHTML = `<div class="pv"><div class="c8-ctl">${tog("net", true, "Internet on")}</div><div class="slider-field"><label for="${sec.id}-d">Distance to the phone: <strong class="dv"></strong></label><input type="range" id="${sec.id}-d" min="1" max="40" step="1" value="4"></div>
      <div class="c8-two"><figure class="scene-box"><div class="c8-d"></div></figure><div class="c8-phone" role="img" aria-label="Phone app listing the light readings received by Bluetooth"><h4>ESP32_Light</h4><p class="st"></p><ul></ul></div></div><div class="pv-pl"></div><div class="out" aria-live="polite"></div></div>`;
    let last = -1;
    const ok = () => S.d <= 15;
    const draw = (t) => {
      const c = ok(), i = Math.floor(t), px = 170 + (S.d / 40) * 150;
      let s = espBox(8, 60, 110, 70, "ESP32", "sends") + rect(px, 52, 46, 86, c ? "box on" : "box off", 8) + T(px + 23, 99, "phone", "middle", "small");
      for (let k = 0; k < 3; k++) { const f = (t * 0.8 + k / 3) % 1, x = 126 + f * Math.max(10, px - 140), r = 8 + f * 18; s += `<path class="arc${c ? "" : " off"}" style="opacity:${((c ? 1 : 0.4) * (1 - f * 0.7)).toFixed(2)}" d="M${x},${95 - r}q${r * 0.7},${r} 0,${2 * r}"/>`; }
      s += T(190, 166, `${S.d} m`, "middle", c ? "ta" : "bad-t") + rect(128, 8, 124, 30, S.net ? "box" : "box off", 15) + T(190, 28, S.net ? "internet" : "no internet", "middle", S.net ? "small" : "bad-t");
      el.querySelector(".c8-d").innerHTML = scene(380, 180, `ESP32 sending to a phone ${S.d} metres away by Bluetooth`, s);
      if (i !== last) { last = i; el.querySelector("ul").innerHTML = c ? Array.from({ length: 5 }, (_, k) => `<li>${lightAt(i - k + 10)}</li>`).join("") : `<li>No connection</li>`; }
    };
    const pl = player(el.querySelector(".pv-pl"), el, { dur: 20, hold: 0, draw, still: 6, label: "Animation position" });
    const say = () => {
      last = -1; el.querySelector(".dv").textContent = `${S.d} m`; el.querySelector(".st").textContent = ok() ? "● Connected" : "○ Not connected";
      el.querySelector(".out").innerHTML = !ok() ? verdict(false, `<strong>Out of range.</strong> Bluetooth is for nearby devices. This simulation stops at 15 m; the real distance depends on walls, the antenna and the phone.`)
        : S.net ? verdict(true, `A new reading reaches the phone every second. Now turn the internet off.`) : verdict(true, `<strong>Nothing changes.</strong> The phone and the ESP32 are paired directly, so Bluetooth needs no router and no internet.`);
      pl.redraw();
    };
    el.querySelector("input[id]").addEventListener("input", (e) => { S.d = +e.target.value; say(); });
    el.querySelector("[data-t=net]").addEventListener("click", (e) => { S.net = !S.net; const b = e.currentTarget; b.setAttribute("aria-pressed", S.net); b.lastChild.textContent = S.net ? "Internet on" : "Internet off"; say(); });
    say();
  }
  const BT_CODE = `#include <BluetoothSerial.h>
BluetoothSerial SerialBT;

void setup() {
  SerialBT.begin("ESP32_Light");   // the name the phone sees
}

void loop() {
  int light = analogRead(36);
  SerialBT.println(light);         // to the paired phone app
  delay(1000);
}`;

  function mountWifi(el) {
    const S = { r: true, n: true };
    el.innerHTML = `<div class="pv"><div class="c8-ctl">${tog("r", true, "Router on")}${tog("n", true, "Internet on")}</div><figure class="scene-box"><div class="c8-d"></div></figure><div class="res"></div><div class="out" aria-live="polite"></div></div>`;
    const paint = () => {
      const v = tall(), cloud = S.r && S.n, X = (ok, x, y) => (ok ? "" : `<path class="cut" d="M${x - 8},${y - 8}l16,16M${x + 8},${y - 8}l-16,16"/>`);
      let s;
      if (v) {
        s = espBox(20, 10, 130, 54, "ESP32", "hosts a page") + rect(190, 10, 130, 54, S.r ? "box on" : "box off") + T(255, 33, "Laptop", "middle", "tt") + T(255, 51, "same network", "middle", "small");
        s += L("M85,64V118", S.r ? "a" : "dim") + L("M255,64V118", S.r ? "a" : "dim") + rect(60, 118, 220, 48, S.r ? "box on" : "box bad") + T(170, 147, S.r ? "Router" : "Router: off", "middle", "tt") + X(S.r, 85, 91) + X(S.r, 255, 91);
        s += L("M170,166V220", cloud ? "a" : "dim") + X(cloud, 170, 193) + rect(60, 220, 220, 54, cloud ? "box on" : "box off") + T(170, 243, "Cloud dashboard", "middle", "tt") + T(170, 261, "through the internet", "middle", "small");
      } else {
        s = espBox(10, 20, 140, 62, "ESP32", "hosts a page") + rect(10, 112, 140, 62, S.r ? "box on" : "box off") + T(80, 139, "Laptop", "middle", "tt") + T(80, 157, "same network", "middle", "small");
        s += L("M150,51H260L290,82", S.r ? "a" : "dim") + L("M150,143H260L290,112", S.r ? "a" : "dim") + X(S.r, 220, 51) + X(S.r, 220, 143) + rect(290, 66, 130, 62, S.r ? "box on" : "box bad") + T(355, 102, S.r ? "Router" : "Router: off", "middle", "tt");
        s += L("M420,97H540", cloud ? "a" : "dim") + X(cloud, 480, 97) + T(480, 78, "internet", "middle", "small") + rect(540, 66, 170, 62, cloud ? "box on" : "box off") + T(625, 93, "Cloud dashboard", "middle", "tt") + T(625, 112, "anywhere", "middle", "small");
      }
      el.querySelector(".c8-d").innerHTML = scene(v ? 340 : 720, v ? 284 : 194, `ESP32 and a laptop joined by a router ${S.r ? "that is on" : "that is off"}; internet ${S.n ? "on" : "off"}`, s, v ? "tall" : "");
      el.querySelector(".res").innerHTML = `<div class="c8-ro"><div${S.r ? "" : ' class="alarm"'}><span>WiFi.status()</span><b>${S.r ? "WL_CONNECTED" : "not connected"}</b></div><div${S.r ? "" : ' class="alarm"'}><span>Webpage on the laptop</span><b>${S.r ? "Works" : "Fails"}</b></div><div${cloud ? "" : ' class="alarm"'}><span>Cloud dashboard</span><b>${cloud ? "Updates" : "Stops updating"}</b></div></div>`;
      el.querySelector(".out").innerHTML = !S.r ? verdict(false, `No router, no network: both the local webpage and the cloud stop. The ESP32 itself still runs, and so does anything wired to it.`)
        : !S.n ? verdict(false, `<strong>Connected to WiFi doesn't mean connected to the internet.</strong> The ESP32 still reports WL_CONNECTED and the laptop still opens its page, but the cloud gets nothing. Check each upload's reply as well.`)
          : verdict(true, `Everything works. Turn off the internet first, then the router, and compare what stops.`);
    };
    el.addEventListener("click", (e) => { const b = e.target.closest(".c8-tog"); if (!b) return; const k = b.dataset.t; S[k] = !S[k]; b.setAttribute("aria-pressed", S[k]); b.lastChild.textContent = `${k === "r" ? "Router" : "Internet"} ${S[k] ? "on" : "off"}`; paint(); });
    onTall(paint); paint();
  }
  const WIFI_CODE = `#include <WiFi.h>

void setup() {
  Serial.begin(115200);
  WiFi.mode(WIFI_STA);                 // join a router
  WiFi.begin("YOUR_WIFI", "YOUR_PASSWORD");
  WiFi.setAutoReconnect(true);         // rejoin by itself
}

void loop() {
  if (WiFi.status() == WL_CONNECTED)
    Serial.println(WiFi.localIP());    // the board's address
  delay(1000);
}`;
  const AIR_QUIZ = [
    { q: "A technician standing beside a pump wants to see its readings on a phone. There is no router on site.", opts: ["Bluetooth", "WiFi and the cloud"], a: 0, why: "The phone is nearby and Bluetooth needs no router." },
    { q: "A farm manager wants to check the same readings from another state.", opts: ["Bluetooth", "WiFi and the cloud"], a: 1, why: "Remote access needs the internet. The readings are uploaded and the manager opens the dashboard anywhere." },
    { q: "WiFi.status() returns WL_CONNECTED. What does that prove?", opts: ["The cloud has received the data", "The ESP32 has joined the router's network", "The internet is working"], a: 1, why: "It only shows the link to the access point. Internet and cloud need their own check." },
    { q: "Which needs an app that supports the Serial Port Profile (SPP)?", opts: ["Bluetooth Classic, as used by BluetoothSerial", "BLE", "WiFi"], a: 0, why: "BluetoothSerial uses Bluetooth Classic with SPP, which acts like a wireless serial cable. BLE works differently and needs other code." }
  ];

  /* =====================================================================
     11. When WiFi fails: a river-level station
     ===================================================================== */
  const DANGER = 2.2, CAP = 24;
  const river = (k) => 1.62 + 0.82 * Math.sin((k - 4) / 8.5) + 0.1 * Math.sin(k / 1.7);
  function mountOffline(el) {
    let S, timer = 0, seen = false, want = !reduceMotion;
    const fresh = (mode) => ({ mode, up: true, k: 0, hist: [], buf: [], cloud: [], now: river(0), siren: false, missed: 0, lost: 0, peak: 0, back: 0 });
    el.innerHTML = `<div class="pv">${chips("Program design", [["good", "Keeps measuring"], ["block", "Waits for WiFi"]], "good")}
      <div class="c8-btns"><button type="button" class="btn cutb" data-a="wifi"></button><button type="button" class="btn ghost" data-a="run"></button><button type="button" class="btn ghost" data-a="step">One reading</button><button type="button" class="btn ghost" data-a="again">Start again</button></div>
      <div class="pv-graph"></div><ul class="c8-leg"><li><i class="l-real"></i>real river level</li><li><i class="l-cloud"></i>in the cloud</li><li><i class="l-buf"></i>waiting in the ESP32</li><li><i class="l-off"></i>WiFi is off</li></ul>
      <div class="ro"></div><p class="c8-buf-h"></p><div class="c8-buf" aria-hidden="true"></div><div class="out" aria-live="polite"></div></div>`;
    const q = (s) => el.querySelector(s);
    const tick = () => {
      S.k++; const lv = river(S.k), works = S.mode === "good" || S.up;
      S.hist.push({ k: S.k, up: S.up });
      if (S.hist.length > 120) S.hist.shift();
      if (works) { S.now = lv; S.siren = lv > DANGER; S.buf.push({ k: S.k, v: lv }); if (S.buf.length > CAP) { S.buf.shift(); S.lost++; } } else S.missed++;
      if (S.up) { for (let i = 0; i < 3 && S.buf.length; i++) S.cloud.push(S.buf.shift()); if (S.cloud.length > 120) S.cloud.splice(0, S.cloud.length - 120); }
      S.peak = Math.max(S.peak, S.buf.length);
      paint();
    };
    const paint = () => {
      const v = tall(), k1 = Math.max(40, S.k), k0 = k1 - 40, W = v ? 340 : 640, A = axes({ W, H: 220, x: [k0, k1], y: [0.5, 3], yt: [1, 1.5, 2, 2.5, 3], yl: "level (m)", xl: "time", l: 46, b: 26 });
      let s = "";
      const gone = []; S.hist.filter((h) => h.k > k0 && !h.up).forEach((h) => { const g = gone[gone.length - 1]; if (g && g[1] === h.k - 1) g[1] = h.k; else gone.push([h.k - 1, h.k]); });
      gone.forEach(([a, b]) => { s += `<rect class="c8-off" x="${A.X(a)}" y="${A.t}" width="${A.X(b) - A.X(a)}" height="${A.ph}"/>`; });
      s += A.s + `<line class="c8-th" x1="${A.X(k0)}" x2="${A.X(k1)}" y1="${A.Y(DANGER)}" y2="${A.Y(DANGER)}"/>` + T(A.l + 6, A.Y(DANGER) - 5, "danger level 2.2 m", "start", "axis");
      if (S.k > k0) s += poly(curve(A, river, k0, S.k, 90), "c8-true");
      S.cloud.filter((c) => c.k >= k0).forEach((c) => { s += `<circle class="c8-cl" cx="${A.X(c.k).toFixed(1)}" cy="${A.Y(c.v).toFixed(1)}" r="3.4"/>`; });
      S.buf.filter((c) => c.k >= k0).forEach((c) => { s += `<circle class="c8-bf" cx="${A.X(c.k).toFixed(1)}" cy="${A.Y(c.v).toFixed(1)}" r="3.6"/>`; });
      q(".pv-graph").innerHTML = svg(W, 220, "River level against time, with the readings that reached the cloud", s);
      const lastC = S.cloud[S.cloud.length - 1], age = lastC ? S.k - lastC.k : 0, real = river(S.k);
      q(".ro").innerHTML = `<div class="c8-ro"><div><span>River now</span><b>${real.toFixed(2)} m</b></div><div${S.siren ? ' class="alarm"' : ""}><span>Siren at the river</span><b>${S.siren ? "ON" : "off"}</b></div><div${age > 1 ? ' class="stale"' : ""}><span>Cloud dashboard shows</span><b>${lastC ? `${lastC.v.toFixed(2)} m` : "–"}</b>${age > 1 ? `<span>${age} readings old</span>` : ""}</div><div${S.missed ? ' class="stale"' : ""}><span>Readings never taken</span><b>${S.missed}</b></div></div>`;
      q(".c8-buf-h").textContent = `Buffer in the ESP32: ${S.buf.length} of ${CAP}${S.lost ? ` (${S.lost} oldest lost: the buffer was full)` : ""}`;
      q(".c8-buf").innerHTML = Array.from({ length: CAP }, (_, i) => `<i${i < S.buf.length ? ' class="full"' : ""}>${i < S.buf.length ? S.buf[i].v.toFixed(2) : ""}</i>`).join("");
      q("[data-a=wifi]").textContent = S.up ? "Unplug the router" : "Plug it back in";
      q("[data-a=run]").textContent = timer ? "Pause" : "Run";
      const msg = S.mode === "good"
        ? (!S.up ? verdict(true, `<strong>WiFi is off, but the station still works.</strong> It keeps reading the river and controls the siren itself. Each reading waits in the buffer with its time. The dashboard is out of date, so nobody should rely on it alone.`)
          : S.buf.length ? verdict(true, `<strong>WiFi is back.</strong> Saved readings go up, oldest first. Each one is deleted only after the cloud confirms it, so nothing is lost if the link drops again.`)
            : S.peak > 3 ? verdict(true, `<strong>Caught up.</strong> The gap in the cloud's record is filled, because every reading carried its own time.`)
              : verdict(true, `All is well: each reading goes to the cloud at once. Now <strong>unplug the router</strong> and watch the siren and the buffer.`))
        : (!S.up ? verdict(false, `<strong>The program is stuck waiting for WiFi.</strong> No readings are taken and the siren can't change, even if the river passes 2.2 m. ${real > DANGER && !S.siren ? "<strong>The river is above the danger level and the siren is silent.</strong>" : ""}`)
          : S.missed ? verdict(false, `WiFi is back, but <strong>${S.missed} readings were never taken</strong>. Nothing can recover them.`)
            : verdict(true, `While WiFi works, this program looks just as good. Now <strong>unplug the router</strong>.`));
      const o = q(".out"); if (o.dataset.m !== msg) { o.dataset.m = msg; o.innerHTML = msg; }
    };
    const play = () => { if (!timer && seen) { timer = setInterval(tick, 750); paint(); } };
    const stop = () => { if (timer) { clearInterval(timer); timer = 0; paint(); } };
    S = fresh("good"); for (let i = 0; i < 6; i++) tick();
    const again = (m) => { S = fresh(m); for (let i = 0; i < 6; i++) tick(); };
    pick(el, (k) => again(k));
    el.addEventListener("click", (e) => {
      const a = (e.target.closest("[data-a]") || { dataset: {} }).dataset.a;
      if (a === "wifi") { S.up = !S.up; paint(); }
      if (a === "run") { want = !timer; if (want) play(); else stop(); }
      if (a === "step") { want = false; stop(); tick(); }
      if (a === "again") again(S.mode);
    });
    if ("IntersectionObserver" in window) new IntersectionObserver((es) => { seen = es[es.length - 1].isIntersecting; if (seen && want) play(); else if (!seen) stop(); }, { threshold: 0.2 }).observe(el);
    else { seen = true; if (want) play(); }
    document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); else if (want) play(); });
    onTall(paint); paint();
  }
  const STORE_CODE = `// Outline only: readLevel(), saveReading() and uploadOldest()
// are functions you write for your own sensor and cloud.
unsigned long lastRead = 0;

void loop() {
  if (millis() - lastRead >= 10000) {    // every 10 s, WiFi or not
    lastRead = millis();
    float level = readLevel();
    digitalWrite(SIREN, level > 2.2);    // decided on the board
    saveReading(level, lastRead);        // into the buffer
  }
  if (WiFi.status() == WL_CONNECTED)
    uploadOldest();                      // delete it once confirmed
}`;
  const OFF_QUIZ = [
    { q: "An air-quality station in a school loses its internet, and the dashboard stops updating. What should the ESP32 do?", opts: ["Stop measuring until WiFi returns", "Keep measuring, and save the unsent readings", "Send the last good reading again and again"], a: 1, why: "Measuring and the local display don't need WiFi. The saved readings go up later." },
    { q: "When is it safe to delete a saved reading?", opts: ["As soon as it's sent", "After the cloud confirms it was received", "When WiFi reconnects"], a: 1, why: "Sending isn't the same as arriving. Without a confirmation the reading may be lost." },
    { q: "Why save the time with each reading?", opts: ["So late readings go in the right place in the record", "So the buffer uses less memory", "So WiFi reconnects faster"], a: 0, why: "The cloud receives the readings late. The saved time shows when each one was really taken." },
    { q: "Which line can freeze the whole instrument when the router is off?", opts: ["<code>while (WiFi.status() != WL_CONNECTED) {}</code>", "<code>if (WiFi.status() == WL_CONNECTED) upload();</code>", "<code>WiFi.setAutoReconnect(true);</code>"], a: 0, why: "The empty while loop never ends without WiFi, so nothing after it runs." }
  ];

  /* =====================================================================
     Sections
     ===================================================================== */
  const back2 = (id, t) => `<a href="chapter-2.html#${id}">${t}</a>`;
  const whole = (x) => (x !== Math.round(x) ? "Enter a whole number." : "");
  const SECTIONS = [
    { id: "overview", group: "intro", title: "How Does a Reading Reach Your Phone?", toc: "The Big Picture",
      intro: `<p>A measurement is only useful when it reaches someone, or something, that can act on it. <strong>Data transmission</strong> is how it gets there:</p>
        <ol class="tight"><li><strong>Measure</strong>: a sensor produces a reading.</li><li><strong>Process</strong>: the ESP32 reads it and turns it into useful units.</li><li><strong>Transmit</strong>: a display, a phone or the cloud receives it.</li></ol>
        <p>Choose a link and see what changes between the ESP32 and the receiver.</p>`, mount: mountChain },
    { id: "loop", group: "intro", title: "Analog Transmission and the 4–20 mA Loop", toc: "4–20 mA Loop",
      intro: `<p>An analog link sends a <strong>continuous</strong> voltage or current that follows the measured quantity. At the other end, an ADC (${`<a href="chapter-6.html">Chapter 6</a>`}) turns it into a number.</p>
        <p>In factories and water plants the cable may be hundreds of metres long, so the signal is often a <strong>current</strong>: <strong>4 mA</strong> for the lowest reading and <strong>20 mA</strong> for the highest. A resistor at the receiver turns the current into a voltage for the ADC.</p>
        <p>Move the reading, stretch the cable, then cut the wire.</p>`, mount: mountLoop,
      after: `<div class="callout info"><strong>Good to know</strong>With 150 Ω, 4 to 20 mA becomes 0.6 to 3.0 V, which stays safely below the ESP32's 3.3 V limit.</div>` },
    { id: "loopcalc", group: "intro", title: "4–20 mA Calculator", toc: "4–20 mA Calculator",
      intro: `<p>The 16 mA between 4 and 20 is shared evenly over the sensor's range:</p><p class="formula">I = 4 + 16 × (value − lowest) ÷ (highest − lowest)</p><p>The answer is in mA. To go back from a current to the value, undo the steps: take away 4, divide by 16, then multiply by the range.</p>`,
      inputs: [F("m", "sel", "fwd", null, { label: "Work out", options: [["fwd", "the current from the value"], ["rev", "the value from the current"]] }),
        F("lo", "num", 0, null, { unit: "", positive: false, label: "Lowest value (4 mA)", name: "Lowest value" }), F("hi", "num", 5, null, { unit: "", positive: false, label: "Highest value (20 mA)", name: "Highest value" }),
        F("x", "num", 3, null, { unit: "", positive: false, label: "Measured value", name: "Measured value", show: (v) => v.m !== "rev" }), F("i", "num", 13.6, null, { unit: "mA", positive: false, label: "Current", name: "Current", show: (v) => v.m === "rev", validate: (x) => (x < 4 || x > 20 ? "A normal reading is between 4 and 20 mA." : "") })],
      compute(v) {
        const R = v.hi - v.lo;
        if (R <= 0) return { sum: "The highest value must be larger than the lowest.", steps: [], notes: [], x: v.lo, i: 4 };
        if (v.m === "rev") { const x = v.lo + ((v.i - 4) / 16) * R; return { x, i: v.i, sum: `Value = ${num(x)}`, notes: [], steps: [step("Take away the 4 mA that means “lowest”", "I − 4", `= ${num(v.i)} − 4`, `= ${num(v.i - 4)} mA`), step("How far up the range?", "(I − 4) ÷ 16", `= ${num(v.i - 4)} ÷ 16`, `= ${num((v.i - 4) / 16)}`), step("Value", "lowest + fraction × range", `= ${num(v.lo)} + ${num((v.i - 4) / 16)} × ${num(R)}`, `= ${num(x)}`)] }; }
        const f = (v.x - v.lo) / R, i = 4 + 16 * f, out = f < 0 || f > 1;
        return { x: clamp(v.x, v.lo, v.hi), i: clamp(i, 4, 20), sum: out ? "That value is outside the sensor's range." : `I = ${num(i)} mA`, notes: out ? [{ type: "warn", title: "Outside the range", html: `This sensor covers ${num(v.lo)} to ${num(v.hi)}.` }] : [], steps: out ? [] : [step("How far up the range?", "(value − lowest) ÷ (highest − lowest)", `= (${num(v.x)} − ${num(v.lo)}) ÷ ${num(R)}`, `= ${num(f)}`), step("Current", "I = 4 + 16 × fraction", `= 4 + 16 × ${num(f)}`, `I = ${num(i)} mA`)] };
      }, render: loopRender },
    { id: "noise", group: "intro", title: "Analog or Digital: What Does Noise Do?", toc: "Analog vs Digital",
      intro: `<p>Motors, power cables and radio signals all add unwanted voltage, called <strong>noise</strong>, to a wire. Add some and compare the two receivers.</p>`, mount: mountNoise,
      after: table(["", "Analog", "Digital"], [["What's on the wire", "A continuous voltage or current", "Bits: HIGH or LOW"], ["Example", "0 to 3 V sensor signal, 4–20 mA loop", "UART, I²C, SPI, Bluetooth, WiFi"], ["Received by", "Signal conditioning and an ADC", "A digital interface"], ["Effect of noise", "Changes the reading, even a little", "None until it's large, then wrong bits"]]) },

    { id: "serial", group: "basics", title: "Serial and Parallel", toc: "Serial and Parallel",
      intro: `<p>A byte has 8 bits. <strong>Serial</strong> sends them one after another on one data path. <strong>Parallel</strong> sends several at the same time, each on its own wire.</p><p>Open each tab to see the same byte sent both ways.</p>`, mount: mountSerial,
      after: `<p class="explain">Parallel looks faster, but 8 wires need more pins, more space and more cost, and at high speed the bits stop arriving together. Most sensors therefore use serial. A character LCD with 4 or 8 data wires is a common parallel example.</p>` },
    { id: "sync", group: "basics", title: "Synchronous and Asynchronous", toc: "Clock or No Clock",
      intro: `<p>The receiver must know <strong>when</strong> to read each bit. There are two ways:</p><ul class="tight"><li><strong>Synchronous</strong>: a clock wire says “now”.</li><li><strong>Asynchronous</strong>: no clock wire. Both sides agree on the speed beforehand, called the <strong>baud rate</strong>, and each byte begins with a start bit.</li></ul><p>In the asynchronous view, make the receiver's timing wrong and see where it breaks.</p>`, mount: mountSync,
      after: table(["", "Synchronous", "Asynchronous"], [["Timing", "Shared clock wire", "No clock: both use the same baud rate"], ["Start and end of a byte", "Counted by the clock", "Start bit and stop bit"], ["Examples", "I²C, SPI", "UART"], ["Price", "One more wire", "Settings must match on both sides"]]) },

    { id: "uart", group: "wired", title: "UART: Two ESP32s Talking", toc: "UART Link",
      intro: `<p><strong>UART</strong> stands for Universal Asynchronous Receiver-Transmitter. It usually joins <strong>two</strong> devices: TX sends, RX receives, and both can talk at the same time.</p><p>Three things must be right. Break them one at a time and watch the Serial Monitor.</p>`, mount: mountUart,
      after: `<div class="c8-two"><div>${codeBlock(UART_TX, "Sender")}</div><div>${codeBlock(UART_RX, "Receiver")}</div></div>
        <ul class="tight"><li>Connect the sender's TX (GPIO17) to the receiver's RX (GPIO16), and GND to GND.</li><li>Both boards use 3.3 V signals. A 5 V device needs a voltage divider or level shifter before the ESP32's RX pin.</li><li>To see the bits of each character, open the ${back2("uartframe", "UART Frame Viewer")} in Chapter 2.</li></ul>` },
    { id: "uarttime", group: "wired", title: "How Long Does a UART Message Take?", toc: "UART Timing",
      intro: `<p>“9600 8N1” means 9600 baud, <strong>8</strong> data bits, <strong>N</strong>o parity and <strong>1</strong> stop bit. With the start bit, every character costs <strong>10 bits</strong>.</p><p class="formula">time = characters × bits per character ÷ baud rate</p>
        <div class="eg"><span class="eg-h">Example</span>“1834” sent with <code>println</code> is 6 characters, because println adds two more (carriage return and new line).<br>At 9600 baud: 6 × 10 ÷ 9600 = <strong>6.25 ms</strong></div>`,
      inputs: [F("b", "num", 9600, null, { unit: "baud", positive: true, label: "Baud rate", name: "Baud rate" }), F("c", "num", 6, "count the two added by println", { unit: "", positive: true, label: "Characters per message", name: "Characters", validate: whole }),
        F("f", "sel", "10", null, { label: "Frame", options: [["10", "8N1 (10 bits)"], ["11", "8E1: even parity (11 bits)"]] })],
      compute(v) { const n = +v.f, tb = 1 / v.b, tot = v.c * n, t = tot * tb; return { sum: `One message takes ${num(t * 1000)} ms`, notes: [], steps: [step("Bits in the message", "characters × bits per character", `= ${num(v.c)} × ${n}`, `= ${num(tot)} bits`), step("Time for the message", "bits ÷ baud rate", `= ${num(tot)} ÷ ${num(v.b, 6)}`, `= ${num(t * 1000)} ms`), step("Most messages in one second", "1 ÷ time", `= 1 ÷ ${num(t)} s`, `= ${Math.floor(1 / t + 1e-9).toLocaleString("en")}, with no gaps between them`)] }; } },
    { id: "i2c", group: "wired", title: "I²C: Many Devices, Two Wires", toc: "I²C Bus",
      intro: `<p><strong>I²C</strong> stands for Inter-Integrated Circuit. Every device joins the same two wires: <strong>SDA</strong> carries the data and <strong>SCL</strong> carries the clock. The ESP32 is the controller, and it picks a device by its <strong>address</strong>.</p><p>Build a bus, then scan it. Add both temperature sensors and see what goes wrong.</p>`, mount: mountI2c,
      after: `${codeBlock(I2C_SCAN, "I²C scanner")}<ul class="tight"><li>The scanner prints each address in <strong>hexadecimal</strong>: 48 means 0x48, which is 4 × 16 + 8 = 72.</li><li>Use it first whenever an I²C device doesn't respond. It tells you whether the wiring and address are right.</li></ul>` },
    { id: "spi", group: "wired", title: "SPI: One Chip-Select Line Each", toc: "SPI Bus",
      intro: `<p><strong>SPI</strong> stands for Serial Peripheral Interface. <strong>SCLK</strong> is the clock, <strong>MOSI</strong> carries data from the ESP32 to the device, and <strong>MISO</strong> carries data back. All devices share these three. Each device also has its own <strong>CS</strong> (chip select) line, and it listens only while that line is <strong>LOW</strong>.</p>`, mount: mountSpi,
      after: `${codeBlock(SPI_CODE, "SPI: exchange one byte")}<div class="callout info"><strong>Good to know</strong>This sketch shows the pattern only. The speed, mode and command bytes must match the device's datasheet. A read-only sensor may not use MOSI at all.</div>` },
    { id: "wires", group: "wired", title: "Choosing Between UART, I²C and SPI", toc: "Which Interface?",
      intro: `<p>Start with how many devices you have and how many ESP32 pins you can spare.</p>`, mount: mountWires },

    { id: "bt", group: "wireless", title: "Bluetooth: Straight to a Nearby Phone", toc: "Bluetooth",
      intro: `<p>The ESP32 has two kinds of Bluetooth:</p><ul class="tight"><li><strong>Bluetooth Classic</strong> has a Serial Port Profile (SPP) that works like a serial cable without the wire. The sketch below uses it.</li><li><strong>Bluetooth Low Energy (BLE)</strong> sends small amounts of data with very little power. It needs different code.</li></ul><p>Does Bluetooth need the internet? Try it.</p>`, mount: mountBt,
      after: `${codeBlock(BT_CODE, "Bluetooth: send a reading")}<ul class="tight"><li>Compare it with the UART sender: only the object's name changes, from <code>Serial2</code> to <code>SerialBT</code>.</li><li>Pair the phone first, then open an app that supports Bluetooth Classic serial.</li></ul>` },
    { id: "wifi", group: "wireless", title: "WiFi: Local Page or Cloud", toc: "WiFi",
      intro: `<p>With WiFi the ESP32 joins a router, just like your laptop. It can then do two different jobs:</p><ul class="tight"><li><strong>Local</strong>: host a webpage for anyone on the same network.</li><li><strong>Cloud</strong>: upload readings through the internet, to view from anywhere and keep as a history.</li></ul><p>Switch things off and see which job stops.</p>`, mount: mountWifi,
      after: `${codeBlock(WIFI_CODE, "WiFi: join a network")}<p class="explain">For the ESP32's other WiFi modes, see ${back2("wifi", "Wi-Fi and Its Three Modes")} in Chapter 2.</p>` },
    { id: "air", group: "wireless", title: "Bluetooth or WiFi?", toc: "Which Wireless?",
      mount(el) { el.innerHTML = table(["", "Bluetooth", "WiFi"], [["Typical use", "A phone app nearby", "A local webpage or the cloud"], ["Needs", "A paired phone", "A router or access point"], ["Needs the internet?", "No", "Only for the cloud"], ["If the router fails", "Keeps working", "Stops until it reconnects"]]) + `<h4 class="sub-h">Quick Check: Which Link?</h4><div class="qz"></div>`; quiz(el.querySelector(".qz"), AIR_QUIZ); } },

    { id: "nofail", group: "offline", title: "A River-Level Station Loses Its WiFi", toc: "Try It",
      intro: `<p>This ESP32 measures the level of a river, sounds a siren above <strong>2.2 m</strong>, and sends each reading to a cloud dashboard.</p><p>Unplug the router, let the river rise, then plug it back in. After that, try the same thing with the second program.</p>`, mount: mountOffline },
    { id: "rules", group: "offline", title: "Three Rules for a Reliable Instrument", toc: "Three Rules",
      intro: `<ol class="tight"><li><strong>Decide locally.</strong> The ESP32 compares the reading and drives the siren, LED or display itself. The cloud only gets a copy.</li><li><strong>Never wait for WiFi.</strong> Check the connection, and carry on if it isn't there.</li><li><strong>Store, then forward.</strong> Save each unsent reading with its time. Upload it when WiFi returns, and delete it only after the cloud confirms.</li></ol>`,
      mount(el) { el.innerHTML = `${codeBlock(STORE_CODE, "The shape of a reliable loop()")}<h4 class="sub-h">Quick Check: When the Network Fails</h4><div class="qz"></div>`; quiz(el.querySelector(".qz"), OFF_QUIZ); } },
    { id: "bufsize", group: "offline", title: "How Big Must the Buffer Be?", toc: "Buffer Size",
      intro: `<p>The buffer must hold every reading taken during the longest outage you expect.</p><p class="formula">readings = outage time ÷ time between readings</p><p class="formula">memory = readings × bytes per reading</p>`,
      inputs: [F("o", "num", 30, null, { unit: "min", positive: true, label: "Longest outage", name: "Outage" }), F("s", "num", 10, null, { unit: "s", positive: true, label: "Time between readings", name: "Time between readings" }), F("b", "num", 12, "e.g. 8 for the time, 4 for the value", { unit: "bytes", positive: true, label: "Bytes per reading", name: "Bytes", validate: whole })],
      compute(v) { const n = Math.ceil((v.o * 60) / v.s - 1e-9), m = n * v.b, big = m > 100000; return { sum: `${n.toLocaleString("en")} readings, ${m.toLocaleString("en")} bytes`, notes: big ? [{ type: "warn", title: "Too big for SRAM", html: "The ESP32 has 520 KB of SRAM, and a program using WiFi leaves much less free. Save this much to flash or an SD card, which also keeps it if the power fails." }] : [{ type: "info", title: "Good to know", html: "This fits in SRAM. But SRAM is cleared when the power goes off, so use flash or an SD card if the readings must survive a power cut." }], steps: [step("Outage in seconds", "minutes × 60", `= ${num(v.o)} × 60`, `= ${num(v.o * 60, 6)} s`), step("Readings to save", "outage ÷ time between readings", `= ${num(v.o * 60, 6)} ÷ ${num(v.s)}`, `= ${n.toLocaleString("en")} readings`), step("Memory", "readings × bytes per reading", `= ${n.toLocaleString("en")} × ${num(v.b)}`, `= ${m.toLocaleString("en")} bytes`)] }; } }
  ];

  /* =====================================================================
     Exercises
     ===================================================================== */
  const X = (t, why, lines, r) => step(t, why ? `<span class="st-why">${why}</span>` : "", lines.join("<br>"), r || "");
  const W_ = (list) => `<div class="working"><h4>Working</h4><ol class="steps">${stepsHtml(list)}</ol></div>`;
  const xf = (w, h, lab, b) => scene(w, h, lab, b, "exfig");
  const FIG = {
    loop: xf(440, 130, "A flow transmitter sends 4 to 20 mA to a receiver", rect(8, 30, 130, 70) + T(73, 60, "Flow meter", "middle", "tt") + T(73, 80, "0–250 L/min", "middle", "small") + L("M138,50H300", "a") + L("M138,82H300", "a") + T(219, 38, "4–20 mA", "middle", "ta") + rect(300, 30, 130, 70, "box on") + T(365, 60, "Receiver", "middle", "tt") + T(365, 80, "control room", "middle", "small")),
    adc: xf(440, 140, "A pressure transmitter, a 150 ohm resistor and the ESP32 ADC", rect(8, 34, 124, 70) + T(70, 64, "Pressure", "middle", "tt") + T(70, 84, "0–16 bar", "middle", "small") + L("M132,52H214", "a") + L("M132,88H214", "a") + T(173, 40, "4–20 mA", "middle", "ta") + rect(214, 34, 84, 70, "box on") + T(256, 74, "150 Ω", "middle", "tt") + L("M298,69H328") + espBox(328, 34, 104, 70, "ESP32", "12-bit ADC")),
    frame: (() => { const f = [0, 1, 1, 0, 1, 0, 0, 1, 0, 1], x0 = 34, w = 38; let p = `M8,40H${x0}`; f.forEach((b, i) => { p += `V${b ? 40 : 84}H${x0 + (i + 1) * w}`; }); p += "V40H438"; return xf(446, 122, "A UART frame: start bit 0, data bits 1 1 0 1 0 0 1 0 in the order sent, stop bit 1", `<path class="wave" d="${p}"/>` + f.map((b, i) => T(x0 + (i + 0.5) * w, 108, i === 0 ? "start" : i === 9 ? "stop" : b, "middle", i === 0 || i === 9 ? "tb" : "mono")).join("") + T(x0 + w * 1.5, 24, "first", "middle", "small") + T(x0 + w * 8.5, 24, "last", "middle", "small")); })(),
    msg: `<div class="tbl-wrap"><table><tr><th>Message</th><td><code>T=27.4</code> sent with <code>println</code></td></tr><tr><th>Frame</th><td>8N1</td></tr><tr><th>Baud rate</th><td>9600</td></tr></table></div>`,
    fault: xf(440, 190, "Two boards: A's TX joins B's TX and A's RX joins B's RX; the grounds are joined; A is set to 115200 baud and B to 9600", espBox(8, 10, 130, 170, "", "") + espBox(302, 10, 130, 170, "", "") + T(73, 34, "Board A", "middle", "espt") + T(73, 52, "115200 baud", "middle", "esps") + T(367, 34, "Board B", "middle", "espt") + T(367, 52, "9600 baud", "middle", "esps") + [["TX", 84], ["RX", 118], ["GND", 154]].map(([n, y]) => T(128, y + 5, n, "end", "espt") + T(312, y + 5, n, "start", "espt")).join("") + L("M138,84H302", "a") + L("M138,118H302", "b") + L("M138,154H302", "gnd")),
    scan: `<div class="c8-mon"><div class="c8-mon-h"><span>Serial Monitor</span><span>115200 baud</span></div><pre>3C\n48\n68</pre></div>`,
    bus: xf(440, 150, "An ESP32 and four sensors, with the number of wires unknown", espBox(8, 45, 100, 60, "ESP32") + L("M108,75H180", "dash") + T(144, 64, "? wires", "middle", "tb") + T(304, 32, "four sensors", "middle", "small") + [0, 1, 2, 3].map((i) => rect(180 + i * 64, 45, 56, 60, "box on") + T(208 + i * 64, 80, i + 1, "middle", "tt")).join("")),
    links: `<div class="tbl-wrap"><table><tr><th>System</th><th>What it needs</th></tr><tr><td>A</td><td>Tank pressure, 600 m of cable to the control room, must detect a broken cable</td></tr><tr><td>B</td><td>Plant-nursery readings for an owner in another town</td></tr><tr><td>C</td><td>Readings on a phone beside a solar panel, no router</td></tr><tr><td>D</td><td>Five small sensors inside one box, two free pins</td></tr></table></div>`,
    out: `<div class="tbl-wrap"><table><tr><th>Time between readings</th><td>15 s</td></tr><tr><th>WiFi outage</th><td>40 minutes</td></tr><tr><th>Size of one reading</th><td>16 bytes</td></tr><tr><th>Upload speed afterwards</th><td>20 readings a minute</td></tr></table></div>`
  };
  const EXERCISES = [
    { id: "c8-q1", title: "Exercise 1: Reading a 4–20 mA Loop", q: `<p>A flow meter covers <strong>0 to 250 L/min</strong> and sends 4–20 mA.</p>`, fig: FIG.loop,
      ans: [{ l: "Current at 100 L/min", u: "mA", v: 10.4 }, { l: "Flow when the current is 13.6 mA", u: "L/min", v: 150 }, { l: "The receiver sees 0 mA. This means", opts: ["the flow is zero", "the wire or transmitter has failed", "the flow is at its highest"], v: 1 }],
      hints: ["4 mA stands for the lowest flow, and the other 16 mA cover the whole range.", "For the second part work backwards: take away 4, divide by 16, then multiply by 250."],
      working: () => W_([X("Current at 100 L/min", "Find how far up the range it is, then use that share of the 16 mA.", ["100 ÷ 250 = 0.4", "I = 4 + 16 × 0.4 = 4 + 6.4"], "<strong>I = 10.4 mA</strong>"), X("Flow at 13.6 mA", "Undo the same steps.", ["13.6 − 4 = 9.6 mA", "9.6 ÷ 16 = 0.6", "0.6 × 250"], "<strong>150 L/min</strong>"), X("What 0 mA means", "Zero flow still sends 4 mA, so 0 mA can't be a reading.", [], "<strong>The wire or transmitter has failed</strong>")]) },
    { id: "c8-q2", title: "Exercise 2: From the Loop to the ESP32", q: `<p>A <strong>0 to 16 bar</strong> pressure transmitter sends 4–20 mA through a <strong>150 Ω</strong> resistor. The ESP32 measures <strong>1.50 V</strong> across the resistor.</p>`, fig: FIG.adc,
      ans: [{ l: "Loop current", u: "mA", v: 10 }, { l: "Pressure", u: "bar", v: 6 }, { l: "ADC code (12-bit, 3.3 V)", u: "", v: 1861, tol: 2 }],
      hints: ["Ohm's law gives the current: I = V ÷ R.", "The ADC code is (V ÷ 3.3) × 4095, rounded to a whole number."],
      working: () => W_([X("Loop current", "The same current flows through the resistor.", ["I = V ÷ R = 1.50 ÷ 150", "= 0.010 A"], "<strong>10 mA</strong>"), X("Pressure", "", ["(10 − 4) ÷ 16 = 0.375", "0.375 × 16 bar"], "<strong>6 bar</strong>"), X("ADC code", "12 bits: codes 0 to 4095.", ["(1.50 ÷ 3.3) × 4095 = 1861.4"], "<strong>1861</strong>")]) },
    { id: "c8-q3", title: "Exercise 3: Decode a UART Frame", q: `<p>This 8N1 frame was captured at <strong>9600 baud</strong>. UART sends the <strong>least significant bit first</strong>.</p>`, fig: FIG.frame,
      ans: [{ l: "Value of the data byte (decimal)", u: "", v: 75, tol: 0 }, { l: "Bits in the whole frame", u: "", v: 10, tol: 0 }, { l: "Time for the whole frame", u: "ms", v: 1.0417 }],
      hints: ["Leave out the start and stop bits. Then write the 8 data bits in reverse order, because the first one sent has the weight 1.", "Reading from the first data bit, the weights are 1, 2, 4, 8, 16, 32, 64, 128. Add the weights where the bit is 1."],
      working: () => W_([X("Data bits, in the order sent", "", ["1 1 0 1 0 0 1 0", "weights: 1, 2, 4, 8, 16, 32, 64, 128", "1 + 2 + 8 + 64"], "<strong>75</strong>, which is the letter K"), X("Bits in the frame", "", ["1 start + 8 data + 1 stop"], "<strong>10 bits</strong>"), X("Time", "One bit lasts 1 ÷ 9600 s.", ["10 ÷ 9600 = 0.0010417 s"], "<strong>1.04 ms</strong>")]) },
    { id: "c8-q4", title: "Exercise 4: UART Message Time", q: `<p>An ESP32 sends this message again and again by UART.</p>`, fig: FIG.msg,
      ans: [{ l: "Characters sent, including the two from println", u: "", v: 8, tol: 0 }, { l: "Time for one message", u: "ms", v: 8.333 }, { l: "Most messages in one second", u: "", v: 120, tol: 1 }, { l: "Time for one message at 115200 baud", u: "ms", v: 0.6944 }],
      hints: ["Count every character, including the “=” and the point. println adds a carriage return and a new line.", "Each character needs 10 bits in an 8N1 frame. Time = bits ÷ baud rate."],
      working: () => W_([X("Characters", "", ["T = 2 7 . 4 → 6 characters", "6 + 2 from println"], "<strong>8 characters</strong>"), X("Time at 9600 baud", "", ["8 × 10 = 80 bits", "80 ÷ 9600 = 0.008333 s"], "<strong>8.33 ms</strong>"), X("Messages per second", "", ["9600 ÷ 80"], "<strong>120</strong>"), X("Time at 115200 baud", "12 times faster.", ["80 ÷ 115200 = 0.0006944 s"], "<strong>0.694 ms</strong>")]) },
    { id: "c8-q5", title: "Exercise 5: Find the UART Faults", q: `<p>Board B receives nothing from board A. Study the wiring and settings.</p>`, fig: FIG.fault,
      ans: [{ l: "Wiring fault", opts: ["The grounds aren't joined", "TX and RX aren't crossed", "A clock wire is missing"], v: 1 }, { l: "With only the wiring corrected, B would show", opts: ["correct readings", "strange characters", "nothing at all"], v: 1 }, { l: "To finish the repair", opts: ["use the same baud rate on both boards", "add pull-up resistors", "pull CS LOW"], v: 0 }],
      hints: ["TX is an output and RX is an input. Which pins are joined in the figure?", "After the wires are right, compare the two settings printed under the board names."],
      working: () => W_([X("Wiring", "Two outputs (TX) are joined, and two inputs (RX) are joined, so nobody listens to A.", [], "<strong>TX and RX aren't crossed</strong>"), X("After crossing the wires", "The bits arrive, but B reads them at 9600 while A sends at 115200.", [], "<strong>Strange characters</strong>"), X("Final repair", "UART has no clock wire, so the speeds must agree.", [], "<strong>Use the same baud rate on both boards</strong>")]) },
    { id: "c8-q6", title: "Exercise 6: Read an I²C Scan", q: `<p>An I²C scanner prints the addresses below in <strong>hexadecimal</strong>. Four devices are connected to the bus.</p>`, fig: FIG.scan,
      ans: [{ l: "Address 48 in decimal", u: "", v: 72, tol: 0 }, { l: "Address 3C in decimal", u: "", v: 60, tol: 0 }, { l: "Signal wires used by the four devices", u: "", v: 2, tol: 0 }, { l: "Most likely reason only three addresses appear", opts: ["two devices share an address", "I²C allows only three devices", "the baud rates differ"], v: 0 }],
      hints: ["In hexadecimal the left digit is worth 16, and C means 12.", "Every I²C device joins the same SDA and SCL. A device is found by its address, so think about what two equal addresses would print."],
      working: () => W_([X("48 in decimal", "", ["4 × 16 + 8"], "<strong>72</strong>"), X("3C in decimal", "C means 12.", ["3 × 16 + 12"], "<strong>60</strong>"), X("Signal wires", "SDA and SCL, shared by all.", [], "<strong>2</strong>"), X("Only three addresses", "Two devices with the same address answer together, so the scanner prints it once. (A device that isn't powered or wired correctly would also be missing.)", [], "<strong>Two devices share an address</strong>")]) },
    { id: "c8-q7", title: "Exercise 7: Counting Wires", q: `<p>An ESP32 must read <strong>four</strong> sensors. Count the signal wires for each interface. Don't count power and GND.</p>`, fig: FIG.bus,
      ans: [{ l: "I²C", u: "wires", v: 2, tol: 0 }, { l: "SPI, with MOSI and MISO both used", u: "wires", v: 7, tol: 0 }, { l: "UART, with TX and RX for each sensor", u: "wires", v: 8, tol: 0 }, { l: "While the ESP32 reads SPI sensor 2, its CS line is", opts: ["LOW", "HIGH"], v: 0 }],
      hints: ["Which wires are shared by every device, and which are needed once per device?", "SPI shares SCLK, MOSI and MISO, then adds one CS line per device."],
      working: () => W_([X("I²C", "SDA and SCL are shared by all four.", [], "<strong>2 wires</strong>"), X("SPI", "", ["3 shared (SCLK, MOSI, MISO) + 4 CS"], "<strong>7 wires</strong>"), X("UART", "Each sensor needs its own pair. The ESP32 has only 3 UARTs, so this wouldn't work in practice.", ["4 × 2"], "<strong>8 wires</strong>"), X("Chip select", "CS is normally active LOW.", [], "<strong>LOW</strong>")]) },
    { id: "c8-q8", title: "Exercise 8: Choose the Link", q: `<p>Choose the most suitable link for each system.</p>`, fig: FIG.links,
      ans: ["A", "B", "C", "D"].map((s, i) => ({ l: `System ${s}`, opts: ["Bluetooth", "I²C", "WiFi and cloud", "4–20 mA loop"], v: [3, 2, 0, 1][i] })),
      hints: ["First ask how far the reading must travel, and whether there's a router or the internet.", "One of these links shows a broken wire by itself. Another shares two wires among many devices."],
      working: () => W_([X("System A", "A long cable, and 0 mA reveals a break.", [], "<strong>4–20 mA loop</strong>"), X("System B", "The owner is far away, so the readings must go through the internet.", [], "<strong>WiFi and cloud</strong>"), X("System C", "The phone is nearby and there's no router.", [], "<strong>Bluetooth</strong>"), X("System D", "Short distance, many devices, two pins.", [], "<strong>I²C</strong>")]) },
    { id: "c8-q9", title: "Exercise 9: Surviving an Outage", q: `<p>A rain-gauge station keeps measuring during a WiFi outage and saves every reading. After WiFi returns it uploads the saved readings while still taking new ones.</p>`, fig: FIG.out,
      ans: [{ l: "Readings saved during the outage", u: "", v: 160, tol: 0 }, { l: "Memory needed", u: "bytes", v: 2560, tol: 0 }, { l: "New readings taken each minute", u: "", v: 4, tol: 0 }, { l: "Time to empty the buffer after WiFi returns", u: "min", v: 10 }],
      hints: ["Change 40 minutes into seconds, then divide by 15.", "While the station uploads 20 readings a minute it also adds new ones, so the buffer shrinks more slowly than 20 a minute."],
      working: () => W_([X("Readings saved", "", ["40 × 60 = 2400 s", "2400 ÷ 15"], "<strong>160 readings</strong>"), X("Memory", "", ["160 × 16 bytes"], "<strong>2560 bytes</strong>"), X("New readings each minute", "", ["60 ÷ 15"], "<strong>4</strong>"), X("Emptying the buffer", "20 leave and 4 arrive each minute.", ["20 − 4 = 16 fewer each minute", "160 ÷ 16"], "<strong>10 minutes</strong>")]) }
  ];

  Lab.page({
    topic: 8,
    collapseWorking: true,
    exerciseCarousel: true,
    sections: SECTIONS,
    groups: [
      { key: "intro", list: "#introList", toc: "#introToc" },
      { key: "basics", list: "#basicsList", toc: "#basicsToc" },
      { key: "wired", list: "#wiredList", toc: "#wiredToc" },
      { key: "wireless", list: "#wlList", toc: "#wlToc" },
      { key: "offline", list: "#offList", toc: "#offToc" }
    ],
    exercises: EXERCISES
  });
})();
