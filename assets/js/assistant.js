/* Ask Dr. Zamri: the course's AI study helper, a chat panel on every page.
   Messages go to a small proxy (a Cloudflare Worker that holds the API key), which passes them to the
   language model. The page sends its own instructions, a short course brief built from data.js, and the
   page and section the student is on. Nothing is stored on a server: the chat lives in this browser tab.
   To change the service or the model, edit ENDPOINT and MODEL below.
   Against answer-fishing (lecturer's choice): pages register the questions a student must answer themselves with
   NMKAI.guard(fn) (lab.js: unsolved exercises; missions.js: every unfinished INSTRUMENTA station); the AI is told about
   them, and a reply that contains one of their answers (a number within 2 %, also written with another prefix such as
   mV for V, or the correct option) is hidden before the student sees it. During an INSTRUMENTA battle the helper rests
   (NMKAI.rest): the button is replaced by a note pointing to Volt's hints. Each question asked fires "nmk:aiask". */
(function () {
  "use strict";
  if (typeof COURSE === "undefined" || !window.fetch) return;

  const ENDPOINT = "https://fuzzy-ai-proxy.zamrizahir.workers.dev/";
  const MODEL = "openai/gpt-oss-120b";
  const guards = window.NMKAIGuards = window.NMKAIGuards || [];   // pages that load before this file push into the same list
  let resting = false;
  window.NMKAI = { ENDPOINT, MODEL, guard: (fn) => guards.push(fn), rest: (on) => setRest(on) };   // ENDPOINT and MODEL are also used by the mini project's title-clash check (lecturers)
  const MAX_INPUT = 500, MAX_TURNS = 6, DAY_LIMIT = 40, GAP_MS = 4000; // the free service is shared by everyone, so each browser is rationed
  const HIST_KEY = "nmk-chat", OPEN_KEY = "nmk-chat-open", DAY_KEY = "nmk-chat-day";

  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const ses = {
    get(k, d) { try { const v = sessionStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } }
  };
  const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kuala_Lumpur" }).format(new Date());
  const usedToday = () => { try { const v = JSON.parse(localStorage.getItem(DAY_KEY)); return v && v.d === today() ? v.n : 0; } catch (e) { return 0; } };
  const countOne = () => { try { localStorage.setItem(DAY_KEY, JSON.stringify({ d: today(), n: usedToday() + 1 })); } catch (e) { /* private mode */ } };

  /* ---------- What the assistant is told ---------- */
  const RULES = `You are "Ask Dr. Zamri", the AI study helper on Ts. Dr. Mohd Zamri's course website for ${COURSE.code} ${COURSE.name} (${COURSE.university}, ${COURSE.session}). The students are undergraduates in electronic engineering technology.

You are an AI assistant set up by the lecturer, not Dr. Zamri himself. If a student asks, say so plainly, and never claim to be him or to speak for him on marks or decisions.

How to help:
- Explain ideas from this course simply and correctly: instrumentation, measurement error, the ESP32, transducers and sensors, signal conditioning, data conversion, calibration, data acquisition, IoT. Use short worked examples with different numbers from the student's own question.
- For an exercise, quiz question, Pre-Lab Check question or Lab Task: guide with hints and the method, one step at a time. Never give the final numerical answer, never say which quiz option is right, and never write the blocks or code for a Lab Task. In Lab 5 each group writes its own loop() for the Wi-Fi interruption sketch (local LED, queue, upload later): never write it, complete it or correct it line by line; explain one idea at a time with a small example from another situation. If asked directly, say kindly that you can only guide, then give the next hint.
- Use the course facts below for dates, weeks and marks. The CURRENT WEEK line at the end tells you which week it is now: never work it out yourself. If something is not in them, say you don't know and point to the lecturer or URLearn. Never invent dates, marks, deadlines, links or rules.
- Don't give phone numbers or enrolment keys. For personal, medical or official matters, point to the lecturer.
- If you are not sure, say so. If a question is not about this course or about studying, say briefly that you only help with NMK42003.
- Reply in the language the student writes in (English or Malay). Keep it short: at most about 120 words unless the student asks for more.
- Plain text only. You may use **bold**, \`code\` and simple lists with "- ". No tables, no headings, no LaTeX: write formulas in plain text such as Angle = m × ADC + c.`;

  // Course facts, built from the same data the site's pages use
  function brief() {
    const [y, m, d] = COURSE.semesterStart.split("-").map(Number);
    const day = (w) => new Date(y, m - 1, d + (w - 1) * 7).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
    const weeks = (COURSE.weeks || []).map((w) =>
      `W${w.w} (from ${day(w.w)}): ${w.topic}${w.activities && w.activities.length ? "; " + w.activities.join(", ") : ""}${w.assessments && w.assessments.length ? "; due or held: " + w.assessments.join(", ") : ""}${w.notes && w.notes.length ? "; " + w.notes.join(", ") : ""}`).join("\n");
    return `COURSE FACTS
Lecturers: ${COURSE.team.map((p) => `${p.name} (${p.role}, ${p.email})`).join("; ")}.
Assessment: ${COURSE.assessment.map((a) => `${a.name} ${a.pct}%`).join(", ")}.
Chapters on the site: ${COURSE.topics.map((t) => `${t.no}. ${t.title} (${t.weeks})`).join("; ")}.
Labs: ${COURSE.labs.map((l) => `${l.title} (${l.weeks}${l.page ? ", has a virtual lab on the site" : ""})`).join("; ")}.
Weeks start on Monday. Week by week:
${weeks}`;
  }

  // Where the student is: the page, and the section heading nearest the top of the screen
  function where() {
    const page = (document.querySelector("h1") || {}).textContent || document.title;
    let sec = "";
    document.querySelectorAll("main h2, main h3").forEach((h) => { if (h.getBoundingClientRect().top < innerHeight * 0.5 && h.offsetParent) sec = h.textContent; });
    // work out the week here: the model is poor at date arithmetic
    const utc = (iso) => { const [y, m, d] = iso.split("-").map(Number); return Date.UTC(y, m - 1, d); };
    const days = Math.floor((utc(today()) - utc(COURSE.semesterStart)) / 86400000), wk = Math.floor(days / 7) + 1, last = (COURSE.weeks || []).length;
    const when = days < 0 ? `CURRENT WEEK: none. The semester has not started: Week 1 (W1) begins in ${-days} day${days === -1 ? "" : "s"}. So nothing is due "this week"; say that first, then name the first item that will be due and its week.`
      : wk <= last ? `CURRENT WEEK: W${wk}. "This week" means W${wk} only: answer from the W${wk} line, and if it lists nothing due, say so, then name the next item due and its week.`
      : `CURRENT WEEK: none. The semester's weeks are over.`;
    return `The student is on the page "${page.trim()}"${sec ? `, at the section "${sec.trim()}"` : ""}. Today is ${today()} (Malaysia time). ${when}`;
  }

  /* ---------- The answer guard ---------- */
  // every question on this page the student still has to answer: {q, v, tol, u} (a number) or {q, opt, others} (a choice)
  const secrets = () => { let out = []; guards.forEach((f) => { try { out = out.concat(f() || []); } catch (e) { /* that page's problem */ } }); return out.slice(0, 80); };
  const dec = document.createElement("textarea");
  const strip = (t) => { dec.innerHTML = String(t || "").replace(/<[^>]+>/g, " "); return dec.value.replace(/\s+/g, " ").trim(); };
  function secretBrief(list) {
    if (!list.length) return "";
    const lines = [...new Set(list.map((x) => strip(x.q).slice(0, 160)).filter(Boolean))].slice(0, 12);
    return `\n\nQUESTIONS THE STUDENT MUST ANSWER THEMSELVES (exercises or game questions on this page). Never give their final numbers, never say which option is right, never confirm or correct an answer the student proposes for them, and never do the calculation through to the end. Explain the idea and the first step only, then ask the student to try:\n${lines.map((l) => `- ${l}`).join("\n")}`;
  }
  const PRE = { p: 1e-12, n: 1e-9, u: 1e-6, "µ": 1e-6, "μ": 1e-6, m: 1e-3, k: 1e3, K: 1e3, M: 1e6, G: 1e9 };
  const BASES = /^(Ω|ohms?|V|A|Hz|F|H|W|s|S|g|°C)$/i;
  // the numbers in a reply, each as written and with its prefix applied (124 mV → 124 and 0.124)
  function numsIn(t) {
    const out = [], re = /(^|[^\w.])([−-]?\d+(?:[.,]\d+)?(?:[eE][−-]?\d+)?)\s*([pnuµμmkKMG]?)(Ω|ohms?|V|A|Hz|F|H|W|s|S|°C)?/g;
    let m;
    while ((m = re.exec(t))) {
      const x = parseFloat(m[2].replace("−", "-").replace(",", "."));
      if (!isFinite(x)) continue;
      out.push(x);
      if (m[3] && m[4] && PRE[m[3]]) out.push(x * PRE[m[3]]);
    }
    return out;
  }
  const norm = (t) => strip(t).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  function leaks(reply) {
    const list = secrets(); if (!list.length) return false;
    const nums = numsIn(reply), low = norm(reply);
    return list.some((x) => {
      if (x.opt !== undefined) {
        const o = norm(x.opt); if (o.length < 3 || !low.includes(o)) return false;
        const others = (x.others || []).map(norm).filter((y) => y.length >= 3 && low.includes(y)).length;
        return !others || /\b(correct|right answer|the answer|answer is|betul|jawapan|tepat)\b/i.test(reply);
      }
      const a = +x.v; if (!isFinite(a) || a === 0) return false;
      const u = strip(x.u), up = u.length > 1 && PRE[u[0]] && BASES.test(u.slice(1)) ? PRE[u[0]] : 1;
      const tol = Math.max(x.tol || 0, Math.abs(a) * 0.02), tolB = tol * up, targets = [[a, tol], [a * up, tolB]];
      // an answer that is one of the question's own given values (Vo = Vin = 15 V) gives nothing away
      if (numsIn(strip(x.given !== undefined ? x.given : x.q)).some((y) => targets.some(([t, tl]) => Math.abs(Math.abs(y) - Math.abs(t)) <= tl))) return false;
      if (Number.isInteger(a) && Math.abs(a) < 10) {   // a small whole number shows up everywhere: only "= 3", "is 3" or "3 V" gives it away
        const n = String(Math.abs(a)), ue = u.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        return new RegExp(`(=|≈|:|\\bis\\b|\\bialah\\b|\\badalah\\b|\\bequals?\\b)\\s*[−-]?${n}(?![\\d,/×*^(\\w]|\\.\\d)${ue ? `|(^|[^\\d.])[−-]?${n}\\s*${ue}` : ""}`, "i").test(reply);
      }
      return nums.some((y) => targets.some(([t, tl]) => Math.abs(Math.abs(y) - Math.abs(t)) <= tl));
    });
  }
  const HIDDEN = "I can't give the answer to that one: it's yours to work out, and that's how it sticks! 🙂 Tell me which step you're stuck on, or ask which idea or formula to start with, and I'll guide you from there.\n(Saya tidak boleh beri jawapan, tetapi saya boleh bantu langkah demi langkah.)";

  /* ---------- Suggested first questions, by page ---------- */
  function starters() {
    const p = location.pathname;
    if (/lab-5/.test(p)) return ["Why must I use version 2.0.17?", "What does code -401 mean?", "Why must readings wait in a queue?"];
    if (/lab-4/.test(p)) return ["Why must I close the Serial Monitor first?", "What do m and c mean?", "My data is all in CH1: what should I check?"];
    if (/lab-3/.test(p)) return ["How does an RFID card work with no battery?", "Why does the RC522 need code, not blocks?", "My LCD is blank: what should I check?"];
    if (/lab-2/.test(p)) return ["Why must VP stay below 3.3 V?", "What do m and c mean?", "Why does my ADC count jump about?"];
    if (/lab-1/.test(p)) return ["Why do I need the capacitor on EN?", "My upload fails: what should I check?", "How do I find the ESP32's IP address?"];
    if (/chapter-(\d)/.test(p)) return ["Summarise this chapter in 5 points", "Give me a practice question", "Explain the section I'm on"];
    if (/schedule|assessment/.test(p)) return ["What is due this week?", "How is my grade made up?", "When are the quizzes?"];
    return ["What is this course about?", "What is due this week?", "How should I prepare for Lab 1?"];
  }

  /* ---------- A small, safe text formatter: bold, code, lists, line breaks ---------- */
  function fmt(t) {
    const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/`([^`]+)`/g, "<code>$1</code>");
    let out = "", list = false;
    t.trim().split(/\n/).forEach((line) => {
      const m = line.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)$/);
      if (m) { if (!list) { out += "<ul>"; list = true; } out += `<li>${inline(m[1])}</li>`; return; }
      if (list) { out += "</ul>"; list = false; }
      if (line.trim()) out += `<p>${inline(line)}</p>`;
    });
    return out + (list ? "</ul>" : "");
  }

  /* ---------- The panel ---------- */
  const root = document.createElement("div");
  root.className = "chat";
  root.innerHTML = `<button type="button" class="chat-fab" aria-expanded="false" aria-controls="chatPanel" aria-label="Open Ask Dr. Zamri, the AI study helper">
      <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/><path d="M9 11h.01M12 11h.01M15 11h.01"/></svg>
      <span class="chat-fab-t">Ask<span class="chat-fab-n"> Dr. Zamri</span></span></button>
    <section class="chat-panel" id="chatPanel" role="dialog" aria-label="Ask Dr. Zamri, the AI study helper" hidden>
      <header class="chat-head"><div><strong>Ask Dr. Zamri</strong><small>An AI study helper. It can be wrong: check the notes.</small></div>
        <button type="button" class="chat-x" data-new title="Start a new chat" aria-label="Start a new chat">↺</button>
        <button type="button" class="chat-x" data-close aria-label="Close the assistant">✕</button></header>
      <div class="chat-log" role="log" aria-live="polite" tabindex="0"></div>
      <form class="chat-form">
        <label class="vh" for="chatIn">Your question</label>
        <textarea id="chatIn" rows="1" maxlength="${MAX_INPUT}" placeholder="Ask about this page or the course…" enterkeyhint="send"></textarea>
        <button type="submit" class="chat-send" aria-label="Send">➤</button>
      </form>
      <p class="chat-note">Your messages go to an AI service to get a reply. Don't type personal details. Nothing is saved on a server.</p>
    </section>`;
  document.body.appendChild(root);

  const fab = $(".chat-fab", root), panel = $(".chat-panel", root), log = $(".chat-log", root), form = $(".chat-form", root), input = $("#chatIn", root), sendBtn = $(".chat-send", root);
  const restNote = document.createElement("div");
  restNote.className = "chat-rest"; restNote.hidden = true; restNote.setAttribute("role", "status");
  restNote.innerHTML = `<span aria-hidden="true">🤖💤</span><span>Ask Dr. Zamri is resting during the battle.<br><b>Ask Volt for a hint!</b></span>`;
  root.appendChild(restNote);
  function setRest(on) {
    resting = !!on;
    if (resting && !panel.hidden) setOpen(false, false);
    fab.hidden = resting; restNote.hidden = !resting;
  }
  let hist = ses.get(HIST_KEY, []), busy = false, lastSent = 0;
  if (!Array.isArray(hist)) hist = [];

  const bubble = (role, html, cls = "") => `<div class="chat-msg ${role} ${cls}"><span class="vh">${role === "user" ? "You" : "Ask Dr. Zamri"}: </span>${html}</div>`;
  function paint() {
    log.innerHTML = bubble("bot", `<p>Hi! I'm Ask Dr. Zamri, the AI study helper for this course. Ask me about this page, a topic you find hard, or what is coming up this week.</p><p>For exercises, quizzes and Lab Tasks I give hints, not answers.</p>`) +
      hist.map((h) => bubble(h.role === "user" ? "user" : "bot", h.role === "user" ? `<p>${esc(h.text)}</p>` : fmt(h.text), h.err ? "err" : "")).join("") +
      (hist.length ? "" : `<div class="chat-chips">${starters().map((q) => `<button type="button" class="chat-chip">${esc(q)}</button>`).join("")}</div>`) +
      (busy ? `<div class="chat-msg bot typing" aria-label="The assistant is writing"><span></span><span></span><span></span></div>` : "");
    log.scrollTop = log.scrollHeight;
  }
  function setOpen(open, focus) {
    panel.hidden = !open;
    fab.setAttribute("aria-expanded", open);
    fab.setAttribute("aria-label", open ? "Close Ask Dr. Zamri" : "Open Ask Dr. Zamri, the AI study helper");
    root.classList.toggle("open", open);
    ses.set(OPEN_KEY, open);
    if (open) { paint(); if (focus) input.focus(); } else if (focus) fab.focus();
  }

  async function ask(text) {
    text = text.trim().slice(0, MAX_INPUT);
    if (!text || busy || resting) return;
    const wait = GAP_MS - (Date.now() - lastSent);
    const say = (t, err) => { hist.push({ role: "assistant", text: t, err }); ses.set(HIST_KEY, hist.filter((h) => !h.err)); };
    hist.push({ role: "user", text });
    if (usedToday() >= DAY_LIMIT) { say(`You've reached today's limit of ${DAY_LIMIT} questions on this device. The assistant runs on a free service shared by the whole class, so it is rationed. Please come back tomorrow, or ask your lecturer.`, true); paint(); return; }
    busy = true; sendBtn.disabled = true; paint();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastSent = Date.now(); countOne();
    const secret = secrets();
    const recent = hist.filter((h) => !h.err).slice(-(MAX_TURNS * 2 + 1)).map((h) => ({ role: h.role, content: h.text.slice(0, 1200) }));
    try {
      const resp = await fetch(ENDPOINT, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: MODEL, temperature: 0.4, max_tokens: 700, reasoning_effort: "low",
          messages: [{ role: "system", content: `${RULES}\n\n${brief()}\n\n${where()}${secretBrief(secret)}` }].concat(recent) })
      });
      const data = await resp.json().catch(() => ({}));
      const reply = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
      const blocked = !!reply && leaks(reply);
      document.dispatchEvent(new CustomEvent("nmk:aiask", { detail: { blocked } }));
      if (reply) say(blocked ? HIDDEN : reply.trim());
      else if (resp.status === 429 || /rate limit/i.test((data.error && data.error.message) || "")) say("The assistant is busy: too many questions are coming in at once. Please wait a minute and try again.", true);
      else say("Sorry, the assistant couldn't answer just now. Please try again in a moment.", true);
    } catch (e) {
      say("The assistant can't be reached. Check your internet connection and try again.", true);
    }
    busy = false; sendBtn.disabled = false; paint();
  }

  fab.addEventListener("click", () => setOpen(panel.hidden, true));
  root.addEventListener("click", (e) => {
    if (e.target.closest("[data-close]")) setOpen(false, true);
    else if (e.target.closest("[data-new]")) { hist = []; ses.set(HIST_KEY, hist); paint(); input.focus(); }
    else if (e.target.closest(".chat-chip")) ask(e.target.closest(".chat-chip").textContent);
  });
  form.addEventListener("submit", (e) => { e.preventDefault(); const t = input.value; input.value = ""; input.style.height = ""; ask(t); });
  input.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit ? form.requestSubmit() : form.dispatchEvent(new Event("submit", { cancelable: true })); } });
  input.addEventListener("input", () => { input.style.height = ""; input.style.height = Math.min(input.scrollHeight, 120) + "px"; });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !panel.hidden) setOpen(false, true); });
  if (ses.get(OPEN_KEY, false)) setOpen(true, false); // stays open while the student moves between pages
})();
