/* INSTRUMENTA Journey: the student's records and the rules about who may play what. The game keeps its results in the same
   records as before, so nothing has to be moved: nmk-missions (the best result of each place: c answer coins, p path coins,
   s stars, at / pt when c / p were reached), nmk-msave (a try in progress; the journey's own extras are in `j`), nmk-hero.
   Course XP uses c only (game.js); the game's rank and the Hall of Legends use c + p. The questions come from Firestore
   (missions/worldN), never from this repository. A lecturer's plays stay on the device and are never counted. */
(function () {
  "use strict";
  const ls = { get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* private window */ } } };
  const parse = (s, d) => { try { const x = s == null ? d : JSON.parse(s); return x == null ? d : x; } catch (e) { return d; } };
  const X = { A: null, isLec: false, asStu: false, worlds: [], locks: {}, pauses: [], bans: {}, synced: null };
  const G = () => window.NMKGame || {};
  const store = (k) => document.dispatchEvent(new CustomEvent("nmk:store", { detail: k }));

  /* ---------- best results ---------- */
  const best = () => parse(ls.get("nmk-missions"), {}), saves = () => parse(ls.get("nmk-msave"), {});
  const isId = (id) => /^w\d+-s\d+$/.test(id);
  const total = () => { const b = best(); return Object.keys(b).filter(isId).reduce((n, id) => n + (b[id].c || 0) + (b[id].p || 0), 0); };
  const bestOf = (id) => { const r = best()[id]; return r ? { ans: r.c || 0, path: r.p || 0, stars: r.s || 1, done: true } : { ans: 0, path: 0, stars: 0, done: false }; };
  function saveBest(w, m, r) {
    const all = best(), old = all[m.id] || {}, now = new Date().toISOString(), p = Math.max(old.p || 0, Math.min(20, r.p));
    all[m.id] = Object.assign({}, old, { t: m.title, w: w.world, c: Math.max(old.c || 0, r.c), s: Math.max(old.s || 0, r.s), at: old.at && (old.c || 0) >= r.c ? old.at : now, n: (old.n || 0) + 1 },
      p ? { p, pt: old.pt && (old.p || 0) >= r.p ? old.pt : now } : {}, m.boss ? { boss: 1 } : {});
    ls.set("nmk-missions", JSON.stringify(all)); if (!X.isLec) store("nmk-missions");
  }

  /* ---------- a try in progress: the same record as before, so either version of the game can carry on with it ---------- */
  const askN = (m) => (m.ask && m.ask < m.steps.length ? m.ask : m.steps.length);
  let unsent = 0;
  function put(id, rec, push) {
    const all = saves(); all[id] = Object.assign({ at: new Date().toISOString() }, rec); ls.set("nmk-msave", JSON.stringify(all));
    if (push) { unsent = 0; if (!X.isLec) store("nmk-msave"); }
  }
  const active = (m) => { const r = saves()[m.id]; return r && !r.cleared && r.seed && r.n === askN(m) && r.i < r.n && r.hearts > 0 ? r : null; };
  // n: 0 keep on the device, 1 an answer (sent to the account after every 3rd one), 2 send
  function keep(w, m, S, n) {
    if (!S.fight && !S.leg && !S.tries && !active(m)) return;   // nothing to carry on with before the first question
    if (n === 1) unsent++; else if (!n && !unsent) unsent = 0.5;
    put(m.id, { w: w.world, seed: S.seed, n: S.n, i: S.leg, tries: S.tries, coins: S.ans, firstTry: S.firsts, hearts: S.hearts, got: S.got,
      j: { i: S.leg, t: S.tries, bank: S.bank, combo: S.combo, p2: S.p2, off: S.off, fight: S.fight, rev: S.rev, hits: S.hits } }, n === 2 || unsent >= 3);
  }
  function saved(m) {
    const r = m && active(m); if (!r) return null;
    const j = r.j || {}, same = r.j && j.i === r.i && j.t === r.tries;
    return { seed: r.seed, leg: r.i, hearts: r.hearts, ans: r.coins || 0, hits: j.hits || 0, firsts: r.firstTry || 0, hp: 1 - r.i / r.n, bank: j.bank || 0, tries: r.tries || 0, combo: same ? j.combo || 0 : 0,
      p2: !!j.p2, got: (r.got || []).slice(), off: same ? (j.off || []).slice() : [], fight: same ? !!j.fight : r.tries > 0, rev: !!j.rev };
  }
  const drop = (m) => { const r = saves()[m.id]; if (r && !r.cleared) put(m.id, { cleared: true }, 2); };
  const flush = () => { if (unsent && X.A && !X.isLec) { unsent = 0; store("nmk-msave"); if (X.A.push) X.A.push(); } };
  document.addEventListener("visibilitychange", () => { if (document.hidden) flush(); });

  /* ---------- what is open: the lecturer's locks, the lecture week, then the castle before ---------- */
  const today = () => { const q = new URLSearchParams(location.search).get("today"); if (q && /^\d{4}-\d{2}-\d{2}$/.test(q)) return q; try { return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kuala_Lumpur" }).format(new Date()); } catch (e) { return new Date().toISOString().slice(0, 10); } };
  function opensOn(ch) {
    const t = COURSE.topics.find((x) => x.no === ch), wk = t ? +((String(t.weeks).match(/\d+/) || [1])[0]) : 1, d = new Date(COURSE.semesterStart + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + 7 * (wk - 1));
    return { iso: d.toISOString().slice(0, 10), week: wk };
  }
  const day = (iso) => { const d = new Date(iso + "T00:00:00Z"); return `${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getUTCDay()]} ${d.getUTCDate()} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getUTCMonth()]}`; };
  const free = () => X.isLec && !X.asStu, LOCK = "Locked by your lecturer";
  const list = () => X.worlds.filter(Boolean);
  const solved = (w) => { const b = best(); return w.missions.every((m) => b[m.id]); };
  // null when the chapter is open; else why not: { lock: the short words on its plate, why: the sentence }
  function chapter(w, bossOf) {
    if (free()) return null;
    if (X.locks[`world${w.world}`]) return { lock: LOCK, why: "Your lecturer has locked this chapter for now." };
    const o = opensOn(w.chapter); if (o.iso > today()) return { lock: `Opens ${day(o.iso)}`, why: `This chapter opens on ${day(o.iso)} (week ${o.week}).` };
    const p = list().filter((x) => x.chapter < w.chapter).sort((a, b) => b.chapter - a.chapter)[0], b = best();
    if (!p || solved(p) || w.missions.some((m) => b[m.id])) return null;
    return { lock: `Defeat ${bossOf(p.chapter)} first`, why: `Conquer the castle of ${bossOf(p.chapter)} first to clear the fog.` };
  }
  function station(w, k) {   // null when open
    if (free()) return null; const m = w.missions[k], b = best();
    if (X.locks[m.id]) return LOCK;
    return w.missions.slice(0, k).every((x) => b[x.id]) ? null : "before";
  }

  /* ---------- the battery, the weapon, the hero's name ---------- */
  const lastPlay = () => { let t = ""; [best(), saves()].forEach((o) => Object.values(o).forEach((r) => { if (r && r.at && r.at > t) t = r.at; })); return t; };
  const battery = (last) => (G().battery ? G().battery(last === undefined ? lastPlay() : last, X.pauses) : null);
  const tier = () => { let g = null; try { g = G().local && G().local(); } catch (e) { /* not loaded */ } return Object.values(best()).some((r) => r && r.boss) ? 2 : g && g.levelNo >= 3 ? 1 : 0; };
  const uid = () => (X.A && X.A.state.user ? X.A.state.user.uid : ""), nick = () => (X.A && X.A.state.profile && X.A.state.profile.nickname) || "";
  const banned = (id, n) => !!n && String(X.bans[id] || "").toLowerCase() === String(n).toLowerCase();
  function saveHero(h) { ls.set("nmk-hero", JSON.stringify(h)); if (!X.A) return; store("nmk-hero"); if (X.A.push) X.A.push(); }
  async function banName(id, name) { await X.A.db.collection("meta").doc("heronames").set({ bans: { [id]: name } }, { merge: true }); X.bans[id] = name; }

  /* ---------- starting: who may play, and the chapter files ---------- */
  // gate(what, detail) shows a message in the game; ready(worlds) starts it
  function start(gate, ready) {
    let state = "", on = null;
    const run = async (st) => {
      if (!st.ready) return; const u = st.user ? st.user.uid : "", key = `${u}|${st.profile ? st.profile.status : ""}`; if (key === state) return;
      if (on && u !== on) { location.reload(); return; } state = key; if (on) return;   // another account: start again
      if (!u) { gate("in"); return; }
      X.isLec = !!X.A.isAdmin(st.user.email);
      if (!X.isLec && !st.profile) { gate("wait"); return; }
      if (!X.isLec && st.profile.status !== "approved") { gate("approve"); return; }
      const mine = key; gate("load");
      let mi = null; try { const d = await X.A.db.collection("meta").doc("missions").get(); mi = d.exists ? d.data() : {}; } catch (e) { gate("fail", e.code); state = ""; return; }
      if (state !== mine) return;
      X.locks = mi.locks || {}; X.pauses = (mi.bat && mi.bat.p) || []; X.released = !!mi.released;
      // the lecturer's switch (meta/missions.game): empty or "old" = the old game, "lec" = the new game for lecturers, "all" = for everyone
      const here = X.isLec ? mi.game === "all" || mi.game === "lec" : mi.released && mi.game === "all";   // missions.html comes straight here next time
      if (here) ls.set("nmk-sync-game", mi.game); else { try { localStorage.removeItem("nmk-sync-game"); } catch (e) { /* private window */ } }
      // missions.html came here from memory, but the old game is open again: back to it
      let auto = ""; try { auto = sessionStorage.getItem("nmkj-auto"); sessionStorage.removeItem("nmkj-auto"); } catch (e) { /* private window */ }
      if (auto && !here) { location.replace(`missions.html${location.search}`); return; }
      if (!X.isLec && !mi.released) { gate("soon"); return; }
      if (!X.isLec && mi.game !== "all") { gate("old"); return; }
      try {
        const q = await X.A.db.collection("missions").get(); X.worlds = [];
        q.docs.forEach((d) => { try { const w = new Function(d.data().code)(); if (w && Array.isArray(w.missions) && w.missions.length === 3) X.worlds[w.chapter - 1] = w; } catch (e) { console.warn("NMK journey: could not read", d.id, e); } });
      } catch (e) { gate("fail", e.code); state = ""; return; }
      if (!list().length) { gate("none"); return; }
      try { const d = await X.A.db.collection("meta").doc("heronames").get(); X.bans = (d.exists && d.data().bans) || {}; } catch (e) { X.bans = {}; }
      if (state !== mine) return;
      on = u; ready(X.worlds);
      // results made while offline: sent now. Only on a later page of the same visit, when the account's records are already merged here.
      const v = parse(ls.get("nmk-sync-visit"), {}); if (!X.isLec && v.uid === u && v.start < performance.timeOrigin - 1000 && ls.get("nmk-sync-uid") === u && X.A.push) X.A.push();
    };
    let booted = false;
    const boot = () => { if (booted) return; booted = true; X.A = window.NMKAccount; if (!X.A) { gate("noacc"); return; } X.A.on(run); };
    if (window.NMKAccount) boot(); else addEventListener("load", boot);
    X.retry = () => { state = ""; if (X.A) run(X.A.state); else location.reload(); };
  }
  addEventListener("online", () => { if (X.A && !X.isLec && X.A.push) X.A.push(); });
  document.addEventListener("nmk:synced", () => { if (X.synced) X.synced(); });

  window.JSTORE = Object.assign(X, { ls, parse, total, bestOf, saveBest, keep, saved, drop, flush, chapter, station, free, battery, lastPlay, tier, uid, nick, banned, saveHero, banName, start, day });
})();
