/* The mini project (project.html): group registration, the title proposal, the lecturers' review, the title-clash
   check and the class's list of approved titles. Opened to students by the lecturer's switch (meta/project.released),
   like the game. Firestore:
   - meta/project        { released, dueAt }: the switch and the proposal deadline (lecturers write)
   - pgroups/{id}        a group: leader, memberM and inviteM (matric numbers), declinedM, status (forming, submitted,
                         amend, approved), proposal, history, review, no (group number, given at the first approval), ai,
                         reopen { w, until } (a logbook week a lecturer reopened for this group)
   - plog/{group}_w{week} the weekly logbook: sum (summary), files { f<uploadId>: { n, s, t, by, bn, at, u, url, did } }, comment
   - uploads/{id} (kind "pj") a supporting document on its way to the lecturer's Drive (apps-script/pjdocs.gs)
   - pmember/{sem_matric} one per student: the group they are in, so nobody is in two groups
   - ptitles/{id}        an approved title for the whole class: number, title, industry, synopsis, parts, members
   Names come from the class list (meta/classmates for students, roster for lecturers). */
(function () {
  "use strict";
  // the page has three tabs: Guidelines, Group and Title Submission (#project), Progress Monitoring (#projectProg)
  const host = document.getElementById("project"), host2 = document.getElementById("projectProg");
  if (!host || typeof COURSE === "undefined") return;
  const root = document.querySelector("main") || document;
  const $ = (s, r = root) => r.querySelector(s), $$ = (s, r = root) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const SEM = COURSE.semesterId, SLUG = String(SEM).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const SEC = { mon: "Monday", wed: "Wednesday", thu: "Thursday" };
  const IND = { a: "Electronics industry", b: "Semiconductor industry", c: "Energy management" };
  const PLAT = ["ThingSpeak", "Blynk", "Webpage hosted by the ESP32", "Other"];
  const STATUS = { forming: "Forming", submitted: "Waiting for review", amend: "Amendment requested", approved: "Approved" };
  const DUE0 = "2026-11-29T23:59:00+08:00";   // Sunday of week 8
  const MAX = 4, MIN = 3, WORDS = 150;
  let A = null, db = null, FV = null, isLec = false, me = null, meta = {}, mates = [], unsubs = [];
  const stop = () => unsubs.splice(0).forEach((f) => { try { f(); } catch (e) { /* gone */ } });
  const ms = (t) => (t && t.toMillis ? t.toMillis() : typeof t === "number" ? t : t ? Date.parse(t) || 0 : 0);
  const dueMs = () => ms(meta.dueAt) || Date.parse(DUE0);
  const beforeDue = () => Date.now() < dueMs();
  const when = (t) => { if (!t) return "–"; const d = new Date(ms(t) + 8 * 3600000); return `${d.getUTCDate()} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getUTCMonth()]} ${d.getUTCFullYear()}, ${((d.getUTCHours() + 11) % 12) + 1}:${String(d.getUTCMinutes()).padStart(2, "0")} ${d.getUTCHours() < 12 ? "AM" : "PM"}`; };
  const words = (s) => (String(s || "").trim().match(/\S+/g) || []).length;
  const gname = (g) => (g.no ? `Group ${String(g.no).padStart(2, "0")}` : "New group (no number yet)");
  const gtag = (no) => `G${String(no).padStart(2, "0")}`;

  /* ---------- the title-clash check: compares the idea, not only the words ---------- */
  // words that say nothing about the idea (English and Malay)
  const STOP = new Set(("a an and the of for with in on to by via at from into using use based system systems sistem smart iot internet things monitor monitoring monitored control controller controlling " +
    "automatic automated auto design development develop project prototype device unit kit module modul sensor sensors data real time realtime alert alarm notification app application dashboard " +
    "esp32 wifi bluetooth thingspeak blynk platform cloud industry industrial dan untuk dengan pintar kawalan pemantauan berasaskan menggunakan yang di ke new simple low cost efficient efficiency").split(" "));
  // everyday words and parts that mean the same thing are counted as one idea
  const SYN = {
    temp: "temperature temp suhu thermistor ntc lm35 ds18b20 thermal heat overheat overheating thermometer",
    humid: "humidity humid kelembapan dht22 dht11 dht moisture",
    level: "level tank ultrasonic hcsr04 depth overflow paras jsnsr04t",
    current: "current acs712 arus ampere amp amps overload overcurrent",
    voltage: "voltage divider volt voltan undervoltage overvoltage",
    energy: "energy power tenaga meter metering kwh consumption usage electricity elektrik saver saving",
    solar: "solar pv photovoltaic panel suria",
    light: "light ldr lux bh1750 cahaya lighting lamp brightness illumination",
    gas: "gas mq2 mq135 mq7 leak leakage smoke asap",
    motion: "pir motion occupancy presence",
    vibration: "vibration getaran sw420 accelerometer mpu6050 adxl345",
    dust: "dust pm25 particulate particle gp2y1010",
    air: "airflow aqi cleanroom ventilation",
    sort: "conveyor sorting sort reject product jam belt",
    battery: "battery bateri soc charge charging charger",
    pump: "pump pam irrigation",
    fan: "fan kipas exhaust cooling",
    weight: "weight loadcell hx711 berat mass scale",
    flow: "flow aliran yfs201 flowmeter",
    pressure: "pressure bmp280 bme280 tekanan",
    fire: "fire flame api",
    soil: "soil tanah",
    pcb: "pcb jig tester testing inspection",
    machine: "machine mesin equipment motor",
    maint: "predictive maintenance health condition fault wear worn failure",
    distance: "distance proximity obstacle ir jarak"
  };
  const CANON = {};
  Object.entries(SYN).forEach(([k, v]) => v.split(" ").forEach((w) => { CANON[w] = k; }));
  const toks = (s) => String(s || "").toLowerCase().replace(/hc-sr04/g, "hcsr04").replace(/load cell/g, "loadcell").replace(/pm2\.5/g, "pm25").replace(/mq-(\d+)/g, "mq$1").replace(/acs-?712/g, "acs712")
    .split(/[^a-z0-9]+/).filter(Boolean).map((w) => (w.length > 4 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w))
    .map((w) => CANON[w] || w).filter((w) => w.length > 1 && !STOP.has(w) && !/^\d+$/.test(w));
  const jac = (a, b) => { const A1 = new Set(a), B1 = new Set(b); if (!A1.size || !B1.size) return 0; let n = 0; A1.forEach((x) => { if (B1.has(x)) n++; }); return n / (A1.size + B1.size - n); };
  const cos = (a, b) => { const f = (l) => l.reduce((m, w) => (m[w] = (m[w] || 0) + 1, m), {}); const x = f(a), y = f(b); let d = 0, nx = 0, ny = 0;
    Object.keys(x).forEach((k) => { nx += x[k] * x[k]; if (y[k]) d += x[k] * y[k]; }); Object.values(y).forEach((v) => { ny += v * v; }); return nx && ny ? d / Math.sqrt(nx * ny) : 0; };
  const sensorsOf = (p) => (p.sensors || []).flatMap((s) => toks(s.name));
  const calOf = (p) => { const s = (p.sensors || []).find((x) => x.cal); return s ? toks(s.name)[0] || "" : ""; };
  // 0 (different) to 1 (the same idea)
  function similarity(p, q) {
    if (!p || !q) return 0;
    const t = jac(toks(p.title), toks(q.title));
    const x = cos(toks(`${p.title} ${p.synopsis} ${(p.conds || []).map((c) => c.name).join(" ")}`), toks(`${q.title} ${q.synopsis} ${(q.conds || []).map((c) => c.name).join(" ")}`));
    const s = jac(sensorsOf(p), sensorsOf(q)), c = calOf(p) && calOf(p) === calOf(q) ? 1 : 0, i = p.industry && p.industry === q.industry ? 1 : 0;
    return Math.min(1, 0.3 * t + 0.25 * x + 0.3 * s + 0.05 * c + 0.1 * i);
  }
  const level = (v) => (v >= 0.5 ? "red" : v >= 0.32 ? "amber" : "green");
  const LEVEL = { red: "🔴 Likely clash", amber: "🟠 Similar", green: "🟢 Different" };

  /* ---------- the parts list students choose from (they may type others) ---------- */
  const SENSORS = ["Ultrasonic sensor (HC-SR04)", "IR obstacle sensor", "LM35 temperature sensor", "Thermistor (NTC)", "DS18B20 temperature sensor", "DHT22 temperature and humidity", "DHT11 temperature and humidity",
    "ACS712 current sensor", "Voltage divider (to the ADC)", "LDR (light)", "BH1750 lux sensor", "PIR motion sensor", "MQ-2 gas sensor", "MQ-135 air quality sensor", "Vibration sensor (SW-420)",
    "MPU6050 accelerometer", "Dust sensor (GP2Y1010)", "Capacitive soil moisture sensor", "Potentiometer (angle or position)", "Load cell with HX711", "Water flow sensor (YF-S201)", "Water level sensor", "Flame sensor", "BMP280 pressure sensor",
    "Turbidity sensor (analog)", "pH sensor (analog)", "TDS water quality sensor (analog)", "DS18B20 waterproof water temperature probe"];   // a suggestion list only: students may type any sensor
  const OUTS = ["Relay with fan", "Relay with pump", "Relay cuts the load", "Servo motor", "DC motor", "Buzzer", "LED", "RGB LED", "LCD 16x2 (I2C)", "OLED display", "PWM fan", "Solenoid valve", "Stepper motor", "Relay with water pump", "Aerator (air pump)"];
  // the guideline's example titles (★ = the sensor to calibrate)
  const EXAMPLES = [
    ["a", [["Product sorting and jam detection on a conveyor", "★ Ultrasonic (product height); IR obstacle (counter)", "Undersize / OK / Oversize", "Servo reject arm; buzzer; relay stops the conveyor motor", "Ruler"],
      ["PCB test-jig voltage and current checker", "★ Voltage divider to the ADC; ACS712 current", "Under / OK / Over voltage", "Relay cuts power; buzzer; LCD result", "Multimeter"],
      ["Production machine health monitor", "★ LM35 or thermistor; vibration sensor", "Normal / Warning / Critical", "Fan relay; buzzer; relay stops the motor", "Known temperatures or DS18B20"],
      ["ESD-safe workstation humidity monitor", "★ Thermistor; DHT22", "Too dry / Normal / Too humid", "Humidifier or fan relay; buzzer; LED", "Known temperatures or DS18B20"]]],
    ["b", [["Wet-bench tank temperature and level controller (water as the liquid)", "★ Ultrasonic or capacitive level; DS18B20", "Low / Normal / Overflow", "Pump relay; buzzer; servo valve", "Ruler on the tank"],
      ["Gas cabinet leak and temperature monitor", "★ Thermistor; MQ-2 gas sensor", "Safe / Warning / Danger", "Exhaust fan relay; buzzer; servo closes the valve", "Known temperatures or DS18B20"],
      ["Vacuum pump predictive maintenance", "★ ACS712 current; vibration sensor", "Normal / Worn / Fault", "Relay shuts down the pump; buzzer; app alert", "Multimeter"],
      ["Cleanroom air quality and airflow control", "★ Potentiometer airflow flap; dust sensor", "Clean / Moderate / Contaminated", "PWM fan; relay; buzzer", "Protractor"]]],
    ["c", [["Solar panel monitor with smart load switching", "★ Voltage divider (panel); LDR or BH1750", "Low / Medium / High generation", "Load relay; LED; fan", "Multimeter"],
      ["Smart DC energy meter with overload protection", "★ ACS712 current; voltage divider", "Normal / Warning / Overload", "Relay cuts the load; buzzer; LCD", "Multimeter"],
      ["Classroom lighting and fan energy saver", "★ LDR; PIR; DHT22", "Bright / Dim / Dark", "PWM LED lamp; fan relay; buzzer", "BH1750 lux sensor"],
      ["Battery bank state-of-charge monitor", "★ Voltage divider; thermistor", "Full / Normal / Low", "Charger or load relay; buzzer; LED", "Multimeter"],
      ["Water tank pump energy saver", "★ Ultrasonic level; ACS712", "Low / Normal / Full", "Pump relay; buzzer; LCD", "Ruler"]]]
  ];

  /* ---------- the key dates, the timeline and the example titles (week numbers include the mid-term break) ---------- */
  (function pageText() {
    const day0 = Date.parse(`${COURSE.semesterStart}T00:00:00+08:00`), wkOf = (iso) => Math.floor((Date.parse(`${iso}T00:00:00+08:00`) - day0) / 604800000) + 1;
    const q = new URLSearchParams(location.search).get("today"), now = q && /^\d{4}-\d{2}-\d{2}$/.test(q) ? q : new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10), w = wkOf(now);
    const M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], dd = (t) => { const d = new Date(t); return `${d.getUTCDate()} ${M[d.getUTCMonth()]}`; };
    const span = (a, b) => { const s = day0 + 7 * (a - 1) * 86400000 + 8 * 3600000, e = day0 + (7 * b - 1) * 86400000 + 8 * 3600000; return `${dd(s)} to ${dd(e)} ${new Date(e).getUTCFullYear()}`; };
    const box = document.getElementById("pjDates");
    if (box) box.innerHTML = [[7, 7, "Week 7", "Released: the brief, group registration and title proposals"], [8, 8, "Week 8", "Groups formed; proposal due Sunday, 11:59 PM"],
      [10, 14, "Weeks 10 to 14", "Weekly progress logbook"], [15, 15, "Week 15", "Demonstration, oral verification and peer evaluation"]]
      .map(([a, b, t, d]) => `<div class="pj-date${w >= a && w <= b ? " now" : ""}"><b>${t}</b><span>${d}</span></div>`).join("");
    const tl = document.getElementById("pjTime");
    if (tl) tl.innerHTML = [[7, 7, "Release", "The brief, group registration and title proposals open on this page."],
      [8, 8, "Groups and title proposals", "Mini project briefing. Register your group and submit your title proposal on this page by Sunday, 11:59 PM."],
      [10, 14, "Progress logbook", "Each week your group submits on this page a short summary (progress, problems met and plan for next week) with 1 or 2 supporting documents, such as your block diagram, flow chart, circuit drawing or photos of your work. Due Sunday at 11:59 PM; after that the week is locked."],
      [12, 12, "Progress check", "Sensors read by the ESP32; calibration started."],
      [14, 14, "Discussion", "Mini project discussion with the lecturers."],
      [15, 15, "Demonstration", "Group technical demonstration and individual oral verification. Submit the report on URLearn, and the peer evaluation on this page."]]
      .map(([a, b, t, d]) => `<li class="${w >= a && w <= b ? "now" : w > b ? "past" : ""}"><span class="pj-tw">Week ${a}${b > a ? ` to ${b}` : ""}<small>${span(a, b)}</small></span><span><b>${t}</b>${d}</span></li>`).join("");
    const ex = document.getElementById("pjExamples");
    if (ex) ex.innerHTML = EXAMPLES.map(([ind, rows]) => `<details class="pj-fold"><summary><span class="pj-ft">${IND[ind]} <small>(${rows.length} examples)</small></span><span class="pj-fs2"></span></summary><div class="pj-fb"><div class="pj-scroll"><table class="pj-table pj-ex"><thead><tr><th scope="col">Title</th><th scope="col">Sensors</th><th scope="col">3 conditions</th><th scope="col">Actuators and outputs</th><th scope="col">Calibration reference</th></tr></thead>
      <tbody>${rows.map((r) => `<tr><th scope="row">${esc(r[0])}</th>${r.slice(1).map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div></div></details>`).join("");
    guideUX();
  })();
  /* ---------- Guidelines: the side menu shows where you are; on phones it is a "Sections" menu; wide tables become cards ---------- */
  function guideUX() {
    const toc = document.querySelector(".pj-toc");
    // rubric and example tables: each cell knows its column name, so a phone can show the table as cards
    document.querySelectorAll(".pj-rub, .pj-ex, .pj-marks").forEach((t) => { const hs = [...t.querySelectorAll("thead th")].map((h) => h.textContent.trim()); t.querySelectorAll("tbody tr").forEach((tr) => [...tr.children].forEach((c, i) => c.setAttribute("data-label", hs[i] || ""))); t.classList.add("pj-cards"); });
    if (!toc) return;
    const links = [...toc.querySelectorAll("a[href^='#']")], secs = links.map((a) => document.getElementById(a.getAttribute("href").slice(1))).filter(Boolean), btn = toc.querySelector(".pj-tocb");
    const mark = (id) => { links.forEach((a) => { const on = a.getAttribute("href") === `#${id}`; a.classList.toggle("on", on); if (on) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current"); }); const cur = links.find((a) => a.classList.contains("on")); if (btn) btn.querySelector("span").textContent = cur ? `· ${cur.textContent}` : ""; };
    // where you are: the last section whose top has passed a line just under the header; at the very bottom, the last one.
    // A click lights its own section at once and holds it while the page scrolls there.
    let hold = null, holdT = 0, raf = 0;
    const line = () => (parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 84) + 24;
    const spy = () => {
      raf = 0;
      if (!secs.length || !secs[0].offsetParent) return;          // Guidelines hidden: nothing to follow
      if (hold) { mark(hold); return; }
      const L = line(); let cur = secs[0].id;
      secs.forEach((x) => { if (x.getBoundingClientRect().top <= L) cur = x.id; });
      if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) cur = secs[secs.length - 1].id;
      mark(cur);
    };
    const later = () => { if (!raf) raf = requestAnimationFrame(spy); };
    addEventListener("scroll", () => { if (hold) { clearTimeout(holdT); holdT = setTimeout(() => { hold = null; later(); }, 180); } later(); }, { passive: true });
    addEventListener("resize", later);
    links.forEach((a) => a.addEventListener("click", () => { hold = a.getAttribute("href").slice(1); mark(hold); clearTimeout(holdT); holdT = setTimeout(() => { hold = null; later(); }, 1500); }));
    document.addEventListener("pj:tab", (e) => { if (e.detail === "guidelines") setTimeout(later, 0); });
    later();
    if (btn) {
      btn.hidden = false;
      const close = () => { toc.classList.remove("open"); btn.setAttribute("aria-expanded", "false"); };
      btn.addEventListener("click", () => { const o = !toc.classList.contains("open"); toc.classList.toggle("open", o); btn.setAttribute("aria-expanded", String(o)); });
      links.forEach((a) => a.addEventListener("click", close));
      document.addEventListener("click", (e) => { if (toc.classList.contains("open") && !toc.contains(e.target)) close(); });
      document.addEventListener("keydown", (e) => { if (e.key === "Escape" && toc.classList.contains("open")) { close(); btn.focus(); } });
    }
    // a link into a folded part opens it
    const openTo = () => { const el = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1))); const d = el && el.closest("details.pj-fold"); if (d) d.open = true; };
    addEventListener("hashchange", openTo); openTo();
  }

  /* ---------- the page's three tabs: #guidelines, #group, #progress (a guideline section's own link opens Guidelines) ---------- */
  const PTABS = ["guidelines", "group", "progress"];
  let pageTab = "guidelines";
  function showTab(t) {
    pageTab = t;
    $$(".pj-panel").forEach((p) => { p.hidden = p.id !== t; });
    $$("[data-ptab]").forEach((a) => { a.setAttribute("aria-selected", String(a.dataset.ptab === t)); if (a.dataset.ptab === t) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
    document.dispatchEvent(new CustomEvent("pj:tab", { detail: t }));
  }
  // with no tab in the address: Guidelines until week 7, Group and Title until week 9, then Progress Monitoring
  const tabNow = () => { const w = Math.floor((Date.now() - Date.parse(`${COURSE.semesterStart}T00:00:00+08:00`)) / 604800000) + 1; return w >= 10 ? "progress" : w >= 7 ? "group" : "guidelines"; };
  function fromHash() {
    const h = decodeURIComponent(location.hash.slice(1));
    if (PTABS.includes(h)) return showTab(h);
    if (h === "register") return showTab("group");
    const el = h && document.getElementById(h), panel = el && el.closest(".pj-panel");
    if (panel) {
      showTab(panel.id); const go = () => el.scrollIntoView({ behavior: "instant", block: "start" }); go();
      let moved = false; const stop = () => { moved = true; };
      ["wheel", "touchstart", "keydown", "mousedown"].forEach((t) => addEventListener(t, stop, { once: true, passive: true }));
      const again = () => { if (!moved) go(); };
      [250, 900, 2000].forEach((ms) => setTimeout(again, ms)); addEventListener("load", again, { once: true });
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(again);
      return;
    }
    showTab(tabNow());
  }
  $$("[data-ptab]").forEach((a) => a.addEventListener("click", (e) => { e.preventDefault(); if (pageTab === a.dataset.ptab) return; history.pushState(history.state, "", `#${a.dataset.ptab}`); showTab(a.dataset.ptab); }));
  addEventListener("hashchange", fromHash);
  // the bar's links switch the page tab (after a lecturer's own handler has chosen the view inside it)
  document.getElementById("pjBar").addEventListener("click", (e) => {
    const a = e.target.closest("a[href^='#']"); if (!a) return;
    const t = a.getAttribute("href").slice(1); if (!PTABS.includes(t)) return;
    e.preventDefault();
    setTimeout(() => { if (pageTab !== t) { history.pushState(history.state, "", `#${t}`); showTab(t); } else document.dispatchEvent(new CustomEvent("pj:tab", { detail: t })); window.scrollTo({ top: Math.min(window.scrollY, (document.getElementById(t) || document.body).offsetTop - 80) }); }, 0);
  });
  addEventListener("popstate", () => { const h = location.hash.slice(1); if (PTABS.includes(h) && h !== pageTab) showTab(h); });
  fromHash();

  /* ---------- start: who sees what ---------- */
  function boot() {
    A = window.NMKAccount;
    if (!A) { host.innerHTML = `<p class="small-note">The mini project system needs the course account system, which didn't load. Please reload the page.</p>`; return; }
    db = A.db; FV = firebase.firestore.FieldValue;
    A.on((st) => { if (st.ready) start(st); });
  }
  let started = "";
  async function start(st) {
    const key = st.user ? `${st.user.uid}|${st.profile && st.profile.status}` : "out";
    if (key === started) return;
    started = key; stop();
    if (!st.user) { gate(`<p><strong>Sign in to register your group.</strong> Use your studentmail account.</p><button type="button" class="btn" data-signin>Sign in with Google</button>`); return; }
    isLec = A.isAdmin(st.user.email);
    try { const d = await db.collection("meta").doc("project").get(); meta = d.exists ? d.data() : {}; } catch (e) { meta = {}; }
    if (isLec) return lecturer();
    me = st.roster && st.roster.status === "active" ? { m: String(st.roster.matric), n: st.roster.name, s: st.roster.section || "" } : null;
    if (!me) { gate(`<p><strong>You are not on the NMK42003 class list.</strong> The mini project is for students of this course. If you take NMK42003, please tell your lecturer.</p>`); return; }
    if (!meta.released) { gate(`<p><strong>Group registration opens in week 7.</strong> Your lecturer will open it here. Read the brief, requirements and rubric below in the meantime.</p>`); return; }
    try { const d = await db.collection("meta").doc("classmates").get(); mates = d.exists ? (d.data().list || []) : []; } catch (e) { mates = []; }
    student();
  }
  // the bar under the page tabs: the student's project at a glance, or the class at a glance for lecturers
  function bar(html) { const b = document.getElementById("pjBar"); if (b) { b.innerHTML = html || ""; b.hidden = !html; } }
  function gate(html) {
    [host, host2].forEach((h) => { if (!h) return; h.innerHTML = `<div class="pj-gate">${html}</div>`; const b = $("[data-signin]", h); if (b) b.addEventListener("click", () => A.signIn()); });
  }
  const nameOf = (m) => { const x = mates.find((y) => String(y.m) === String(m)); return x ? x.n : `Matric ${m}`; };
  const secOf = (m) => { const x = mates.find((y) => String(y.m) === String(m)); return x && x.s ? SEC[x.s] : ""; };
  const hist = (g, act, note) => (g.history || []).concat([{ at: Date.now(), by: isLec ? "Lecturer" : me.n, act, note: note || "", title: g.proposal ? g.proposal.title : "" }]).slice(-60);

  /* ---------- the weekly progress logbook (weeks 10 to 14): one entry per group per week, plog/{group}_w{week} ----------
     One summary text and 1 or 2 supporting documents (PDF or image, up to 10 MB each). A group submits and edits during
     the week (Monday 00:00 to Sunday 23:59, Malaysia time); after that the week is locked, unless a lecturer reopens it
     for that group (pgroups.reopen = { w, until }). The files travel like the absence-notice documents: saved in
     Firestore (uploads/{id} with kind "pj", in parts), then the lecturer's Apps Script (notices.gs + pjdocs.gs, on its
     5-minute timer) moves them into the lecturer's Drive and puts the Drive link on the entry (files.f<id>.url).
     The rules check the week with meta/project.logDay0 (Monday of week 1), which the lecturer's page writes once. */
  const LOG_WEEKS = [10, 11, 12, 13, 14];
  const DAY0 = Date.parse(`${COURSE.semesterStart}T00:00:00+08:00`);
  const nowMs = () => { const q = new URLSearchParams(location.search).get("today"); return q && /^\d{4}-\d{2}(-\d{2})?(T[\d:]+)?$/.test(q) ? Date.parse(q.length > 10 ? `${q}+08:00` : `${q}T12:00:00+08:00`) : Date.now(); };
  const weekStart = (w) => DAY0 + 7 * (w - 1) * 86400000, weekEnd = (w) => weekStart(w + 1) - 1000;   // Monday 00:00 to Sunday 23:59:59
  const curWeek = () => Math.floor((nowMs() - DAY0) / 604800000) + 1;
  const reopenOf = (g, w) => { const r = g && g.reopen; return r && +r.w === w && ms(r.until) > nowMs() ? ms(r.until) : 0; };
  const canEdit = (g, w) => nowMs() >= weekStart(w) && (nowMs() <= weekEnd(w) || !!reopenOf(g, w));
  // submitted, this week (not yet), missing (the week is over), reopened by the lecturer, or not open yet
  const logState = (e, w, g) => (e ? "ok" : nowMs() < weekStart(w) ? "soon" : nowMs() <= weekEnd(w) ? "open" : reopenOf(g, w) ? "reopen" : "missing");
  const LOGS = { ok: "✓ Submitted", missing: "Missing", open: "This week", soon: "Not open yet", reopen: "Reopened" };
  const dayOf = (t) => { const d = new Date(t + 8 * 3600000); return `${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getUTCDay()]} ${d.getUTCDate()} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getUTCMonth()]}`; };
  const SQ5 = { ok: "✓", missing: "✗", open: "●", soon: "·", reopen: "🔓" };
  const leftOf = (w) => { const d = (weekEnd(w) - nowMs()) / 86400000; return d < 1 ? "due tonight" : d < 2 ? "1 day left" : `${Math.floor(d)} days left`; };
  // a lecturer's comment the group hasn't opened yet (kept on this device only: not an "nmk-" key, so it never syncs)
  const SEEN = "nmkpjseen", seenGet = () => { try { return JSON.parse(localStorage.getItem(SEEN)) || {}; } catch (e) { return {}; } };
  const isNewCmt = (gid, w, e) => !!(e && e.comment && e.comment.text && ms(e.comment.at) > (seenGet()[`${gid}_${w}`] || 0));
  const markSeen = (gid, w, e) => { if (!isNewCmt(gid, w, e)) return; try { const o = seenGet(); o[`${gid}_${w}`] = ms(e.comment.at); localStorage.setItem(SEEN, JSON.stringify(o)); } catch (x) { /* private mode */ } };
  const TEMPLATE = "Progress:\n\nProblems met:\n\nPlan for next week:\n";
  const FILE_MAX = 10 * 1024 * 1024, MAXF = 2, PART = 900000, FTYPES = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png" };
  const filesOf = (e) => Object.entries((e && e.files) || {}).map(([k, f]) => Object.assign({ k }, f)).sort((a, b) => (a.at || 0) - (b.at || 0));
  const mb = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
  const fileIco = (t) => (/pdf/.test(t || "") ? "📄" : "🖼");
  function fileLi(f, opts = {}) {
    const name = esc(f.n || "file"), link = f.url ? `<a href="${esc(f.url)}" target="_blank" rel="noopener">${name}</a>` : opts.open ? `<button type="button" class="pj-flink" data-fopen="${esc(f.u)}">${name}</button>` : `<span>${name}</span>`;
    const late = !f.url && Date.now() - (f.at || 0) > 3 * 3600000, st = f.url ? (opts.lec ? `In your Drive${f.sh ? ", shared with the group" : ""}` : f.sh ? "✓ Saved to Drive. Your whole group can open it: sign in to Google with your studentmail" : "✓ Saved to your lecturer's Drive") : late ? (opts.lec ? "Not received" : "Not received: remove it and add it again") : opts.lec ? "Saving to Drive (within a few minutes)" : "Your group can open it now · moving to Drive within a few minutes";
    return `<li class="pj-file${f.url ? " done" : ""}"><span class="pj-fi" aria-hidden="true">${fileIco(f.t)}</span><span class="pj-fn">${link}<small>${mb(f.s || 0)} · ${esc(f.bn || f.by || "")} · ${esc(when(f.at))} · ${st}</small></span>${opts.remove ? `<button type="button" class="btn ghost small" data-fdel="${esc(f.k)}">Remove</button>` : ""}</li>`;
  }
  function logEntry(e, g, w, names, opts = {}) {
    const nm = names || ((m) => m), fs = filesOf(e);
    const text = e.sum != null ? `<div class="pj-sum">${esc(e.sum)}</div>`
      : `<dl class="pj-dl"><dt>What we did</dt><dd>${esc(e.done)}</dd><dt>Who did what</dt><dd><ul>${g.memberM.map((m) => `<li><strong>${esc(nm(m))}</strong>: ${esc((e.members || {})[m] || "–")}</li>`).join("")}</ul></dd><dt>Problems</dt><dd>${esc(e.problems || "–")}</dd><dt>Plan for next week</dt><dd>${esc(e.next || "–")}</dd></dl>`;
    return `${text}<h4 class="pj-fh">Supporting Documents</h4>${fs.length ? `<ul class="pj-files">${fs.map((f) => fileLi(f, opts)).join("")}</ul>` : `<p class="pj-warn">No document.</p>`}
      <p class="small-note">Submitted by ${esc(e.byName || e.by)}, ${esc(when(e.at))}${ms(e.at) > weekEnd(w) ? " (in a reopened week)" : ""}${e.editedAt ? ` · edited ${esc(when(e.editedAt))}${e.editedByName ? ` by ${esc(e.editedByName)}` : ""}` : ""}</p>
      ${e.comment && e.comment.text && !opts.noComment ? `<div class="pj-cmt"><strong>Lecturer's comment:</strong> ${esc(e.comment.text)} <small>${esc(when(e.comment.at))}</small></div>` : ""}`;
  }
  // print the whole logbook, or save it as a PDF, for the report (the summary and the names of the documents)
  function printLog(g, logs, names) {
    const old = document.getElementById("pjPrint"); if (old) old.remove();
    const box = document.createElement("div");
    box.id = "pjPrint";
    box.innerHTML = `<h1>Mini Project Progress Logbook</h1><p><strong>${esc(gname(g))}</strong>: ${esc((g.proposal && g.proposal.title) || "")}<br>Members: ${g.memberM.map((m) => esc(names(m))).join(", ")}<br>NMK42003 Instrumentation, ${esc(SEM)}</p>
      ${LOG_WEEKS.map((w) => `<h2>Week ${w} <small>(${dayOf(weekStart(w))} to ${dayOf(weekEnd(w))})</small></h2>${logs[w] ? logEntry(logs[w], g, w, names) : "<p>No entry.</p>"}`).join("")}`;
    document.body.appendChild(box); document.body.classList.add("pj-print");
    const done = () => { box.remove(); document.body.classList.remove("pj-print"); removeEventListener("afterprint", done); };
    addEventListener("afterprint", done);
    window.print();
  }
  // photos are made smaller first (a phone photo is several MB; 1600 px is plenty for a drawing or a circuit)
  const shrink = (file) => new Promise((ok) => {
    if (!/^image\/(jpeg|png)$/.test(file.type)) return ok(null);
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => { const k = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      const g2 = c.getContext("2d"); g2.fillStyle = "#fff"; g2.fillRect(0, 0, c.width, c.height); g2.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      c.toBlob((b) => ok(b && b.size < file.size ? b : null), "image/jpeg", 0.85); };
    img.onerror = () => { URL.revokeObjectURL(url); ok(null); };
    img.src = url;
  });
  const b64 = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1]); r.onerror = () => no(new Error("Could not read the file.")); r.readAsDataURL(blob); });
  // a document still in Firestore (not yet moved to Drive): lecturers, and the members of the group it belongs to
  async function openUpload(id, win) {
    try {
      const u = await db.collection("uploads").doc(id).get(), q = await db.collection("uploads").doc(id).collection("parts").get();
      if (!q.docs.length) { win.document.body.textContent = "This document has just been moved to Drive. Close this tab and open it again from the list."; return; }
      if (u.exists && u.data().parts && q.docs.length < u.data().parts) { win.document.body.textContent = "This document is still being uploaded. Close this tab and try again in a minute."; return; }
      const data = q.docs.sort((a, b) => (a.id < b.id ? -1 : 1)).map((d) => d.data().data).join(""), bin = atob(data), arr = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      win.location.href = URL.createObjectURL(new Blob([arr], { type: (u.exists && u.data().type) || "application/octet-stream" }));
    } catch (e) { win.document.body.textContent = e.code === "permission-denied" ? "This document can't be opened here yet. It will open from Drive in a few minutes: close this tab and try again from the list." : `Could not open the document (${e.code || e}).`; }
  }
  const openDoc = (id) => { const win = window.open("", "_blank"); if (win) { win.document.title = "Opening…"; win.document.body.textContent = "Opening the document…"; openUpload(id, win); } };

  /* ---------- peer evaluation and marks (the rubric's Part D) ---------- */
  const PEER_ITEMS = [["Commitment", "attended meetings and laboratory sessions, met deadlines and was responsible for agreed tasks"],
    ["Collaboration", "worked well with the group, shared information and helped solve problems"],
    ["Contribution", "the amount and quality of work in hardware, programming, calibration, testing and the report"]];
  const SCALE = { 5: "Excellent: led or contributed far beyond what was expected", 4: "Good: contributed fully and reliably", 3: "Satisfactory: contributed what was asked", 2: "Poor: contributed less than expected", 1: "Very poor: contributed little or nothing" };
  const D1 = [["full", "Full", 1.0], ["good", "Good", 0.9], ["partial", "Partial", 0.8], ["weak", "Weak", 0.7], ["none", "None", 0.6]];
  const PARTS = [["A1", "Design requirements", 20], ["A2", "Measurement and calibration", 15], ["A3", "Reliability, build quality and safety", 15], ["B1", "Tool and component selection, system design", 10],
    ["B2", "Test and calibration results with analysis", 12], ["B3", "Limitations and interdependence", 8], ["C1", "Live operation", 10], ["C2", "Fault-finding or modification on request", 10]];
  // the average total (out of 15) a student received from the other members, and the adjustment it gives
  function peerOf(m, g, peers) {
    const got = peers.filter((p) => p.gid === g.id && p.m !== m && p.ratings && p.ratings[m]).map((p) => p.ratings[m].reduce((a, b) => a + (+b || 0), 0));
    const avg = got.length ? got.reduce((a, b) => a + b, 0) / got.length : null;
    return { n: got.length, avg, adj: avg === null ? 0 : avg >= 9 ? 0 : avg >= 6 ? -0.1 : -0.2 };
  }
  const round2 = (x) => Math.round(x * 100) / 100;

  /* =====================================================================
     STUDENTS
     ===================================================================== */
  function student() {
    host.innerHTML = `<div id="pjView"><p class="small-note">Loading…</p></div><section class="pj-tsec" aria-labelledby="pjTitlesH"><span class="pj-over">For the whole class</span><h2 class="pj-h2" id="pjTitlesH">Approved Titles</h2><div id="pjTfilt"></div><div id="pjTitles"></div></section>`;
    if (host2) host2.innerHTML = `<div id="pjLog"></div><div id="pjPeer"></div>`;
    let mineG = null, invites = [], claims = {}, titles = [], editing = false, draft = null, shown = "";
    let logs = {}, logSubs = [], logGid = null, logWeek = null, logEditing = false, picked = [], dropped = [], draftSum = null;
    function fail(e) { $("#pjView").innerHTML = `<p class="small-note">Could not load your group (${esc(e.code || e)}). Reload the page to try again.</p>`; }
    function studentBar() {
      const cw = curWeek(), inW = cw >= LOG_WEEKS[0] && cw <= LOG_WEEKS[LOG_WEEKS.length - 1], g = mineG;
      if (!g) return bar(`<span class="pj-bk">My project</span>${invites.filter((x) => x.status !== "approved").length ? `<a href="#group" class="warn">You have an invitation to a group ›</a>` : beforeDue() ? `<a href="#group" class="warn">You are not in a group yet: register by ${esc(when(dueMs()))} ›</a>` : `<span class="warn">You are not in a group. Please see your lecturer.</span>`}`);
      const e = logs[cw];
      bar(`<span class="pj-bk">My project</span><a href="#group" class="pj-bg"><b>${g.no ? esc(gtag(g.no)) : "Your group"}</b> ${esc((g.proposal && g.proposal.title) || "No title yet")}</a><span class="pj-st ${g.status}">${STATUS[g.status]}</span>
        ${g.status === "amend" ? `<a href="#group" class="warn">Change your proposal ›</a>` : ""}${g.status === "approved" && inW ? (e ? `<a href="#progress" class="ok">✓ Week ${cw} logbook submitted ›</a>` : `<a href="#progress" class="warn">Week ${cw} logbook: not submitted · ${leftOf(cw)} ›</a>`) : ""}${LOG_WEEKS.some((w) => isNewCmt(g.id, w, logs[w])) ? `<a href="#progress">💬 New comment from your lecturer ›</a>` : ""}${meta.peer ? `<a href="#progress">Peer evaluation open ›</a>` : ""}`);
    }
    function paint() {
      const v = $("#pjView"), tt = $("#pjTitles");
      studentBar();
      if (tt) { const f = $("#pjTfilt"); if (f && !f.dataset.on) tfWire(f, tt); tt.innerHTML = titleList(titles, false); tfApply(tt); }
      // keep a half-typed proposal: only redraw the form when the group itself changed
      const sig = JSON.stringify([mineG && [mineG.id, mineG.status, mineG.memberM, mineG.inviteM, mineG.declinedM, mineG.leader, mineG.review, mineG.version, mineG.no, editing ? 0 : mineG.proposal], invites.map((g) => [g.id, g.memberM, g.inviteM]), editing]);
      if (editing && sig === shown && $("#pjForm")) { checks(); return; }
      shown = sig;
      v.innerHTML = mineG ? groupView(mineG) : noGroup();
      wire(); paintLog(); paintPeer();
    }
    /* the logbook card, under the group */
    function watchLogs() {
      const id = mineG ? mineG.id : null;
      if (id === logGid) return;
      logSubs.splice(0).forEach((f) => f()); logs = {}; logGid = id; logEditing = false; logWeek = null; picked = []; dropped = []; draftSum = null;
      if (!id) return;
      LOG_WEEKS.forEach((w) => logSubs.push(db.collection("plog").doc(`${id}_w${w}`).onSnapshot((d) => { if (d.exists) logs[w] = d.data(); else delete logs[w]; paintLog(); }, () => {})));
    }
    unsubs.push(() => logSubs.splice(0).forEach((f) => f()));
    function paintLog(force) {
      const box = $("#pjLog");
      if (!box) return;
      if (!mineG) { box.innerHTML = `<div class="pj-card"><h2 class="h3">Progress Logbook</h2><p>Join or create a group first, in <a href="#group" data-goto="group">Group and Title Submission</a>. Your group's weekly logbook appears here from week ${LOG_WEEKS[0]}.</p></div>`; return; }
      if (logEditing && !force) return;
      const g = mineG, cw = curWeek();
      if (cw < LOG_WEEKS[0]) { box.innerHTML = `<div class="pj-card"><h2 class="h3">Progress Logbook</h2><p>Your group's weekly logbook opens in week ${LOG_WEEKS[0]} (${dayOf(weekStart(LOG_WEEKS[0]))}). Each week your group writes a short summary of its progress and attaches 1 or 2 supporting documents. Each week is due on Sunday at 11:59 PM.</p></div>`; return; }
      const sel = logWeek || Math.min(LOG_WEEKS[LOG_WEEKS.length - 1], Math.max(LOG_WEEKS[0], cw)), e = logs[sel], st = logState(e, sel, g), open = canEdit(g, sel), ro = reopenOf(g, sel);
      const chips = `<ol class="pj-tl5" aria-label="Weeks">${LOG_WEEKS.map((w) => { const s2 = logState(logs[w], w, g), n = filesOf(logs[w]).length, cm = logs[w] && logs[w].comment && logs[w].comment.text, nw = isNewCmt(g.id, w, logs[w]);
        return `<li><button type="button" class="pj-t5 ${s2}" data-lw="${w}" aria-pressed="${w === sel}" aria-label="Week ${w}: ${LOGS[s2]}${n ? `, ${n} document${n === 1 ? "" : "s"}` : ""}${cm ? `, lecturer's comment${nw ? " (new)" : ""}` : ""}"><b>W${w}</b><i aria-hidden="true">${SQ5[s2]}</i><small aria-hidden="true">${LOGS[s2]}</small><em aria-hidden="true">${n ? `📎${n}` : ""}${cm ? `<span class="${nw ? "new" : ""}">💬${nw ? " new" : ""}</span>` : ""}</em></button></li>`; }).join("")}</ol>`;
      const head = `<h3 class="h3">Week ${sel} <small class="pj-wd">${dayOf(weekStart(sel))} to ${dayOf(weekEnd(sel))}</small></h3>`;
      const due = ro ? `<p class="pj-due reopen">🔓 Your lecturer reopened this week for your group until <strong>${esc(when(ro))}</strong>.</p>`
        : open ? `<p class="pj-due"><span class="pj-left">${leftOf(sel)}</span> Due <strong>Sunday ${dayOf(weekEnd(sel)).slice(4)}, 11:59 PM</strong>. You can edit it until then; after that it is locked.</p>` : "";
      let body;
      if (st === "soon") body = `${head}<p class="small-note">Week ${sel} opens on ${dayOf(weekStart(sel))}.</p>`;
      else if (!open) body = `${head}${e ? logEntry(e, g, sel, nameOf, { open: true }) : `<p class="pj-warn">Missing: nothing was submitted for this week.</p>`}<p class="small-note">🔒 This week is closed and can't be changed.</p>`;
      else if (e && !logEditing) body = `${head}${due}${logEntry(e, g, sel, nameOf, { open: true })}<p class="pj-row"><button type="button" class="btn ghost small" data-ledit>Edit this week</button></p>`;
      else {
        const keep = filesOf(e).filter((f) => !dropped.includes(f.k)), room = MAXF - keep.length - picked.length;
        body = `<form id="pjLogF" novalidate>${head}${due}
          <label class="pj-l" for="pjLs">This week's progress <span>Write a short summary: what your group did, the problems you met and your plan for next week.</span></label>
          <textarea id="pjLs" class="pj-in" rows="9" name="sum">${esc(draftSum != null ? draftSum : e && e.sum != null ? e.sum : e ? `Progress: ${e.done || ""}

Problems met: ${e.problems || ""}

Plan for next week: ${e.next || ""}
` : TEMPLATE)}</textarea>
          <div class="pj-l">Supporting documents <span>1 or 2 files: PDF, JPG or PNG, up to 10 MB each (a block diagram, flow chart, circuit drawing, photo of your work…). At least 1 is needed.</span></div>
          <ul class="pj-files">${keep.map((f) => fileLi(f, { remove: true })).join("")}${picked.map((f, i) => `<li class="pj-file new"><span class="pj-fi" aria-hidden="true">${fileIco(f.type)}</span><span class="pj-fn"><span>${esc(f.name)}</span><small>${mb(f.size)} · new, sent when you submit</small></span><button type="button" class="btn ghost small" data-pdel="${i}">Remove</button></li>`).join("")}</ul>
          ${room > 0 ? `<label class="pj-drop"><input type="file" accept="application/pdf,image/jpeg,image/png" data-fadd${room > 1 ? " multiple" : ""}><span>📎 Add a document</span><small>${room} more allowed</small></label>` : `<p class="small-note">Two documents attached: remove one to add another.</p>`}
          <div class="pj-prog" hidden><div class="pj-bar"><i></i></div><span class="small-note" aria-live="polite"></span></div>
          <div class="pj-row"><button class="btn" data-lsub>${e ? "Save the changes" : `Submit week ${sel}`}</button>${e ? `<button type="button" class="btn ghost" data-lcancel>Cancel</button>` : ""}</div><p class="pj-err" id="pjLerr" role="alert"></p></form>`;
      }
      box.innerHTML = `<div class="pj-card pj-log"><div class="pj-gh"><h2 class="h3">Progress Logbook</h2><button type="button" class="btn ghost small" data-lprint>🖨 Print or save as PDF</button></div>
        <p class="small-note">Each week: a short summary and 1 or 2 supporting documents, due on Sunday at 11:59 PM. Any member can submit or edit it during the week.</p>${chips}<div class="pj-lw">${body}</div></div>`;
      markSeen(g.id, sel, e); studentBar();
      const reset = () => { logEditing = false; picked = []; dropped = []; draftSum = null; };
      $$("[data-lw]", box).forEach((b) => b.addEventListener("click", () => { if (logEditing && !confirm("Leave this week without saving?")) return; logWeek = +b.dataset.lw; const top = b.getBoundingClientRect().top; reset(); paintLog(true);
        // the strip stays where it was under the finger; then the chosen week is brought into view only if it is off the screen
        const nb = $(`[data-lw="${logWeek}"]`, box); if (nb) { window.scrollBy({ top: nb.getBoundingClientRect().top - top, behavior: "instant" }); nb.focus({ preventScroll: true }); setTimeout(() => { const n2 = $(`[data-lw="${logWeek}"]`, box); if (n2 && document.activeElement !== n2) n2.focus({ preventScroll: true }); }, 60); }
        const wd = $(".pj-wd", box), wk = wd && wd.closest("h3"); if (wk) { const r = wk.getBoundingClientRect(); if (r.top > innerHeight - 80) wk.scrollIntoView({ behavior: "smooth", block: "nearest" }); } }));
      $("[data-lprint]", box).addEventListener("click", () => printLog(g, logs, nameOf));
      $$("[data-fopen]", box).forEach((b) => b.addEventListener("click", () => openDoc(b.dataset.fopen)));
      const ed = $("[data-ledit]", box); if (ed) ed.addEventListener("click", () => { logEditing = true; paintLog(true); });
      const cn = $("[data-lcancel]", box); if (cn) cn.addEventListener("click", () => { reset(); paintLog(true); });
      const f = $("#pjLogF", box);
      if (!f) return;
      const err = (t) => { const el = $("#pjLerr"); if (el) el.textContent = t; };
      const keepText = () => { draftSum = f.elements.sum.value; };
      f.addEventListener("input", () => { logEditing = true; });
      const add = $("[data-fadd]", f);
      if (add) add.addEventListener("change", () => {
        keepText(); logEditing = true; const room = MAXF - filesOf(e).filter((x) => !dropped.includes(x.k)).length - picked.length; let msg = "";
        [...add.files].forEach((x) => {
          if (!FTYPES[x.type]) msg = `${x.name}: only PDF, JPG or PNG files.`;
          else if (x.size > FILE_MAX && x.type === "application/pdf") msg = `${x.name} is ${mb(x.size)}: the limit is 10 MB. Save a smaller PDF (for example with fewer or smaller pictures).`;
          else if (picked.length < room) picked.push(x); else msg = "Only 2 documents a week.";
        });
        paintLog(true); if (msg) err(msg);
      });
      $$("[data-pdel]", f).forEach((b) => b.addEventListener("click", () => { keepText(); picked.splice(+b.dataset.pdel, 1); paintLog(true); }));
      $$("[data-fdel]", f).forEach((b) => b.addEventListener("click", () => { keepText(); logEditing = true; dropped.push(b.dataset.fdel); paintLog(true); }));
      f.addEventListener("submit", async (ev) => {
        ev.preventDefault();
        const sum = f.elements.sum.value.trim(), own = sum.replace(/Progress:|Problems met:|Plan for next week:/g, "").replace(/\s+/g, " ").trim();
        if (own.length < 40) return err("Write a short summary of this week's progress, the problems you met and your plan for next week.");
        const keep = filesOf(e).filter((x) => !dropped.includes(x.k));
        if (!keep.length && !picked.length) return err("Attach at least 1 supporting document.");
        if (!canEdit(g, sel)) return err("This week is closed: it can't be changed any more.");
        const btn = $("[data-lsub]", f), prog = $(".pj-prog", f), bar = $(".pj-bar i", f), lab = $(".pj-prog span", f);
        btn.disabled = true; err("");
        try {
          // prepare the new documents first (photos made smaller), so nothing is saved when one is too big
          const ready = [];
          for (const x of picked) {
            const small = await shrink(x), blob = small || x, type = small ? "image/jpeg" : x.type;
            if (blob.size > FILE_MAX) throw new Error(`${x.name} is ${mb(blob.size)}: the limit is 10 MB.`);
            ready.push({ name: x.name.slice(0, 120), type, size: blob.size, data: await b64(blob), ref: db.collection("uploads").doc() });
          }
          // uploads pause by themselves when the lecturer's Drive script has stopped (so files don't pile up in Firestore)
          if (ready.length) {
            const mu = await db.collection("meta").doc("uploads").get().catch(() => null), last = mu && mu.exists ? ms(mu.data().lastRun) : 0;
            if (!last || Date.now() - last > 3600000) throw new Error("Uploads are paused for a while (your lecturer's document service isn't running). Your text is kept: try again later.");
          }
          const ref = db.collection("plog").doc(`${g.id}_w${sel}`), files = {};
          ready.forEach((r) => { files[`f${r.ref.id}`] = { n: r.name, s: r.size, t: r.type, by: me.m, bn: me.n, at: Date.now(), u: r.ref.id }; });
          const gone = filesOf(e).filter((x) => dropped.includes(x.k));
          if (e) { const d = { sum, editedAt: FV.serverTimestamp(), editedBy: me.m, editedByName: me.n }; Object.entries(files).forEach(([k, v]) => { d[`files.${k}`] = v; }); gone.forEach((x) => { d[`files.${x.k}`] = FV.delete(); }); await ref.update(d); }
          else await ref.set({ sum, files, semester: SEM, gid: g.id, week: sel, by: me.m, byName: me.n, at: FV.serverTimestamp() });
          // a document already in Drive that was removed: the script moves it to the lecturer's Drive bin
          for (const x of gone) if (x.did) await db.collection("uploads").doc().set({ kind: "pjdel", did: x.did, gid: g.id, week: sel, email: A.state.user.email.toLowerCase(), semester: SEM, parts: 0, at: FV.serverTimestamp() });
          // then each new document: its record first, then its parts (the script waits until all parts are there)
          const total = ready.reduce((a, r) => a + Math.ceil(r.data.length / PART), 0); let done = 0;
          if (ready.length) { prog.hidden = false; lab.textContent = "Sending the documents…"; }
          for (const r of ready) {
            const parts = Math.ceil(r.data.length / PART);
            await r.ref.set({ kind: "pj", key: `f${r.ref.id}`, gid: g.id, week: sel, gno: g.no || 0, gtitle: ((g.proposal && g.proposal.title) || "").slice(0, 80), email: A.state.user.email.toLowerCase(), matric: me.m, studentName: me.n, name: r.name, type: r.type, ext: FTYPES[r.type], size: r.size, parts, semester: SEM, at: FV.serverTimestamp() });
            for (let k = 0; k < parts; k++) {
              await r.ref.collection("parts").doc(`p${String(k).padStart(3, "0")}`).set({ email: A.state.user.email.toLowerCase(), data: r.data.slice(k * PART, (k + 1) * PART) });
              done++; bar.style.width = `${Math.round((done / total) * 100)}%`; lab.textContent = `Sending the documents… ${Math.round((done / total) * 100)}%`;
            }
          }
          reset(); paintLog(true);
        } catch (x) { btn.disabled = false; prog.hidden = true; err(x.message && !x.code ? x.message : `Not saved (${x.code || x}). Check your connection and try again.`); }
      });
    }
    /* the confidential peer evaluation (open when the lecturer opens it, in week 15) */
    let peerDoc = null, peerGid = null, peerEditing = false;
    function paintPeer() {
      const box = $("#pjPeer");
      if (!box) return;
      if (!mineG || mineG.memberM.length < 2) { box.innerHTML = ""; return; }
      const g = mineG, others = g.memberM.filter((m) => m !== me.m);
      if (!meta.peer) { box.innerHTML = curWeek() >= 15 ? `<div class="pj-card"><h2 class="h3">Peer Evaluation</h2><p>The peer evaluation opens here when your lecturer opens it, in week 15.</p></div>` : ""; return; }
      if (peerGid !== g.id) { peerGid = g.id; peerDoc = undefined; db.collection("ppeer").doc(`${SLUG}_${me.m}`).get().then((d) => { peerDoc = d.exists ? d.data() : null; paintPeer(); }).catch(() => { peerDoc = null; paintPeer(); }); }
      if (peerDoc === undefined) { box.innerHTML = `<div class="pj-card"><p class="small-note">Loading the peer evaluation…</p></div>`; return; }
      if (peerEditing && $("#pjPeerF", box)) return;
      const p = (peerDoc && peerDoc.gid === g.id) ? peerDoc : null, parts = (g.proposal && g.proposal.parts) || {};
      const intro = `<h2 class="h3">Peer Evaluation</h2><p><strong>Confidential.</strong> Rate every other member of your group, not yourself, on the three items (1 to 5 each). Your ratings are never shown to your group. They are used only to share the group mark fairly (the individual factor).</p>`;
      if (p && !peerEditing) {
        box.innerHTML = `<div class="pj-card ok">${intro}<p><strong>✓ Submitted ${esc(when(p.at))}.</strong> You can change it until your lecturer closes the peer evaluation.</p><p class="pj-row"><button type="button" class="btn ghost small" data-pedit>Change my ratings</button></p></div>`;
        $("[data-pedit]", box).addEventListener("click", () => { peerEditing = true; paintPeer(); });
        return;
      }
      const val = (m, i) => (p && p.ratings && p.ratings[m] ? p.ratings[m][i] : "");
      box.innerHTML = `<form class="pj-card pj-peer" id="pjPeerF" novalidate>${intro}
        <details class="pj-scale"><summary>The rating scale</summary><ul>${[5, 4, 3, 2, 1].map((k) => `<li><b>${k}</b> ${esc(SCALE[k])}</li>`).join("")}</ul><ol>${PEER_ITEMS.map(([t, d]) => `<li><b>${t}:</b> ${esc(d)}.</li>`).join("")}</ol></details>
        ${others.map((m) => `<fieldset class="pj-prate"><legend><strong>${esc(nameOf(m))}</strong>${parts[m] ? ` <span class="small-note">Own part: ${esc(parts[m])}</span>` : ""}</legend>
          <div class="pj-items">${PEER_ITEMS.map(([t], i) => `<label>${t}<select class="pj-in" name="r_${esc(m)}_${i}"><option value="">–</option>${[5, 4, 3, 2, 1].map((k) => `<option value="${k}"${+val(m, i) === k ? " selected" : ""}>${k}</option>`).join("")}</select></label>`).join("")}<span class="pj-tot" data-tot="${esc(m)}"></span></div>
          <label class="pj-l">Comment <span>(needed for any score of 2 or below)</span><input class="pj-in" name="c_${esc(m)}" value="${esc(p && p.comments ? p.comments[m] || "" : "")}"></label></fieldset>`).join("")}
        <label class="pj-radio"><input type="checkbox" name="decl"${p ? " checked" : ""}> I declare that these ratings are honest and based on each member's actual work in this project.</label>
        <div class="pj-row"><button class="btn">${p ? "Save my changes" : "Submit my ratings"}</button>${p ? `<button type="button" class="btn ghost" data-pcancel>Cancel</button>` : ""}</div><p class="pj-err" id="pjPerr" role="alert"></p></form>`;
      const f = $("#pjPeerF", box);
      const totals = () => others.forEach((m) => { const r = [0, 1, 2].map((i) => +f.elements[`r_${m}_${i}`].value || 0); $(`[data-tot="${m}"]`, f).textContent = r.every(Boolean) ? `Total ${r.reduce((a, b) => a + b, 0)} / 15` : ""; });
      f.addEventListener("input", () => { peerEditing = true; totals(); });
      totals();
      const cn = $("[data-pcancel]", f); if (cn) cn.addEventListener("click", () => { peerEditing = false; paintPeer(); });
      f.addEventListener("submit", (ev) => {
        ev.preventDefault();
        const ratings = {}, comments = {}, err = (t) => { $("#pjPerr", f).textContent = t; };
        for (const m of others) {
          const r = [0, 1, 2].map((i) => +f.elements[`r_${m}_${i}`].value || 0), c = f.elements[`c_${m}`].value.trim();
          if (!r.every(Boolean)) return err(`Rate ${nameOf(m)} on all three items.`);
          if (r.some((x) => x <= 2) && c.length < 5) return err(`Give a short reason for the score of 2 or below for ${nameOf(m)}.`);
          ratings[m] = r; comments[m] = c;
        }
        if (!f.elements.decl.checked) return err("Tick the declaration.");
        const d = { semester: SEM, gid: g.id, m: me.m, ratings, comments, at: FV.serverTimestamp() };
        $("button.btn", f).disabled = true;
        db.collection("ppeer").doc(`${SLUG}_${me.m}`).set(d).then(() => { peerDoc = Object.assign({}, d, { at: Date.now() }); peerEditing = false; paintPeer(); })
          .catch((e2) => { $("button.btn", f).disabled = false; err(`Not saved (${e2.code || e2}). The peer evaluation may have closed.`); });
      });
    }
    /* no group yet: invitations, or start one */
    function noGroup() {
      const open = beforeDue();
      const cards = invites.filter((g) => g.status !== "approved").map((g) => `<div class="pj-card pj-inv"><p><strong>${esc(nameOf(g.leader))}</strong> invites you to join their mini project group.</p>
        <p class="small-note">Members: ${g.memberM.map((m) => esc(nameOf(m))).join(", ")}${g.inviteM.length > 1 ? ` · also invited: ${g.inviteM.filter((m) => m !== me.m).map((m) => esc(nameOf(m))).join(", ")}` : ""}${g.proposal && g.proposal.title ? ` · Title so far: “${esc(g.proposal.title)}”` : ""}</p>
        <div class="pj-row"><button type="button" class="btn" data-accept="${g.id}">Accept and join</button><button type="button" class="btn ghost" data-decline="${g.id}">Decline</button></div></div>`).join("");
      return `${cards ? `<h2 class="h3">Invitations</h2>${cards}` : ""}
        <div class="pj-card"><h2 class="h3">You Are Not in a Group Yet</h2>
        <p>Groups have ${MIN} to ${MAX} students, from any lab section. One of you creates the group and invites the others; each of them accepts the invitation. Then your group writes and submits its title proposal by <strong>${esc(when(dueMs()))}</strong>.</p>
        ${open ? `<button type="button" class="btn" data-create>Create a group</button><p class="small-note">Waiting for an invitation from a classmate? It appears here and in the 🔔 bell.</p>`
          : `<p class="pj-warn">The deadline for group registration has passed. Please see your lecturer, who will place you in a group.</p>`}</div>`;
    }
    /* in a group */
    function groupView(g) {
      const lead = g.leader === me.m, returned = g.status === "forming" && !!g.review,   // a reviewed proposal the group took back to edit: the deadline does not lock it
        open = beforeDue() || returned || ["amend", "approved"].includes(g.status), n = g.memberM.length;
      const team = open && ["forming", "amend"].includes(g.status);   // members change only while the proposal is being written
      const members = g.memberM.map((m) => `<li><strong>${esc(nameOf(m))}</strong>${m === g.leader ? ' <span class="pj-tag">Created the group</span>' : ""}${m === me.m ? ' <span class="pj-tag me">You</span>' : ""} <small>${esc(m)}${secOf(m) ? ` · ${esc(secOf(m))} lab` : ""}</small>
        ${team && m !== me.m && lead ? `<button type="button" class="pj-x" data-remove="${esc(m)}" aria-label="Remove ${esc(nameOf(m))} from the group">Remove</button>` : ""}</li>`).join("");
      const pend = g.inviteM.map((m) => `<li>${esc(nameOf(m))} <span class="pj-tag wait">Invited, waiting</span>${team ? ` <button type="button" class="pj-x" data-uninvite="${esc(m)}">Cancel invitation</button>` : ""}</li>`).join("");
      const dec = (g.declinedM || []).filter((m) => !g.inviteM.includes(m) && !g.memberM.includes(m)).map((m) => `<li class="pj-dec">${esc(nameOf(m))} declined</li>`).join("");
      const canInvite = team && n + g.inviteM.length < MAX;
      const full = n >= MIN && !g.inviteM.length, wrote = !!(g.proposal && g.proposal.title), st = g.status;
      const steps = [["Group formed", full ? `${n} members` : `${n} of ${MIN} to ${MAX} members`, full], ["Proposal written", st === "forming" ? (wrote ? "In progress" : "Not started") : "Submitted", st !== "forming"],
        ["Lecturer's review", st === "submitted" ? "Waiting for review" : st === "amend" ? "Amendment requested" : st === "approved" ? "Done" : "After you submit", st === "approved"], ["Approved", st === "approved" ? gname(g) : "Group number given", st === "approved"]];
      const cur = steps.findIndex((x) => !x[2]);
      const tracker = `<ol class="pj-steps" aria-label="Your progress">${steps.map(([t, d, ok], i) => `<li class="${ok ? "done" : i === cur ? "now" : ""}"${i === cur ? ' aria-current="step"' : ""}><b>${i + 1} · ${t}</b><span>${esc(d)}</span></li>`).join("")}</ol>`;
      const head = tracker + `<div class="pj-card"><div class="pj-gh"><h2 class="h3">${g.no ? esc(gname(g)) : "Your Group"}</h2><span class="pj-st ${g.status}">${STATUS[g.status]}</span></div>${g.no ? "" : `<p class="small-note">Your group gets its number when the title is approved.</p>`}
        <ul class="pj-mem">${members}${pend}${dec}</ul>
        ${canInvite ? `<div class="pj-invite" id="pjInvite"></div>` : ""}
        <p class="small-note">${n + g.inviteM.length}/${MAX} places used. ${n < MIN ? `Your group needs at least ${MIN} members before it can submit.` : n === MIN ? "Groups of 3 only where the class numbers require it: your lecturer may ask you to take a fourth member." : ""}</p>
        ${team ? `<p class="pj-row"><button type="button" class="btn ghost small" data-leave>${n === 1 ? "Delete this group" : "Leave this group"}</button></p>` : ""}</div>`;
      let body = "";
      if (g.status === "approved" && !editing) {
        body = `<div class="pj-card ok"><p><strong>✓ Your title is approved.</strong> ${g.review && g.review.note ? `Lecturer's note: “${esc(g.review.note)}”` : ""}</p><p class="pj-aptitle">${esc(g.proposal.title)} <span class="pj-ind">${esc(IND[g.proposal.industry] || "")}</span></p>
          <details class="pj-fold pj-fold-in"><summary><span class="pj-ft">The full proposal</span><span class="pj-fs2"></span></summary><div class="pj-fb">${proposalView(g.proposal, g)}</div></details>
          <p class="pj-row"><button type="button" class="btn ghost small" data-change>Request a title change</button></p><p class="small-note">A change goes back to your lecturer for approval. Your approved title stays until the change is approved.</p></div>`;
      } else if (g.status === "submitted" && !editing) {
        body = `<div class="pj-card"><p><strong>Submitted ${esc(when(g.submittedAt))}.</strong> Your lecturer will review it and approve it or ask for an amendment. You'll see it here and in the 🔔 bell.</p>${proposalView(g.proposal, g)}
          ${beforeDue() ? `<p class="pj-row"><button type="button" class="btn ghost small" data-edit>Edit the proposal</button></p><p class="small-note">Editing takes it back from the review queue until you submit again.</p>` : ""}</div>`;
      } else if (open) {
        body = `${g.status === "amend" ? `<div class="pj-card warn"><p><strong>Your lecturer asks for an amendment:</strong></p><p class="pj-note">“${esc(g.review && g.review.note)}”</p><p class="small-note">Change the proposal below, then submit it again.</p></div>` : returned ? `<div class="pj-card warn"><p><strong>Your proposal is not submitted now.</strong> Your group took it back to edit. Finish your changes, then submit it again.</p></div>` : ""}${form(g)}`;
      } else body = `<p class="pj-warn">The deadline has passed. Please see your lecturer.</p>`;
      return head + body + timeline(g);
    }
    /* the proposal form */
    function form(g) {
      const fresh = !draft, own = g.status === "forming" || g.status === "amend", mineLocal = fresh && own ? localDraft(g.id) : null;
      const p = draft || mineLocal || (g.proposal ? JSON.parse(JSON.stringify(g.proposal)) : { title: "", industry: "", synopsis: "", sensors: [{ name: "", analog: false, cal: false }, { name: "", analog: false, cal: false }], conds: [{ name: "", resp: "" }, { name: "", resp: "" }, { name: "", resp: "" }], outs: ["", ""], platform: "", platformOther: "", calRef: "", parts: {} });
      if (fresh) { loadedP = JSON.stringify(g.proposal || null); dirty = !!mineLocal && JSON.stringify(mineLocal) !== loadedP; restored = dirty; if (!dirty && own) dropLocal(); }
      draft = p; editing = true;
      const opt = (l) => l.map((x) => `<option value="${esc(x)}">`).join("");
      return `<form class="pj-card pj-form" id="pjForm" novalidate><h2 class="h3">Title Proposal</h2><p class="small-note">${own ? "Any member can edit it. Press <strong>Save</strong> to share your changes with your group; submit when every check below is ticked." : "Change what you need, then submit it: the change goes to your lecturer."}</p>${dirty && restored ? `<p class="pj-note pj-restored">Your unsaved changes on this device are back. Press Save to keep them for your group.</p>` : ""}<div id="pjOther"></div>
        <datalist id="pjSens">${opt(SENSORS)}</datalist><datalist id="pjOuts">${opt(OUTS)}</datalist>
        <label class="pj-l" for="pjT">Project title</label><input id="pjT" class="pj-in" maxlength="120" data-f="title" value="${esc(p.title)}" placeholder="e.g. Smart DC Energy Meter with Overload Protection">
        <div id="pjClash" aria-live="polite"></div>
        <fieldset class="pj-fs"><legend class="pj-l">Industry</legend>${Object.entries(IND).map(([k, l]) => `<label class="pj-radio"><input type="radio" name="ind" value="${k}"${p.industry === k ? " checked" : ""}> (${k}) ${l}</label>`).join("")}</fieldset>
        <label class="pj-l" for="pjS">Short synopsis <span>(what your system does, and for whom; up to ${WORDS} words)</span></label><textarea id="pjS" class="pj-in" rows="5" data-f="synopsis">${esc(p.synopsis)}</textarea><p class="small-note" id="pjWc"></p>
        <fieldset class="pj-fs"><legend class="pj-l">Sensors <span>(at least 2; at least one analog sensor that you will calibrate ★)</span></legend><p class="pj-hint">Choose a suggestion or type your own sensor: the list only gives ideas.</p><div id="pjSensors">${p.sensors.map((s, i) => sensorRow(s, i)).join("")}</div>
          <button type="button" class="btn ghost small" data-addsens>+ Add a sensor</button></fieldset>
        <fieldset class="pj-fs"><legend class="pj-l">The three conditions <span>(of one sensor, e.g. Normal, Warning, Critical, and what the system does in each)</span></legend>
          ${p.conds.map((c, i) => `<div class="pj-cond"><input class="pj-in" data-cond="${i}" data-k="name" value="${esc(c.name)}" placeholder="Condition ${i + 1}" aria-label="Condition ${i + 1}"><input class="pj-in" data-cond="${i}" data-k="resp" value="${esc(c.resp)}" placeholder="System response" aria-label="Response to condition ${i + 1}"></div>`).join("")}</fieldset>
        <fieldset class="pj-fs"><legend class="pj-l">Actuators and outputs <span>(at least 2 different types)</span></legend><p class="pj-hint">Choose a suggestion or type your own.</p><div id="pjOutsBox">${p.outs.map((o, i) => outRow(o, i)).join("")}</div>
          <button type="button" class="btn ghost small" data-addout>+ Add an output</button></fieldset>
        <label class="pj-l" for="pjP">IoT platform (WiFi dashboard with analytics)</label><select id="pjP" class="pj-in" data-f="platform"><option value="">Choose…</option>${PLAT.map((x) => `<option${p.platform === x ? " selected" : ""}>${x}</option>`).join("")}</select>
        <input class="pj-in" data-f="platformOther" value="${esc(p.platformOther)}" placeholder="Which platform?" aria-label="Other platform"${p.platform === "Other" ? "" : " hidden"}>
        <label class="pj-l" for="pjR">Calibration reference <span>(what you will compare the ★ sensor with, e.g. multimeter, ruler, known temperatures)</span></label><input id="pjR" class="pj-in" data-f="calRef" value="${esc(p.calRef)}">
        <fieldset class="pj-fs"><legend class="pj-l">Each member's own part <span>(e.g. the sensor and its calibration, the condition logic, the actuators, the WiFi and Bluetooth apps)</span></legend>
          ${g.memberM.map((m) => `<label class="pj-part"><span>${esc(nameOf(m))}</span><input class="pj-in" data-part="${esc(m)}" value="${esc((p.parts || {})[m] || "")}" aria-label="Own part of ${esc(nameOf(m))}"></label>`).join("")}</fieldset>
        <ul class="pj-checks" id="pjChecks"></ul>
        <div class="pj-row"><button class="btn" id="pjSubmit">${g.status === "approved" ? "Submit the title change" : g.status === "amend" ? "Submit again" : "Submit the proposal"}</button>${own ? `<button type="button" class="btn ghost pj-save" id="pjSave" hidden>Save</button>` : `<button type="button" class="btn ghost" data-cancel>Cancel</button>`}<span class="small-note" id="pjSaved" aria-live="polite"></span></div></form>`;
    }
    const sensorRow = (s, i) => `<div class="pj-sens"><input class="pj-in" list="pjSens" data-sens="${i}" value="${esc(s.name)}" placeholder="Sensor ${i + 1}: choose or type" aria-label="Sensor ${i + 1}">
      <label class="pj-chk"><input type="checkbox" data-analog="${i}"${s.analog ? " checked" : ""}> Analog</label><label class="pj-chk"><input type="radio" name="cal" data-cal="${i}"${s.cal ? " checked" : ""}> ★ Calibrate</label>
      ${i > 1 ? `<button type="button" class="pj-x" data-delsens="${i}" aria-label="Remove sensor ${i + 1}">✕</button>` : ""}</div>`;
    const outRow = (o, i) => `<div class="pj-sens"><input class="pj-in" list="pjOuts" data-out="${i}" value="${esc(o)}" placeholder="Output ${i + 1}: choose or type" aria-label="Output ${i + 1}">${i > 1 ? `<button type="button" class="pj-x" data-delout="${i}" aria-label="Remove output ${i + 1}">✕</button>` : ""}</div>`;
    // the design requirements a proposal must meet before it can be submitted
    function problems(p, g) {
      const sens = p.sensors.filter((s) => s.name.trim()), outs = p.outs.map((o) => o.trim()).filter(Boolean);
      return [
        [p.title.trim().length >= 8, "A project title"],
        [!!p.industry, "The industry: (a), (b) or (c)"],
        [words(p.synopsis) >= 20 && words(p.synopsis) <= WORDS, `A synopsis of 20 to ${WORDS} words (now ${words(p.synopsis)})`],
        [sens.length >= 2, "At least 2 sensors"],
        [sens.some((s) => s.analog && s.cal), "One analog sensor marked ★ to calibrate"],
        [new Set(outs.map((o) => toks(o).join(" ") || o.toLowerCase())).size >= 2, "At least 2 different actuators or outputs"],
        [p.conds.every((c) => c.name.trim() && c.resp.trim()) && new Set(p.conds.map((c) => c.resp.trim().toLowerCase())).size === 3, "Three conditions, each with a different response"],
        [!!p.platform && (p.platform !== "Other" || !!p.platformOther.trim()), "The IoT platform"],
        [p.calRef.trim().length >= 3, "The calibration reference"],
        [g.memberM.every((m) => ((p.parts || {})[m] || "").trim()), "Each member's own part"],
        [g.memberM.length >= MIN && g.memberM.length <= MAX, `${MIN} to ${MAX} members in the group (now ${g.memberM.length})`],
        [!g.inviteM.length, "No invitations still waiting (cancel them, or wait for an answer)"]
      ];
    }
    function checks() {
      if (!mineG || !$("#pjForm")) return;
      const list = problems(draft, mineG), ok = list.every(([y]) => y);
      $("#pjChecks").innerHTML = list.map(([y, t]) => `<li class="${y ? "ok" : ""}">${y ? "✓" : "○"} ${esc(t)}</li>`).join("");
      $("#pjSubmit").disabled = !ok;
      $("#pjWc").textContent = `${words(draft.synopsis)} of ${WORDS} words`;
      // the closest approved title (other groups)
      const near = titles.filter((t) => t.id !== mineG.id).map((t) => [t, similarity(draft, t)]).sort((a, b) => b[1] - a[1])[0];
      $("#pjClash").innerHTML = near && draft.title.trim().length > 5 && level(near[1]) !== "green"
        ? `<p class="pj-clash ${level(near[1])}">${level(near[1]) === "red" ? "This looks like an approved title:" : "Similar to an approved title:"} <strong>${esc(gtag(near[0].no))} · ${esc(near[0].title)}</strong>. Choose a different application, industry or sensor so your project is your own. <a href="#pjTitlesH">See the approved titles</a></p>` : "";
    }
    // The proposal is saved with the Save button, not as you type (every pause was a write, half-typed text included).
    // While typing, the draft is kept on this device (no reads or writes), so a refresh or a closed tab loses nothing.
    const DKEY = "nmk-pj-draft";
    let dirty = false, loadedP = "", saveT = 0, restored = false;
    const localDraft = (gid) => { try { const x = JSON.parse(localStorage.getItem(DKEY) || "null"); return x && x.gid === gid ? x.draft : null; } catch (e) { return null; } };
    const keepLocal = () => { try { if (mineG && draft) localStorage.setItem(DKEY, JSON.stringify({ gid: mineG.id, draft, at: Date.now() })); } catch (e) { /* private mode */ } };
    const dropLocal = () => { try { localStorage.removeItem(DKEY); } catch (e) { /* private mode */ } };
    const paintSave = (msg) => {
      const b = $("#pjSave"), t = $("#pjSaved");
      if (b) { b.hidden = !dirty; b.disabled = false; }
      if (t) { t.textContent = msg !== undefined ? msg : dirty ? "Unsaved changes" : ""; t.classList.toggle("pj-unsaved", dirty && msg === undefined); }
    };
    const saveDraft = () => { dirty = true; clearTimeout(saveT); saveT = setTimeout(keepLocal, 400); paintSave(); };
    function saveNow() {
      if (!mineG || !draft) return;
      const b = $("#pjSave"); if (b) b.disabled = true;
      paintSave("Saving…");
      db.collection("pgroups").doc(mineG.id).update({ proposal: draft, updatedAt: FV.serverTimestamp() })
        .then(() => { dirty = false; restored = false; loadedP = JSON.stringify(draft); dropLocal(); paintSave("Saved ✓"); $$(".pj-restored").forEach((x) => x.remove()); const o = $("#pjOther"); if (o) o.innerHTML = ""; })
        .catch((e) => { paintSave(`Not saved (${e.code || e}). Try again.`); if (b) { b.hidden = false; b.disabled = false; } });
    }
    addEventListener("beforeunload", (e) => { if (dirty) { e.preventDefault(); e.returnValue = ""; } });
    function wire() {
      const v = $("#pjView"), g = mineG;
      const on = (sel, f) => $$(sel, v).forEach((b) => b.addEventListener("click", f));
      on("[data-create]", async (e) => {
        e.target.disabled = true;
        const ref = db.collection("pgroups").doc(), b = db.batch();
        b.set(ref, { semester: SEM, semKey: SLUG, leader: me.m, memberM: [me.m], inviteM: [], declinedM: [], status: "forming", no: null, proposal: null, history: [{ at: Date.now(), by: me.n, act: "created the group", note: "", title: "" }], createdAt: FV.serverTimestamp(), updatedAt: FV.serverTimestamp() });
        b.set(db.collection("pmember").doc(`${SLUG}_${me.m}`), { semester: SEM, m: me.m, gid: ref.id });
        b.commit().catch((err) => { e.target.disabled = false; alertIn(v, `Could not create the group (${err.code || err}).`); });
      });
      on("[data-accept]", async (e) => {
        const gr = invites.find((x) => x.id === e.target.dataset.accept);
        if (!gr) return;
        if (gr.memberM.length >= MAX) return alertIn(v, "That group is already full.");
        e.target.disabled = true;
        const b = db.batch();
        b.update(db.collection("pgroups").doc(gr.id), { memberM: gr.memberM.concat([me.m]), inviteM: gr.inviteM.filter((m) => m !== me.m), updatedAt: FV.serverTimestamp(), history: hist(gr, "joined the group") });
        b.set(db.collection("pmember").doc(`${SLUG}_${me.m}`), { semester: SEM, m: me.m, gid: gr.id });
        b.commit().catch((err) => { e.target.disabled = false; alertIn(v, `Could not join (${err.code || err}). You may already be in a group, or the deadline has passed.`); });
      });
      on("[data-decline]", (e) => {
        const gr = invites.find((x) => x.id === e.target.dataset.decline);
        if (gr) db.collection("pgroups").doc(gr.id).update({ inviteM: gr.inviteM.filter((m) => m !== me.m), declinedM: (gr.declinedM || []).concat([me.m]), updatedAt: FV.serverTimestamp(), history: hist(gr, "declined the invitation") }).catch((err) => alertIn(v, `Could not decline (${err.code || err}).`));
      });
      if (!g) return;
      const ref = db.collection("pgroups").doc(g.id);
      on("[data-uninvite]", (e) => { const m = e.target.dataset.uninvite; ref.update({ inviteM: g.inviteM.filter((x) => x !== m), updatedAt: FV.serverTimestamp(), history: hist(g, `cancelled the invitation to ${nameOf(m)}`) }).catch((err) => alertIn(v, err.code || err)); });
      on("[data-remove]", (e) => {
        const m = e.target.dataset.remove;
        if (!confirm(`Remove ${nameOf(m)} from your group?`)) return;
        const b = db.batch(), parts = Object.assign({}, (g.proposal || {}).parts); delete parts[m];
        b.update(ref, Object.assign({ memberM: g.memberM.filter((x) => x !== m), updatedAt: FV.serverTimestamp(), history: hist(g, `removed ${nameOf(m)}`) }, g.proposal ? { proposal: Object.assign({}, g.proposal, { parts }) } : {}));
        b.delete(db.collection("pmember").doc(`${SLUG}_${m}`));
        b.commit().catch((err) => alertIn(v, `Could not remove (${err.code || err}).`));
      });
      on("[data-leave]", () => {
        const last = g.memberM.length === 1;
        if (!confirm(last ? "Delete your group? Pending invitations are cancelled." : "Leave this group? You can then join or create another one.")) return;
        const b = db.batch();
        if (last) b.delete(ref);
        else b.update(ref, { memberM: g.memberM.filter((x) => x !== me.m), leader: g.leader === me.m ? g.memberM.find((x) => x !== me.m) : g.leader, updatedAt: FV.serverTimestamp(), history: hist(g, "left the group") });
        b.delete(db.collection("pmember").doc(`${SLUG}_${me.m}`));
        editing = false; draft = null;
        b.commit().catch((err) => alertIn(v, `Could not leave (${err.code || err}).`));
      });
      on("[data-edit]", () => { ref.update({ status: "forming", updatedAt: FV.serverTimestamp(), history: hist(g, "took the proposal back to edit it") }).catch((err) => alertIn(v, err.code || err)); });
      on("[data-change]", () => { editing = true; draft = JSON.parse(JSON.stringify(g.proposal)); shown = ""; v.innerHTML = groupView(g); wire(); });
      on("[data-cancel]", () => { editing = false; draft = null; shown = ""; dirty = false; paint(); });
      if ($("#pjInvite", v)) invitePicker($("#pjInvite", v), g);
      const f = $("#pjForm", v);
      if (!f) { editing = false; return; }
      const redraw = (box, rows) => { $(box, v).innerHTML = rows; };
      f.addEventListener("input", (e) => {
        const t = e.target, d = draft;
        if (t.dataset.f) { d[t.dataset.f] = t.value; if (t.dataset.f === "platform") $("[data-f=platformOther]", f).hidden = t.value !== "Other"; }
        else if (t.dataset.sens) d.sensors[+t.dataset.sens].name = t.value;
        else if (t.dataset.analog) d.sensors[+t.dataset.analog].analog = t.checked;
        else if (t.dataset.cal) d.sensors.forEach((s, i) => { s.cal = i === +t.dataset.cal; });
        else if (t.dataset.cond) d.conds[+t.dataset.cond][t.dataset.k] = t.value;
        else if (t.dataset.out) d.outs[+t.dataset.out] = t.value;
        else if (t.dataset.part) { d.parts = d.parts || {}; d.parts[t.dataset.part] = t.value; }
        else if (t.name === "ind") d.industry = t.value;
        checks(); saveDraft();
      });
      f.addEventListener("click", (e) => {
        const b = e.target.closest("button"); if (!b) return;
        if (b.hasAttribute("data-addsens")) { draft.sensors.push({ name: "", analog: false, cal: false }); redraw("#pjSensors", draft.sensors.map(sensorRow).join("")); }
        else if (b.dataset.delsens) { draft.sensors.splice(+b.dataset.delsens, 1); redraw("#pjSensors", draft.sensors.map(sensorRow).join("")); }
        else if (b.hasAttribute("data-addout")) { draft.outs.push(""); redraw("#pjOutsBox", draft.outs.map(outRow).join("")); }
        else if (b.dataset.delout) { draft.outs.splice(+b.dataset.delout, 1); redraw("#pjOutsBox", draft.outs.map(outRow).join("")); }
        else return;
        checks(); saveDraft();
      });
      const sv = $("#pjSave", f); if (sv) sv.addEventListener("click", saveNow);
      paintSave();
      f.addEventListener("submit", (e) => {
        e.preventDefault();
        if (problems(draft, g).some(([y]) => !y)) return;
        clearTimeout(saveT);
        const near = titles.filter((t) => t.id !== g.id).map((t) => [t, similarity(draft, t)]).sort((a, b) => b[1] - a[1])[0];
        if (near && level(near[1]) === "red" && !confirm(`Your proposal looks like ${gtag(near[0].no)} · “${near[0].title}”, which is already approved. Your lecturer will see this. Submit anyway?`)) return;
        $("#pjSubmit").disabled = true;
        const p = Object.assign({}, draft, { title: draft.title.trim().replace(/\s+/g, " "), synopsis: draft.synopsis.trim(), sensors: draft.sensors.filter((s) => s.name.trim()).map((s) => Object.assign({}, s, { name: s.name.trim() })), outs: draft.outs.map((o) => o.trim()).filter(Boolean) });
        ref.update({ proposal: p, status: "submitted", submittedAt: FV.serverTimestamp(), version: (g.version || 0) + 1, updatedAt: FV.serverTimestamp(), history: hist(Object.assign({}, g, { proposal: p }), g.status === "approved" ? "asked for a title change" : g.status === "amend" ? "submitted the amended proposal" : "submitted the proposal") })
          .then(() => { editing = false; draft = null; shown = ""; dirty = false; dropLocal(); })
          .catch((err) => { $("#pjSubmit").disabled = false; alertIn(v, `Could not submit (${err.code || err}).`); });
      });
      checks();
    }
    async function loadClaims() {
      loadClaims.done = true;
      try { const q = await db.collection("pmember").where("semester", "==", SEM).get(); claims = {}; q.docs.forEach((d) => { claims[d.data().m] = d.data().gid; }); }
      catch (e) { /* the rules still stop a student joining two groups */ }
    }
    // invite by search only: classmates not in a group and not already invited
    function invitePicker(el, g) {
      el.innerHTML = `<label class="pj-l" for="pjQ">Invite a classmate <span>Type at least 2 letters of a name, or the matric number</span></label><input id="pjQ" class="pj-in" type="search" autocomplete="off" spellcheck="false" placeholder="e.g. Ahmad or 2313"><ul class="pj-pick" role="listbox"></ul>`;
      const inp = $("input", el), ul = $("ul", el);
      // who is already in a group: read once per page, only when someone starts typing a name here
      inp.addEventListener("input", async () => {
        if (!loadClaims.done) await loadClaims();
        const q = inp.value.trim().toLowerCase(), ws = q.split(/\s+/).filter(Boolean);
        const match = (x) => (/^\d+$/.test(q) ? String(x.m).includes(q) : ws.every((w) => x.n.toLowerCase().split(/\s+/).some((p) => p.startsWith(w))));
        const others = q.length < 2 ? [] : mates.filter((x) => String(x.m) !== me.m && !g.memberM.includes(String(x.m)) && !g.inviteM.includes(String(x.m))).filter(match);
        const hits = others.filter((x) => !claims[String(x.m)]).slice(0, 8);
        // classmates who match but are already in another group (even a group they created alone): say so, instead of "not found"
        const busy = others.filter((x) => claims[String(x.m)]).slice(0, 3);
        ul.innerHTML = hits.map((x) => `<li><button type="button" data-m="${esc(x.m)}"><strong>${esc(x.n)}</strong><span>${esc(x.m)}${x.s ? ` · ${SEC[x.s]} lab` : ""}</span></button></li>`).join("")
          + busy.map((x) => `<li class="pj-busy"><strong>${esc(x.n)}</strong><span>${esc(x.m)} · already in another group</span><small>A student can be in one group only. To join yours, they must first leave that group, or tap <b>Delete this group</b> if they created it and are its only member. Then invite them again.</small></li>`).join("")
          || (q.length >= 2 ? `<li class="pj-none">No classmate found with that name or matric number.</li>` : "");
      });
      ul.addEventListener("click", (e) => {
        const b = e.target.closest("[data-m]"); if (!b) return;
        const m = b.dataset.m; b.disabled = true;
        db.collection("pgroups").doc(g.id).update({ inviteM: g.inviteM.concat([m]), declinedM: (g.declinedM || []).filter((x) => x !== m), updatedAt: FV.serverTimestamp(), history: hist(g, `invited ${nameOf(m)}`) })
          .catch((err) => alertIn(el, `Could not invite (${err.code || err}).`));
      });
    }
    const mine = db.collection("pgroups").where("memberM", "array-contains", me.m), inv = db.collection("pgroups").where("inviteM", "array-contains", me.m);
    const sems = (q) => q.docs.map((d) => Object.assign({ id: d.id }, d.data())).filter((g) => g.semester === SEM);
    unsubs.push(mine.onSnapshot((q) => {
      mineG = sems(q)[0] || null;
      if (!editing) draft = null;
      else if (mineG && (mineG.status === "forming" || mineG.status === "amend") && JSON.stringify(mineG.proposal || null) !== loadedP) {
        if (!dirty) { draft = null; shown = ""; }   // a group member saved: show their version
        else { const o = $("#pjOther"); if (o) o.innerHTML = `<p class="pj-warn">Another member of your group just saved changes. If you press Save, your version replaces theirs. <button type="button" class="btn ghost small" data-theirs>Show their version instead</button></p>`; }
      }
      watchLogs(); paint();
    }, (e) => fail(e)));
    host.addEventListener("click", (e) => { if (e.target.closest("[data-theirs]")) { dirty = false; dropLocal(); draft = null; shown = ""; paint(); } });
    unsubs.push(inv.onSnapshot((q) => { invites = sems(q); paint(); }, () => {}));
    unsubs.push(db.collection("ptitles").where("semester", "==", SEM).onSnapshot((q) => { titles = q.docs.map((d) => Object.assign({ id: d.id }, d.data())).sort((a, b) => a.no - b.no); paint(); }, () => {}));
  }
  function alertIn(el, t) { let p = el.querySelector(".pj-err"); if (!p) { p = document.createElement("p"); p.className = "pj-err"; p.setAttribute("role", "alert"); el.prepend(p); } p.textContent = t; }

  /* ---------- shared views ---------- */
  function proposalView(p, g, names) {
    if (!p) return `<p class="small-note">No proposal yet.</p>`;
    const nm = names || nameOf;
    return `<dl class="pj-dl"><dt>Title</dt><dd><strong>${esc(p.title)}</strong></dd><dt>Industry</dt><dd>${esc(IND[p.industry] || "–")}</dd><dt>Synopsis</dt><dd>${esc(p.synopsis)}</dd>
      <dt>Sensors</dt><dd><ul>${(p.sensors || []).map((s) => `<li>${esc(s.name)}${s.analog ? " · analog" : ""}${s.cal ? " · <strong>★ calibrated</strong>" : ""}</li>`).join("")}</ul></dd>
      <dt>Conditions</dt><dd><ol>${(p.conds || []).map((c) => `<li><strong>${esc(c.name)}</strong>: ${esc(c.resp)}</li>`).join("")}</ol></dd>
      <dt>Outputs</dt><dd>${(p.outs || []).map(esc).join(" · ")}</dd><dt>Platform</dt><dd>${esc(p.platform === "Other" ? p.platformOther : p.platform)}</dd><dt>Calibration reference</dt><dd>${esc(p.calRef)}</dd>
      ${g ? `<dt>Own parts</dt><dd><ul>${g.memberM.map((m) => `<li><strong>${esc(nm(m))}</strong>: ${esc((p.parts || {})[m] || "–")}</li>`).join("")}</ul></dd>` : ""}</dl>`;
  }
  function timeline(g) {
    const h = (g.history || []).slice().reverse();
    return h.length ? `<details class="pj-card pj-hist"><summary>History (${h.length})</summary><ul>${h.map((x) => `<li><small>${esc(when(x.at))}</small> <strong>${esc(x.by)}</strong> ${esc(x.act)}${x.title ? `: “${esc(x.title)}”` : ""}${x.note ? `<br><span class="pj-note">“${esc(x.note)}”</span>` : ""}</li>`).join("")}</ul></details>` : "";
  }
  let tfQ = "", tfInd = "";
  function tfWire(box, list) {
    box.dataset.on = "1";
    box.innerHTML = `<div class="pj-tf"><label class="vh" for="pjTq">Search the approved titles</label><input id="pjTq" class="pj-in" type="search" placeholder="Search titles, sensors or team members" autocomplete="off"><div class="pj-row" role="group" aria-label="Industry">${[["", "All"], ...Object.entries(IND).map(([k, l]) => [k, l.replace(" industry", "")])].map(([k, l]) => `<button type="button" class="chip-btn" data-tind="${k}" aria-pressed="${tfInd === k}">${esc(l)}</button>`).join("")}</div></div>`;
    $("#pjTq", box).value = tfQ;
    $("#pjTq", box).addEventListener("input", (e) => { tfQ = e.target.value; tfApply(list); });
    $$("[data-tind]", box).forEach((b) => b.addEventListener("click", () => { tfInd = b.dataset.tind; $$("[data-tind]", box).forEach((x) => x.setAttribute("aria-pressed", String(x === b))); tfApply(list); }));
  }
  function tfApply(list) {
    const ws = tfQ.trim().toLowerCase().split(/\s+/).filter(Boolean); let n = 0;
    $$(".pj-tcard", list).forEach((c) => { const ok = (!tfInd || c.dataset.ind === tfInd) && ws.every((w) => c.dataset.q.includes(w)); c.hidden = !ok; if (ok) n++; });
    let none = $(".pj-tnone", list); if (!none && $(".pj-titles", list)) { none = document.createElement("p"); none.className = "pj-empty pj-tnone"; list.appendChild(none); }
    if (none) { none.hidden = !!n; none.textContent = "No approved title matches."; }
  }
  function titleList(titles, lec) {
    if (!titles.length) return `<p class="pj-empty">No titles approved yet. Approved titles appear here for the whole class, so you can see which ideas are taken.</p>`;
    return `<p class="small-note">${titles.length} approved title${titles.length === 1 ? "" : "s"}. Choose a project that is different from these: another application, industry or sensor.</p>
      <div class="pj-titles">${titles.map((t) => `<article class="pj-tcard" data-ind="${esc(t.industry)}" data-q="${esc([t.title, t.synopsis, ...(t.sensors || []).map((x) => x.name), ...(t.outs || []), ...(t.members || []), gtag(t.no)].join(" ").toLowerCase())}"><span class="pj-no">${esc(gtag(t.no))}</span><h3>${esc(t.title)}</h3><p class="pj-ind">${esc(IND[t.industry] || "")}</p>
        <p>${esc(t.synopsis)}</p><p class="small-note"><strong>Sensors:</strong> ${(t.sensors || []).map((s) => esc(s.name)).join(", ")}<br><strong>Outputs:</strong> ${(t.outs || []).map(esc).join(", ")}</p>
        <p class="pj-team"><strong>Team:</strong> ${(t.members || []).map(esc).join(", ")}</p>${lec ? `<p class="small-note">Approved ${esc(when(t.approvedAt))}</p>` : ""}</article>`).join("")}</div>`;
  }

  /* =====================================================================
     LECTURERS
     ===================================================================== */
  function lecturer() {
    const SETS = { group: [["groups", "Groups"], ["clash", "Possible Clashes"], ["nogroup", "Not in a Group"], ["titles", "Approved Titles"]], progress: [["log", "Logbook"], ["peer", "Peer Evaluation"], ["marks", "Marks"]] };
    const lec = document.createElement("div");
    lec.innerHTML = `<div class="pj-tabs" role="tablist" aria-label="Lecturer views">${[...SETS.group, ...SETS.progress].map(([k, t]) => `<button type="button" role="tab" data-tab="${k}" aria-selected="false">${t}</button>`).join("")}</div>
      <div class="pj-lay"><div id="pjView"><p class="small-note">Loading…</p></div><aside class="pj-review" id="pjRev" hidden aria-label="Details"></aside></div>`;
    host.innerHTML = ""; host.appendChild(lec);
    if (host2) host2.innerHTML = "";
    let tab = (history.state && history.state.ptab) || "groups", groups = [], roster = [], claims = {}, titles = [], filter = "all", logFilt = "all", logView = "ov", readW = 0, oneG = "", noteDraft = {}, cmtSaved = "", openId = null, openPeer = null, openMark = null, layer = null, logsAll = {}, peers = [], marks = {};
    const NARROW = window.matchMedia("(max-width: 1099px)");
    const typing = () => { const a = document.activeElement; return !!(a && /^(TEXTAREA|INPUT|SELECT)$/.test(a.tagName) && lec.contains(a)); };
    $("#pjRev", lec).addEventListener("input", (e) => onMark(e)); $("#pjRev", lec).addEventListener("change", (e) => onMark(e));
    $$("[data-tab]", lec).forEach((b) => b.addEventListener("click", () => { tab = b.dataset.tab; closeRev(); if (window.NMKBack) NMKBack.view({ ptab: tab }); paint(); }));
    if (window.NMKBack) NMKBack.onView((s) => { if (s.ptab) { tab = s.ptab; place(); } });
    // show the lecturer's views that belong to the open page tab (Guidelines keeps the box under Group and Title)
    function place() {
      const set = pageTab === "progress" ? "progress" : "group", target = set === "progress" && host2 ? host2 : host;
      if (lec.parentNode !== target) { (lec.parentNode || target).innerHTML = ""; target.appendChild(lec); }
      $$("[data-tab]", lec).forEach((b) => { b.hidden = !SETS[set].some(([k]) => k === b.dataset.tab); });
      if (!SETS[set].some(([k]) => k === tab)) tab = SETS[set][0][0];
      if (groups.length || roster.length) paint();
      paintBar();
    }
    document.addEventListener("pj:tab", () => { closeRev(); place(); });
    const N = () => roster.length, threesAllowed = () => { const n = N(); return n ? Math.max(0, MAX * Math.ceil(n / MAX) - n) : 0; };
    // every pair of proposals, most alike first
    const pairs = () => { const ps = groups.filter((g) => g.proposal && g.proposal.title && g.status !== "forming"), out = [];
      for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) out.push({ a: ps[i], b: ps[j], v: similarity(ps[i].proposal, ps[j].proposal) });
      return out.sort((x, y) => y.v - x.v); };
    const nearest = (g) => groups.filter((x) => x.id !== g.id && x.proposal && x.proposal.title && x.status !== "forming").map((x) => ({ g: x, v: similarity(g.proposal, x.proposal) })).sort((a, b) => b.v - a.v);
    function settings() {
      const due = new Date(dueMs() + 8 * 3600000).toISOString().slice(0, 16), inG = Object.keys(claims).length, threes = groups.filter((g) => g.memberM.length === 3 && g.status !== "forming").length;
      return `<details class="pj-card pj-set pj-setf"${meta.released ? "" : " open"}><summary><b>Settings</b> <span>${meta.released ? "Open to students" : "Not open to students yet"} · proposal deadline ${esc(when(dueMs()))}</span></summary>
        <label class="pj-sw"><input type="checkbox" data-release${meta.released ? " checked" : ""}> <strong>Open to students</strong> <span>${meta.released ? "Students can register groups and submit proposals." : "Only lecturers can see this. Turn it on in week 7."}</span></label>
        <label class="pj-l" for="pjDue">Proposal deadline (Malaysia time)</label><div class="pj-row"><input type="datetime-local" id="pjDue" class="pj-in" value="${due}"><button type="button" class="btn ghost small" data-savedue>Save the deadline</button><span class="small-note" id="pjDueMsg"></span></div>
        <p class="pj-stats"><span><b>${N()}</b> students</span><span><b>${inG}</b> in a group</span><span>Groups of 3: <b>${threes}</b> of ${threesAllowed()} allowed</span></p></details>`;
    }
    function paint() {
      $$("[data-tab]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === tab)));
      const v = $("#pjView");
      if (tab === "titles") { v.innerHTML = `<div id="pjTfiltL"></div><div id="pjTlistL">${titleList(titles, true)}</div>`; tfWire($("#pjTfiltL", v), $("#pjTlistL", v)); tfApply($("#pjTlistL", v)); return; }
      if (tab === "peer") return peerTab(v);
      if (tab === "marks") return marksTab(v);
      if (tab === "log") return logTab(v);
      if (tab === "nogroup") {
        const free = roster.filter((r) => !claims[String(r.matric)]).sort((a, b) => (a.name < b.name ? -1 : 1));
        v.innerHTML = `<p class="small-note">${free.length} of ${N()} students are not in a group yet. To place one, open a group and use “Add a student”.</p>
          ${free.length ? `<ul class="pj-free">${free.map((r) => `<li><a href="profile.html?e=${encodeURIComponent(r.email)}">${esc(r.name)}</a> <small>${esc(r.matric)} · ${esc(SEC[r.section] || "no lab section")}</small></li>`).join("")}</ul>` : `<p class="pj-empty">Everyone is in a group. 🎉</p>`}`;
        return;
      }
      if (tab === "clash") {
        const ps = pairs().filter((p) => level(p.v) !== "green");
        v.innerHTML = `<p class="small-note">Pairs of submitted proposals that look alike, most alike first: the title and synopsis words (with everyday synonyms, in English and Malay), the sensors, the calibrated sensor and the industry. Open a pair to compare them side by side, or ask the AI for a second opinion.</p>
          ${ps.length ? `<ul class="pj-pairs">${ps.map((p) => pairLi(p)).join("")}</ul>` : `<p class="pj-empty">No similar pairs. 🟢</p>`}`;
        $$("[data-pair]", v).forEach((b) => b.addEventListener("click", () => { const [a, c] = b.dataset.pair.split("|"); compare(a, c); }));
        return;
      }
      const ORDER = ["submitted", "amend", "forming", "approved"];
      const list = groups.filter((g) => filter === "all" || g.status === filter).sort((a, b) => (ORDER.indexOf(a.status) - ORDER.indexOf(b.status)) || ((a.no || 99) - (b.no || 99)) || (ms(a.submittedAt) - ms(b.submittedAt)));
      const inG = Object.keys(claims).length, cnt = (s) => groups.filter((g) => g.status === s).length;
      v.innerHTML = `<div class="pj-tiles">${tile(groups.length, `groups (${N() ? Math.ceil(N() / MAX) : "–"} expected)`)}${tile(cnt("submitted"), "to review", cnt("submitted") ? "warn" : "")}${tile(cnt("amend"), "amendment requested")}${tile(cnt("approved"), "approved", "ok")}${tile(Math.max(0, N() - inG), "students not in a group", N() - inG > 0 ? "warn" : "")}</div>
        ${settings()}
        <div class="pj-row pj-filt">${[["all", "All"], ["submitted", "To review"], ["amend", "Amendment requested"], ["approved", "Approved"], ["forming", "Forming"]].map(([k, l]) => `<button type="button" class="chip-btn" data-filt="${k}" aria-pressed="${filter === k}">${l} (${k === "all" ? groups.length : cnt(k)})</button>`).join("")}
        <button type="button" class="btn ghost small" data-csv>Download CSV</button></div>
        ${list.length ? `<ul class="pj-glist">${list.map((g) => { const nb = g.proposal && g.status !== "forming" ? nearest(g)[0] : null;
          return `<li><button type="button" class="pj-grb${openId === g.id ? " on" : ""}" data-open="${g.id}"><span class="pj-gno">${g.no ? esc(gtag(g.no)) : "–"}</span>
            <span class="pj-gtt"><b>${g.proposal && g.proposal.title ? esc(g.proposal.title) : "No title yet"}</b><small>${g.memberM.map((m) => esc(nameOf(m))).join(" · ")}${g.inviteM.length ? ` · +${g.inviteM.length} invited` : ""}</small></span>
            <span class="pj-gst"><span class="pj-st ${g.status}">${STATUS[g.status]}</span>${g.submittedAt && g.status === "submitted" ? `<small>${esc(when(g.submittedAt))}</small>` : ""}</span>
            <span class="pj-gcl">${nb ? `<span class="pj-lv ${level(nb.v)}" title="Similarity ${Math.round(nb.v * 100)}%">${LEVEL[level(nb.v)]}</span><small>${esc(nb.g.proposal.title)}</small>` : ""}</span>
            <span class="pj-go">${g.status === "submitted" ? "Review" : "Open"} ›</span></button></li>`; }).join("")}</ul>` : `<p class="pj-empty">No groups here yet.</p>`}`;
      $$("[data-filt]", v).forEach((b) => b.addEventListener("click", () => { filter = b.dataset.filt; paint(); }));
      $$("[data-open]", v).forEach((b) => b.addEventListener("click", () => review(b.dataset.open)));
      $("[data-release]", v).addEventListener("change", (e) => {
        const on = e.target.checked;
        const d = { released: on, updatedAt: FV.serverTimestamp() };
        if (!meta.dueAt) d.dueAt = firebase.firestore.Timestamp.fromDate(new Date(DUE0));
        db.collection("meta").doc("project").set(d, { merge: true }).then(() => { meta.released = on; if (d.dueAt) meta.dueAt = d.dueAt; paint(); }).catch((err) => { e.target.checked = !on; alertIn(v, `Could not change it (${err.code || err}). Publish the latest firebase/firestore.rules first.`); });
      });
      $("[data-savedue]", v).addEventListener("click", () => {
        const val = $("#pjDue", v).value; if (!val) return;
        const t = firebase.firestore.Timestamp.fromDate(new Date(`${val}:00+08:00`));
        db.collection("meta").doc("project").set({ dueAt: t }, { merge: true }).then(() => { meta.dueAt = t; $("#pjDueMsg", v).textContent = `Saved: ${when(t)}`; }).catch((err) => { $("#pjDueMsg", v).textContent = `Not saved (${err.code || err})`; });
      });
      $("[data-csv]", v).addEventListener("click", csv);
    }
    const tile = (n, label, cls = "") => `<div class="${cls}"><b>${n}</b><span>${label}</span></div>`;
    /* Progress: the overview of every week (five small squares a group), or every group's entry for one week */
    const SQ = { ok: "✓", missing: "✗", open: "●", soon: "·", reopen: "🔓" };
    function logTab(v) {
      const gs = groups.filter((g) => g.memberM.length && g.status === "approved").sort((a, b) => (a.no || 99) - (b.no || 99)), cw = Math.min(Math.max(curWeek(), LOG_WEEKS[0]), LOG_WEEKS[LOG_WEEKS.length - 1]);
      if (!readW) readW = cw;
      const L = (g, w) => (logsAll[g.id] || {})[w], noCmt = (e) => e && !(e.comment && e.comment.text), ro = (g) => !!(g.reopen && reopenOf(g, +g.reopen.w));
      const rd = logView !== "ov", fw = rd ? readW : cw, n = gs.length;
      const show = gs.filter((g) => logFilt === "all" || (logFilt === "missing" ? !L(g, fw) : logFilt === "nocmt" ? (rd ? noCmt(L(g, fw)) : LOG_WEEKS.some((w) => noCmt(L(g, w)))) : ro(g)));
      const sub = gs.filter((g) => L(g, cw)).length, nf = gs.reduce((a, g) => a + filesOf(L(g, cw)).length, 0), nc = gs.filter((g) => noCmt(L(g, cw))).length;
      const head = `<div class="pj-tiles">${tile(`${sub}<small>/${n}</small>`, `submitted, week ${cw}`, sub < n && nowMs() > weekEnd(cw) - 2 * 86400000 ? "warn" : "")}${tile(nf, `documents, week ${cw}`)}${tile(nc, `not commented, week ${cw}`, nc ? "warn" : "")}${tile(gs.filter(ro).length, "weeks reopened")}</div>
        <div class="pj-seg" role="group" aria-label="View"><button type="button" data-lv="ov" aria-pressed="${logView === "ov"}">Overview of all weeks</button><button type="button" data-lv="one" aria-pressed="${logView === "one"}">One group at a time</button><button type="button" data-lv="read" aria-pressed="${logView === "read"}">All groups, one week</button></div>
        ${rd ? `<div class="pj-row pj-wsel" role="group" aria-label="Week">${LOG_WEEKS.map((w) => `<button type="button" class="chip-btn" data-rw="${w}" aria-pressed="${readW === w}"${nowMs() < weekStart(w) ? " disabled" : ""}>Week ${w} <small>${gs.filter((g) => L(g, w)).length}/${n}</small></button>`).join("")}</div>` : ""}
        ${logView === "one" ? "" : `<div class="pj-row pj-filt">${[["all", "All groups"], ["missing", `Missing week ${fw}`], ["nocmt", "Not commented"], ["reopen", "Reopened"]].map(([k, l]) => `<button type="button" class="chip-btn" data-lfilt="${k}" aria-pressed="${logFilt === k}">${l}</button>`).join("")}</div>`}`;
      let body;
      if (!gs.length) body = `<p class="pj-empty">No approved groups yet.</p>`;
      else if (!show.length) body = `<p class="pj-empty">No group matches this filter.</p>`;
      else if (rd) {
        const w = readW;
        const card = (g, one) => { const e = L(g, w), st = logState(e, w, g), c = (e && e.comment && e.comment.text) || "", dk = `${g.id}_${w}`, dr = noteDraft[dk], last = one && gs[gs.length - 1] === g;
          const report = `${e ? `${logEntry(e, g, w, nameOf, { lec: true, open: true, noComment: true })}${one ? prevBox(g, w) : ""}<div class="pj-rc"><label class="pj-l" for="pjC-${g.id}">Your comment to ${esc(gtag(g.no || 0))}</label><textarea id="pjC-${g.id}" class="pj-in" rows="${one ? 6 : 3}" data-cmt="${g.id}">${esc(dr != null ? dr : c)}</textarea>
              <div class="pj-row"><button type="button" class="btn${one ? "" : " small"}" data-csave="${g.id}">${c ? "Save the change" : "Save the comment"}</button>${one && !last ? `<button type="button" class="btn ghost" data-csave="${g.id}" data-then="1">Save and next group ›</button>` : ""}<span class="small-note" data-cmsg="${g.id}" aria-live="polite">${dr != null ? "Not saved yet" : cmtSaved === dk ? "Saved ✓" : ""}</span></div></div>`
              : `<p class="pj-warn">${nowMs() > weekEnd(w) ? "Missing: nothing was submitted." : "Not submitted yet."}</p>${one ? prevBox(g, w) : ""}${nowMs() > weekEnd(w) ? `<button type="button" class="btn ghost small" data-lcell="${g.id}|${w}">Reopen this week…</button>` : ""}`}`;
          const head = `<header><span class="pj-gno">${g.no ? esc(gtag(g.no)) : "–"}</span><${one ? 'h3 tabindex="-1" id="pjOneH"' : "b"}>${esc((g.proposal && g.proposal.title) || "")}</${one ? "h3" : "b"}><span class="pj-chip ${st}">${LOGS[st]}</span></header><p class="pj-ind">${esc(IND[(g.proposal || {}).industry] || "")}</p>${whoChips(g, e)}`;
          return one ? `<article class="pj-rcard pj-one ${st}">${head}<div class="pj-two">${aboutBox(g, WIDE.matches)}<div class="pj-rep"><h4 class="pj-fh">Week ${w} Report</h4>${report}</div></div></article>`
            : `<article class="pj-rcard ${st}">${head}${aboutBox(g, false)}${report}</article>`; };
        if (logView === "one") {
          if (!gs.some((g) => g.id === oneG)) oneG = (gs.find((g) => noCmt(L(g, w))) || gs.find((g) => L(g, w)) || gs[0]).id;
          const at = gs.findIndex((g) => g.id === oneG), g = gs[at], nav = (id) => `<nav class="pj-nx" aria-label="Groups${id}"><button type="button" class="btn ghost small" data-one="${at ? gs[at - 1].id : ""}"${at ? "" : " disabled"}>‹ ${at ? esc(gtag(gs[at - 1].no)) : "Previous"}</button><span>Group ${at + 1} of ${n}</span><button type="button" class="btn ghost small" data-one="${at < n - 1 ? gs[at + 1].id : ""}"${at < n - 1 ? "" : " disabled"}>${at < n - 1 ? esc(gtag(gs[at + 1].no)) : "Next"} ›</button></nav>`;
          const mark = (x) => { const e = L(x, w); return !e ? (nowMs() > weekEnd(w) ? ["miss", "✗", "missing"] : ["none", "·", "not submitted yet"]) : noCmt(e) ? ["todo", "●", "waiting for your comment"] : ["done", "✓", "commented"]; };
          body = `<div class="pj-strip" role="group" aria-label="Choose a group">${gs.map((x) => { const [k, s, t] = mark(x); return `<button type="button" class="${k}" data-one="${x.id}" aria-pressed="${x.id === oneG}" aria-label="${esc(gtag(x.no || 0))}: ${t}" title="${esc((x.proposal || {}).title || "")}">${esc(gtag(x.no || 0))}<i aria-hidden="true">${s}</i></button>`; }).join("")}</div>
            <p class="pj-legend"><span><i class="todo">●</i> waiting for your comment</span><span><i class="ok">✓</i> commented</span><span><i>·</i> not submitted yet</span><span><i class="missing">✗</i> missing</span></p>${nav("")}${card(g, true)}${nav(", below the report")}`;
        } else body = `<p class="small-note">Week ${w}, ${dayOf(weekStart(w))} to ${dayOf(weekEnd(w))}: every group's summary and documents. Write your comment under each one.</p><div class="pj-rw">${show.map((g) => card(g, false)).join("")}</div>`;
      } else {
        body = `<div class="pj-ov" role="table" aria-label="Logbook of every group, weeks ${LOG_WEEKS[0]} to ${LOG_WEEKS[LOG_WEEKS.length - 1]}">
          <div class="pj-ovr pj-ovh" role="row"><span role="columnheader">Group</span>${LOG_WEEKS.map((w) => `<span role="columnheader">W${w}<small>${gs.filter((g) => L(g, w)).length}/${n}</small></span>`).join("")}</div>
          ${show.map((g) => `<div class="pj-ovr" role="row"><span class="pj-ovn" role="rowheader"><b>${g.no ? esc(gtag(g.no)) : "–"}</b> ${esc((g.proposal && g.proposal.title) || "")}</span>${LOG_WEEKS.map((w) => { const e = L(g, w), st = logState(e, w, g), nfi = filesOf(e).length, cm = e && e.comment && e.comment.text;
            return `<span role="cell"><button type="button" class="pj-sq ${st}" data-lcell="${g.id}|${w}"${!e && st === "soon" ? " disabled" : ""} aria-label="${esc(gtag(g.no || 0))} week ${w}: ${LOGS[st]}${e ? `, ${nfi} document${nfi === 1 ? "" : "s"}${cm ? ", commented" : ""}` : ""}"><i aria-hidden="true">${SQ[st]}</i>${e ? `<small aria-hidden="true">📎${nfi}${cm ? " 💬" : ""}</small>` : ""}</button></span>`; }).join("")}</div>`).join("")}</div>
          <p class="pj-legend"><span><i class="ok">✓</i> submitted</span><span><i class="missing">✗</i> missing</span><span><i class="open">●</i> this week</span><span><i class="reopen">🔓</i> reopened</span><span><i>·</i> not open yet</span><span>📎 documents · 💬 you commented</span></p>`;
      }
      v.innerHTML = head + body;
      const step = (gid, d) => { const k = gs.findIndex((g) => g.id === gid) + d; return (gs[k] || {}).id; };
      const goOne = (id) => { if (!id) return; oneG = id; if (document.activeElement) document.activeElement.blur(); paint(); const h = document.getElementById("pjOneH"); if (h) { h.focus({ preventScroll: true }); const s = h.closest(".pj-one"); window.scrollTo({ top: Math.max(0, scrollY + s.getBoundingClientRect().top - 130), behavior: "instant" }); } };
      $$("[data-one]", v).forEach((b) => b.addEventListener("click", () => goOne(b.dataset.one)));
      // a comment being written is kept while you look at other groups or weeks
      $$("[data-cmt]", v).forEach((t) => t.addEventListener("input", () => { noteDraft[`${t.dataset.cmt}_${readW}`] = t.value; $(`[data-cmsg="${t.dataset.cmt}"]`, v).textContent = "Not saved yet"; }));
      $$("[data-lcell]", v).forEach((b) => b.addEventListener("click", () => { const [gid, w] = b.dataset.lcell.split("|"); logPanel(gid, +w); }));
      $$("[data-lfilt]", v).forEach((b) => b.addEventListener("click", () => { logFilt = b.dataset.lfilt; paint(); }));
      $$("[data-lv]", v).forEach((b) => b.addEventListener("click", () => { logView = b.dataset.lv; paint(); }));
      $$("[data-rw]", v).forEach((b) => b.addEventListener("click", () => { readW = +b.dataset.rw; paint(); }));
      $$("[data-fopen]", v).forEach((b) => b.addEventListener("click", () => openDoc(b.dataset.fopen)));
      $$("[data-csave]", v).forEach((b) => b.addEventListener("click", () => {
        const gid = b.dataset.csave, w = readW, then = b.dataset.then, box = $(`[data-cmt="${gid}"]`, v), text = box.value.trim(), msg = $(`[data-cmsg="${gid}"]`, v);
        if (then && !text) { goOne(step(gid, 1)); return; }
        const kept = box.value;
        msg.textContent = "Saving…"; cmtSaved = `${gid}_${w}`;
        db.collection("plog").doc(`${gid}_w${w}`).update({ comment: { text, by: A.state.user.email, at: Date.now() } }).then(() => {
          if (noteDraft[`${gid}_${w}`] === kept) delete noteDraft[`${gid}_${w}`];
          const m2 = $(`[data-cmsg="${gid}"]`, v) || msg; m2.textContent = text ? "Saved ✓" : "Comment removed.";
          if (then && logView === "one" && oneG === gid && readW === w) goOne(step(gid, 1));
        }).catch((err) => { const m2 = $(`[data-cmsg="${gid}"]`, v) || msg; m2.textContent = `Not saved (${err.code || err})`; });
      }));
    }
    const WIDE = window.matchMedia("(min-width: 900px)");
    const whoChips = (g, e) => `<ul class="pj-who" aria-label="Group members">${g.memberM.map((m) => `<li${e && String(e.by) === String(m) ? ' class="by"' : ""}>${esc(nameOf(m))}${secOf(m) ? ` <small>${esc(secOf(m))}</small>` : ""}${e && String(e.by) === String(m) ? " <small>✍ submitted</small>" : ""}</li>`).join("")}</ul>`;
    const aboutBox = (g, open) => { const p = g.proposal || {}, li = (a, f) => (a || []).map(f).join(""), nt = g.review && g.review.note;
      return `<details class="pj-ab"${open ? " open" : ""}><summary>About This Project</summary><div class="pj-abin">
        ${nt ? `<section class="pj-abn"><h4>Your Approval Note</h4><p>${esc(nt).replace(/ (?=\(\d\) )/g, "<br>").replace(/ (?=Safety: )/, "<br>")}</p></section>` : ""}
        <section><h4>Three Conditions</h4><ol>${li(p.conds, (c) => `<li><b>${esc(c.name)}</b><br>${esc(c.resp)}</li>`)}</ol></section>
        <section><h4>Sensors</h4><ul>${li(p.sensors, (s) => `<li>${esc(s.name)}${s.cal ? ' <span class="pj-star">★ calibrated</span>' : ""}</li>`)}</ul><p class="small-note">Checked against: ${esc(p.calRef || "–")}</p></section>
        <section><h4>Outputs and Platform</h4><p>${(p.outs || []).map(esc).join(" · ") || "–"}<br>${esc((p.platform === "Other" ? p.platformOther : p.platform) || "–")}</p></section>
        <section><h4>Who Does What</h4><ul>${g.memberM.map((m) => `<li><b>${esc(nameOf(m))}</b><br>${esc((p.parts || {})[m] || "–")}</li>`).join("")}</ul></section>
        <section><h4>Synopsis</h4><p>${esc(p.synopsis || "–")}</p></section></div></details>`; };
    // last week's report and comment, to see whether the group followed it
    const prevBox = (g, w) => { const pe = (logsAll[g.id] || {})[w - 1]; if (w <= LOG_WEEKS[0]) return ""; const c = pe && pe.comment && pe.comment.text;
      return `<details class="pj-prev"${c ? " open" : ""}><summary>Last Week (Week ${w - 1})</summary>${pe ? `${c ? `<p><strong>Your comment:</strong> ${esc(c)}</p>` : `<p class="small-note">You did not comment.</p>`}<details class="pj-prevr"><summary>Read their week ${w - 1} report</summary><div class="pj-sum">${esc(pe.sum != null ? pe.sum : pe.done || "")}</div></details>` : `<p class="small-note">Nothing was submitted.</p>`}</details>`; };
    const pairLi = (p) => { const ai = ((p.a.ai || {})[p.b.id]) || ((p.b.ai || {})[p.a.id]);
      return `<li class="pj-pair"><span class="pj-lv ${level(p.v)}">${LEVEL[level(p.v)]} · ${Math.round(p.v * 100)}%</span>
        <span><strong>${esc(p.a.no ? gtag(p.a.no) : "–")}</strong> ${esc(p.a.proposal.title)} <span class="small-note">(${STATUS[p.a.status]})</span></span><span><strong>${esc(p.b.no ? gtag(p.b.no) : "–")}</strong> ${esc(p.b.proposal.title)} <span class="small-note">(${STATUS[p.b.status]})</span></span>
        ${ai ? `<span class="pj-ai ${ai.v}">AI: ${esc(AIV[ai.v] || ai.v)}${ai.r ? `: ${esc(ai.r)}` : ""}</span>` : ""}<button type="button" class="btn ghost small" data-pair="${p.a.id}|${p.b.id}">Compare</button></li>`; };
    /* the review panel: one group, in the page */
    // the side panel: beside the view on a wide screen, over the page (full screen) on a tablet or phone
    // remember where the panel was opened from, so closing it puts the page (and the keyboard) back there
    let ret = null;
    const SEL = "[data-lcell],[data-open],[data-peer],[data-mrow]";
    const selOf = (t) => { for (const k of ["lcell", "open", "peer", "mrow"]) if (t.dataset[k] !== undefined) return `[data-${k}="${t.dataset[k]}"]`; return null; };
    lec.addEventListener("click", (e) => { const t = e.target.closest(SEL); if (t && !t.closest("#pjRev") && $("#pjRev").hidden) ret = { sel: selOf(t), top: t.getBoundingClientRect().top, y: scrollY }; }, true);
    const putBack = (r0) => {
      const el = r0.sel && lec.querySelector(`#pjView ${r0.sel}`);
      const y = el && !NARROW.matches ? scrollY + el.getBoundingClientRect().top - r0.top : r0.y;
      window.scrollTo({ top: Math.max(0, y), behavior: "instant" });
      if (el && (!document.activeElement || document.activeElement === document.body)) el.focus({ preventScroll: true });
      return el;
    };
    const restore = () => {
      const r0 = ret; ret = null; if (!r0) return;
      const el = putBack(r0); if (el) el.focus({ preventScroll: true });
      let moved = false; const mv = () => { moved = true; }; ["wheel", "touchmove", "keydown"].forEach((t) => addEventListener(t, mv, { once: true, passive: true }));
      const again = () => { if (!moved) putBack(r0); };
      // removing the panel's Back step can make the browser restore an old scroll position: put it back again after that
      const t0 = Date.now(); addEventListener("popstate", () => { if (Date.now() - t0 < 700) setTimeout(again, 0); }, { once: true });
      [120, 350].forEach((ms) => setTimeout(again, ms));
    };
    const shut = () => { const r = $("#pjRev"); r.hidden = true; r.innerHTML = ""; r.dataset.kind = ""; $(".pj-lay", lec).classList.remove("side"); document.documentElement.classList.remove("pj-lock"); openId = openPeer = openMark = null; $$(".pj-grb.on", lec).forEach((b) => b.classList.remove("on")); restore(); };
    const closeRev = () => { shut(); if (layer) { const l = layer; layer = null; l.closed(); } };
    function panel(html, kind = "group", refresh) {
      const r = $("#pjRev"), keep = refresh ? r.scrollTop : 0;
      r.innerHTML = `<div class="pj-revin"><button type="button" class="pj-close" data-close aria-label="Close the panel">✕ Close</button>${html}</div>`; r.hidden = false; r.dataset.kind = kind;
      $(".pj-lay", lec).classList.add("side"); if (NARROW.matches) document.documentElement.classList.add("pj-lock");
      if (!layer && window.NMKBack) layer = NMKBack.layer(shut);
      $("[data-close]", r).addEventListener("click", closeRev);
      r.scrollTop = keep;
      $$(".pj-grb", lec).forEach((b) => b.classList.toggle("on", b.dataset.open === openId || b.dataset.peer === openPeer || b.dataset.mrow === openMark));
      if (!refresh) { const h = r.querySelector("h2"); if (h) { h.setAttribute("tabindex", "-1"); h.focus({ preventScroll: true }); } }
      return r;
    }
    NARROW.addEventListener("change", () => { if (!$("#pjRev").hidden) document.documentElement.classList.toggle("pj-lock", NARROW.matches); });
    lec.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#pjRev").hidden && !e.target.closest("textarea")) closeRev(); });
    function review(id, refresh) {
      const g = groups.find((x) => x.id === id);
      if (!g) { if (refresh) closeRev(); return; }
      if (refresh && $("#pjRev").contains(document.activeElement) && document.activeElement.tagName === "TEXTAREA") return;   // don't wipe a note being typed
      openId = id; openPeer = openMark = null;
      const nb = g.proposal && g.status !== "forming" ? nearest(g).slice(0, 3) : [];
      const r = panel(`<div class="pj-gh"><h2 class="h3">${esc(gname(g))}</h2><span class="pj-st ${g.status}">${STATUS[g.status]}</span></div>
        <ul class="pj-mem">${g.memberM.map((m) => `<li><strong>${esc(nameOf(m))}</strong>${m === g.leader ? ' <span class="pj-tag">Created the group</span>' : ""} <small>${esc(m)}${secOf(m) ? ` · ${esc(secOf(m))} lab` : ""}</small> <button type="button" class="pj-x" data-lrm="${esc(m)}">Remove</button></li>`).join("")}
          ${g.inviteM.map((m) => `<li>${esc(nameOf(m))} <span class="pj-tag wait">Invited, waiting</span></li>`).join("")}</ul>
        ${g.memberM.length < MAX ? `<div id="pjAdd"></div>` : ""}
        ${g.memberM.length === 3 ? `<p class="small-note">A group of 3: ${groups.filter((x) => x.memberM.length === 3 && x.status !== "forming").length} of ${threesAllowed()} groups of 3 allowed for ${N()} students.</p>` : ""}
        ${proposalView(g.proposal, g)}
        ${nb.length ? `<h3 class="h3">Closest Proposals</h3><ul class="pj-pairs">${nb.map((x) => pairLi({ a: g, b: x.g, v: x.v })).join("")}</ul>` : ""}
        ${g.proposal && g.status !== "forming" ? `<label class="pj-l" for="pjNote">Note to the group <span>(needed for an amendment; optional when approving)</span></label><textarea id="pjNote" class="pj-in" rows="3"></textarea>
          <div class="pj-row"><button type="button" class="btn" data-approve>${g.status === "approved" ? "Approved ✓ (approve again)" : "Approve"}</button><button type="button" class="btn ghost" data-amend>Request amendment</button></div><p class="pj-err" id="pjRevErr" role="alert"></p>` : `<p class="small-note">The group has not submitted a proposal yet.</p>`}
        ${timeline(g)}<p class="pj-row"><button type="button" class="btn ghost small pj-danger" data-dissolve>Dissolve this group</button></p>`, "group", refresh);
      const ref = db.collection("pgroups").doc(g.id), err = (t) => { $("#pjRevErr", r).textContent = t; };
      $$("[data-pair]", r).forEach((b) => b.addEventListener("click", () => { const [a, c] = b.dataset.pair.split("|"); compare(a, c); }));
      if ($("#pjAdd", r)) {
        const el = $("#pjAdd", r);
        el.innerHTML = `<label class="pj-l" for="pjAq">Add a student <span>not yet in a group</span></label><input id="pjAq" class="pj-in" type="search" autocomplete="off" placeholder="Name or matric"><ul class="pj-pick"></ul>`;
        const inp = $("input", el), ul = $("ul", el);
        inp.addEventListener("input", () => { const q = inp.value.trim().toLowerCase();
          ul.innerHTML = q.length < 2 ? "" : roster.filter((x) => !claims[String(x.matric)] && `${x.name} ${x.matric}`.toLowerCase().includes(q)).slice(0, 8).map((x) => `<li><button type="button" data-m="${esc(x.matric)}"><strong>${esc(x.name)}</strong><span>${esc(x.matric)} · ${esc(SEC[x.section] || "–")}</span></button></li>`).join("") || `<li class="pj-none">No free student found.</li>`; });
        ul.addEventListener("click", (e) => { const b = e.target.closest("[data-m]"); if (!b) return; const m = String(b.dataset.m), bt = db.batch();
          bt.update(ref, { memberM: g.memberM.concat([m]), inviteM: g.inviteM.filter((x) => x !== m), updatedAt: FV.serverTimestamp(), history: hist(g, `added ${nameOf(m)}`) });
          bt.set(db.collection("pmember").doc(`${SLUG}_${m}`), { semester: SEM, m, gid: g.id });
          bt.commit().catch((e2) => err(`Could not add (${e2.code || e2}).`)); });
      }
      $$("[data-lrm]", r).forEach((b) => b.addEventListener("click", () => {
        const m = b.dataset.lrm; if (!confirm(`Remove ${nameOf(m)} from ${gname(g)}?`)) return;
        const bt = db.batch(); bt.update(ref, { memberM: g.memberM.filter((x) => x !== m), leader: g.leader === m ? (g.memberM.find((x) => x !== m) || g.leader) : g.leader, updatedAt: FV.serverTimestamp(), history: hist(g, `removed ${nameOf(m)}`) });
        bt.delete(db.collection("pmember").doc(`${SLUG}_${m}`)); bt.commit().catch((e2) => err(`Could not remove (${e2.code || e2}).`));
      }));
      $("[data-dissolve]", r).addEventListener("click", () => {
        if (!confirm(`Dissolve ${gname(g)}? Its members become free to join other groups, and its approved title is removed from the class list.`)) return;
        const bt = db.batch(); g.memberM.forEach((m) => bt.delete(db.collection("pmember").doc(`${SLUG}_${m}`))); bt.delete(ref); bt.delete(db.collection("ptitles").doc(g.id));
        bt.commit().then(closeRev).catch((e2) => err(`Could not dissolve (${e2.code || e2}).`));
      });
      const ap = $("[data-approve]", r);
      if (ap) ap.addEventListener("click", () => {
        const note = $("#pjNote", r).value.trim(), no = g.no || (Math.max(0, ...groups.map((x) => x.no || 0)) + 1), bt = db.batch();
        bt.update(ref, { status: "approved", no, approvedAt: FV.serverTimestamp(), review: { note, at: Date.now(), by: A.state.user.email }, updatedAt: FV.serverTimestamp(), history: hist(g, "approved the title", note) });
        bt.set(db.collection("ptitles").doc(g.id), { semester: SEM, no, title: g.proposal.title, industry: g.proposal.industry, synopsis: g.proposal.synopsis, sensors: g.proposal.sensors, outs: g.proposal.outs, conds: g.proposal.conds, members: g.memberM.map(nameOf), approvedAt: FV.serverTimestamp() });
        bt.commit().catch((e2) => err(`Could not approve (${e2.code || e2}).`));
      });
      const am = $("[data-amend]", r);
      if (am) am.addEventListener("click", () => {
        const note = $("#pjNote", r).value.trim(); if (!note) { err("Write what the group should change."); $("#pjNote", r).focus(); return; }
        ref.update({ status: "amend", review: { note, at: Date.now(), by: A.state.user.email }, updatedAt: FV.serverTimestamp(), history: hist(g, "asked for an amendment", note) }).catch((e2) => err(`Could not send (${e2.code || e2}).`));
      });
    }
    /* the peer evaluation: one line a group; who rated whom opens in the side panel (lecturers only) */
    function peerTab(v) {
      const gs = groups.filter((g) => g.memberM.length > 1).sort((a, b) => (a.no || 99) - (b.no || 99));
      const done = new Set(peers.map((p) => p.m)), all = gs.flatMap((g) => g.memberM), left = all.filter((m) => !done.has(m));
      v.innerHTML = `<div class="pj-tiles">${tile(`${done.size}<small>/${all.length}</small>`, "students have rated")}${tile(gs.filter((g) => g.memberM.every((m) => done.has(m))).length, "groups complete", "ok")}${tile(peers.reduce((a, p) => a + Object.values(p.ratings || {}).filter((x) => x.some((y) => y <= 2)).length, 0), "low ratings (2 or below)", "warn")}</div>
        <div class="pj-card pj-set"><label class="pj-sw"><input type="checkbox" data-peeropen${meta.peer ? " checked" : ""}> <strong>Peer evaluation open</strong> <span>${meta.peer ? "Students can submit and change their ratings." : "Open it in week 15; close it after the demonstrations so the ratings stay final."}</span></label>
          ${left.length ? `<details class="pj-left"><summary>${left.length} still to submit</summary><p>${left.map((m) => esc(nameOf(m))).join(" · ")}</p></details>` : ""}</div>
        <p class="small-note">Tap a group to see who rated whom: each total is out of 15 (Commitment + Collaboration + Contribution). Students never see these.</p>
        ${gs.length ? `<ul class="pj-glist">${gs.map((g) => { const ps = peers.filter((p) => p.gid === g.id), avgs = g.memberM.map((m) => [m, peerOf(m, g, peers)]).filter(([, q]) => q.avg !== null).sort((a, b) => a[1].avg - b[1].avg), low = ps.reduce((a, p) => a + Object.values(p.ratings || {}).filter((x) => x.some((y) => y <= 2)).length, 0);
          return `<li><button type="button" class="pj-grb${openPeer === g.id ? " on" : ""}" data-peer="${g.id}"><span class="pj-gno">${g.no ? esc(gtag(g.no)) : "–"}</span><span class="pj-gtt"><b>${esc((g.proposal && g.proposal.title) || "")}</b><small>${ps.length} of ${g.memberM.length} have rated</small></span>
            <span class="pj-gst">${avgs.length ? `<span class="pj-chip ${avgs[0][1].adj ? "missing" : "ok"}">Lowest ${round2(avgs[0][1].avg)}/15</span><small>${esc(nameOf(avgs[0][0]))}</small>` : `<small>No ratings yet</small>`}</span><span class="pj-gcl">${low ? `<span class="pj-lv amber">⚠ ${low} low rating${low === 1 ? "" : "s"}</span>` : ""}</span><span class="pj-go">Open ›</span></button></li>`; }).join("")}</ul>` : `<p class="pj-empty">No groups yet.</p>`}`;
      $("[data-peeropen]", v).addEventListener("change", (e) => {
        const on = e.target.checked;
        db.collection("meta").doc("project").set({ peer: on }, { merge: true }).then(() => { meta.peer = on; paint(); }).catch((err) => { e.target.checked = !on; alertIn(v, `Could not change it (${err.code || err}).`); });
      });
      $$("[data-peer]", v).forEach((b) => b.addEventListener("click", () => peerPanel(b.dataset.peer)));
      if (openPeer && $("#pjRev").dataset.kind === "peer") peerPanel(openPeer, true);
    }
    function peerPanel(gid, refresh) {
      const g = groups.find((x) => x.id === gid); if (!g) return;
      const ps = peers.filter((p) => p.gid === g.id);
      openPeer = gid; openId = null;
      panel(`<h2 class="h3">${g.no ? esc(gtag(g.no)) : "–"} · Peer Evaluation</h2><p class="small-note">${esc((g.proposal && g.proposal.title) || "")}</p>
        <div class="pj-peerg">${g.memberM.map((t) => { const q = peerOf(t, g, peers);
          return `<section class="pj-pcard"><header><b>${esc(nameOf(t))}</b><span class="pj-chip ${q.avg === null ? "soon" : q.adj ? "missing" : "ok"}">${q.avg === null ? "no ratings" : `${round2(q.avg)}/15 · ${q.adj ? q.adj.toFixed(1) : "no change"}`}</span></header>
            <ul>${g.memberM.filter((r) => r !== t).map((r) => { const p = ps.find((x) => x.m === r), x = p && p.ratings && p.ratings[t];
              return `<li><span>from ${esc(nameOf(r))}</span>${x ? `<b>${x.reduce((a, b) => a + b, 0)}</b><small>(${x.join(" + ")})${x.some((y) => y <= 2) ? " ⚠" : ""}</small>${p.comments && p.comments[t] ? `<em>“${esc(p.comments[t])}”</em>` : ""}` : `<small class="pj-warn">${p ? "–" : "not submitted"}</small>`}</li>`; }).join("")}</ul></section>`; }).join("")}</div>`, "peer", refresh);
    }
    /* Project Marks: one line a group; the marks are entered in the side panel and save as you type */
    const factorOf = (m, g, mk) => {
      const base = (D1.find((d) => d[0] === ((mk.d1 || {})[m])) || [0, 0, null])[2], q = peerOf(m, g, peers), ov = (mk.d2 || {})[m];
      const adj = ov === undefined || ov === "" ? q.adj : +ov;
      return { base, q, adj, auto: ov === undefined || ov === "", f: base === null ? null : Math.min(1, Math.max(0.6, round2(base + adj))) };
    };
    const groupMark = (mk) => PARTS.reduce((a, [k, , max]) => a + Math.min(max, Math.max(0, +((mk.parts || {})[k]) || 0)), 0);
    const markRow = (g) => { const mk = marks[g.id] || {}, np = PARTS.filter(([k]) => (mk.parts || {})[k] !== undefined && mk.parts[k] !== "").length, nd = g.memberM.filter((m) => (mk.d1 || {})[m]).length, gm = groupMark(mk);
      return `<span class="pj-gno">${g.no ? esc(gtag(g.no)) : "–"}</span><span class="pj-gtt"><b>${esc((g.proposal && g.proposal.title) || "No title yet")}</b><small>${g.memberM.map((m) => { const r = factorOf(m, g, mk); return `${esc(nameOf(m))}${r.f === null ? "" : ` <strong>${round2(gm * r.f * 0.15)}</strong>`}`; }).join(" · ")}</small></span>
        <span class="pj-gst"><span class="pj-gmk">${np ? round2(gm) : "–"}<small>/100</small></span></span><span class="pj-gcl"><span class="pj-chip ${np === PARTS.length && nd === g.memberM.length ? "ok" : np || nd ? "open" : "soon"}">${np}/${PARTS.length} parts · D1 ${nd}/${g.memberM.length}</span></span><span class="pj-go">Enter marks ›</span>`; };
    function marksTab(v) {
      const gs = groups.filter((g) => g.memberM.length && g.status === "approved").sort((a, b) => (a.no || 99) - (b.no || 99));
      const full = gs.filter((g) => { const mk = marks[g.id] || {}; return PARTS.every(([k]) => (mk.parts || {})[k] !== undefined && mk.parts[k] !== "") && g.memberM.every((m) => (mk.d1 || {})[m]); }).length;
      v.innerHTML = `<div class="pj-tiles">${tile(`${full}<small>/${gs.length}</small>`, "groups fully marked", "ok")}${tile(gs.length - full, "still to mark", gs.length - full ? "warn" : "")}</div>
        <p class="small-note">Only lecturers see this. Group mark = A1 to C2 (out of 100). Individual factor = D1 base factor (oral verification) + D2 peer adjustment, limited to 0.6 to 1.0. Individual mark = group mark × factor; grade = individual mark × 15 / 100. Tap a group to enter its marks: everything saves as you type. The numbers after the names are the grades (out of 15).</p>
        <p class="pj-row"><button type="button" class="btn ghost small" data-mcsv>Download the mark sheet (CSV)</button><span class="small-note" id="pjMkMsg" aria-live="polite"></span></p>
        ${gs.length ? `<ul class="pj-glist">${gs.map((g) => `<li><button type="button" class="pj-grb${openMark === g.id ? " on" : ""}" data-mrow="${g.id}">${markRow(g)}</button></li>`).join("")}</ul>` : `<p class="pj-empty">No approved groups yet.</p>`}`;
      $$("[data-mrow]", v).forEach((b) => b.addEventListener("click", () => markPanel(b.dataset.mrow)));
      $("[data-mcsv]", v).addEventListener("click", markCsv);
    }
    function markPanel(gid) {
      const g = groups.find((x) => x.id === gid); if (!g) return;
      const mk = marks[g.id] || {};
      openMark = gid; openId = null;
      const r = panel(`<div class="pj-mk" data-mg="${g.id}"><div class="pj-gh"><h2 class="h3">${g.no ? esc(gtag(g.no)) : "–"} · Marks</h2><span class="pj-gm">Group mark <b data-gm>${round2(groupMark(mk))}</b> / 100</span></div>
        <p class="small-note">${esc((g.proposal && g.proposal.title) || "")}</p><p class="small-note" id="pjMkMsg2" aria-live="polite">Saves as you type.</p>
        <h3 class="pj-fh">Group Mark</h3><div class="pj-mparts">${PARTS.map(([k, t, max]) => `<label><span>${k} ${esc(t)}</span><span class="pj-mx"><input type="number" class="pj-in" min="0" max="${max}" step="0.5" inputmode="decimal" data-mp="${k}" value="${(mk.parts || {})[k] === undefined ? "" : esc(mk.parts[k])}"> / ${max}</span></label>`).join("")}</div>
        <h3 class="pj-fh">Each Student</h3><div class="pj-mstu">${g.memberM.map((m) => `<section class="pj-mcard" data-mm="${esc(m)}"><header><b>${esc(nameOf(m))}</b><small>${esc(m)}</small></header>
          <label>D1 oral verification<select class="pj-in" data-d1="${esc(m)}"><option value="">Choose…</option>${D1.map(([k, l, f]) => `<option value="${k}"${(mk.d1 || {})[m] === k ? " selected" : ""}>${l} (${f.toFixed(1)})</option>`).join("")}</select></label>
          <label>D2 peer adjustment<select class="pj-in" data-d2="${esc(m)}"><option value="">From the ratings</option>${["0", "-0.1", "-0.2"].map((x) => `<option value="${x}"${(mk.d2 || {})[m] === x ? " selected" : ""}>${x === "0" ? "No change" : x} (reviewed)</option>`).join("")}</select><small data-d2a></small></label>
          <dl class="pj-mres"><div><dt>Peer average</dt><dd data-pa></dd></div><div><dt>Factor</dt><dd data-f></dd></div><div><dt>Individual mark</dt><dd data-im></dd></div><div><dt>Grade (15%)</dt><dd data-gr></dd></div></dl></section>`).join("")}</div></div>`, "marks");
      calc($(".pj-mk", r));
    }
    function calc(card) {
      const g = groups.find((x) => x.id === card.dataset.mg), mk = marks[g.id] || {}, gm = groupMark(mk);
      $("[data-gm]", card).textContent = round2(gm);
      $$("[data-mp]", card).forEach((i) => { const x = i.value === "" ? null : +i.value; i.classList.toggle("bad", x !== null && (isNaN(x) || x < 0 || x > +i.max)); });
      $$("[data-mm]", card).forEach((tr) => {
        const m = tr.dataset.mm, r = factorOf(m, g, mk);
        $("[data-pa]", tr).innerHTML = r.q.avg === null ? "– <small>no ratings yet</small>" : `${round2(r.q.avg)} / 15 <small>${r.q.n} rating${r.q.n === 1 ? "" : "s"}</small>`;
        $("[data-d2a]", tr).textContent = r.auto ? `= ${r.q.adj ? r.q.adj.toFixed(1) : "no change"}` : "";
        $("[data-f]", tr).textContent = r.f === null ? "–" : r.f.toFixed(2);
        $("[data-im]", tr).textContent = r.f === null ? "–" : round2(gm * r.f);
        $("[data-gr]", tr).textContent = r.f === null ? "–" : round2(gm * r.f * 0.15);
      });
      const row = document.querySelector(`[data-mrow="${g.id}"]`); if (row) row.innerHTML = markRow(g);
    }
    const saveT = {};
    function onMark(e) {
      const card = e.target.closest(".pj-mk"); if (!card) return;
      const id = card.dataset.mg, mk = marks[id] = marks[id] || { semester: SEM, gid: id };
      if (e.target.dataset.mp) { mk.parts = Object.assign({}, mk.parts); if (e.target.value === "") delete mk.parts[e.target.dataset.mp]; else mk.parts[e.target.dataset.mp] = +e.target.value; }
      else if (e.target.dataset.d1 !== undefined) { mk.d1 = Object.assign({}, mk.d1, { [e.target.dataset.d1]: e.target.value }); }
      else if (e.target.dataset.d2 !== undefined) { mk.d2 = Object.assign({}, mk.d2, { [e.target.dataset.d2]: e.target.value }); }
      else return;
      calc(card);
      const msgs = [$("#pjMkMsg"), $("#pjMkMsg2")].filter(Boolean), say = (t) => msgs.forEach((x) => { x.textContent = t; });
      say("Saving…");
      clearTimeout(saveT[id]);
      saveT[id] = setTimeout(() => db.collection("pmarks").doc(id).set({ semester: SEM, gid: id, parts: mk.parts || {}, d1: mk.d1 || {}, d2: mk.d2 || {}, updatedAt: FV.serverTimestamp(), by: A.state.user.email })
        .then(() => { delete saveT[id]; say("Saved ✓"); }).catch((err) => { delete saveT[id]; say(`Not saved (${err.code || err})`); }), 700);
    }
    function markCsv() {
      const q = (x) => `"${String(x == null ? "" : x).replace(/"/g, '""')}"`;
      const rows = [["Group", "Title", ...PARTS.map(([k, , max]) => `${k} (${max})`), "Group mark (100)", "Student name", "Matric no.", "D1 base factor", "Peer average (15)", "D2 peer adjustment", "Individual factor", "Individual mark (100)", "Grade (15%)"].map(q).join(",")];
      groups.filter((g) => g.memberM.length).sort((a, b) => (a.no || 99) - (b.no || 99)).forEach((g) => { const mk = marks[g.id] || {}, gm = groupMark(mk);
        g.memberM.forEach((m) => { const r = factorOf(m, g, mk);
          rows.push([g.no ? gtag(g.no) : "", (g.proposal && g.proposal.title) || "", ...PARTS.map(([k]) => (mk.parts || {})[k] === undefined ? "" : mk.parts[k]), round2(gm), nameOf(m), m,
            r.base === null ? "" : r.base.toFixed(1), r.q.avg === null ? "" : round2(r.q.avg), r.adj.toFixed(1), r.f === null ? "" : r.f.toFixed(2), r.f === null ? "" : round2(gm * r.f), r.f === null ? "" : round2(gm * r.f * 0.15)].map(q).join(",")); }); });
      const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["﻿" + rows.join("\n")], { type: "text/csv" })); a.download = `NMK42003 mini project marks ${new Date().toISOString().slice(0, 10)}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }
    /* one logbook week: the summary, the documents, the comment, and reopening the week for this group */
    function logPanel(gid, w) {
      const g = groups.find((x) => x.id === gid), e = (logsAll[gid] || {})[w];
      if (!g) return;
      openId = null;
      const ro = reopenOf(g, w), past = nowMs() > weekEnd(w), dflt = new Date(Math.max(nowMs(), Date.now()) + 3 * 86400000 + 8 * 3600000).toISOString().slice(0, 10);
      const r = panel(`<h2 class="h3">${esc(gname(g))}: Week ${w} <small class="pj-wd">${dayOf(weekStart(w))} to ${dayOf(weekEnd(w))}</small></h2><p class="pj-pt"><strong>${esc((g.proposal && g.proposal.title) || "")}</strong></p>${whoChips(g, e)}${aboutBox(g, false)}
        ${e ? `${logEntry(e, g, w, nameOf, { lec: true, open: true })}<label class="pj-l" for="pjLc">Your comment to the group</label><textarea id="pjLc" class="pj-in" rows="3">${esc((e.comment && e.comment.text) || "")}</textarea>
          <div class="pj-row"><button type="button" class="btn" data-lsave>Save the comment</button><span class="small-note" id="pjLcMsg" aria-live="polite"></span></div>` : `<p class="pj-warn">Nothing submitted for this week${past ? ": it is missing." : " yet."}</p>`}
        ${past ? `<div class="pj-card pj-reo"><h3 class="h3">Reopen This Week for ${esc(gname(g))}</h3>
          ${ro ? `<p>🔓 Reopened until <strong>${esc(when(ro))}</strong>. The group can submit or edit week ${w} until then; other groups stay locked.</p><div class="pj-row"><button type="button" class="btn ghost" data-reend>Lock it again now</button></div>`
            : `<p class="small-note">Only this group can submit or edit week ${w} again, until the date you choose (11:59 PM that day). Other groups stay locked.${g.reopen && ms(g.reopen.until) > nowMs() ? ` This replaces the reopening of week ${g.reopen.w}.` : ""}</p>
            <div class="pj-row"><label for="pjReo">Open until</label><input type="date" id="pjReo" class="pj-in" value="${dflt}" style="width:auto"><button type="button" class="btn" data-reopen>Reopen week ${w}</button></div>`}
          <p class="small-note" id="pjReoMsg" aria-live="polite"></p></div>` : ""}
        <p class="pj-row"><button type="button" class="btn ghost small" data-lprint2>🖨 Print this group's logbook</button></p>`, "log");
      $("[data-lprint2]", r).addEventListener("click", () => printLog(g, logsAll[gid] || {}, nameOf));
      $$("[data-fopen]", r).forEach((b) => b.addEventListener("click", () => openDoc(b.dataset.fopen)));
      const sv = $("[data-lsave]", r);
      if (sv) sv.addEventListener("click", () => {
        const text = $("#pjLc", r).value.trim();
        db.collection("plog").doc(`${gid}_w${w}`).update({ comment: { text, by: A.state.user.email, at: Date.now() } }).then(() => { $("#pjLcMsg", r).textContent = text ? "Saved. The group sees it under this week." : "Comment removed."; }).catch((err) => { $("#pjLcMsg", r).textContent = `Not saved (${err.code || err})`; });
      });
      const msg = (t) => { $("#pjReoMsg", r).textContent = t; };
      const ro1 = $("[data-reopen]", r);
      if (ro1) ro1.addEventListener("click", () => {
        const d = $("#pjReo", r).value, until = Date.parse(`${d}T23:59:00+08:00`);
        if (!d || !(until > Date.now())) return msg("Choose a date from today on.");
        db.collection("pgroups").doc(gid).update({ reopen: { w, until: firebase.firestore.Timestamp.fromDate(new Date(until)), by: A.state.user.email, at: Date.now() } })
          .then(() => { g.reopen = { w, until }; logPanel(gid, w); }).catch((err) => msg(`Not saved (${err.code || err}).`));
      });
      const ro2 = $("[data-reend]", r);
      if (ro2) ro2.addEventListener("click", () => db.collection("pgroups").doc(gid).update({ reopen: FV.delete() }).then(() => { delete g.reopen; logPanel(gid, w); }).catch((err) => msg(`Not saved (${err.code || err}).`)));
    }
    /* two proposals side by side, with the AI's second opinion */
    function compare(aId, bId) {
      const a = groups.find((x) => x.id === aId), b = groups.find((x) => x.id === bId);
      if (!a || !b) return;
      openId = null;
      const v = similarity(a.proposal, b.proposal), ai = ((a.ai || {})[b.id]) || ((b.ai || {})[a.id]);
      const r = panel(`<h2 class="h3">Compare Two Proposals</h2><p><span class="pj-lv ${level(v)}">${LEVEL[level(v)]} · ${Math.round(v * 100)}% alike</span></p>
        <div class="pj-cmp">${[a, b].map((g) => `<div><h3 class="h3">${esc(gname(g))} <span class="pj-st ${g.status}">${STATUS[g.status]}</span></h3>${proposalView(g.proposal, g)}<button type="button" class="btn ghost small" data-open2="${g.id}">Open this group</button></div>`).join("")}</div>
        <div class="pj-aibox">${ai ? `<p class="pj-ai ${ai.v}"><strong>AI second opinion:</strong> ${esc(AIV[ai.v] || ai.v)}${ai.r ? `. ${esc(ai.r)}` : ""} <small>(${esc(when(ai.at))})</small></p>` : ""}
          <button type="button" class="btn ghost" data-ai>🤖 ${ai ? "Ask the AI again" : "Ask AI: same idea?"}</button><p class="small-note" id="pjAiMsg" aria-live="polite">Only the project text is sent (no names or matric numbers). The AI only advises: you decide.</p></div>`);
      $$("[data-open2]", r).forEach((x) => x.addEventListener("click", () => review(x.dataset.open2)));
      $("[data-ai]", r).addEventListener("click", async (e) => {
        e.target.disabled = true; $("#pjAiMsg", r).textContent = "Asking the AI…";
        try {
          const res = await askAI(a.proposal, b.proposal);
          await db.collection("pgroups").doc(a.id).set({ ai: { [b.id]: Object.assign(res, { at: Date.now() }) } }, { merge: true });
          a.ai = Object.assign({}, a.ai, { [b.id]: Object.assign(res, { at: Date.now() }) }); compare(aId, bId);
        } catch (err) { e.target.disabled = false; $("#pjAiMsg", r).textContent = `The AI couldn't answer (${err.message || err}). Try again in a minute.`; }
      });
    }
    function csv() {
      const q = (x) => `"${String(x == null ? "" : x).replace(/"/g, '""')}"`;
      const rows = [["Group", "Status", "Title", "Industry", "Synopsis", "Sensors", "Calibrated sensor", "Conditions", "Outputs", "Platform", "Calibration reference", "Members", "Matric numbers", "Own parts", "Submitted", "Approved"].map(q).join(",")];
      groups.slice().sort((x, y) => (x.no || 99) - (y.no || 99)).forEach((g) => { const p = g.proposal || {};
        rows.push([g.no ? gtag(g.no) : "", STATUS[g.status], p.title, IND[p.industry] || "", p.synopsis, (p.sensors || []).map((s) => s.name).join("; "), ((p.sensors || []).find((s) => s.cal) || {}).name || "", (p.conds || []).map((c) => `${c.name}: ${c.resp}`).join("; "), (p.outs || []).join("; "),
          p.platform === "Other" ? p.platformOther : p.platform, p.calRef, g.memberM.map(nameOf).join("; "), g.memberM.join("; "), g.memberM.map((m) => `${nameOf(m)}: ${(p.parts || {})[m] || ""}`).join("; "), g.submittedAt ? when(g.submittedAt) : "", g.approvedAt ? when(g.approvedAt) : ""].map(q).join(",")); });
      const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["﻿" + rows.join("\n")], { type: "text/csv" })); a.download = `NMK42003 mini project groups ${new Date().toISOString().slice(0, 10)}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }
    db.collection("roster").get().then((q) => { roster = q.docs.map((d) => Object.assign({ email: d.id }, d.data())).filter((r) => r.status === "active"); mates = roster.map((r) => ({ m: String(r.matric), n: r.name, s: r.section || "" })); paint(); }).catch(() => {});
    unsubs.push(db.collection("pgroups").where("semester", "==", SEM).onSnapshot((q) => { groups = q.docs.map((d) => Object.assign({ id: d.id }, d.data())); if (!typing()) paint(); if (openId) review(openId, true); paintBar(); }, (e) => { $("#pjView").innerHTML = `<p class="small-note">Could not load the groups (${esc(e.code || e)}). If this says permission-denied, publish the latest firebase/firestore.rules.</p>`; }));
    unsubs.push(db.collection("pmember").where("semester", "==", SEM).onSnapshot((q) => { claims = {}; q.docs.forEach((d) => { claims[d.data().m] = d.data().gid; }); paint(); }, () => {}));
    unsubs.push(db.collection("ptitles").where("semester", "==", SEM).onSnapshot((q) => { titles = q.docs.map((d) => Object.assign({ id: d.id }, d.data())).sort((a, b) => a.no - b.no); paint(); }, () => {}));
    unsubs.push(db.collection("plog").where("semester", "==", SEM).onSnapshot((q) => { logsAll = {}; q.docs.forEach((d) => { const x = d.data(); (logsAll[x.gid] = logsAll[x.gid] || {})[x.week] = x; }); if (tab === "log" && !typing()) paint(); paintBar(); }, () => {}));
    unsubs.push(db.collection("ppeer").where("semester", "==", SEM).onSnapshot((q) => { peers = q.docs.map((d) => d.data()); if (tab === "peer" && !typing()) paint(); else if (tab === "marks") { $$(".pj-mk").forEach(calc); if (!typing()) paint(); } }, () => {}));
    unsubs.push(db.collection("pmarks").where("semester", "==", SEM).onSnapshot((q) => { q.docs.forEach((d) => { if (!saveT[d.id]) marks[d.id] = d.data(); }); if (tab === "marks" && !typing()) paint(); }, () => {}));
    function paintBar() {
      const gs = groups.filter((g) => g.memberM.length), ap = gs.filter((g) => g.status === "approved"), cw = curWeek(), inW = cw >= LOG_WEEKS[0] && cw <= LOG_WEEKS[LOG_WEEKS.length - 1];
      const sub = ap.filter((g) => (logsAll[g.id] || {})[cw]).length, nc = ap.filter((g) => { const e = (logsAll[g.id] || {})[cw]; return e && !(e.comment && e.comment.text); }).length, rv = gs.filter((g) => g.status === "submitted").length, free = Math.max(0, N() - Object.keys(claims).length);
      bar(`<span class="pj-bk">Class at a glance</span><span><b>${gs.length}</b> groups</span>${rv ? `<a href="#group" data-bgo="groups" class="warn"><b>${rv}</b> to review ›</a>` : ""}${free && N() ? `<a href="#group" data-bgo="nogroup"><b>${free}</b> not in a group ›</a>` : ""}${inW ? `<a href="#progress" data-bgo="log"><b>${sub}/${ap.length}</b> logbooks, week ${cw} ›</a>${nc ? `<a href="#progress" data-bgo="log" class="warn"><b>${nc}</b> to comment on ›</a>` : ""}` : ""}${meta.peer ? `<a href="#progress" data-bgo="peer">Peer evaluation open ›</a>` : ""}`);
    }
    document.getElementById("pjBar").addEventListener("click", (e) => { const a = e.target.closest("[data-bgo]"); if (!a || !isLec) return; closeRev(); tab = a.dataset.bgo; if (tab === "log") { logView = "one"; oneG = ""; readW = Math.min(Math.max(curWeek(), LOG_WEEKS[0]), LOG_WEEKS[LOG_WEEKS.length - 1]); logFilt = a.classList.contains("warn") ? "nocmt" : "all"; } });
    if (ms(meta.logDay0) !== DAY0) db.collection("meta").doc("project").set({ logDay0: firebase.firestore.Timestamp.fromDate(new Date(DAY0)) }, { merge: true }).then(() => { meta.logDay0 = DAY0; }).catch(() => {});
    place();
  }

  /* ---------- the AI's second opinion (through the Ask Dr. Zamri connection) ---------- */
  const AIV = { same: "Same idea", similar: "Similar but different", different: "Different" };
  async function askAI(p, q) {
    const AI = window.NMKAI;
    if (!AI) throw new Error("the AI connection didn't load");
    const brief = (x) => `Title: ${x.title}\nIndustry: ${IND[x.industry] || ""}\nSynopsis: ${x.synopsis}\nSensors: ${(x.sensors || []).map((s) => s.name + (s.cal ? " (calibrated)" : "")).join(", ")}\nConditions: ${(x.conds || []).map((c) => `${c.name} -> ${c.resp}`).join("; ")}\nOutputs: ${(x.outs || []).join(", ")}`;
    const resp = await fetch(AI.ENDPOINT, { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: AI.MODEL, temperature: 0, max_tokens: 300, reasoning_effort: "low", messages: [
        { role: "system", content: "You help a university lecturer check whether two student IoT mini project proposals are the same idea. Judge the application and purpose, what is measured, and how the system responds; ignore wording. Same idea = a lecturer would see one as a copy of the other. Similar but different = same area but a clearly different application, measurement or response. Different = different projects. Reply with JSON only: {\"verdict\":\"same|similar|different\",\"reason\":\"one short sentence\"}" },
        { role: "user", content: `Proposal A\n${brief(p)}\n\nProposal B\n${brief(q)}` }] }) });
    const data = await resp.json().catch(() => ({}));
    const txt = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    if (!txt) throw new Error(resp.status === 429 ? "busy" : `no reply (${resp.status})`);
    const m = txt.match(/\{[\s\S]*\}/); let o = null; try { o = m ? JSON.parse(m[0]) : null; } catch (e) { o = null; }
    if (!o || !AIV[o.verdict]) throw new Error("an unclear reply");
    return { v: o.verdict, r: String(o.reason || "").slice(0, 240) };
  }

  if (window.NMKAccount) boot(); else window.addEventListener("load", boot);
})();
