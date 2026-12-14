/* NMK42003 Lab 5: Cloud Storage and IoT Instrumentation, virtual lab.
   The ESP32's own temperature and Hall readings go to ThingSpeak; an LED works by itself while the Wi-Fi is off, and the
   readings wait in memory until it returns. The students are given the first half of the Lesson 5 sketch and write loop()
   themselves: this page teaches its jobs one by one and NEVER shows them put together.
   Everything that moves is simulated and marked "Simulation"; the virtual board's numbers are its own, not a real board's.
   Shared lab pieces are in labkit.js; the page engine is in lab.js; many styles come from lab4.css. */
(function () {
  "use strict";
  const start = () => {
  const { esc, store, chips, wireChips, codeBlock, fold } = Lab;
  const { $, T, clamp, every, pinXY, board, serialBox, serialOut } = LabKit;
  const TALL = window.matchMedia("(max-width: 640px)");
  const SIM = '<span class="sim-tag">Simulation</span>';
  const sim = (body, tools = "") => `<div class="sim4"><div class="sim4-h">${SIM}${tools ? `<div class="sim4-t">${tools}</div>` : ""}</div>${body}</div>`;
  const see = (h) => `<div class="see4"><strong>You should see:</strong> ${h}</div>`;
  const steps = (a) => `<ol class="do4">${a.map((x) => `<li>${x}</li>`).join("")}</ol>`;
  const checkBox = (a) => `<div class="callout info"><strong>Checkpoint</strong><ul class="chk4">${a.map((x) => `<li>${x}</li>`).join("")}</ul></div>`;
  const fixBox = (a) => `<div class="callout warn"><strong>If it doesn't work</strong><table class="fix4"><tbody>${a.map(([x, y]) => `<tr><th scope="row">${x}</th><td>${y}</td></tr>`).join("")}</tbody></table></div>`;
  const table = (head, rows, cls = "") => `<table class="t4 ${cls}"><thead><tr>${head.map((h) => `<th scope="col">${h}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => (i ? `<td>${c}</td>` : `<th scope="row">${c}</th>`)).join("")}</tr>`).join("")}</tbody></table>`;
  const f1 = (x) => x.toFixed(1), msgBox = (cls = "") => `<p class="ds-msg ${cls}" aria-live="polite"></p>`;
  const msg = (el, t, bad) => { const m = $(".ds-msg", el); m.innerHTML = t; m.classList.toggle("bad", !!bad); };

  /* =====================================================================
     The virtual board: every browser gets its own baseline and magnet, as real boards differ
     ===================================================================== */
  const VB = (() => { let s = store.get("nmk-lab5-board", null); if (!s || !(s.b >= 34 && s.b <= 58)) { s = { b: 34 + Math.round(Math.random() * 24), k: 78 + Math.round(Math.random() * 18), c: 47 + Math.round(Math.random() * 60) / 10 }; store.set("nmk-lab5-board", s); } return s; })();
  const noise = (n) => Math.round((Math.random() + Math.random() + Math.random() - 1.5) * n * 1.35);
  const hallAt = (cm, pole) => VB.b + noise(6) + Math.round(pole * VB.k * Math.exp(-cm / 2.4));   // pole +1 N, −1 S; cm from the chip
  const chipTemp = () => VB.c + (Math.random() - 0.5) * 1.2;

  /* ---------- the board, the LED and the magnet ---------- */
  function rig(o) {
    const tall = TALL.matches, W = tall ? 380 : 640, H = tall ? (o.led === undefined ? 310 : 358) : 250, k = tall ? 0.86 : 0.98, bx = tall ? 34 : 34, by = tall ? 176 : 104;
    const [cx] = [bx + 256 * k], cy = by + 60 * k, mx = cx, my = cy - 34 - clamp(o.cm, 0, 10) * (tall ? 9.5 : 4.4);
    const n = o.pole > 0, [lx, ly] = pinXY(bx, by, k, "bot", "D23"), [gx, gy] = pinXY(bx, by, k, "bot", "GND");
    let s = board(bx, by, { k, pwr: true, hi: o.led === undefined ? [] : ["b:D23", "b:GND"] });
    s += `<circle class="hall5" cx="${cx}" cy="${cy}" r="${f1(7 + 5 * (o.cm < 4 ? 1 : 0))}"/>`;
    if (o.led !== undefined && !tall) s += `<path class="wire r" d="M${lx},${ly}V${ly + 22}H470V150H492"/><rect class="res5" x="492" y="142" width="44" height="16" rx="7"/><path class="wire k" d="M536,150H566M594,150H612V${ly + 34}H${gx}V${gy}"/>${ledS(580, 150, o.led)}${T(514, 134, "330 Ω", "middle", "s5")}${T(580, 118, "LED", "middle", "s5")}`;
    if (o.led !== undefined && tall) s += `<path class="wire r" d="M${lx},${ly}V${ly + 34}H296"/><rect class="res5" x="256" y="${ly + 26}" width="40" height="16" rx="7"/><path class="wire k" d="M256,${ly + 34}H222M194,${ly + 34}H${gx}V${gy}"/>${ledS(208, ly + 34, o.led)}${T(276, ly + 60, "330 Ω", "middle", "s5")}`;
    s += `<g class="mag5" transform="translate(${mx} ${my})"><rect x="-20" y="-34" width="40" height="17" rx="3" class="${n ? "ms" : "mn"}"/><rect x="-20" y="-17" width="40" height="17" rx="3" class="${n ? "mn" : "ms"}"/>${T(0, -21, n ? "S" : "N", "middle", "mt5")}${T(0, -4, n ? "N" : "S", "middle", "mt5")}</g>`;
    if (o.cm < 9.9) s += `<path class="md5" d="M${mx + 30},${my}V${cy}"/>${T(mx + 38, (my + cy) / 2 + 5, `${f1(o.cm)} cm`, "start", "s5")}`; else s += T(mx + 30, my - 12, "magnet away", "start", "s5");
    return `<svg class="scene rig5" viewBox="0 0 ${W} ${H}" role="img" aria-label="ESP32 with a magnet ${o.cm < 9.9 ? f1(o.cm) + " centimetres above its chip" : "far away"}${o.led === undefined ? "" : `, LED ${o.led ? "on" : "off"}`}">${s}</svg>`;
  }
  const ledS = (x, y, on) => `<g transform="translate(${x} ${y})">${on ? '<circle class="lg5" r="27"/>' : ""}<path class="led-dome${on ? " on" : ""}" d="M-14,11V-5a14,14 0 0 1 28,0V11z"/><rect class="led-rim" x="-17" y="9" width="34" height="6" rx="2"/></g>`;
  const magnetTools = (id) => `<div class="mag-t"><label for="${id}">Distance of the magnet <b></b></label><input id="${id}" type="range" min="0" max="10" step="0.5" value="10">${chips("Pole facing the chip", [[1, "N pole"], [-1, "S pole"]], 1)}</div>`;

  /* =====================================================================
     Before you start
     ===================================================================== */
  const KIT = [
    ["ESP32 Wi-Fi module and micro-USB data cable", "The original ESP32 board (DOIT ESP32 DevKit V1). Newer types such as the ESP32-S3 have no Hall sensor."],
    ["Magnet", "A small strong one. Try both of its poles."],
    ["One LED and one 330 Ω resistor", "The local light of Lesson 5."],
    ["Breadboard and jumper wires", "Take off the wires of Lab 4 first: pin VP (GPIO36) must be free."],
    ["Phone with a hotspot", "The ESP32 uses 2.4 GHz Wi-Fi only. A campus network with a login page won't work."]
  ];
  const SOFT = [
    ["Arduino IDE", "With the ESP32 boards package, version 2.0.17. Lesson 1 shows why.", "https://www.arduino.cc/en/software"],
    ["ThingSpeak account", "Free. Sign up with your studentmail before you come.", "https://thingspeak.mathworks.com/"]
  ];
  const FLOW = [["l1", "1", "Arduino IDE", "Board version and library"], ["l2", "2", "ThingSpeak", "Channel and keys"], ["l3", "3", "The program", "From sensor to cloud"], ["l4", "4", "Testing", "Magnet, charts, codes"], ["l5", "5", "Wi-Fi interruption", "LED, queue, recovery"], ["labtask", "★", "Lab Task", "Your own loop()"]];
  function mountFlow(el) {
    el.innerHTML = `<ol class="flow">${FLOW.map(([h, n, t, d]) => `<li><a href="#${h}"><span class="fl-n" aria-hidden="true">${n}</span><strong>${t}</strong><small>${d}</small></a></li>`).join("")}</ol>
      <div class="callout info"><strong>Time is tight in this lab</strong>A reading is taken every 20 seconds, so 25 readings need more than 8 minutes, and the waiting readings need a few minutes more to upload. Come with your ThingSpeak channel ready and your program planned.</div>`;
  }
  const PATH = [
    ["Sensor", "The ESP32 has a Hall sensor and a temperature sensor inside its own chip, so Lessons 1 to 4 need no wiring."],
    ["ESP32", "The program reads the sensors and puts the numbers into fields: field 1, field 2, field 3."],
    ["Hotspot", "The ESP32 joins your phone's 2.4 GHz hotspot to reach the Internet."],
    ["ThingSpeak", "The cloud service stores every update with the date and time, for months or years."],
    ["You", "Anyone you allow can see the charts from anywhere, on a phone or a computer."]
  ];
  function mountPath(el) {
    el.innerHTML = `<div class="path5" role="group" aria-label="The path of one reading">${PATH.map(([t], i) => `<button type="button" data-p="${i}" aria-pressed="${!i}"><span aria-hidden="true">${["🧲", "🔲", "📱", "☁️", "📈"][i]}</span>${t}</button>`).join('<i aria-hidden="true">›</i>')}</div>${msgBox()}
      <p>The <strong>Internet of Things (IoT)</strong> means devices that measure, send and receive data over the Internet without a person doing it. <strong>Cloud storage</strong> means the data is kept on a service on the Internet, not on your board.</p>`;
    const go = (i) => { el.querySelectorAll("[data-p]").forEach((b) => b.setAttribute("aria-pressed", +b.dataset.p === i)); msg(el, `<strong>${PATH[i][0]}:</strong> ${PATH[i][1]}`); };
    el.addEventListener("click", (e) => { const b = e.target.closest("[data-p]"); if (b) go(+b.dataset.p); }); go(0);
  }

  /* =====================================================================
     Lesson 1: the Arduino IDE
     ===================================================================== */
  function mountVersion(el) {
    el.innerHTML = `${steps(["Open the Arduino IDE. Go to <strong>Tools › Board › Boards Manager</strong> and type <strong>esp32</strong>.", "Find <strong>esp32 by Espressif Systems</strong>. Choose version <strong>2.0.17</strong> in its list and press Install.", "Choose the board: <strong>Tools › Board › DOIT ESP32 DEVKIT V1</strong>, then the port."])}
      ${sim(`<p>This lab uses <code>hallRead()</code>. Compile with each version and see what happens.</p>${chips("Boards package version", [["2", "2.0.17"], ["3", "3.x (newest)"]], "2")}<div class="ide"><div class="ide-h">Output</div><pre class="ide-o"></pre></div>`)}
      <div class="callout info"><strong>Why the old version?</strong>Espressif removed the Hall sensor functions from version 3. Other sketches may still need version 3: you can change the version again in the Boards Manager after the lab.</div>`;
    const o = $(".ide-o", el), go = (v) => { o.textContent = v === "2" ? "Compiling sketch...\nSketch uses 61% of program storage space.\n\nDone compiling. ✓" : "Compiling sketch...\nerror: 'hallRead' was not declared in this scope\n   hall_value = hallRead();\n                ^~~~~~~~\n\nCompilation error ✗"; o.style.color = v === "2" ? "" : "#ff9b8f"; };
    wireChips($(".chips-row", el), go); go("2");
  }
  function mountLibrary(el) {
    el.innerHTML = steps(["Go to <strong>Sketch › Include Library › Manage Libraries</strong>.", "Type <strong>thingspeak</strong> in the search box.", "Find <strong>ThingSpeak by MathWorks</strong> and press Install.", "Check: <strong>File › Examples › ThingSpeak</strong> now shows a list of examples."]) +
      `<p>If the Library Manager is blocked, download the ZIP file from <a href="https://github.com/mathworks/thingspeak-arduino" target="_blank" rel="noopener">MathWorks on GitHub</a> and use <strong>Sketch › Include Library › Add .ZIP Library</strong>.</p>` + see("“ThingSpeak” in the list of installed libraries.");
  }

  /* =====================================================================
     Lesson 2: a practice ThingSpeak channel
     ===================================================================== */
  const CH = { saved: false, id: String(2900000 + Math.floor(Math.random() * 90000)), w: "", r: "" }, rk = () => Array.from({ length: 16 }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[Math.floor(Math.random() * 32)]).join("");
  CH.w = rk(); CH.r = rk();
  function mountChannel(el) {
    let tab = "view";
    const draw = () => {
      $(".ts5", el).innerHTML = `<div class="ts-h">☁ Practice cloud page <span>not the real ThingSpeak</span></div>` + (!CH.saved ? `<form class="ts-b"><h4>New Channel</h4><label>Name <input name="n" maxlength="40" placeholder="e.g. ESP32 sensor readings"></label>
        ${["Temperature", "Hall reading", "Sample number"].map((t, i) => `<label class="ts-f"><span>Field ${i + 1}</span><input name="f${i + 1}" maxlength="30" placeholder="${t}"><input type="checkbox" name="c${i + 1}" aria-label="Use field ${i + 1}"></label>`).join("")}<button class="btn">Save Channel</button></form>`
        : `<div class="ts-b"><h4>${esc(CH.n)}</h4><p>Channel ID: <strong>${CH.id}</strong> · Access: Private</p>${chips("Channel tabs", [["view", "Private View"], ["keys", "API Keys"]], tab)}${tab === "view" ? `<div class="ts-c">${CH.f.map((x, i) => `<div><b>Field ${i + 1} Chart</b><span>${esc(x)}</span></div>`).join("")}</div>` : `<dl class="ts-k"><dt>Write API Key</dt><dd>${CH.w}</dd><dt>Read API Key</dt><dd>${CH.r}</dd></dl>`}</div>`);
    };
    el.innerHTML = `${steps(["Sign in to ThingSpeak and choose <strong>Channels › My Channels › New Channel</strong>.", "Give the channel a name. Tick <strong>Field 1</strong> for the temperature and <strong>Field 2</strong> for the Hall reading. Tick <strong>Field 3</strong> for the sample number: Lesson 5 needs it.", "Press <strong>Save Channel</strong>, then open the <strong>API Keys</strong> tab."])}
      ${sim(`<div class="ts5"></div>${msgBox()}`)}
      <h4 class="sub-h">Which Number Goes Where?</h4><p>Copy the right values from the practice page into the sketch.</p>
      ${sim(`<div class="fill5"><p><code>unsigned long myChannelNumber = </code><select data-a="id" aria-label="Channel number"></select><code>;</code></p><p><code>const char* myWriteAPIKey = "</code><select data-a="key" aria-label="Write API key"></select><code>";</code></p></div><div class="f5m">${msgBox()}</div>`)}
      <div class="callout warn"><strong>Keep the Write API Key secret</strong>Anyone who has it can send data to your channel. Cover it, and your Wi-Fi password, in every screenshot and in the sketch you submit.</div>`;
    const f5 = $(".f5m", el);
    const opts = () => { const L = CH.saved ? [["", "choose"], [CH.id, CH.id], [CH.w, CH.w], [CH.r, CH.r], [CH.n, CH.n]] : [["", "save the channel first"]]; el.querySelectorAll("[data-a]").forEach((s) => { s.innerHTML = L.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join(""); }); };
    draw(); opts(); msg(el, "Fill in the form and press Save Channel."); msg(f5, "Save the practice channel first.");
    el.addEventListener("submit", (e) => {
      e.preventDefault(); const f = e.target.elements, on = [1, 2, 3].map((i) => f["c" + i].checked);
      if (!f.n.value.trim()) return msg(el, "Give the channel a name.", 1);
      if (!on[0] || !on[1]) return msg(el, "Tick Field 1 and Field 2. A field that isn't ticked is not stored.", 1);
      if (!on[2]) return msg(el, "Tick Field 3 too. Lesson 5 uses it to prove which samples came back after the Wi-Fi was off.", 1);
      Object.assign(CH, { saved: true, n: f.n.value.trim(), f: [1, 2, 3].map((i) => f["f" + i].value.trim() || ["Temperature", "Hall reading", "Sample number"][i - 1]) }); tab = "keys"; draw(); opts(); msg(el, "Saved. The Channel ID is at the top and the keys are in the API Keys tab."); msg(f5, "Now choose the two values.");
    });
    el.addEventListener("click", (e) => { const b = e.target.closest(".ts5 .chip-btn"); if (b) { tab = b.dataset.v; draw(); } });
    el.addEventListener("change", (e) => {
      const a = e.target.dataset.a; if (!a || !e.target.value) return; const v = e.target.value, all = [...el.querySelectorAll("[data-a]")].map((s) => s.value);
      if (a === "id" && v !== CH.id) return msg(f5, "That isn't the Channel ID. The ID is the short number under the channel's name.", 1);
      if (a === "key" && v === CH.r) return msg(f5, "That is the <strong>Read</strong> API Key. It can only fetch data. The sketch sends data, so it needs the Write key.", 1);
      if (a === "key" && v !== CH.w) return msg(f5, "That isn't a key. A key has 16 letters and numbers.", 1);
      msg(f5, all[0] === CH.id && all[1] === CH.w ? "✓ Both are right. Your sketch can now write to your channel." : "✓ Right. Now the other one.");
    });
  }

  /* =====================================================================
     Lesson 3: the first program
     ===================================================================== */
  const P1 = `#include <WiFi.h>
#include "ThingSpeak.h"

const char* ssid = "YOUR_SSID";
const char* password = "YOUR_PASSWORD";
unsigned long myChannelNumber = 0;          // your Channel ID
const char* myWriteAPIKey = "YOUR_WRITE_KEY";

WiFiClient client;
unsigned long lastTime = 0;
const unsigned long timerDelay = 20000;     // 20 s between updates

void setup() {
  Serial.begin(115200);
  WiFi.mode(WIFI_STA);
  WiFi.begin(ssid, password);
  while (WiFi.status() != WL_CONNECTED) {   // wait for the hotspot
    Serial.print(".");
    delay(500);
  }
  Serial.println("Connected.");
  ThingSpeak.begin(client);
}

void loop() {
  if (millis() - lastTime >= timerDelay) {
    lastTime = millis();
    int hall_value = hallRead();
    float temperature = temperatureRead();  // chip temperature, in °C

    Serial.printf("Temperature: %.2f C  Hall: %d\\n", temperature, hall_value);

    ThingSpeak.setField(1, temperature);
    ThingSpeak.setField(2, hall_value);
    int x = ThingSpeak.writeFields(myChannelNumber, myWriteAPIKey);

    if (x == 200) Serial.println("Channel update successful.");
    else Serial.println("Problem updating channel. Code " + String(x));
  }
}`;
  const JOBS1 = [["Libraries and settings", "Wi-Fi name and password, Channel ID and Write API Key. Type your own values here."], ["setup()", "Starts the Serial Monitor, joins the hotspot and starts ThingSpeak. The <code>while</code> loop waits until the Wi-Fi is connected."], ["The timer", "<code>millis()</code> is the time since the board started. The readings are taken only when 20 seconds have passed since the last ones."], ["Read", "<code>hallRead()</code> gives a raw number with no unit. <code>temperatureRead()</code> gives the temperature of the <strong>chip</strong>, not of the room."], ["Fields", "<code>setField(1, …)</code> and <code>setField(2, …)</code> only prepare the values. Nothing is sent yet."], ["Send", "<code>writeFields()</code> sends all the fields in one update and gives back a code. <strong>200</strong> means ThingSpeak has stored them."]];
  function mountP1(el) { el.innerHTML = table(["Part", "What it does"], JOBS1) + codeBlock(P1, "Lessons 3 and 4: sensors to the cloud") + `<div class="callout info"><strong>Good to know</strong>This program stops in <code>setup()</code> until the Wi-Fi connects. If the hotspot is off, nothing else runs. Lesson 5 solves that problem.</div>`; }
  const CODES = [["200", "Stored. This is the only code that means success."], ["400", "The Write API Key is wrong."], ["404", "The Channel ID or the key is wrong."], ["−301", "Could not reach ThingSpeak. Is the Wi-Fi connected?"], ["−304", "ThingSpeak did not answer in time."], ["−401", "Not stored. The usual cause is sending updates too fast."]];
  function mountCodes(el) { el.innerHTML = `<p><code>writeFields()</code> always tells you what happened. Print the code: it points to the cause.</p>` + table(["Code", "Meaning"], CODES, "tn"); }

  /* =====================================================================
     Lesson 4: the first test. Simulated time runs 10 times faster.
     ===================================================================== */
  function spark(pts, o) {
    const W = 300, H = 150, A = Lab.axes({ W, H, l: 44, r: 10, t: 12, b: 28, x: [0, Math.max(120, o.t)], y: o.y, xt: [0, Math.round(Math.max(120, o.t) / 60) * 60], yt: o.yt, xl: "Time (s)", yl: "" });
    return `<figure class="ts-fig"><figcaption>${o.title}</figcaption>${Lab.svg(W, H, o.title, A.s + (pts.length > 1 ? Lab.poly(pts.map(([x, y]) => [A.X(x), A.Y(clamp(y, o.y[0], o.y[1]))]), "trace-a") : "") + pts.map(([x, y]) => `<circle class="pt5" cx="${f1(A.X(x))}" cy="${f1(A.Y(clamp(y, o.y[0], o.y[1])))}" r="3.5"/>`).join(""))}</figure>`;
  }
  function mountTest(el) {
    let cm = 10, pole = 1, gap = 20, t = 0, last = -99, lastOk = -99, ok = 0, no = 0, run = false, P = [];
    el.innerHTML = sim(`<div class="two4"><div><div class="rg"></div>${magnetTools("m5a")}</div><div>${serialBox()}</div></div><div class="ts-c2"></div>${msgBox()}`, `${chips("Time between updates", [[20, "Send every 20 s"], [10, "Send every 10 s"]], 20)}<button type="button" class="btn small" data-run>▶ Start</button><button type="button" class="btn ghost small" data-clr>Clear</button>`) +
      `<p class="small-note">Time runs 10 times faster here. The numbers belong to this page's virtual board; your real board will give different ones, so use only your own readings in your report.</p>`;
    const rg = $(".rg", el), out = serialOut(el), ch = $(".ts-c2", el), b = $("[data-run]", el), rows = el.querySelectorAll(".chips-row");
    const paint = () => { rg.innerHTML = rig({ cm, pole }); $(".mag-t b", el).textContent = cm > 9.9 ? "away" : `${f1(cm)} cm`; };
    const charts = () => { ch.innerHTML = spark(P.map((p) => [p.t, p.c]), { t, y: [40, 60], yt: [40, 50, 60], title: "Field 1: Temperature (°C)" }) + spark(P.map((p) => [p.t, p.h]), { t, y: [-80, 160], yt: [-80, 0, 80, 160], title: "Field 2: Hall reading (raw)" }); };
    const note = () => msg(el, !P.length && !no ? "Press Start, then bring the magnet close and change its pole." : gap === 10 ? `Sending every 10 s: <strong>${ok} stored, ${no} refused</strong>. ThingSpeak's free service takes one update every 15 seconds at most.` : `<strong>${ok} updates stored</strong>${no ? `, ${no} refused` : ""}. The local reading changes at once, but the cloud chart changes only every 20 s.`, gap === 10 && no > 0);
    const tick = () => { if (!run) return; t++; if (t - last < gap) return; last = t; const h = hallAt(cm, pole), c = chipTemp(); out.add(`Temperature: ${c.toFixed(2)} C  Hall: ${h}`); if (t - lastOk >= 15) { lastOk = t; ok++; P.push({ t, h, c }); if (P.length > 24) P.shift(); out.add("Channel update successful."); } else { no++; out.add("Problem updating channel. Code -401"); } charts(); note(); };
    const clr = () => { t = 0; last = lastOk = -99; ok = no = 0; P = []; out.clear(); charts(); note(); };
    $("#m5a", el).addEventListener("input", (e) => { cm = +e.target.value; paint(); });
    rows.forEach((r) => wireChips(r, (v) => { if (/Time/.test(r.getAttribute("aria-label"))) { gap = +v; clr(); } else { pole = +v; paint(); } }));
    b.addEventListener("click", () => { run = !run; b.textContent = run ? "❚❚ Pause" : "▶ Start"; }); $("[data-clr]", el).addEventListener("click", clr);
    TALL.addEventListener("change", paint); paint(); charts(); note(); every(el, 100, tick);
  }

  /* =====================================================================
     Lesson 5
     ===================================================================== */
  /* ---------- wire the LED on the drawing: tap one point, then the other ---------- */
  const BX = 34, BY = 8, BK = 0.86, TAB = { "3V3": 50, GND: 115, D22: 246, D23: 320 };
  function mountLed(el) {
    let W, flip, sel, on, done, bad, tm = [];
    const legY = (p) => ((p === "LR") !== flip ? 352 : 330);                                  // the long leg reaches lower
    const kind = (p) => (p[0] === "R" ? "R" : p[0] === "L" ? "L" : "P");
    const name = (p) => (kind(p) === "P" ? `pin ${p}` : p === "R1" ? "the top end of the resistor" : p === "R2" ? "the bottom end of the resistor" : (p === "LR") !== flip ? "the LED's long leg" : "the LED's short leg");
    const XY = (p) => (kind(p) === "P" ? [TAB[p], 165] : p === "R1" ? [320, 228] : p === "R2" ? [320, 342] : [p === "LR" ? 186 : 114, legY(p)]);
    const leg = (p) => `${XY(p)[0]},${XY(p)[1]}`;
    const has = (p) => W.some((w) => w.includes(p)), got = (a, b) => W.find((w) => kind(w[0]) + kind(w[1]) === a + b && (a !== "P" || w[0] === "D23"));
    // each wire is drawn the way the current flows
    const path = ([a, b]) => (a === "D23" ? (b === "R1" ? "M320,180V228" : "M320,180V198H360V342H320")
      : a[0] === "R" ? `M320,${XY(a)[1]}${a === "R1" ? "H246" : ""}V${b === "LR" ? 384 : 394}H${XY(b)[0]}V${legY(b)}` : a === "LL" ? `M${leg(a)}V368H50V198H115V180` : `M${leg(a)}V372H50V198H115V180`);
    const next = () => (!got("P", "R") ? 0 : !got("R", "L") ? 1 : !got("L", "P") ? 2 : 3);
    const STEP = ["Connect pin <strong>D23</strong> to one end of the <strong>resistor</strong>.", "Connect the other end of the resistor to the LED leg where the current goes <strong>in</strong>.", "Connect the other leg of the LED to <strong>GND</strong>."];
    const pt = (p) => { const [x, y] = XY(p), c = `${sel === p ? " sel" : ""}${has(p) ? " used" : ""}${bad === p ? " no" : ""}`; return `<g class="pt-w${c}" data-p="${p}" role="button" tabindex="0" aria-pressed="${sel === p}" aria-label="${name(p)}${has(p) ? ", connected" : ""}"><circle class="hit" cx="${x}" cy="${y}" r="${kind(p) === "P" ? 28 : 25}"/>${kind(p) === "P" ? `<rect x="${x - 27}" y="${y - 15}" width="54" height="30" rx="8"/>${T(x, y + 6, p, "middle", "pl5")}` : `<circle class="dot" cx="${x}" cy="${y}" r="10"/>`}</g>`; };
    const legS = (p) => { const x = XY(p)[0], x0 = p === "LR" ? 160 : 140; return `<path class="leg5" d="M${x0},296V306L${x},318V${legY(p)}"/>`; };
    const draw = (keep) => {
      const L = (p, t, dx, a) => T(XY(p)[0] + dx, legY(p) + 5, t, a, "s5");
      let s = board(BX, BY, { k: BK, pwr: on, hi: ["b:D23", "b:GND"] });
      Object.keys(TAB).forEach((p) => { const [x, y] = pinXY(BX, BY, BK, "bot", p); s += `<path class="lead5" d="M${f1(x)},${f1(y)}V122L${TAB[p]},136V150"/>`; });
      s += W.map((w) => `<path class="wire ${w[0] === "D23" || w[0][0] === "R" ? "r" : "k"}" d="${path(w)}"/>`).join("");
      s += `<path class="leg5" d="M320,228V342"/><rect class="res5" x="308" y="256" width="24" height="58" rx="9"/>${[["#d2691e", 266], ["#d2691e", 277], ["#5a3a1e", 288], ["#c9a227", 302]].map(([c, y]) => `<rect x="308" y="${y}" width="24" height="5" fill="${c}"/>`).join("")}${T(300, 290, "330 Ω", "end", "s5")}`;
      s += legS("LL") + legS("LR") + `<g transform="translate(150 280)">${on && done ? '<circle class="lg5" r="44"/>' : ""}<path class="led-dome${on && done ? " on" : ""}" d="M-22,14V-8a22,22 0 0 1 44,0V14z"/><rect class="led-rim" x="-26" y="12" width="52" height="7" rx="3"/></g>`;
      s += L(flip ? "LL" : "LR", "long", flip ? -18 : 18, flip ? "end" : "start") + L(flip ? "LR" : "LL", "short", flip ? 18 : -18, flip ? "start" : "end");
      if (on && done) s += W.map((w) => `<path class="flow5" d="${path(w)}"/>`).join("");
      $(".w5", el).innerHTML = `<svg class="scene wire5" viewBox="0 0 380 408" role="group" aria-label="ESP32, resistor and LED. ${W.length} of 3 wires connected.">${s}${["3V3", "GND", "D22", "D23", "R1", "R2", "LL", "LR"].map(pt).join("")}</svg>`;
      const n = next();
      $(".ws5", el).innerHTML = STEP.map((t, i) => `<li class="${n > i || [got("P", "R"), got("R", "L"), got("L", "P")][i] ? "ok" : n === i ? "now" : ""}">${t}</li>`).join("");
      $("[data-test]", el).hidden = n < 3; $("[data-turn]", el).hidden = W.length < 2; $("[data-undo]", el).disabled = !W.length;
      $(".bb5", el).hidden = !(on && done);
      if (keep) { const g = $(`[data-p="${keep}"]`, el); if (g) g.focus({ preventScroll: true }); }
    };
    const say = (t, b) => msg(el, t, b);
    const no = (p, t) => { sel = null; bad = p; draw(p); bad = null; say(t, 1); };
    const join = (a, b) => {
      const r = { P: 0, R: 1, L: 2 }; if (r[kind(a)] > r[kind(b)]) [a, b] = [b, a]; const k = kind(a) + kind(b), ps = kind(a) === "P" ? a : "";
      if (has(a) || has(b)) return no(has(b) ? b : a, `${name(has(b) ? b : a).replace(/^./, (c) => c.toUpperCase())} already has its wire. Use Undo if you want to change it.`);
      if (k === "PP") return no(b, "Never join two pins straight together. The current must go through the resistor and the LED.");
      if (k === "RR" || k === "LL") return no(b, "Those are the two ends of the same part. A wire across them would bypass it.");
      if (ps === "D22") return no(a, "That is D22, the pin next door. The sketch uses D23, the last pin of this row.");
      if (ps === "3V3") return no(a, "3V3 is always on, so the program couldn't switch the LED. Use D23.");
      if (ps === "D23" && k === "PL") return no(b, "Not straight to the LED: too much current would flow. Go through the resistor first.");
      if (ps === "GND" && k === "PR") return no(b, "In this circuit the resistor sits on the D23 side. GND goes to the LED.");
      W.push(ps === "GND" ? [b, a] : [a, b]); sel = null; on = false; draw(b); const n = next();
      say(n === 3 ? "All three wires are in. Press <strong>Test the LED</strong>." : k === "PR" ? "✓ Connected. A resistor has no direction, so either end is fine." : "✓ Connected.");
    };
    const tap = (p) => { if (on && done) return; if (!sel) { if (has(p)) return no(p, "That point already has its wire. Tap another one, or use Undo."); sel = p; draw(p); return say(`You chose <strong>${name(p)}</strong>. Now tap where the wire goes.`); } if (sel === p) { sel = null; draw(p); return say("Tap the first point of the wire."); } join(sel, p); };
    const test = () => { const l = got("R", "L")[1]; on = true; done = (l === "LR") !== flip; draw(); say(done ? "✓ <strong>The LED lights up.</strong> The current flows from D23 through the resistor, in at the long leg, out at the short leg and back to GND." : "<strong>The LED stays off.</strong> It is the wrong way round: the current can only go in at the long leg. Press <strong>Turn the LED</strong>, then test again.", !done); };
    const stop = () => { tm.forEach(clearTimeout); tm = []; };
    const reset = () => { W = []; flip = false; sel = null; on = done = false; draw(); say("Tap the first point of the wire, then the second."); };
    el.innerHTML = `<div class="callout warn"><strong>Before you wire the real one</strong>Unplug the USB cable. Leave <strong>VP (GPIO36)</strong> and <strong>VN (GPIO39)</strong> empty: the Hall sensor uses them inside the chip.</div>
      ${sim(`<div class="two4 wl5"><div class="w5"></div><div><h4>Connect three wires</h4><ol class="ws5"></ol>${msgBox()}<div class="wb5"><button type="button" class="btn" data-test hidden>Test the LED</button><button type="button" class="btn ghost" data-turn hidden>Turn the LED</button><button type="button" class="btn ghost" data-undo>Undo</button><button type="button" class="btn ghost" data-again>Start again</button><button type="button" class="btn ghost" data-show>Show me</button></div></div></div>
      <div class="bb5" hidden><h4>The Same Circuit on a Breadboard</h4>${bread()}<p>The five holes of one column are joined inside, so two parts in the same column are connected. The shaded columns are the ones in use.</p></div>`)}`;
    el.addEventListener("click", (e) => { const g = e.target.closest("[data-p]"), b = e.target.closest("button"); if (!g && !b) return; stop();
      if (g) return tap(g.dataset.p); if ("test" in b.dataset) test(); else if ("turn" in b.dataset) { flip = !flip; on = done = false; draw(); say("You turned the LED around. The wires stay where they are."); } else if ("undo" in b.dataset) { W.pop(); sel = null; on = done = false; draw(); say("The last wire is out."); } else if ("again" in b.dataset) reset();
      else if ("show" in b.dataset) { reset(); say("Watch the three wires go in."); [["D23", "R1"], ["R2", "LR"], ["LL", "GND"]].forEach(([a, c], i) => { tm.push(setTimeout(() => { W.push([a, c]); draw(); say(STEP[i]); }, 900 + i * 1600)); }); tm.push(setTimeout(test, 900 + 3 * 1600)); } });
    el.addEventListener("keydown", (e) => { const g = e.target.closest("[data-p]"); if (g && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); stop(); tap(g.dataset.p); } });
    reset();
  }
  // the finished circuit on a small breadboard: columns of five joined holes
  function bread() {
    const X = (c) => 34 + c * 26, Y = (r) => 92 + r * 18, col = (c) => `<rect class="bc5" x="${X(c) - 10}" y="${Y(0) - 11}" width="20" height="${4 * 18 + 22}" rx="6"/>`;
    let s = `<rect class="bb-b" x="10" y="70" width="360" height="118" rx="10"/>` + col(2) + col(7) + col(9); for (let c = 0; c < 13; c++) for (let r = 0; r < 5; r++) s += `<circle class="bh5" cx="${X(c)}" cy="${Y(r)}" r="3.6"/>`;
    s += `<path class="wire r" d="M${X(2)},30V${Y(0)}"/>${T(X(2), 22, "from D23", "middle", "s5")}<path class="leg5" d="M${X(2)},${Y(2)}H${X(7)}"/><rect class="res5" x="${X(3) + 6}" y="${Y(2) - 9}" width="66" height="18" rx="8"/>${T(X(3) + 39, Y(2) + 5, "330 Ω", "middle", "sb5")}`;
    s += `<path class="leg5" d="M${X(7)},${Y(0)}V62M${X(9)},${Y(0)}V62"/><g transform="translate(${X(8)} 44)"><circle class="lg5" r="36"/><path class="led-dome on" d="M-26,14V-4a26,22 0 0 1 52,0V14z"/><rect class="led-rim" x="-30" y="12" width="60" height="7" rx="3"/></g>${T(X(7) - 8, 66, "long", "end", "s5")}`;
    s += `<path class="wire k" d="M${X(9)},${Y(4)}V206H${X(11)}V212"/>${T(X(11), 228, "to GND", "middle", "s5")}`;
    return `<svg class="scene bread5" viewBox="0 0 380 236" role="img" aria-label="Breadboard: a wire from D23 and one end of the resistor share a column; the other end shares a column with the LED's long leg; the short leg shares a column with the wire to GND">${s}</svg>`;
  }
  function mountThreshold(el) {
    let cm = 10, pole = 1, d = 15, H = []; const base = VB.b + noise(6);
    el.innerHTML = `<p>The LED must turn on when the magnet is near, with <strong>either pole</strong>. So the program compares the reading with the <strong>baseline</strong>, the reading taken at startup with the magnet away:</p><p class="fm5">|Hall reading − baseline| ≥ HALL_DELTA → LED on</p>
      ${sim(`<div class="two4"><div><div class="rg"></div>${magnetTools("m5b")}<div class="mag-t"><label for="d5">HALL_DELTA <b data-d></b></label><input id="d5" type="range" min="2" max="90" value="15"></div></div><div><div class="hp5"></div></div></div>${msgBox()}`)}
      <div class="callout info"><strong>How to choose it on your board</strong>${steps(["Keep the magnet away and write down about ten readings. How far do they move away from the baseline by themselves?", "Bring the magnet to the distance you will use. Write down ten readings for each pole.", "Choose a value clearly above the first difference and clearly below the second."])}</div>`;
    const rg = $(".rg", el), hp = $(".hp5", el);
    const tick = () => { const h = hallAt(cm, pole); H.push(h); if (H.length > 40) H.shift(); const on = Math.abs(h - base) >= d; rg.innerHTML = rig({ cm, pole, led: on ? 1 : 0 });
      const A = Lab.axes({ W: 340, H: 230, l: 46, r: 10, t: 12, b: 34, x: [0, 40], y: [-80, 170], xt: [], yt: [-80, 0, 80, 160], xl: "Last 40 readings", yl: "Hall (raw)" }), ln = (v, c) => `<path class="${c}" d="M${A.X(0)},${f1(A.Y(clamp(v, -80, 170)))}H${A.X(40)}"/>`;
      hp.innerHTML = Lab.svg(340, 230, "Hall readings with the baseline and both limits", `<rect class="bd5" x="${A.X(0)}" y="${f1(A.Y(clamp(base + d, -80, 170)))}" width="${f1(A.X(40) - A.X(0))}" height="${f1(A.Y(clamp(base - d, -80, 170)) - A.Y(clamp(base + d, -80, 170)))}"/>` + A.s + ln(base, "bl5") + ln(base + d, "lm5") + ln(base - d, "lm5") + Lab.poly(H.map((v, i) => [A.X(i), A.Y(v)]), "trace-a"));
      const outN = H.filter((v) => Math.abs(v - base) >= d).length, far = cm >= 8;
      $(".mag-t b", el).textContent = far && cm > 9.9 ? "away" : `${f1(cm)} cm`; $("[data-d]", el).textContent = d;
      msg(el, `Baseline <strong>${base}</strong>, limits <strong>${base - d}</strong> and <strong>${base + d}</strong>. ${far ? (outN ? `The LED came on <strong>${outN} times</strong> with no magnet near: HALL_DELTA is too small for this board's noise.` : "The magnet is away and the LED stays off.") : on ? "The magnet is near and the LED is on." : "The magnet is near but the LED is off: HALL_DELTA is too big for this distance."}`, (far && outN > 0) || (!far && !on && cm < 4)); };
    const reset = () => { H = []; tick(); };
    $("#m5b", el).addEventListener("input", (e) => { cm = +e.target.value; reset(); }); $("#d5", el).addEventListener("input", (e) => { d = +e.target.value; reset(); }); wireChips($(".chips-row", el), (v) => { pole = +v; reset(); }); tick(); every(el, 350, tick);
  }

  // the half of the sketch every group is given, line by line
  const HALF = [
    ["const int LED_PIN = 23;", "The pin of the external LED. A name is easier to read and to change than a number repeated in the program."],
    ["const int CAPACITY = 20;", "How many readings can wait in memory. The 21st has no place."],
    ["const unsigned long interval = 20000;", "20 000 ms = 20 s. It is used twice: between two readings, and between two uploads."],
    ["struct Reading { float temperature; int hall; unsigned long seq; };", "A <code>struct</code> keeps the values of one reading together, like one row of a table. <code>seq</code> is its sample number."],
    ["Reading queue[CAPACITY];  // SRAM, not persistent", "The waiting line: an array of 20 rows in SRAM, the ESP32's working memory. It is empty again after a reset or a power cut."],
    ["int head = 0, count = 0;", "<code>head</code> is the place of the oldest reading. <code>count</code> is how many are waiting: the pending count."],
    ["unsigned long seq = 0, lastSample = 0, lastUpload = 0;", "The last sample number, and the two times the program must remember: the last reading and the last upload try."],
    ["bool paused = false;", "Becomes true when you type P, so that no new readings are taken."],
    ["int hallBaseline = 0;", "The reading with the magnet away. <code>setup()</code> measures it."],
    ["const int HALL_DELTA = 15;", "The threshold. Change it after you have watched your own board."],
    ["pinMode(LED_PIN, OUTPUT);", "Makes the pin an output, so the program can drive the LED."],
    ["hallBaseline = hallRead();", "Measured once, before anything else. Keep the magnet away when you press EN."],
    ["WiFi.begin(ssid, password);", "Starts to connect, but there is <strong>no waiting loop</strong> after it, unlike Lesson 3. The program goes on even when the hotspot is off."],
    ["WiFi.setAutoReconnect(true);", "The ESP32 tries to join again by itself when the hotspot comes back."]
  ];
  function mountHalf(el) {
    el.innerHTML = `<p>Every group gets the first half of the sketch: the settings and <code>setup()</code>. Tap a line to see what it is for.</p><div class="half5"><ul>${HALF.map(([c], i) => `<li><button type="button" data-h="${i}" aria-pressed="false"><code>${esc(c)}</code></button></li>`).join("")}</ul></div>${msgBox()}
      <div class="callout warn"><strong>There is no loop() yet</strong>An Arduino sketch needs <code>setup()</code> <em>and</em> <code>loop()</code>. Until you write <code>loop()</code>, the sketch won't compile. Writing it is your group's work.</div>`;
    const go = (i) => { el.querySelectorAll("[data-h]").forEach((b) => b.setAttribute("aria-pressed", +b.dataset.h === i)); msg(el, HALF[i][1]); };
    el.addEventListener("click", (e) => { const b = e.target.closest("[data-h]"); if (b) go(+b.dataset.h); }); go(0);
  }

  // the waiting line, with 6 places so that it is easy to follow
  function mountQueue(el) {
    const N = 6; let q = Array(N).fill(0), head = 0, count = 0, seq = 0, log = [];
    const draw = () => { $(".q5", el).innerHTML = q.map((v, i) => { const used = (i - head + N) % N < count; return `<div class="${used ? "on" : ""}${used && i === head ? " hd" : ""}"><small>place ${i}</small><b>${used ? `#${v}` : "–"}</b>${i === head ? "<em>head</em>" : ""}</div>`; }).join(""); $(".q5n", el).innerHTML = `<b>count = ${count}</b> · head = ${head}`; $(".q5c", el).innerHTML = `☁ In the cloud: ${log.length ? log.map((x) => `#${x}`).join(", ") : "nothing yet"}`; };
    el.innerHTML = `<p>When the Wi-Fi is off, readings can't be sent. They wait in a <strong>queue</strong>: first in, first out, like a line at a counter. This one has ${N} places; yours has 20.</p>
      ${sim(`<div class="q5"></div><p class="q5n"></p><div class="wf-row"><button type="button" class="btn small" data-q="s">＋ New reading</button><button type="button" class="btn small" data-q="ok">Upload: code 200</button><button type="button" class="btn ghost small" data-q="no">Upload: code −301</button><button type="button" class="btn ghost small" data-q="pw">Power cut</button></div><p class="q5c"></p>${msgBox()}`)}
      ${table(["Rule", "Why"], [["New readings join at the end", "The end moves: it is <code>count</code> places after <code>head</code>. After the last place it goes back to place 0, so the same memory is used again and again."], ["The oldest reading is sent first", "Then the samples reach the cloud in the right order."], ["A reading leaves only after code 200", "If the upload fails, the reading is still in the queue and can be tried again. Nothing is lost."], ["A full queue takes no more", "The program must say so on the Serial Monitor, or you won't know that samples are missing."]])}`;
    el.addEventListener("click", (e) => { const b = e.target.closest("[data-q]"); if (!b) return; const a = b.dataset.q; let m, bad = 0;
      if (a === "s") { seq++; if (count === N) { m = `The queue is full. Sample <strong>#${seq} is dropped</strong>.`; bad = 1; } else { q[(head + count) % N] = seq; count++; m = `Sample #${seq} went into place ${(head + count - 1) % N}. Pending: ${count}.`; } }
      else if (a === "pw") { q = Array(N).fill(0); const n = count; head = count = 0; seq = 0; m = n ? `SRAM is empty: <strong>${n} waiting reading${n > 1 ? "s are" : " is"} lost</strong>. What is already in the cloud is safe.` : "The queue was empty, so nothing was lost."; bad = n > 0; }
      else if (!count) m = "Nothing is waiting, so there is nothing to send.";
      else if (a === "ok") { log.push(q[head]); m = `Code 200: #${q[head]} is in the cloud, so it leaves the queue. <code>head</code> moves to the next place.`; head = (head + 1) % N; count--; }
      else { m = `Code −301: #${q[head]} was not stored, so it <strong>stays</strong> at the head and will be tried again.`; bad = 1; }
      draw(); msg(el, m, bad); });
    draw(); msg(el, "Add a few readings, then try a failed upload and a good one.");
  }

  // the jobs of loop(): each alone, with a small example from another situation; never put together
  const JOBS = [
    ["Control the LED", "Every time round the loop, read the Hall sensor, compare and write the pin. This job must not ask about the Wi-Fi.", `int level = analogRead(34);
if (abs(level - normalLevel) >= LIMIT) digitalWrite(BUZZER, HIGH);
else digitalWrite(BUZZER, LOW);`, "A tank alarm that uses the same idea"],
    ["Keep time without delay()", "Compare <code>millis()</code> with the time you remembered. You need this twice: once for readings, once for uploads, each with its own variable.", `if (millis() - lastBlink >= 1000) {
  lastBlink = millis();
  Serial.println("one second has passed");
}`, "Do something every second"],
    ["Put a reading into the queue", "First check that there is a place. Find the end of the line, fill in that row, and count one more. If the queue is full, print a message.", `int names[8], first = 0, n = 0;
int place = (first + n) % 8;   // the first free place
names[place] = 42;
n++;`, "A smaller queue that holds plain numbers"],
    ["Upload only when you can", "Three conditions: the Wi-Fi is connected, something is waiting, and 20 seconds have passed since the last try. Check the Wi-Fi first: trying without it can stop the program for several seconds, and the LED with it.", `if (WiFi.status() == WL_CONNECTED) {
  Serial.println("online");
}`, "Ask for the state of the Wi-Fi"],
    ["Remove only after 200", "Keep the code that <code>writeFields()</code> gives back. Move <code>head</code> and lower <code>count</code> only when it is 200.", `int x = ThingSpeak.writeField(channel, 1, 25.4, key);
if (x == 200) Serial.println("stored");
else Serial.println(x);`, "One value, and its code"],
    ["Listen for P and R", "Look whether a letter has arrived, read it, and set <code>paused</code>. A paused program takes no new readings but still uploads the old ones.", `if (Serial.available()) {
  char c = Serial.read();
  if (c == 'L') Serial.println("you typed L");
}`, "React to one letter"],
    ["Print what your table needs", "For each reading: the sample number, Hall reading, LED, Wi-Fi and pending count. For each upload: the sample number and what is left.", `Serial.printf("Door %d: open=%d\\n", number, open);`, "Several values in one line"]
  ];
  function mountJobs(el) { el.innerHTML = `<p>Your <code>loop()</code> has seven jobs. Here is each idea <strong>by itself</strong>, with a small example from another program. Fitting them to your sketch and putting them in a good order is your part.</p>${JOBS.map(([t, d, c, n], i) => fold(`Job ${i + 1}: ${t}`, `<p>${d}</p>${codeBlock(c, n)}`, i === 0)).join("")}`; }

  /* ---------- the Wi-Fi interruption: the finished system, simulated ---------- */
  const PH = [["Away, Wi-Fi on", 1, 1], ["Near, Wi-Fi on", 0, 1], ["Away, Wi-Fi off", 1, 0], ["Near, Wi-Fi off", 0, 0], ["Away, Wi-Fi back", 1, 1]];
  function mountInterrupt(el) {
    const D = 30, CAP = 20; let S, auto = false, run = false, sp = 20;
    const fresh = () => ({ t: 0, seq: 0, q: [], smp: [], up: [], hot: true, wifi: true, join: 0, near: false, paused: false, ls: -20, lu: -20, drop: 0, hall: VB.b });
    el.innerHTML = `<p>This is how the finished system behaves. Run the whole test once, then play with the switches yourself.</p>
      ${sim(`<div class="two4"><div><div class="rg"></div><div class="sw5"><button type="button" data-s="near" aria-pressed="false">🧲 Magnet near</button><button type="button" data-s="hot" aria-pressed="true">📱 Hotspot on</button><button type="button" data-s="P">P: pause samples</button><button type="button" data-s="R">R: resume</button></div>
        <dl class="st5"></dl></div><div>${serialBox()}<p class="cl5"></p></div></div><div class="qb5" aria-label="Waiting readings"></div><div class="g5"></div>${msgBox()}`, `<button type="button" class="btn small" data-auto>▶ Run the 25-sample test</button><button type="button" class="btn ghost small" data-free>▶ Free play</button><button type="button" class="btn ghost small" data-rst>Reset</button>`)}
      <p class="small-note">Time runs 20 times faster. The readings are made up by this page. Your report needs your own board's readings, times and pending counts.</p>`;
    const rg = $(".rg", el), out = serialOut(el), st = $(".st5", el), btn = (k) => $(`[data-s="${k}"]`, el);
    const led = () => (Math.abs(S.hall - VB.b) >= D ? 1 : 0), tm = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
    let key = "";
    const paint = () => {
      const k = [S.near, led()].join(); if (k !== key) { key = k; rg.innerHTML = rig({ cm: S.near ? 1 : 10, pole: 1, led: led() }); }
      btn("near").setAttribute("aria-pressed", S.near); btn("near").textContent = S.near ? "🧲 Magnet near" : "🧲 Magnet away"; btn("hot").setAttribute("aria-pressed", S.hot); btn("hot").textContent = S.hot ? "📱 Hotspot on" : "📱 Hotspot off";
      st.innerHTML = `<div><dt>Time</dt><dd>${tm(S.t)}</dd></div><div><dt>LED</dt><dd class="${led() ? "y" : ""}">${led() ? "ON" : "OFF"}</dd></div><div><dt>Wi-Fi</dt><dd class="${S.wifi ? "g" : "r"}">${S.wifi ? "1" : "0"}</dd></div><div><dt>Pending</dt><dd>${S.q.length}</dd></div>`;
      $(".qb5", el).innerHTML = Array.from({ length: CAP }, (_, i) => `<i class="${i < S.q.length ? "on" : ""}">${S.q[i] || ""}</i>`).join(""); $(".cl5", el).innerHTML = `☁ Stored in the cloud: <strong>${S.up.length}</strong>${S.up.length ? `, last one #${S.up[S.up.length - 1].n}` : ""}${S.drop ? ` · <span class="r">dropped: ${S.drop}</span>` : ""}`;
    };
    const graphs = () => {
      const tall = TALL.matches, W = tall ? 360 : 860, X1 = Math.max(720, S.t), tks = [0, 1, 2, 3, 4].map((i) => Math.round((X1 * i) / 4 / 60) * 60).filter((v, i, a) => a.indexOf(v) === i), row = (o, inner, lab) => { const A = Lab.axes(Object.assign({ W, H: o.h, l: 54, r: 10, t: 8, b: o.last ? 38 : 14, x: [0, X1], xt: o.last ? tks : [], yl: o.yl, xl: o.last ? "Time (s)" : "" }, o)); return Lab.svg(W, o.h, lab, off(A) + A.s + inner(A)); };
      const off = (A) => { let s = "", a = null; S.wl.concat([[S.t, 1]]).forEach(([t, w]) => { if (!w && a === null) a = t; if (w && a !== null) { s += `<rect class="of5" x="${f1(A.X(a))}" y="${f1(A.t)}" width="${f1(A.X(t) - A.X(a))}" height="${f1(A.ph)}"/>`; a = null; } }); return s; };
      const stair = (A, L) => { const p = []; L.forEach(([t, v], i) => { if (i) p.push([A.X(t), A.Y(L[i - 1][1])]); p.push([A.X(t), A.Y(v)]); }); return p; }, hl = (A, v) => `<path class="lm5" d="M${A.X(0)},${f1(A.Y(v))}H${A.X(X1)}"/>`, runs = []; S.smp.forEach((s, i) => { if (!i || s.t - S.smp[i - 1].t > 25) runs.push([]); runs[runs.length - 1].push(s); });
      $(".g5", el).innerHTML = row({ h: 130, y: [0, 160], yt: [0, 80, 160], yl: "Hall" }, (A) => hl(A, VB.b + D) + hl(A, Math.max(0, VB.b - D)) + runs.map((r) => Lab.poly(r.map((s) => [A.X(s.t), A.Y(clamp(s.h, 0, 160))]), "trace-a")).join("") + S.smp.map((s) => `<circle class="pt5" cx="${f1(A.X(s.t))}" cy="${f1(A.Y(clamp(s.h, 0, 160)))}" r="3"/>`).join(""), "Hall readings against time with the two limits")
        + row({ h: 62, y: [-0.2, 1.3], yt: [0, 1], yl: "LED" }, (A) => runs.map((r) => Lab.poly(stair(A, r.map((s) => [s.t, s.l])), "trace-a")).join(""), "LED status against time")
        + row({ h: 62, y: [-0.2, 1.3], yt: [0, 1], yl: "Wi-Fi" }, (A) => Lab.poly(stair(A, S.wl.concat([[S.t, S.wifi ? 1 : 0]])), "trace-g5") + S.up.map((u) => `<path class="up5" d="M${f1(A.X(u.t) - 3.5)},${f1(A.Y(1) - 3.5)}l7,7m0,-7l-7,7"/>`).join(""), "Wi-Fi status against time; a cross marks each successful upload")
        + row({ h: 118, y: [0, Math.max(12, ...S.pl.map((p) => p[1]))], yt: [0, 5, 10, 15, 20].filter((v) => v <= Math.max(12, ...S.pl.map((p) => p[1]))), yl: "Pending", last: true }, (A) => Lab.poly(S.pl.map(([t, v]) => [A.X(t), A.Y(v)]), "trace-v5") + S.pl.map(([t, v]) => `<circle class="pv5" cx="${f1(A.X(t))}" cy="${f1(A.Y(v))}" r="2.6"/>`).join(""), "Number of waiting readings against time") + `<p class="small-note">Shaded: Wi-Fi off. Dashed lines: the limits for the LED. Crosses: successful uploads.</p>`;
    };
    const setHot = (v) => { S.hot = v; if (!v && S.wifi) { S.wifi = false; S.wl.push([S.t, 0]); out.add("WiFi lost"); } if (v) S.join = S.t + 9; };
    const script = () => { const n = S.smp.length; if (n >= 25) { if (!S.paused) { S.paused = true; out.add("Sampling paused (P)"); } return; } const p = Math.floor(n / 5); if (S.t - S.ls < 3 || !n) { const [, aw, w] = PH[p]; S.near = !aw; if (S.hot !== !!w) setHot(!!w); } };
    const step1 = () => {
      S.t++; if (auto) script();
      if (S.hot && !S.wifi && S.t >= S.join) { S.wifi = true; S.wl.push([S.t, 1]); out.add("WiFi connected"); }
      S.hall = hallAt(S.near ? 1 : 10, 1); if (Math.abs(S.hall - VB.b) < D && S.near) S.hall = VB.b + D + 8;
      if (!S.paused && S.t - S.ls >= 20) { S.ls = S.t; S.seq++; if (S.q.length >= CAP) { S.drop++; out.add(`Buffer full: sample ${S.seq} dropped`); } else S.q.push(S.seq); S.smp.push({ t: S.t, n: S.seq, h: S.hall, l: led() }); S.pl.push([S.t, S.q.length]); out.add(`Sample ${S.seq}: Hall=${S.hall} LED=${led()} WiFi=${S.wifi ? 1 : 0} Pending=${S.q.length}`); S.ch = true; }
      if (S.wifi && S.q.length && S.t - S.lu >= 20) { S.lu = S.t; const n = S.q.shift(); S.up.push({ t: S.t, n }); if (S.paused) S.pl.push([S.t, S.q.length]); out.add(`Uploaded sample ${n}. Pending=${S.q.length}`); S.ch = true; }
    };
    const say = () => { const n = S.smp.length; if (!S.t) return msg(el, "Press <strong>Run the 25-sample test</strong>. The page moves the magnet and the hotspot for you."); if (auto && n < 25) { const p = Math.max(0, Math.floor((n - 1) / 5)); return msg(el, `<strong>Samples ${p * 5 + 1} to ${p * 5 + 5}: ${PH[p][0]}.</strong> ${["Each reading is uploaded at once, so the pending count stays low.", "The LED is on, and the cloud gets every reading.", "The hotspot is off. Watch the LED and the pending count.", "The LED still follows the magnet. The readings wait in memory.", "The Wi-Fi is back. One reading joins and one leaves every 20 s, so the line stays the same length."][p]}`); } if (auto) return msg(el, S.q.length ? "<strong>Recovery:</strong> no new samples, so the line gets shorter with every upload." : "<strong>Finished.</strong> Every sample is in the cloud, in the right order."); msg(el, S.q.length >= CAP ? "The memory is full. New samples are lost until the Wi-Fi comes back." : "Free play: move the magnet, switch the hotspot, pause and resume.", S.q.length >= CAP); };
    const reset = () => { S = fresh(); S.wl = [[0, 1]]; S.pl = []; key = ""; out.clear(); out.add(`Baseline=${VB.b}; HALL_DELTA=${D}`); run = auto = false; paint(); graphs(); say(); };
    el.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; const s = b.dataset.s;
      if ("auto" in b.dataset) { reset(); auto = run = true; } else if ("free" in b.dataset) { if (auto && S.t) { auto = false; run = true; } else { if (!run) { auto = false; run = true; } } } else if ("rst" in b.dataset) reset();
      else if (s) { if (s === "near") S.near = !S.near; if (s === "hot") setHot(!S.hot); if (s === "P" && !S.paused) { S.paused = true; out.add("Sampling paused (P)"); } if (s === "R" && S.paused) { S.paused = false; S.ls = S.t; out.add("Sampling resumed (R)"); } if (auto) auto = false; if (!run) run = true; S.hall = hallAt(S.near ? 1 : 10, 1); } paint(); say(); });
    TALL.addEventListener("change", () => { key = ""; paint(); graphs(); }); reset();
    every(el, 100, () => { if (!run) return; if (auto && S.paused && !S.q.length) { if (S.t < 9999 && !S.end) { S.end = true; graphs(); say(); run = false; } return; } for (let i = 0; i < sp / 10; i++) step1(); paint(); if (S.ch) { S.ch = false; graphs(); } say(); });
  }

  /* =====================================================================
     Lab Task and plan
     ===================================================================== */
  const TODO = ["The LED follows the magnet with <strong>both poles</strong>, with the Wi-Fi on and off", "One reading every 20 s, each with its own sample number", "Uploads at least 20 s apart, oldest reading first", "A reading leaves the queue only after code 200", "A message when the queue is full", "P stops new readings but uploads go on; R starts them again", "Fields 1, 2 and 3 in ThingSpeak: temperature, Hall reading, sample number"];
  const TRAPS = [["The LED stops when the hotspot is off", "Something in <code>loop()</code> waits: a <code>delay()</code>, a <code>while</code> that waits for the Wi-Fi, or an upload tried without checking the Wi-Fi first."], ["Two uploads come too close together", "Remember the time of every <strong>try</strong>, also the failed ones, in <code>lastUpload</code>."], ["The same sample arrives twice", "The reading was not removed after code 200."], ["A sample is missing", "It was removed before the code was checked, or it came when the queue was full."], ["The values are right at first, then mixed up", "The place in the array did not go back to 0 after the last one. Look at the <code>%</code> sign in Job 3."], ["The LED is on with no magnet", "The magnet was near when the board started, so the baseline is wrong. Move it away and press EN."]];
  function mountTask(el) { el.innerHTML = `<div class="golden"><strong>Your group writes loop()</strong><p>Start from the half sketch you were given. Nothing on this page is the finished program, and your own way of writing it is welcome if it does all the jobs.</p></div><div class="demo-grid"><div class="task-card wide"><h4>What Your System Must Do</h4><ol>${TODO.map((x) => `<li>${x}</li>`).join("")}</ol></div></div><h4 class="sub-h">If Something Goes Wrong</h4>${table(["What you see", "Where to look"], TRAPS)}<div class="callout warn"><strong>Before you submit</strong>Take your Wi-Fi password and API keys out of the sketch and cover them in the screenshots.</div>`; }
  const PLAN_KEY = "nmk-lab5-plan", PLAN = store.get(PLAN_KEY, {}) || {};
  const PQ = [["order", "In what order will loop() do its jobs?", "1. …"], ["led", "Which line makes sure the LED works without Wi-Fi?", ""], ["full", "What does your program do when the queue is full?", ""], ["who", "Who does what in your group? (magnet, hotspot, writing the table, screenshots)", ""]];
  function mountPlan(el) {
    el.innerHTML = `<div class="plan-grid">${PQ.map(([k, q, p]) => `<div class="plan-card wide"><label for="p5-${k}"><strong>${q}</strong></label><textarea id="p5-${k}" data-k="${k}" rows="3" maxlength="600" placeholder="${p}">${esc(PLAN[k] || "")}</textarea></div>`).join("")}</div><div class="wf-row"><button type="button" class="btn" data-print>Print my plan</button><span class="small-note">Your plan and an empty table for the 25 samples.</span></div>`;
    el.addEventListener("input", (e) => { const k = e.target.dataset.k; if (k) { PLAN[k] = e.target.value; store.set(PLAN_KEY, PLAN); } });
    $("[data-print]", el).addEventListener("click", () => {
      let sh = $("#printSheet"); if (!sh) { sh = document.createElement("div"); sh.id = "printSheet"; document.body.appendChild(sh); }
      const rows = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => `<tr><td>${a + i}</td><td>${PH[Math.floor((a + i - 1) / 5)][0]}</td>${"<td></td>".repeat(7)}</tr>`).join("");
      sh.innerHTML = `<h1>NMK42003 Lab 5: My Lab Plan</h1><p class="ps-meta">Group: ____________________________________________ &nbsp; Date: ____________</p>${PQ.map(([k, q]) => `<h2>${q}</h2><div class="ps-notes ps4">${esc(PLAN[k] || "")}</div>`).join("")}<p>Baseline: ________ &nbsp; HALL_DELTA: ________ &nbsp; Channel ID: ____________ (never write the API key here)</p><h2>The 25 Samples</h2><table class="ps5"><thead><tr><th>No.</th><th>Condition</th><th>Time (s)</th><th>Sample</th><th>Hall</th><th>LED</th><th>Wi-Fi</th><th>Pending</th><th>Uploaded</th></tr></thead><tbody>${rows(1, 25)}</tbody></table>`;
      document.documentElement.classList.add("print-plan"); const done = () => { document.documentElement.classList.remove("print-plan"); removeEventListener("afterprint", done); }; addEventListener("afterprint", done); window.print();
    });
  }

  /* =====================================================================
     Pre-Lab Check (the first option is right; the order is shuffled on screen)
     ===================================================================== */
  const Q = (q, opts, why) => ({ q, opts, a: 0, why });
  const BANK = [
    Q("Why does this lab use version 2.0.17 of the ESP32 boards package?", ["Version 3 no longer has hallRead()", "Version 3 has no Wi-Fi", "ThingSpeak works only with version 2", "Version 2.0.17 uploads faster"], "Espressif removed the Hall sensor functions from version 3."),
    Q("Which value goes into <code>myWriteAPIKey</code>?", ["The Write API Key", "The Read API Key", "The Channel ID", "The hotspot's password"], "The sketch sends data, so it needs the key that allows writing."),
    Q("<code>writeFields()</code> gives back 200. What does it mean?", ["ThingSpeak has stored the update", "200 readings have been sent", "The upload took 200 ms", "The queue has 200 places"], "200 is the only code that means success."),
    Q("What is the most likely reason for code −401?", ["Updates are sent too close together", "The magnet is too near", "The LED is the wrong way round", "The queue is empty"], "The free service takes at most one update every 15 seconds."),
    Q("What does <code>temperatureRead()</code> measure?", ["The temperature of the ESP32's chip", "The temperature of the room", "The temperature of the magnet", "The temperature of the LED"], "The sensor is inside the chip, which is warmer than the room."),
    Q("Why is the absolute value used in the LED condition?", ["So that either pole of the magnet turns the LED on", "So that the LED is brighter", "Because hallRead() is always positive", "To make the program faster"], "One pole raises the reading and the other lowers it. The size of the change matters, not its direction."),
    Q("The baseline is 25 and HALL_DELTA is 40. For which reading is the LED on?", ["−18", "−10", "50", "64"], "|−18 − 25| = 43, which is at least 40. The others give 35, 25 and 39."),
    Q("The LED sometimes comes on with no magnet near. What should you try first?", ["A larger HALL_DELTA", "A smaller HALL_DELTA", "A bigger resistor", "A faster upload"], "The noise is larger than the threshold, so raise the threshold above it."),
    Q("Why must the LED job not depend on the Wi-Fi?", ["The local warning must work even when the network is down", "The LED uses the Wi-Fi antenna", "Wi-Fi makes the LED dim", "GPIO23 is switched off without Wi-Fi"], "Local indication is the part people nearby rely on, whatever happens to the network."),
    Q("Which kind of memory holds the waiting readings in the sketch?", ["SRAM", "The cloud", "An SD card", "Flash memory"], "The array lives in SRAM, the working memory."),
    Q("The ESP32 is reset while 6 readings are waiting. What happens to them?", ["They are lost", "They are uploaded after the reset", "They move to ThingSpeak", "They stay in the array"], "SRAM is cleared by a reset or a power cut."),
    Q("An upload returns −301. What should the program do with that reading?", ["Keep it and try again later", "Delete it", "Send it twice at once", "Restart the ESP32"], "It was not stored, so it must stay in the queue."),
    Q("Which reading should be uploaded first?", ["The oldest one waiting", "The newest one", "The largest one", "Any of them"], "First in, first out keeps the samples in order."),
    Q("What is Field 3, the sample number, for?", ["To show which samples came back after the interruption", "To set the threshold", "To count the uploads per minute", "To make the chart smoother"], "ThingSpeak's own time is the upload time, so the sample number shows the original order."),
    Q("What does a sketch need before it can be compiled, besides <code>setup()</code>?", ["<code>loop()</code>", "<code>delay()</code>", "<code>pinMode()</code>", "<code>Serial.print()</code>"], "Every Arduino sketch must have both setup() and loop(), even if one is empty."),
    Q("Which pins must have nothing connected while you use the Hall sensor?", ["GPIO36 and GPIO39", "GPIO21 and GPIO22", "GPIO1 and GPIO3", "GPIO23 and GND"], "The Hall sensor is read through these two analog inputs inside the chip.")
  ];

  /* =====================================================================
     Review exercises (numbers differ from the lab's own settings)
     ===================================================================== */
  const X = (t, f, s, r) => ({ t, f, s, r }), WK = (a) => LabKit.W_(a);
  const exercises = [
    { id: "l5-q1", title: "Exercise 1: When Is the LED On?", q: `<p>A board has a <strong>baseline of 18</strong> and <strong>HALL_DELTA = 35</strong>.</p>`, fig: table(["Reading", "A", "B", "C", "D"], [["Hall (raw)", "50", "−20", "53", "−16"]], "tn"),
      ans: [{ l: "Upper limit", u: "", v: 53, tol: 0 }, { l: "Lower limit", u: "", v: -17, tol: 0 }, { l: "How many of the four readings turn the LED on?", u: "", v: 2, tol: 0 }], hints: ["The limits are the baseline plus and minus HALL_DELTA.", "The LED is on at the limit or beyond it. Check each reading against both limits."],
      working: () => WK([X("Limits", "baseline ± HALL_DELTA", "18 + 35 and 18 − 35", "<strong>53</strong> and <strong>−17</strong>"), X("Check each one", "on when ≥ 53 or ≤ −17", "A: 50 off, B: −20 on, C: 53 on, D: −16 off", "<strong>2 readings</strong>")]) },
    { id: "l5-q2", title: "Exercise 2: How Long Can It Wait?", q: `<p>A station takes one reading every <strong>30 s</strong>. Its queue holds <strong>48 readings</strong>. The queue is empty when the Wi-Fi fails.</p>`, fig: table(["Setting", "Value"], [["Time between readings", "30 s"], ["Places in the queue", "48"]], "tn"),
      ans: [{ l: "Time until the queue is full", u: "min", v: 24, tol: 0.1 }, { l: "Readings lost if the Wi-Fi is off for 40 min", u: "", v: 32, tol: 0.5 }], hints: ["Each reading fills one place. Multiply the places by the time of one reading, then change seconds to minutes.", "How many readings are taken in 40 minutes? The queue keeps the first ones only."],
      working: () => WK([X("Time to fill", "places × interval", "48 × 30 s = 1440 s", "<strong>24 min</strong>"), X("Readings in 40 min", "time ÷ interval", "2400 ÷ 30", "80 readings"), X("Lost", "taken − places", "80 − 48", "<strong>32 readings</strong>")]) },
    { id: "l5-q3", title: "Exercise 3: How Long Is the Recovery?", q: `<p>When the Wi-Fi comes back, <strong>15 readings</strong> are waiting. One reading is uploaded every <strong>16 s</strong>.</p>`, fig: table(["Case", "New readings"], [["A", "Sampling is paused"], ["B", "One new reading every 24 s"]], "tn"),
      ans: [{ l: "Case A: time for all 15 uploads", u: "min", v: 4, tol: 0.05 }, { l: "Case B: in 48 s, by how many does the queue get shorter?", u: "", v: 1, tol: 0 }, { l: "Case B: time until the queue is empty", u: "min", v: 12, tol: 0.3 }], hints: ["In case A every upload makes the queue one shorter. Multiply, then change to minutes.", "In case B count the uploads and the new readings in 48 s. The queue gets shorter only by the difference."],
      working: () => WK([X("Case A", "readings × time per upload", "15 × 16 s = 240 s", "<strong>4 min</strong>"), X("Case B in 48 s", "uploads − new readings", "48 ÷ 16 = 3 uploads, 48 ÷ 24 = 2 new", "<strong>1 shorter</strong>"), X("Case B, all 15", "15 × 48 s", "720 s", "<strong>12 min</strong>")]) },
    { id: "l5-q4", title: "Exercise 4: Read the Serial Monitor", q: `<p>A group sees these lines, one after the other.</p>`, fig: `<pre class="ser5">Sample 31: Hall=92 LED=1 WiFi=1 Pending=5
Uploaded sample 27. Pending=4
Sample 32: Hall=95 LED=1 WiFi=1 Pending=5
Upload failed. Code -304. Pending=5
Sample 33: Hall=22 LED=0 WiFi=1 Pending=6</pre>`,
      ans: [{ l: "Which sample did the failed upload try to send?", u: "", v: 28, tol: 0 }, { l: "Which sample will be tried next?", u: "", v: 28, tol: 0 }, { l: "What happened to the magnet between samples 32 and 33?", opts: ["It was moved away", "It was brought near", "Its pole was changed while it stayed near"], v: 0 }], hints: ["The oldest waiting reading is always sent first. Which one was uploaded just before?", "A failed upload removes nothing. For the magnet, look at the LED and the Hall reading together."],
      working: () => WK([X("Next in line", "after 27 comes the next oldest", "28, 29, 30, 31, 32 are waiting", "<strong>sample 28</strong>"), X("After code −304", "not 200, so nothing is removed", "28 is still at the head", "<strong>sample 28 again</strong>"), X("The magnet", "LED 1 → 0 and the reading falls back", "95 → 22", "<strong>moved away</strong>")]) },
    { id: "l5-q5", title: "Exercise 5: Storage for One Day", q: `<p>Each update is stored in the cloud. A group sends one update every <strong>20 s</strong> with three fields, all day.</p>`, fig: table(["Item", "Value"], [["Time between updates", "20 s"], ["Size of one waiting reading in SRAM", "12 bytes"]], "tn"),
      ans: [{ l: "Updates in 24 hours", u: "", v: 4320, tol: 1 }, { l: "SRAM needed to keep one whole day of readings", u: "bytes", v: 51840, tol: 60 }, { l: "Where should the data of a whole semester be kept?", opts: ["In the cloud", "In SRAM", "In the Serial Monitor"], v: 0 }], hints: ["How many seconds are there in a day? Divide by the time between updates.", "Multiply the number of readings by the size of one. Then think about what a power cut does to each kind of storage."],
      working: () => WK([X("Seconds in a day", "24 × 3600", "", "86 400 s"), X("Updates", "86 400 ÷ 20", "", "<strong>4320</strong>"), X("SRAM", "4320 × 12 bytes", "", "<strong>51 840 bytes</strong>, and all of it is lost in a power cut"), X("For a semester", "long-term and safe from a power cut", "", "<strong>the cloud</strong>")]) }
  ];

  const sections = [
    { id: "equipment", group: "kit", title: "Equipment and Software", toc: "Equipment", intro: `<p>Tick each item as you get it ready.</p>`, mount: LabKit.kit("nmk-lab5-kit", KIT, SOFT) },
    { id: "flow", group: "kit", title: "The Lab at a Glance", toc: "At a Glance", intro: "", mount: mountFlow },
    { id: "path", group: "kit", title: "From a Sensor to the Cloud", toc: "IoT and the Cloud", intro: `<p>Tap each step to follow one reading.</p>`, mount: mountPath },
    { id: "version", group: "l1", title: "Use the Right Board Version", toc: "Board Version", intro: "", mount: mountVersion },
    { id: "library", group: "l1", title: "Add the ThingSpeak Library", toc: "Library", intro: "", mount: mountLibrary },
    { id: "channel", group: "l2", title: "Make a Channel", toc: "Channel and Keys", intro: "", mount: mountChannel, after: checkBox(["My real channel has Fields 1, 2 and 3 ticked.", "I know my Channel ID and where my Write API Key is."]) },
    { id: "p1", group: "l3", title: "Read the Sensors and Send the Values", toc: "The Program", intro: "", mount: mountP1 },
    { id: "codes", group: "l3", title: "What the Codes Mean", toc: "Codes", intro: "", mount: mountCodes },
    { id: "test", group: "l4", title: "Test It with a Magnet", toc: "Test", intro: `<p>Hold the magnet above the metal cover of the ESP32, where the chip is.</p>`, mount: mountTest, after: fixBox([["Dots on the Serial Monitor that never stop", "Wrong hotspot name or password, or the hotspot uses 5 GHz. On an iPhone turn on Maximise Compatibility."], ["The Hall reading never changes", "Try the other pole, go closer, and take off any wire on VP and VN."], ["The temperature is exactly the same every time", "On some boards the internal sensor doesn't work and always gives the same value (often 53.33 °C). Try another board, or tell your instructor."], ["Strange symbols", "Set the Serial Monitor to 115200 baud."]]) },
    { id: "led", group: "l5", title: "Add the LED", toc: "LED", intro: `<p>Connect the LED to the board here first. Tap one point, then the other, and the wire appears.</p>`, mount: mountLed },
    { id: "threshold", group: "l5", title: "Choose the Threshold", toc: "Threshold", intro: "", mount: mountThreshold },
    { id: "half", group: "l5", title: "The Half Sketch You Are Given", toc: "Half Sketch", intro: "", mount: mountHalf },
    { id: "queue", group: "l5", title: "Readings That Wait in Line", toc: "The Queue", intro: "", mount: mountQueue },
    { id: "jobs", group: "l5", title: "The Seven Jobs of loop()", toc: "Seven Jobs", intro: "", mount: mountJobs },
    { id: "interrupt", group: "l5", title: "Switch the Wi-Fi Off", toc: "Wi-Fi Interruption", intro: "", mount: mountInterrupt },
    { id: "task", group: "task", title: "Write Your Own loop()", toc: "The Task", intro: "", mount: mountTask },
    { id: "plan", group: "task", title: "My Lab Plan", toc: "My Lab Plan", intro: `<p>Fill this in with your group before the lab. It is kept on this device.</p>`, mount: mountPlan }
  ];
  const G = ["kit", "l1", "l2", "l3", "l4", "l5"].map((k) => ({ key: k, list: `#${k}List`, toc: `#${k}Toc` })).concat([{ key: "task", list: "#taskList" }]);
  Lab.page({ lab: 5, collapseWorking: true, sections, groups: G, exercises, exList: "#exList", exerciseCarousel: true });
  const GATE = LabKit.gate(BANK, "nmk-lab5-prelab");
  GATE.mount($("#quizBox")); GATE.setLock(GATE.passed()); LabKit.stepCaption();
  if (!GATE.passed() && /^#(task|plan)$/.test(location.hash)) setTimeout(() => $("#labtask").scrollIntoView(), 0);
  };

  // Lecturers only: <body data-draft> keeps the page closed until a lecturer is signed in. Remove the attribute to open it for everyone.
  if (!document.body.hasAttribute("data-draft")) { start(); return; }
  let done = false;
  const look = (st) => {
    const ok = !!(st.user && window.NMKAccount.isAdmin(st.user.email));
    document.body.toggleAttribute("data-draft", !ok);
    if (!ok || done) return;
    done = true;
    const bar = document.createElement("div"); bar.className = "draft-bar"; bar.innerHTML = '<div class="wrap">🔒 Lecturers only. Students can’t open this page yet.</div>';
    document.getElementById("main").prepend(bar);
    start();
    if (location.hash.length > 1) { const t = document.getElementById(location.hash.slice(1)); if (t) t.scrollIntoView(); }
  };
  const ask = () => { if (window.NMKAccount) window.NMKAccount.on(look); };   // account.js loads later than this script
  if (window.NMKAccount) ask(); else document.addEventListener("DOMContentLoaded", ask);
})();
