/* BetMeisters site script: header, footer, tip cards, scorecards, charts. Reads data.js. */
/* DRAFT 23 Dec (proposals/livescores_2312): LIVE SCORES on the site. Reads /live.json (written by live_watch.py every 5 min while
   anything we published is in play: singles AND double legs, matched by the same Flashscore ids the settle uses).
   Pages put a slot where a score belongs: BMLive.slot(key, "chip" | "full", locked, fallbackHTML). key = the tip id for a single,
   "<double id>#<leg index>" for a double leg (the same key as fs_ids_legs.json). The slots are filled in place on every poll, so open
   cards and scroll position are never disturbed. Polls every 60 s, only while a slot is on screen and the tab is visible.
   The football minute runs in the browser from the period start in the file, so the file only changes when a score or period changes. */
window.BMLive = (function () {
  "use strict";
  var D = null, got = 0, subs = [];
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function get(k) { return (D && D.items && D.items[k]) || null; }
  function ageMin() { return D ? (Date.now() - Date.parse(D.at)) / 60000 : Infinity; }
  function stale() { return ageMin() > (D && D._raw ? 10 : 15); }
  function clock(it) {
    if (it.st === "live" && it.ao) { var m = Math.floor((Date.now() / 1000 - it.ao) / 60) + 1 + (it.base || 0), cap = it.base ? 90 : 45; return m > cap ? cap + "+'" : m + "'"; }
    return it.clock || "";
  }
  function tone(it) { var h = (it.how || "").toLowerCase(); return /^(winning|won|half won)/.test(h) ? "w" : /^(losing|lost|half lost)/.test(h) ? "l" : /^(level|void)/.test(h) ? "d" : "n"; }
  function html(k, v, locked) {
    var it = get(k); if (!it || it.st === "ns") return "";
    if (it.st === "unknown") return v === "full" ? '<span class="lv lv-n"><span class="lv-ck">Live score not available for this match yet</span></span>' : "";
    var sc = it.sc ? it.sc[0] + "\u2013" + it.sc[1] : "\u2013";
    if (it.st === "off") return '<span class="lv lv-n"><b class="lv-sc">' + sc + '</b><span class="lv-ck">Stopped</span></span>' + (v === "full" ? '<span class="lv-line">Match stopped or postponed: the result follows the void rules at settlement.</span>' : "");
    var ft = it.st === "ft", how = locked ? "" : (it.how || ""), t = locked ? "n" : tone(it);
    var word = ft && how ? how + " on this score" : how;
    var h = '<span class="lv lv-' + t + (ft ? " lv-ft" : "") + (stale() ? " lv-old" : "") + '"><b class="lv-sc">' + sc + "</b>" +
      '<span class="lv-ck">' + esc(ft ? "FT" : clock(it)) + "</span>" + (word ? '<span class="lv-how">' + esc(word) + "</span>" : "") + "</span>";
    if (v === "full") {
      var line = locked ? "" : (it.line || "");
      if (it.sc90) line = (line ? line + " \u00b7 " : "") + "90-minute score " + it.sc90[0] + "\u2013" + it.sc90[1];
      if (ft) line = (line ? line + " \u00b7 " : "") + "settled once two sources agree";
      if (stale()) line = (line ? line + " \u00b7 " : "") + "score at " + D.atUK + " UK";
      if (line) h += '<span class="lv-line">' + esc(line) + "</span>";
    }
    return h;
  }
  function slot(k, v, locked, fallback) {
    var h = html(k, v, locked);
    return '<span class="lv-slot lv-' + (v || "chip") + '" data-lv="' + esc(k) + '" data-lvv="' + (v || "chip") + '"' + (locked ? ' data-lvl="1"' : "") + ' data-lvf="' + esc(fallback || "") + '">' + (h || fallback || "") + "</span>";
  }
  function paint() {
    var els = document.querySelectorAll("[data-lv]");
    for (var i = 0; i < els.length; i++) { var e = els[i], h = html(e.getAttribute("data-lv"), e.getAttribute("data-lvv"), !!e.getAttribute("data-lvl")) || e.getAttribute("data-lvf") || ""; if (e.innerHTML !== h) e.innerHTML = h; }
    var at = document.querySelectorAll("[data-lv-at]");
    for (var j = 0; j < at.length; j++) at[j].textContent = D ? "Live scores at " + D.atUK + " UK, updated every " + (D._raw ? "minute" : "5 minutes") + (stale() ? " (updates paused, check back soon)" : "") : "";
  }
  /* 23 Dec LIVE LAG FIX (SWITCH_BACK 111): live_watch.py publishes every minute's file to the repo's 'live' branch as s/<UTC YYYYMMDDHHMM>.json,
     served by raw.githubusercontent.com within seconds (a new name each minute, so no CDN copy is ever stale; no Pages build needed).
     We ask for the minute that began 20 s ago (the loop has pushed it by ~:06), then the two before it; the Pages /live.json is still read as a fallback and the newer file wins.
     If the branch gives nothing three polls running (loop stopped: nothing in play), it is left alone for 5 minutes. */
  var RAW = "https://raw.githubusercontent.com/BetMeisters/betmeisters-com-site/live/s/", rawMiss = 0, rawOff = 0;
  function rawSlot(ms) { return new Date(ms).toISOString().slice(0, 16).replace(/[-:T]/g, ""); }
  function getJ(u) { return fetch(u, { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { return j && j.items ? j : null; }).catch(function () { return null; }); }
  function fromRaw(now) {
    if (now < rawOff) return Promise.resolve(null);
    var tries = [20000, 80000, 140000];
    function next(i) { return i >= tries.length ? Promise.resolve(null) : getJ(RAW + rawSlot(now - tries[i]) + ".json").then(function (j) { return j || next(i + 1); }); }
    return next(0).then(function (j) { if (j) { rawMiss = 0; j._raw = true; } else if (++rawMiss >= 3) { rawMiss = 0; rawOff = now + 300000; } return j; });
  }
  /* 24 Dec (SWITCH_BACK 115): the always-on feed server writes the same file every minute, all night (the workspace loop above stops
     when the workspace pauses). Read first; treated like the minute file (_raw: "every minute", stale after 10 min). If it gives nothing
     three polls running it is left alone for 5 minutes; the branch file and /live.json still answer. Newest 'at' of the three wins. */
  var FEED = "https://feed.betmeisters.news/live/live.json", feedMiss = 0, feedOff = 0;
  function fromFeed(now) {
    if (now < feedOff) return Promise.resolve(null);
    return getJ(FEED + "?m=" + Math.floor(now / 60000)).then(function (j) { if (j) { feedMiss = 0; j._raw = true; } else if (++feedMiss >= 3) { feedMiss = 0; feedOff = now + 300000; } return j; });
  }
  function latest() {
    var now = Date.now();
    /* Pages copy: one URL per minute, every visitor in the same minute shares one CDN copy; the file itself is a few KB */
    return Promise.all([fromFeed(now), fromRaw(now), getJ("/live.json?m=" + Math.floor(now / 60000))]).then(function (r) {
      var best = null;
      r.forEach(function (j) { if (j && (!best || Date.parse(j.at) > Date.parse(best.at))) best = j; });
      /* 272 (31 Dec): the newest file wins, but an item it shows as not started takes a live or finished reading from another file
         no more than 10 minutes older (the VM feed reads Flashscore only; the workspace file also reads the sharp market - Ards 31 Dec showed 'not started' while live) */
      if (best && best.items) r.forEach(function (j) {
        if (!j || j === best || !j.items || Date.parse(best.at) - Date.parse(j.at) > 600000) return;
        Object.keys(j.items).forEach(function (k) { var a = best.items[k], o = j.items[k]; if (o && (o.st === "live" || o.st === "ft") && (!a || a.st === "ns")) best.items[k] = o; });
      });
      return best;
    });
  }
  function load(force) {
    if (document.hidden || (!force && !document.querySelector("[data-lv]"))) return;
    latest().then(function (j) {
      if (!j || (D && Date.parse(j.at) < Date.parse(D.at))) return; D = j; got = Date.now(); paint(); subs.forEach(function (f) { try { f(j); } catch (e) { } });
    }).catch(function () { });
  }
  if (typeof document !== "undefined") {
    var go = function () { setTimeout(function () { load(); }, 50); };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", go); else go();
    setInterval(load, 60000); setInterval(paint, 30000);
    document.addEventListener("visibilitychange", function () { if (!document.hidden && Date.now() - got > 55000) load(); });
  }
  return { get: get, html: html, slot: slot, paint: paint, load: load, latest: latest, stale: stale, clock: clock, tone: tone, at: function () { return D && D.atUK; }, onUpdate: function (f) { subs.push(f); } };
})();

(function () {
  "use strict";
  var BM = window.BM;
  /* Owner 22 Dec 16:16-16:45: RETIRED MEISTERS. Keep every posted bet before the site filters run. Everything that is not an Active Meister
     (Number Cruncher + Doubles Meister) shows on the Meisters page as ONE group, Retired Meisters, totals only. Active + Retired = every bet, once. */
  BM.ALL_POSTED = { tips: (BM.TIPS || []).slice(), multis: (BM.ACCAS || []).concat(BM.COMBOS || []) };
  /* Owner 1 Nov 2026: tips voided because our price data was wrong (single-feed prices) are kept in data.js and the Ledger but never shown on the site. */
  BM.TIPS = BM.TIPS.filter(function (t) { return !t.hidden; });
  /* Owner 26 Nov 09:59-10:01: Meister Specials, Pro Picks and TOM's NAP RETIRED. Site = 4 Meisters, Pro and Free, plus the (racing) NAP.
     The flags stay in data.js and the Ledger but are ignored everywhere on the site. */
  BM.TIPS.forEach(function (t) { delete t.special; delete t.proPick; delete t.humanNap; if (t.meister !== "ncmr") delete t.nap; }); /* NAPs are racing only (Owner 26 Nov) */
  /* Owner 6 Nov 09:34: the site shows Phase 2 only (from 5 Nov 06:00 UK). Phase 1 stays in full in data.js and the Ledger. */
  BM.TIPS = BM.TIPS.filter(function (t) { return t.phase === 2; });
  /* Owner 3 Nov 2026: The Close Meister (meister "close") is a tracking Meister for near misses. Its tips are kept out of TIPS so no total, chart or four-box layout changes; they are shown only in the Close Meister strip. */
  /* Owner 16 Nov 09:42: an acca is 4+ legs. Doubles/trebles stay in the Ledger (BM.ACCAS_ALL) but are not shown or counted on the site */
  BM.ACCAS_ALL = BM.ACCAS || []; BM.ACCAS = BM.ACCAS_ALL.filter(function (a) { return a.legs && a.legs.length >= 4 && a.legs.length <= 5; });
  /* Owner 22 Nov 09:40-09:44: what is sold is shown. Acca Meister = 4-5 leg accas only. 6+ leg accas move to the Large Accas Meister (LAM), retired at once:
     kept in data.js and the Ledger (BM.ACCAS_LARGE), not shown or counted on the site. 2-3 leg accas are exactly what the Combo Meister sells, so they are
     reassigned to the Combo Meister (original ids, picks and logs unchanged; nothing deleted). */
  BM.ACCAS_LARGE = BM.ACCAS_ALL.filter(function (a) { return a.legs && a.legs.length >= 6; }); BM.ACCAS_LARGE.forEach(function (a) { a.meisterRetired = "largeacca"; });
  BM.COMBOS = (BM.COMBOS || []).concat(BM.ACCAS_ALL.filter(function (a) { return a.legs && a.legs.length >= 2 && a.legs.length <= 3 && !(a.meister === "tom" || a.meister === "meister"); }).map(function (a) {
    var c = {}; for (var k in a) c[k] = a[k]; c.meister = "combo"; c.type = "Combo"; c.title = a.legs.length === 2 ? "Double" : "Treble"; c.movedFrom = "Acca Meister"; return c; }));
  BM.CLOSE = BM.TIPS.filter(function (t) { return t.meister === "close"; });
  BM.TIPS = BM.TIPS.filter(function (t) { return t.meister !== "close"; });
  /* Owner 9 Nov 08:19: Fine Margins retired. His tips stay in the site totals (headline, scorecards, total and Pro v Free charts, day totals) but he has no Meister lines, cards, filters or page, and his tips are not listed in open or settled lists */
  BM.MEISTERS = BM.MEISTERS.filter(function (m) { return m.id !== "margins"; });
  /* Owner 20 Nov 17:42-17:44: Old TOM retired, exactly like Fine Margins. TOM tips from 5 to 11 Nov were picks made with AI input
     (the hybrid TOM that will never be sold); from 12 Nov TOM is fully human (t.human). Old TOM tips are NOT deleted: they stay in
     data.js and the Ledger under meister "meister", and are re-labelled here as "tomold" (AHT, the AI Hybrid TOM) so every TOM line, box, chart and total on the
     site is Human TOM only, the record that will be sold. Retired Meisters are left out of the site totals (Owner 16 Nov). */
  BM.TIPS.forEach(function (t) { if (t.meister === "meister" && !t.human) { t.meister = "tomold"; t.retiredFrom = "meister"; } });
  /* Owner 20 Nov 18:23-18:27: old NCM racing (bookmaker method, 5-18 Nov) retired as NCMROLD, exactly like AHT: data.js and the Ledger keep it under "ncmr";
     the site shows NCMR from the exchange method (v2, from 19 Nov) only. */
  BM.TIPS.forEach(function (t) { if (t.meister === "ncmr" && t.racingMethod !== "v2") { t.meister = "ncmrold"; t.retiredFrom = "ncmr"; } });
  /* Owner 25 Nov 09:25: The Original Meister retired (TOM tips, Original Combo Meister and Original Acca Meister), exactly like FMM, AHT and NCMROLD.
     Nothing is deleted: data.js and the Ledger keep every TOM tip under "meister" and every OCM/OAM multiple under "tom"/"meister". Here TOM tips are
     re-labelled "tomret" (retired, left out of every list and total) and OCM/OAM multiples move to BM.COMBOS_OCM / BM.ACCAS_OAM (kept, not shown or counted).
     TOM may come back later, or as a new Meister. */
  BM.TIPS.forEach(function (t) { if (t.meister === "meister") { t.meister = "tomret"; t.retiredFrom = "meister"; } });
  BM.COMBOS_OCM = (BM.COMBOS || []).filter(function (a) { return a.meister === "tom" || a.meister === "meister"; }); BM.COMBOS_OCM.forEach(function (a) { a.meisterRetired = "ocm"; });
  BM.COMBOS = (BM.COMBOS || []).filter(function (a) { return !(a.meister === "tom" || a.meister === "meister"); });
  BM.ACCAS_OAM = (BM.ACCAS || []).filter(function (a) { return a.meister === "tom" || a.meister === "meister"; }); BM.ACCAS_OAM.forEach(function (a) { a.meisterRetired = "oam"; });
  BM.ACCAS = (BM.ACCAS || []).filter(function (a) { return !(a.meister === "tom" || a.meister === "meister"); });
  BM.MEISTERS = BM.MEISTERS.filter(function (m) { return m.id !== "meister"; });
  /* Owner 25 Nov 10:16: the Acca Meister retired (69 accas, 3 won). Every acca stays in data.js and the Ledger; none are shown or counted on the site. */
  BM.ACCAS_AM = BM.ACCAS || []; BM.ACCAS_AM.forEach(function (a) { a.meisterRetired = "acca"; }); BM.ACCAS = [];
  /* Owner 25 Nov 10:46: the Combo Meister is a Meister in his own right (proven: +15 pts on 96 combos). Every Combo Meister double/treble
     becomes a tip of meister "combo" here (data.js and the Ledger keep them in BM.COMBOS / the Combos sheets): price = the legs multiplied,
     chance = the leg chances multiplied, result from the legs, start = the first leg. It counts in every list, total, page and box like any Meister.
     Owner 25 Nov 10:53: the Racing Combo Meister (rcm) is merged into the Combo Meister: racing combos are CM tips too (racing keeps its own leg rules). */
  /* Owner 29 Nov 12:36: the Combo Meister is renamed the Doubles Meister (DM; internal id "combo" and the page URL kept). TREBLES are taken off the site,
     exactly as accas went to BM.ACCAS_AM: every treble (settled and open) stays in data.js, the Ledger and 'Combo legs' (open ones settled there as normal)
     but is never shown or counted on the site again. Nothing on a treble is edited. Doubles only from here on. */
  BM.COMBOS_TREBLES = (BM.COMBOS || []).filter(function (a) { return a.legs && a.legs.length >= 3; }); BM.COMBOS_TREBLES.forEach(function (a) { a.meisterRetired = "treble"; });
  BM.COMBOS = (BM.COMBOS || []).filter(function (a) { return !(a.legs && a.legs.length >= 3); });
  /* Owner 12 Dec 08:42: RACING RETIRED (NCMR and racing doubles). Racing doubles stay in data.js and the Ledger, never shown or counted on the site. */
  BM.COMBOS_RACING = (BM.COMBOS || []).filter(function (a) { return a.racing || (a.legs || []).some(function (l) { return /racing/i.test(l.sport || "") || / \d{1,2}:\d{2} /.test(l.event || ""); }); }); BM.COMBOS_RACING.forEach(function (a) { a.meisterRetired = "racing"; });
  BM.COMBOS = (BM.COMBOS || []).filter(function (a) { return BM.COMBOS_RACING.indexOf(a) < 0; });
  BM.COMBOS_CM = (BM.COMBOS || []).filter(function (a) { return a.legs && a.legs.length === 2 && !a.hidden; });
  BM.COMBOS_CM.forEach(function (a) {
    a.legs.forEach(function (l, i) { l._k = a.id + "#" + i; }); /* draft 23 Dec: live-score key = the same key as fs_ids_legs.json */
    var L = a.legs.slice().sort(function (x, y) { return new Date(x.start) - new Date(y.start); });
    var P = L.reduce(function (m, l) { return m * l.price; }, 1), C = L.reduce(function (m, l) { return m * (l.chance || 0); }, 1);
    var lost = L.some(function (l) { return l.result === "lost"; }), open = L.some(function (l) { return !l.result || l.result === "open"; });
    var f = L.reduce(function (m, l) { var r = l.result; return m * (r === "won" ? l.price : r === "void" ? 1 : r === "half-won" ? (1 + l.price) / 2 : r === "half-lost" ? 0.5 : 1); }, 1);
    var res = lost ? "lost" : open ? "open" : f > 1.0001 ? "won" : f < 0.9999 ? "lost" : "void";
    /* Owner 26 Nov 08:53: CLV on ALL Meisters. A combo has a close only when every leg has a Pinnacle closeChance (combo_close.py). */
    var CC = L.every(function (l) { return typeof l.closeChance === "number" && l.closeChance > 0; }) ? L.reduce(function (m, l) { return m * l.closeChance; }, 1) : null;
    var sports = {}; L.forEach(function (l) { sports[l.sport || "Football"] = 1; }); var sp = Object.keys(sports).length === 1 ? Object.keys(sports)[0] : "Mixed"; /* 23 Dec sweep fix (M1/M2): a double with legs from different sports is labelled "Mixed" (was "Multiple sports") */
    BM.TIPS.push({ id: a.id, published: a.publishedAt || a.published || L[0].start, meister: "combo", phase: 2, combo: true, legs: L, comboRet: lost ? 0 : f,
      tier: (Math.round(P * 100) / 100 >= 3.5 ? "pro" : "free") /* Owner 17 Dec 15:59: DM Free = doubles under 3.50, DM Pro = 3.50+ */, sport: sp, comp: L.map(function (l) { return l.comp || ""; }).join(" + "),
      selection: L.length === 2 ? "Double" : "Treble",
      market: (L.length === 2 ? "Double" : "Treble") + " (" + L.length + " legs)", betType: "Multiple", event: L.map(function (l) { return (l.sel + (/(1st|first)[ -]half/i.test((l.market || "") + " " + (l.sel || "")) && !/(1st|first)[ -]half/i.test(l.sel || "") ? " (1st half)" : "")) + " (" + l.event + ")"; }).join(" + "),
      start: L[0].start, lastStart: (lost && L[L.length - 1].start >= "2026-12-25T00:00:00Z" ? L.filter(function (l) { return l.result === "lost"; })[0].start : L[L.length - 1].start) /* Owner 25 Dec 09:33: a double counts on the day of its FINAL OUTCOME - a lost double on the day its losing leg was played, a winner on its last leg's day */, settledAt: res === "open" ? undefined : (function () { var S = L.filter(function (l) { return l.settledAt && (!lost || L[L.length - 1].start < "2026-12-25T00:00:00Z" || l.result === "lost"); }).map(function (l) { return l.settledAt; }); if (!S.length) S = L.filter(function (l) { return l.result && l.result !== "open" && (!lost || L[L.length - 1].start < "2026-12-25T00:00:00Z" || l.result === "lost"); }).map(function (l) { return new Date(new Date(l.start).getTime() + 2 * 36e5).toISOString(); }); /* Owner 18 Dec 18:38: only SETTLED legs (start + 2h when no settle time), never an unplayed leg */ if (!S.length) S = L.map(function (l) { return l.start; }); return S.sort(function (a, b) { return new Date(a) - new Date(b); }).pop(); })() /* 15 Dec fault fix: a double lost early sorted as 'newest' by its unplayed leg's start; use the last SETTLED leg, compared as dates */ /* Owner 13 Dec 08:58: doubles settle when their last leg is settled */, price: Math.round(P * 100) / 100, minPrice: null, prob: C, stake: a.stake || 1, bookie: "", result: res, note: a.note || "", nap: false, value: false, close: CC ? Math.round(1 / CC * 100) / 100 : null, closeChance: CC, clv: CC ? Math.round((P * CC - 1) * 10000) / 10000 : undefined });
  });
  BM.COMBOS = [];
  /* Owner 1 Dec 08:54: NCM PREMIUM EVENTS (NCMP) RETIRED and taken fully off the site, the way trebles went to BM.COMBOS_TREBLES:
     every NCMP tip (settled and open) stays in data.js, the Ledger and the logs (open ones settle there on paper) but is never shown or counted
     on the site again. NCM's own record is unchanged. NCM tips premium events from 1 Dec (lower edge floor for those events). */
  /* Owner 1 Dec content audit: one competition label style everywhere - "Country · League"; a country repeated at the start of the league name is shown once */
  function normComp(c) { if (!c || typeof c !== "string") return c; var x = c.replace(/\s+-\s+/, " \u00b7 "); var m = x.match(/^([^\u00b7]+?)\s*\u00b7\s*(.+)$/); if (m && m[2].toLowerCase().indexOf(m[1].trim().toLowerCase() + " ") === 0) return m[2]; return x; }
  BM.TIPS.forEach(function (t) { t.comp = normComp(t.comp); (t.legs || []).forEach(function (l) { l.comp = normComp(l.comp); }); });
  BM.TIPS_NCMP = BM.TIPS.filter(function (t) { return t.meister === "ncmp"; }); BM.TIPS_NCMP.forEach(function (t) { t.meisterRetired = "ncmp"; });
  BM.TIPS = BM.TIPS.filter(function (t) { return t.meister !== "ncmp"; });
  BM.MEISTERS = BM.MEISTERS.filter(function (m) { return m.id !== "ncmp"; });
  /* Owner 12 Dec 08:42: NCM RACING MEISTER (NCMR) RETIRED with all racing, the NCMP way: every racing tip (NCMR, NCMROLD, any horse racing) stays in data.js,
     the Ledger and the logs but is never shown, counted or named on the site again. Site = NCM + DM. */
  BM.TIPS_NCMR = BM.TIPS.filter(function (t) { return t.meister === "ncmr" || t.meister === "ncmrold" || /racing/i.test(t.sport || "") || t.betType === "Each way"; }); BM.TIPS_NCMR.forEach(function (t) { t.meisterRetired = "ncmr"; });
  BM.TIPS = BM.TIPS.filter(function (t) { return BM.TIPS_NCMR.indexOf(t) < 0; });
  BM.MEISTERS = BM.MEISTERS.filter(function (m) { return m.id !== "ncmr" && m.id !== "ncmrold"; });
  function isRetired(t) { return t.meister === "margins" || t.meister === "tomold" || t.meister === "ncmrold" || t.meister === "tomret"; }
  var SITE = BM.SITE, TIPS = BM.TIPS, MEISTERS = BM.MEISTERS;
  /* Owner 3 Nov: "with" totals include The Drift Meister AND The Close Meister; main ("without") totals leave both out. */
  function withAll() { return TIPS.concat(BM.CLOSE || []); }
  var CM_FROM = "2026-11-03T00:00:00+03:00";
  var page = document.body.getAttribute("data-page") || "home";

  /* ---------- small helpers ---------- */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  /* Owner 23 Dec 15:35 (draft): whole-number counts in the thousands show a comma (1,108); display only */
  function cn(n) { return typeof n === "number" && isFinite(n) && Math.abs(n) >= 1000 && n === Math.round(n) ? n.toLocaleString("en-GB") : n; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function load(k, d) { try { var v = localStorage.getItem("bm-" + k); return v == null ? d : v; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem("bm-" + k, v); } catch (e) { } }
  var oddsMode = load("odds2", "dec");
  /* Preview access: "visitor" (free tips only), "sub:<meisterId>" (that Meister's Pro tips), "full" (everything) */
  var access = load("access2", "full");
  function hasAccess(meisterId) { return access === "full" || access === "sub:" + meisterId; }
  /* Owner 29 Nov 13:17: every Meister shows Pro and Free as two shades of its own colour (NCM teal, NCMP purple, NCMR brown, DM blue) */
  var MPF = { cruncher: ["#6B46C1", "#B9A2F5"], ncmp: ["#6B46C1", "#B9A2F5"], ncmr: ["#B5651D", "#E0B48A"], combo: ["#1A7DB5", "#8CCBEF"] };
  var NCM_PRO = MPF.cruncher[0], NCM_FREE = MPF.cruncher[1];
  var TIER_COLOR = { free: "#8E9AB0", pro: "#D99A00", nap: "#FF6B3D", hnap: "#5B8CFF", value: "#A9BDFF", special: "#D4EE3C", propick: "#B48CFF", premium: "#4DA3FF", mm: "#8B95A8" };
  var MCOLOR = { combo: "#1A7DB5", ncmp: "#6B46C1", tomret: "#9AA3B5", ncmrold: "#9AA3B5", tomold: "#9AA3B5", meister: "#D99A00", cruncher: "#6B46C1", ncmr: "#B5651D", margins: "#5B74D6", removed: "#7A8396", close: "#9A6BD1" };
  var MSHORT = { combo: "Doubles Meister", ncmp: "NCM Premium Events", tomret: "The Original Meister (TOM, retired)", ncmrold: "NCM Racing Old (NCMROLD, retired)", tomold: "AI Hybrid TOM (AHT, retired)", meister: "The Original Meister", cruncher: "Number Cruncher Meister", ncmr: "NCM Racing Meister", margins: "Fine Margins Meister", removed: "The Drift Meister", close: "The Close Meister" };
  var MSUB = { combo: "Doubles with edge · own record", ncmp: "Big games, small edges · always positive · own record", meister: "The Original Meister's own tips", cruncher: "AI-assisted · stats and maths · best taken early", ncmr: "Number Cruncher racing · exchange method · own record", margins: "Edge of +2% to +5%", removed: "Withdrawn tips: shortened (old rule) or drifted", close: "Near misses, notional 0.5 pt" };
  var CM = { id: "close", name: "The Close Meister", short: "The Close Meister", initials: "CM" };
  function meisterById(id) { for (var i = 0; i < MEISTERS.length; i++) if (MEISTERS[i].id === id) return MEISTERS[i]; if (id === "close") return CM; return { name: id, initials: "?", id: id }; }

  /* ---------- brand marks ---------- */
  var B_PATH = "M21.5 74 V37.5 H30.5 A7 7 0 0 1 30.5 51.5 H21.5 M21.5 51.5 H29 A9.5 9.5 0 0 1 29 70.5 H18";
  var M_PTS = "58,74 58,34 65,34 70,48 75,34 82,34 82,74 75,74 75,54 71.5,64 68.5,64 65,54 65,74";
  function shield(c, label) {
    c = c || TIER_COLOR.pro;
    return '<svg viewBox="0 0 100 110" ' + (label ? 'role="img" aria-label="' + esc(label) + '"' : 'aria-hidden="true"') + '>' +
      '<path d="M50 8 H10 V50 C10 76 28 94 50 102 Z" fill="' + c + '"/>' +
      '<path d="M50 8 H90 V50 C90 76 72 94 50 102 Z" fill="#13285A"/>' +
      '<path d="M10 8 H90 V50 C90 76 72 94 50 102 C28 94 10 76 10 50 Z" fill="none" stroke="' + c + '" stroke-width="5" stroke-linejoin="round"/>' +
      '<path d="' + B_PATH + '" fill="none" stroke="#0B1A3A" stroke-width="7"/>' +
      '<polygon points="' + M_PTS + '" fill="' + c + '"/></svg>';
  }
  function miniShield() {
    return '<svg viewBox="0 0 100 110" aria-hidden="true"><path d="M50 8 H10 V50 C10 76 28 94 50 102 Z" fill="#0B1A3A"/><path d="M50 8 H90 V50 C90 76 72 94 50 102 Z" fill="none" stroke="#0B1A3A" stroke-width="10"/><path d="M10 8 H90 V50 C90 76 72 94 50 102 C28 94 10 76 10 50 Z" fill="none" stroke="#0B1A3A" stroke-width="10" stroke-linejoin="round"/></svg>';
  }
  var ICON = {
    menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
    lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
    wa: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 20.5l1.3-4.3A8.5 8.5 0 1 1 8 19.3z"/><path d="M9 9.5c.3 1.8 1.8 3.6 3.6 4.4l1.2-1 1.7.8-.4 1.6c-3 .2-6.6-3.2-6.9-6.3l1.5-.6.8 1.6z"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 4l16 16M20 4L4 20"/></svg>',
    link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>'
  };

  /* ---------- odds ---------- */
  var FRACS = ["1/10","1/8","1/7","1/6","1/5","2/9","1/4","2/7","3/10","1/3","4/11","2/5","4/9","5/11","1/2","8/15","11/20","4/7","8/13","4/6","8/11","3/4","4/5","5/6","17/20","10/11","20/21","1/1","21/20","11/10","6/5","5/4","13/10","11/8","7/5","6/4","31/20","8/5","13/8","17/10","7/4","9/5","15/8","19/10","39/20","2/1","21/10","85/40","11/5","9/4","23/10","12/5","5/2","13/5","27/10","11/4","14/5","29/10","3/1","16/5","10/3","7/2","4/1","9/2","5/1","11/2","6/1","13/2","7/1","15/2","8/1","17/2","9/1","10/1","11/1","12/1","14/1","16/1","18/1","20/1","22/1","25/1","28/1","33/1","40/1","50/1","66/1","100/1"].map(function (f) { var p = f.split("/"); return { s: f, v: p[0] / p[1] }; });
  /* Never round a price up: use the biggest standard fraction that is not above the real price. */
  function toFrac(d) {
    var x = d - 1, best = null;
    FRACS.forEach(function (f) { if (f.v <= x * 1.011 && (!best || f.v > best.v)) best = f; });
    if (!best || (x - best.v) / x > 0.02) return d.toFixed(2);
    return best.s === "1/1" ? "EVS" : best.s;
  }
  function fmtOdds(d) {
    if (!d) return "–";
    if (oddsMode === "dec") return d.toFixed(2);
    if (oddsMode === "us") return d >= 2 ? "+" + Math.round((d - 1) * 100) : "−" + Math.round(100 / (d - 1));
    return toFrac(d);
  }

  /* ---------- time ---------- */
  /* Owner 11 Nov 10:43: ITF / Challenger / UTR tennis runs to an order of play, so the start is shown as a "not before" time. */
  function oop(t) { return t && t.sport === "Tennis" && /\bITF\b|Challenger|UTR/i.test(t.comp || ""); }
  var SITE_TZ = "Europe/London";
  var ALT_LBL = window.BM_PUBLIC ? "your time" : "EAT";
  function ALT(tm, pre, post) { return tm.uk ? (pre || "") + tm.uk + " " + ALT_LBL + (post || "") : ""; }
  function fmtTime(iso) {
    var d = new Date(iso);
    /* Owner 20 Nov 12:43: the site reports in UK time (Europe/London, GMT/BST). EAT stays beside it in small text during the test.
       Property names kept for minimal change: .eat = the MAIN time (UK), .uk = the secondary time (EAT). */
    var day = new Intl.DateTimeFormat("en-GB", { timeZone: SITE_TZ, weekday: "short", day: "numeric", month: "short" }).format(d);
    var hm = { hour: "2-digit", minute: "2-digit", hourCycle: "h23" };
    var main = new Intl.DateTimeFormat("en-GB", Object.assign({ timeZone: SITE_TZ }, hm)).format(d);
    var alt = new Intl.DateTimeFormat("en-GB", Object.assign({ timeZone: "Africa/Kampala" }, hm)).format(d);
    if (window.BM_PUBLIC) { /* Owner 23 Nov 11:10: public site = UK time, plus the visitor's own local time when it differs; no Kampala/EAT */
      alt = ""; try { var lt = new Intl.DateTimeFormat("en-GB", hm).format(d); if (lt !== main) alt = lt; } catch (e) {}
    }
    return { day: day, eat: main, uk: alt };
  }
  function countdown(t) {
    var ms = new Date(t.start) - Date.now();
    if (t.result !== "open") return "";
    if (t.combo && t.legs && ms <= 0) { var nx = t.legs.filter(function (l) { return (!l.result || l.result === "open") && new Date(l.start) > Date.now(); })[0];
      if (!t.legs.some(function (l) { return (!l.result || l.result === "open") && new Date(l.start) <= Date.now(); }) && nx) { var m2 = Math.floor((new Date(nx.start) - Date.now()) / 60000), d2 = Math.floor(m2 / 1440), h2 = Math.floor((m2 % 1440) / 60); return "Open · next leg in " + (d2 ? d2 + "d " + h2 + "h" : h2 ? h2 + "h " + (m2 % 60) + "m" : (m2 % 60) + "m"); } }
    if (ms <= 0) return "In play · awaiting result";
    var m = Math.floor(ms / 60000), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mm = m % 60;
    return "Starts in " + (d ? d + "d " + h + "h" : h ? h + "h " + mm + "m" : mm + "m");
  }

  /* ---------- maths ---------- */
  function profit(t) {
    if (t.combo) return t.result === "open" ? 0 : t.stake * ((t.comboRet == null ? 1 : t.comboRet) - 1); /* Owner 5 Dec 12:35 numbers must match: a double with a half-lost leg returns stake x product (e.g. won 1.84 x half-lost 0.5 = 0.92, -0.08 pts), as bookmakers and the Ledger settle it; comboRet is 0 when a leg is lost */ /* Owner 25 Nov: combos as tips (voids/half legs priced in) */
    /* NAP top-up (Owner 5 Nov rule): extra stake added later at the price then (napTopUp {stake, price}) */
    if (t.napTopUp && !t.ew) { var b = t.stake - t.napTopUp.stake, x = t.napTopUp; return t.result === "won" ? b * (t.price - 1) + x.stake * (x.price - 1) : t.result === "lost" ? -t.stake : 0; }
    if (t.ew) {
      var h = t.stake / 2, pl = h * (t.price - 1) * t.ew.frac;
      return t.result === "won" ? h * (t.price - 1) + pl : t.result === "placed" ? pl - h : t.result === "lost" ? -t.stake : 0;
    }
    /* Asian quarter lines (10 Nov): half-won = half the stake wins, half pushed; half-lost = half the stake lost, half pushed */
    return t.result === "won" ? t.stake * (t.price - 1) : t.result === "lost" ? -t.stake : t.result === "half-won" ? t.stake / 2 * (t.price - 1) : t.result === "half-lost" ? -t.stake / 2 : 0;
  }
  /* Owner 25 Nov 10:56: combos show each leg on its own line, not one long grey line */
  function comboLegsHTML(t) {
    var uk = function (d) { try { return new Date(d).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" }) + " UK"; } catch (e) { return ""; } };
    var ukd = function (d) { try { return new Date(d).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "Europe/London" }) + " " + uk(d); } catch (e) { return uk(d); } };
    /* Owner 30 Nov 18:13: every leg that is a handicap, half/quarter line, total or draw no bet gets the same 'How it settles' explainer as a single */
    var legExp = function (l) { var sel = l.sel || "", mk = l.market || (/draw no bet/i.test(sel) ? "Draw no bet" : /^(over|under)\s+\d/i.test(sel) ? "Total goals" : /\s[+-]\d+(\.\d+)?\b/.test(sel) ? "Handicap" : ""); if (!mk) return ""; var unitSport = l.sport || (/basketball|nba|euroleague|ncaa/i.test(l.comp || "") ? "Basketball" : "Football"); return hcpExp({ selection: sel, market: mk, betType: mk, sport: unitSport }); };
    return '<ol class="cm-legs">' + t.legs.map(function (l) { return '<li><b>' + esc(legSel(l)) + '</b> <span class="cm-px">@ ' + fmtOdds(l.price) + '</span><small>' + esc(l.event) + (l.comp ? " \u00b7 " + esc(l.comp) : "") + "</small>" + '<small class="cm-when">' + ukd(l.start) + (l.result && l.result !== "open" ? ' \u00b7 <b class="res ' + l.result + '">' + (l.result === "half-won" ? "Half won" : l.result === "half-lost" ? "Half lost" : l.result.charAt(0).toUpperCase() + l.result.slice(1)) + "</b>" : new Date(l.start) <= Date.now() ? " \u00b7 In play" : "") + "</small>" + legExp(l) + "</li>"; }).join("") + "</ol>";
  }
  /* Owner 1 Dec content audit: every double explains itself in plain words, with its own prices */
  var _comboLegsBase = comboLegsHTML;
  comboLegsHTML = function (t) {
    var L = t.legs || [], h = _comboLegsBase(t);
    if (L.length !== 2) return h;
    var p1 = fmtOdds(L[0].price), p2 = fmtOdds(L[1].price), pp = fmtOdds(t.price);
    return h + '<details class="dbl-exp"><summary>How a double works</summary><p>Both legs must win (' + p1 + ' \u00d7 ' + p2 + ' = ' + pp + '). One loser and it loses; a void leg leaves the other as a single; quarter-line legs settle by halves, as bookmakers do.</p></details>';  /* 4 Dec 15:15 Owner: cards same size - explainer folds away */
  };
  function edgeOf(t) {
    if (!t.prob) return null;
    var w = t.prob * t.price - 1;
    if (t.ew && t.probPlace) return (w + (t.probPlace * (1 + (t.price - 1) * t.ew.frac) - 1)) / 2;
    return w;
  }
  function stats(list) {
    var s = { n: list.length, open: 0, won: 0, lost: 0, void: 0, staked: 0, profit: 0 };
    list.forEach(function (t) {
      if (t.result === "open") s.open++;
      else if (t.result === "void") s.void++;
      else { var rk = t.result === "half-lost" ? "lost" : t.result === "half-won" || t.result === "placed" ? "won" : t.result; /* Owner 29 Nov 14:52: ONE rule - if any part of the bet wins it counts as a win (half-won, each-way placed); half-lost counts as a loss; voids are out */ s[rk]++; if (t.result === "placed") s.placed = (s.placed || 0) + 1; if (t.result === "half-won") s.halfWon = (s.halfWon || 0) + 1; if (t.result === "half-lost") s.halfLost = (s.halfLost || 0) + 1; s.staked += t.stake; s.profit += profit(t); } /* Owner 26 Nov: half won counts as a win and half lost as a loss in W-L (they were left out) */
    });
    s.settled = s.won + s.lost;
    s.roi = s.staked ? s.profit / s.staked : null;
    s.strike = s.settled ? s.won / s.settled : null;
    return s;
  }
  function pts(x) { if (x == null) return "–"; var r = Math.round(x * 100) / 100; return (r > 0 ? "+" : r < 0 ? "−" : "") + Math.abs(r).toFixed(2); }
  function pct(x, signed) { if (x == null) return "–"; var r = Math.round(x * 1000) / 10; return (signed && r > 0 ? "+" : r < 0 ? "−" : "") + Math.abs(r).toFixed(1) + "%"; }
  /* Owner 21 Dec 21:54: Results page additions - last 10 dots, profit day by day, 'What you would have made'. All three follow the tier
     buttons and use exactly the list the summary line counts (same profit(), same UK days), so every figure matches the site. */
  var RX = { bank: 500, unit: 10, since: "all" }, RX_BANKS = [100, 250, 500, 1000, 2000, 5000], RX_UNITS = [1, 2, 5, 10, 20, 50];
  function resExtra(box, list) {
    if (!box) return;
    var L = list.filter(function (t) { return t.result && t.result !== "open"; }).sort(function (a, b) { return setT(a) - setT(b); });
    if (!L.length) { box.innerHTML = ""; return; }
    var gbp = function (x) { var r = Math.round(x); return (r < 0 ? "\u2212" : "+") + "\u00a3" + Math.abs(r).toLocaleString("en-GB"); };
    /* last 10 */
    var last = L.slice(-10).reverse(), dc = function (t) { var p = profit(t); return t.result === "void" || Math.abs(p) < 1e-9 ? "v" : t.result === "half-lost" ? "hl" : t.result === "half-won" ? "hw" : p > 0 ? "w" : "l"; };
    var lw = last.filter(function (t) { return profit(t) > 0; }).length, ll = last.filter(function (t) { return profit(t) < 0; }).length, lp = last.reduce(function (a, t) { return a + profit(t); }, 0);
    var dots = '<div class="rx-card rx-l10"><div><p class="rx-tag">Last 10 results</p><div class="rx-dots">' + last.map(function (t) { var c = dc(t); return '<span role="button" tabindex="0" class="rx-dot rx-' + c + '" title="' + esc((t.combo ? "Double @ " + fmtOdds(t.price) : (t.selection || "") + " @ " + fmtOdds(t.price)) + " \u00b7 " + (t.event || "") + " \u00b7 " + t.result) + '"></span>'; }).join("") + '</div><p class="rx-tap" id="rx-tap"></p></div><p class="rx-l10t"><b>' + lw + " won, " + ll + " lost</b> \u00b7 " + pts(lp) + ' pts<br><small>newest first \u00b7 tap a dot for the bet</small></p></div>';
    /* day by day */
    var days = {}; L.forEach(function (t) { var k = dayKey(tDay(t)); days[k] = (days[k] || 0) + profit(t); });
    var D = Object.keys(days).sort(), V = D.map(function (k) { return days[k]; }), c = 0, C = V.map(function (v) { return c += v; });
    var W = Math.max(820, Math.round((box.clientWidth || 400) * 1.7)), H = 340, pl = 70, pr = 8, pt = 34, pb = 30, n = D.length, bw = (W - pl - pr) / n;
    var hi = Math.max.apply(null, C.concat([0])), lo = Math.min.apply(null, C.concat([0])), bhi = Math.max.apply(null, V.map(Math.abs).concat([1e-9]));
    var span = (hi - lo) || 1, y = function (v) { return pt + (hi - v) / span * (H - pt - pb - 70); }, by0 = H - pb - 35, bs = 30 / bhi;
    var step = Math.max(1, Math.pow(10, Math.floor(Math.log10(Math.max(Math.abs(hi), Math.abs(lo), 1)))));
    var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Running profit and each day">';
    for (var g = Math.ceil(lo / step) * step; g <= hi; g += step) s += '<line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + y(g) + '" y2="' + y(g) + '" class="rx-grid"/><text class="rx-ax" x="' + (pl - 6) + '" y="' + (y(g) + 6) + '" text-anchor="end">' + (g > 0 ? "+" : "") + g + '</text>';
    V.forEach(function (v, i) { var h = Math.abs(v) * bs; s += '<rect x="' + (pl + i * bw + bw * .15) + '" width="' + (bw * .7) + '" y="' + (v >= 0 ? by0 - h : by0) + '" height="' + Math.max(h, 1) + '" class="' + (v >= 0 ? "rx-up" : "rx-dn") + '" rx="1"><title>' + D[i] + ": " + pts(v) + ' pts</title></rect>'; });
    s += '<line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + by0 + '" y2="' + by0 + '" class="rx-base"/>';
    s += '<polyline class="rx-line" points="' + C.map(function (v, i) { return (pl + i * bw + bw / 2).toFixed(1) + "," + y(v).toFixed(1); }).join(" ") + '"/>';
    var lab = n > 1 ? [0, Math.floor(n / 3), Math.floor(2 * n / 3), n - 1] : [0];
    lab.forEach(function (i, j) { var d = new Date(D[i] + "T12:00:00Z"); s += '<text class="rx-ax" x="' + (i === n - 1 && n > 1 ? W - pr : i === 0 ? pl : pl + i * bw + bw / 2) + '" y="' + (H - 2) + '" text-anchor="' + (i === n - 1 && n > 1 ? "end" : i === 0 ? "start" : "middle") + '">' + d.getUTCDate() + " " + d.toLocaleString("en-GB", { month: "short", timeZone: "UTC" }) + '</text>'; });
    s += '<text x="' + (W - pr) + '" y="' + (pt - 8) + '" text-anchor="end" class="rx-end ' + (C[n - 1] >= 0 ? "pos" : "neg") + '">' + pts(C[n - 1]) + ' pts</text></svg>';
    var d0 = new Date(D[0] + "T12:00:00Z"), from = d0.getUTCDate() + " " + d0.toLocaleString("en-GB", { month: "short", timeZone: "UTC" });
    var chart = '<div class="rx-card"><p class="rx-tag">Every settled bet</p><h3 class="rx-h">Profit, day by day</h3><p class="rx-sub">The tiers chosen above, by UK day. Winners and losers.</p>' + s + '<p class="rx-leg"><span><i></i>Running total (pts)</span><span><i class="b"></i>Each day (green up, red down)</span></p></div>';
    var calc = '<div class="rx-card rx-calc"><p class="rx-tag">What you would have made</p><div class="rx-big" id="rx-money"></div><div class="rx-chips" id="rx-chips"></div>' +
      '<div class="rx-grid2"><div><label>Starting bank</label><div class="rx-step"><button type="button" data-rx="bank" data-d="-1" aria-label="Lower bank">\u2212</button><span id="rx-bank"></span><button type="button" data-rx="bank" data-d="1" aria-label="Raise bank">+</button></div></div>' +
      '<div><label>\u00a3 per point</label><div class="rx-step"><button type="button" data-rx="unit" data-d="-1" aria-label="Lower stake">\u2212</button><span id="rx-unit"></span><button type="button" data-rx="unit" data-d="1" aria-label="Raise stake">+</button></div></div></div>' +
      '<label class="rx-lab">Period</label><div class="rx-seg" id="rx-since"><button type="button" data-v="all">All tips</button><button type="button" data-v="30">Last 30 days</button><button type="button" data-v="7">Last 7 days</button></div>' +
      '<div class="rx-stats"><div><small>Bets</small><b id="rx-n"></b></div><div><small>Return on stakes</small><b id="rx-roi"></b></div><div><small>Worst drop</small><b id="rx-dd"></b></div></div>' +
      '<p class="rx-note">From our real settled bets, at the published prices and stakes, for the tiers chosen above. Past results do not guarantee future results. 18+ | BeGambleAware | Please gamble responsibly</p></div>';
    box.innerHTML = dots + chart + calc;
    var calcDraw = function () {
      var B = L; if (RX.since !== "all") { var cutK = dayKey(Date.now() - (RX.since - 1) * 864e5); B = L.filter(function (t) { return dayKey(tDay(t)) >= cutK; }); } /* UK days: last 7 = today and the 6 UK days before, as the chart */
      var cum = 0, peak = 0, dd = 0, st = 0, bust = null; B.forEach(function (t) { cum += profit(t); st += t.stake || 1; peak = Math.max(peak, cum); dd = Math.min(dd, cum - peak); if (bust == null && RX.bank + cum * RX.unit <= 0) bust = tDay(t); });
      var m = cum * RX.unit, me = $("#rx-money"); me.textContent = bust ? "Bank ran out" : gbp(m); me.className = "rx-big " + (bust || m < 0 ? "neg" : "pos"); /* review: no green profit once the bank has gone */
      $("#rx-chips").innerHTML = '<span>\u00a3' + RX.bank.toLocaleString("en-GB") + ' bank</span><span>\u00a3' + RX.unit + ' a point</span>' + (bust ? '<span class="rx-bust">bank ran out on ' + new Date(bust).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: SITE_TZ }) + ' \u00b7 use a smaller stake</span>' : '<span>bank now \u00a3' + Math.round(RX.bank + m).toLocaleString("en-GB") + '</span>');
      $("#rx-bank").textContent = "\u00a3" + RX.bank.toLocaleString("en-GB"); $("#rx-unit").textContent = "\u00a3" + RX.unit;
      var sB = stats(B); $("#rx-n").textContent = cn(sB.settled); var r = $("#rx-roi"); r.textContent = sB.roi == null ? "\u2013" : pct(sB.roi, true); /* same counting as the summary line (voids not counted) */ r.className = cum >= 0 ? "pos" : "neg";
      $("#rx-dd").textContent = dd < 0 ? gbp(dd * RX.unit) : "\u00a30";
      [].forEach.call(box.querySelectorAll("#rx-since button"), function (b) { b.classList.toggle("on", b.getAttribute("data-v") === RX.since); });
    };
    [].forEach.call(box.querySelectorAll("[data-rx]"), function (b) { b.addEventListener("click", function () { var k = b.getAttribute("data-rx"), A = k === "bank" ? RX_BANKS : RX_UNITS, i = A.indexOf(RX[k]) + +b.getAttribute("data-d"); RX[k] = A[Math.max(0, Math.min(A.length - 1, i))]; calcDraw(); }); });
    [].forEach.call(box.querySelectorAll("#rx-since button"), function (b) { b.addEventListener("click", function () { RX.since = b.getAttribute("data-v"); calcDraw(); }); });
    [].forEach.call(box.querySelectorAll(".rx-dot"), function (d) { var show = function () { $("#rx-tap").textContent = d.getAttribute("title"); }; d.addEventListener("click", show); d.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); show(); } }); });
    calcDraw();
  }
  function cls(x) { return x > 0.0001 ? "pos" : x < -0.0001 ? "neg" : ""; }
  /* Owner 24 Nov 19:52: Bet Value Checker on price-based picks only (NCM tips, Combo Meister, Acca Meister; TOM/OCM/OAM keep stats only, 46.005).
     Fair price = 1 / our fair chance. The punter types the price they can get and sees value v fair. */
  /* ON/OFF SWITCH for the whole Bet Value Checker: set to false to remove the menu item and every card panel/line (and drop "value" from PAGES in com/live_build.py to remove the page). */
  var VALUE_CHECKER = true;
  function vcMulti(a) { return VALUE_CHECKER && !(a.human || a.meister === "tom" || a.meister === "meister"); }
  function vcRow(ch, px, lbl) {
    if (!VALUE_CHECKER || !ch || !px) return "";
    var fair = 1 / ch, from = Math.ceil(fair * 100 - 1e-9) / 100;
    return '<div class="vcheck" data-ch="' + ch + '"><div class="vc-top"><span class="vc-lab">Value check</span><span class="vc-fair">Fair price <b>' + fair.toFixed(2) + '</b> \u00b7 value above that</span></div>' +
      '<div class="vc-row"><label class="vc-lbl">Your price <input class="vc-in" type="number" inputmode="decimal" step="0.01" min="1.01" placeholder="' + (+px).toFixed(2) + '" aria-label="The decimal price you can get' + (lbl ? " for " + esc(lbl) : "") + '"></label><span class="vc-out" aria-live="polite">Type the price you can get</span></div>' +
      '<a class="vc-more" href="/value">Check any bet \u2192</a></div>';
  }
  function vcLine(ch, ref) { if (!VALUE_CHECKER) return ""; var fair = 1 / ch, from = Math.ceil(fair * 100 - 1e-9) / 100; return '<p class="vc-line">Fair price <b>' + fair.toFixed(2) + '</b> \u00b7 value above that \u00b7 <a href="/value#' + ref + '">check your price \u2192</a></p>'; }
  function vcTip(t) { return t.result === "open" && new Date(t.start) > Date.now() && (t.meister === "cruncher" || t.meister === "ncmp") && t.prob && !t.ew ? vcLine(t.prob, "t-" + t.id) : ""; }
  document.addEventListener("input", function (e) {
    var t = e.target; if (!t || !t.classList || !t.classList.contains("vc-in")) return;
    var box = t.closest(".vcheck"), ch = +box.getAttribute("data-ch"), p = parseFloat(t.value), o = box.querySelector(".vc-out");
    if (!(p > 1)) { o.className = "vc-out"; o.textContent = "Type the price you can get"; return; }
    var v = p * ch - 1;
    o.className = "vc-out " + (v >= 0.02 ? "good" : v >= -0.02 ? "ok" : "bad");
    o.textContent = (v >= 0 ? "Value " : "Below fair ") + pct(v, true) + (v >= 0.02 ? " \u00b7 still worth taking" : v >= -0.02 ? " \u00b7 about fair" : " \u00b7 the bookmaker keeps " + (Math.round(-v * 1000) / 10) + "p of every \u00a31");
  });
  function byStart(a, b) { return new Date(a.start) - new Date(b.start); }
  function setT(t) { return new Date(t.settledAt || t.lastStart || t.start).getTime(); }
  function bySettled(a, b) { return setT(a) - setT(b) || new Date(a.start) - new Date(b.start); } /* Owner 13 Dec 08:58: recent-results lists run in order of last settled */
  function p2Done() { return p2().filter(function (t) { return t.result !== "open"; }).sort(bySettled); }
  function isRemoved(t) { return t.meister === "removed"; }
  function closeStrip() {
    var L = BM.CLOSE || [], s = stats(L);
    var openL = L.filter(function (t) { return t.result === "open"; }).sort(byStart), done = L.filter(function (t) { return t.result !== "open"; }).sort(byStart).reverse();
    var row = function (t) { var tm = fmtTime(t.start), p = t.result === "open" ? null : profit(t);
      return '<li><span class="cm-when">' + (t.result === "open" ? tm.day + " " + tm.eat : '<span class="res ' + t.result + '"' + resTitle(t) + '>' + resTxt(t) + "</span>") + '</span><span class="cm-sel"><b>' + esc(fhSel(t)) + "</b> " + fmtOdds(t.price) + ' <small>' + esc(t.sport) + " · " + esc(t.event) + (t.edgeNote ? " · " + esc(t.edgeNote) : "") + "</small></span>" + (p == null ? "" : '<span class="num pts ' + cls(p) + '">' + pts(p) + "</span>") + "</li>"; };
    return '<section class="close-strip" id="close" aria-labelledby="h-close"><div class="cm-head"><span class="avatar close" aria-hidden="true">CM</span><div><h3 id="h-close">The Close Meister <small>tracking only</small></h3><p class="cm-sub">Near misses: selections that came within 2 points of our edge floor at two or more UK bookmakers. Notional 0.5 pt each, kept out of every total. It shows whether our floor is too strict.</p></div><p class="cm-sum">' + (L.length ? "Record <b>" + cn(s.won) + "–" + cn(s.lost) + '</b> · <b class="pts ' + cls(s.profit) + '">' + pts(s.profit) + " pts</b> · ROI " + pct(s.roi, true) + " · " + s.open + " open" : "Starts today") + "</p></div>" +
      (openL.length || done.length ? '<div class="cm-body' + (done.length ? " has-chart" : "") + '"><ul class="cm-list">' + openL.slice(0, 10).map(row).join("") + done.slice(0, 6).map(row).join("") + "</ul>" +
        /* Owner 3 Nov: test graph in the lower-right corner, shown once the first Close Meister tips settle */
        (done.length ? '<div class="cm-chart"><p class="cm-chart-h">Running profit (notional pts)</p><div data-cm-chart></div></div>' : "") + "</div>" : "") + "</section>";
  }
  function drawCloseCharts() { $$("[data-cm-chart]").forEach(function (el) { cumChart(el, BM.CLOSE || [], MCOLOR.close); }); }
  function active() { return TIPS.filter(function (t) { return !isRemoved(t); }); }
  /* Owner 5 Nov 10:34: during the test, In play and Upcoming show only Phase 2 (new-rule) tips. Phase 1 tips stay in the data, the stats, the charts and the Ledger. */
  function isP2(t) { return t.phase === 2; }
  function open() { return TIPS.filter(function (t) { return t.result === "open" && !isRemoved(t) && isP2(t) && !isRetired(t); }).sort(byStart); } /* Owner 9 Nov 08:15: retired Fine Margins tips are hidden from In play and Next tips; they still settle and count in the totals */
  /* Owner 5 Dec 23:54: four states - Upcoming, In play, Open, Results. A double is In play only while one of its legs is being played;
     between legs (a leg settled, the next not started) it sits in Open, and moves back to In play when the next leg kicks off. */
  function legLive(l) { return (!l.result || l.result === "open") && new Date(l.start) <= Date.now(); }
  function isLive(t) { if (t.result !== "open") return false; if (t.combo && t.legs) return t.legs.some(legLive); return new Date(t.start) <= Date.now(); }
  function isWaiting(t) { return t.result === "open" && !!t.combo && !!t.legs && new Date(t.start) <= Date.now() && !t.legs.some(legLive); }
  function waiting() { return open().filter(isWaiting); }
  /* Owner 6 Dec 00:00: an open double that has started shows its NEXT leg's date and time (and countdown), not the first leg's */
  function nextLegStart(t) { if (!t.combo || !t.legs || t.result !== "open" || new Date(t.start) > Date.now()) return t.start; var L = t.legs.filter(function (l) { return !l.result || l.result === "open"; }).sort(function (x, y) { return new Date(x.start) - new Date(y.start); }); return L.length ? L[0].start : t.start; }
  function upcoming() { return open().filter(function (t) { return !isLive(t) && !isWaiting(t); }); }
  function live() { return open().filter(isLive); }
  /* 23 Dec in-play fix: ONE count for "in play" everywhere (hero, In play section, menu, Now board, Today strip) = live(): singles under way
     plus doubles with a leg being played (a double counts once). Doubles between legs are "Open", not in play. Same words as the Today strip. */
  function ipWords(L) { var sg = L.filter(function (t) { return !t.combo; }).length, db = L.length - sg; return sg + (sg === 1 ? " single" : " singles") + " + " + db + (db === 1 ? " double" : " doubles"); }
  function ipCount(el, L) { if (!el) return; el.textContent = cn(L.length); var w = el.nextElementSibling; if (!w || !w.classList.contains("ip-what")) { w = document.createElement("span"); w.className = "ip-what"; el.parentNode.insertBefore(w, el.nextSibling); } w.textContent = L.length ? ipWords(L) + " in play" : ""; }
  window.BMInPlay = { words: ipWords, count: ipCount }; /* 23 Dec (review of 105): /live's heading counts bets with the same words (a double counts once) */
  /* Owner 5 Dec 23:51 + 6 Dec 00:09: a double counts on the UK day its LAST leg is played (a closed day, month or year never changes later) */
  /* Owner 18 Dec 10:50 (4): small (i) that shows one plain sentence on tap or hover */
  function ix(tip) { return ' <button type="button" class="ix" aria-label="What this means" data-tip="' + esc(tip) + '">i</button>'; }
  function tDay(t) { return t && t.combo && t.lastStart ? t.lastStart : t.start; }
  /* Owner 18 Dec 10:38: in OPEN lists a double sits on the day of its next leg to start (pre-match = leg 1), so it does not split the day;
     results and every day figure keep tDay (the last leg's UK day) */
  function listDay(t) { return t && t.result === "open" ? nextLegStart(t) : tDay(t); }
  function dayKey(iso) { return new Intl.DateTimeFormat("en-CA", { timeZone: SITE_TZ }).format(new Date(iso)); } /* Owner 20 Nov 12:43: every day boundary is the UK day */
  function ipScore(t) {
    // live scores switched off on the site 31 Oct: they only updated at each pass, so they went stale
    var race = /racing/i.test(t.sport) || t.betType === "Each way";
    /* Owner 30 Nov 18:07: doubles in play show each leg - won (with score), in play, or to come */
    if (t.combo && t.legs && t.legs.length) {
      var now = Date.now();
      var chips = t.legs.map(function (l, i) {
        var r = l.result || "open", sc = (l.score || "").replace(/\s*FT.*$/, "").replace(/\s*\(.*$/, "");
        var lbl = "Leg " + (i + 1), sel = esc(legSel(l));
        if (/won|void/.test(r)) { var w = r === "won" ? "won" : r === "half-won" ? "half won" : "void"; return '<span class="leg-chip won">\u2705 ' + lbl + " " + w + " \u00b7 " + sel + (sc ? " (" + esc(sc) + ")" : "") + "</span>"; }
        if (r === "open" && new Date(l.start).getTime() <= now) return '<span class="leg-chip live">\ud83d\udfe2 ' + lbl + " in play \u00b7 " + sel + (window.BMLive ? " " + BMLive.slot(l._k, "chip", locked(t)) : "") + "</span>";
        if (r === "open") { var lt = fmtTime(l.start); return '<span class="leg-chip soon">\u23f3 ' + lbl + " \u00b7 " + lt.eat + " UK \u00b7 " + sel + "</span>"; }
        return '<span class="leg-chip">' + lbl + " " + esc(r) + " \u00b7 " + sel + "</span>";
      }).join("");
      return '<span class="leg-chips">' + chips + '</span><span class="ip-more">Full double and published time</span>';
    }
    var fb = '<span class="ip-score none">' + (race ? "Result posted when the race is settled" : "Result posted when the match is settled") + "</span>";
    return (window.BMLive && !race ? '<span class="ip-score">' + BMLive.slot(t.id, "full", locked(t), fb) + "</span>" : fb) + '<span class="ip-more">Full tip and published time</span>';
  }
  function inPlayList(list) {
    return '<ul class="inplay-list">' + list.map(function (t) {
      var tm = fmtTime(nextLegStart(t)), lock = locked(t); /* Owner 18 Dec 16:13: a double shows the start of the leg in play, not leg 1 */
      /* Owner 6 Nov 09:47: in-play rows open to the full tip card (event, market, price, chance, published time) */
      return '<li><details><summary><span class="live-dot" aria-hidden="true"></span>' +
        '<span class="ip-time"><b>' + tm.eat + '</b> UK' + ALT(tm, "<small>", "</small>") + "</span>" +
        '<span class="ip-main"><span class="ip-sel">' + (lock ? "Pro tip · subscribers only" : selHTML(t)) + '</span><span class="ip-ev">' + esc(t.event) + " · " + esc(t.sport) + (t.comp && t.comp !== t.sport ? " · " + esc(t.comp) : "") + "</span>" + ipScore(t) + "</span>" +
        '<span class="ip-tier">' + tierPill(t) + "</span>" +
        '<span class="ip-who">' + whoTag(t.meister) + secTag(t) + "</span>" +
        '<span class="ip-num"><b>' + (lock ? "–" : fmtOdds(t.price)) + "</b>" + stakeLbl(t) + "</span></summary>" + '<div class="ip-body"><ul class="htips one">' + homeTip(t) + "</ul></div></details></li>";
    }).join("") + "</ul>";
  }
  /* Owner 12 Nov 12:45: accas in play (a leg has started, none lost, a leg still to finish) show with the in-play tips */
  function accasLive() {
    var now = Date.now();
    return (BM.ACCAS || []).filter(function (a) { return a.legs.some(function (l) { return new Date(l.start).getTime() <= now; }) && a.legs.every(function (l) { return l.result !== "lost"; }) && a.legs.some(function (l) { return !l.result || l.result === "open"; }); });
  }
  /* Owner 16 Nov 11:05 (flow): combos in play sit with the tips and accas in the one home In play section */
  function combosLive() { var now = Date.now(); return (BM.COMBOS || []).filter(function (a) { return a.legs.some(function (l) { return new Date(l.start).getTime() <= now; }) && a.legs.every(function (l) { return l.result !== "lost"; }) && a.legs.some(function (l) { return !l.result || l.result === "open"; }); }); }
  function isOCM(a) { return a.meister === "tom" || a.meister === "meister"; }
  function comboLiveRow(a) {
    var now = Date.now(), P = a.legs.reduce(function (m, l) { return m * l.price; }, 1);
    var won = a.legs.filter(function (l) { return /won|void/.test(l.result || ""); }).length, playing = a.legs.filter(function (l) { return (!l.result || l.result === "open") && new Date(l.start).getTime() <= now; }).length, toCome = a.legs.filter(function (l) { return new Date(l.start).getTime() > now; }).length;
    return '<a class="ip-acca ip-combo" href="/tips#' + esc(a.id) + '"><span class="live-dot" aria-hidden="true"></span><span class="ip-a-t"><b>' + (a.legs.length === 2 ? "Double" : "Treble") + " @ " + accaOdds(P) + '</b><small>' + won + " landed · " + playing + " in play · " + toCome + " to come · still alive</small></span>" + '<span class="badge combo' + (isOCM(a) ? " tom" : "") + '" title="' + (isOCM(a) ? "Original Combo Meister" : "Doubles Meister") + '">' + (isOCM(a) ? "OC" : "DM") + '</span><span class="ip-a-go">Every leg →</span></a>';
  }
  function accaLiveRow(a) {
    var now = Date.now(), P = a.legs.reduce(function (m, l) { return m * l.price; }, 1);
    var won = a.legs.filter(function (l) { return /won|void/.test(l.result || ""); }).length, playing = a.legs.filter(function (l) { return (!l.result || l.result === "open") && new Date(l.start).getTime() <= now; }).length, toCome = a.legs.filter(function (l) { return new Date(l.start).getTime() > now; }).length;
    return '<a class="ip-acca" href="/acca#' + esc(a.id) + '"><span class="live-dot" aria-hidden="true"></span><span class="ip-a-t"><b>' + a.legs.length + "-fold acca @ " + accaOdds(P) + '</b><small>' + won + " landed · " + playing + " in play · " + toCome + " to come · still alive</small></span>" + '<span class="badge acca" title="Acca Meister">AM</span><span class="ip-a-go">Every leg →</span></a>';
  }
  function inPlaySection(sec, el, countEl, max) {
    /* Owner 13 Nov 09:46: accas in play live on the Accas page only; home and Tips show tips in play */
    /* Owner 16 Nov 11:05 (flow): on the home page ONE In play section holds tips, combos and accas; the Tips page stays tips only */
    /* Owner 17 Nov 10:13: accas and combos in play live on the Accas and Combos pages only; home In play = tips only */
    var multi = false;
    var l = applyFilt(live()).sort(function (x, y) { return new Date(nextLegStart(y)) - new Date(nextLegStart(x)); }), /* Owner 18 Dec 16:13: newest start first, by the leg in play for doubles */ A = multi ? accasLive() : [], C = multi ? combosLive() : [];
    if (!sec) return;
    sec.hidden = !l.length && !A.length && !C.length;
    if (countEl) ipCount(countEl, l); /* 23 Dec in-play fix: count + "x singles + y doubles in play" (A and C are always empty: multi = false) */
    /* Owner 12 Nov 12:45: nothing vanishes between the off and the result; the home strip shows the first few and expands in place */
    var tipsH = l.length ? (max && l.length > max ? inPlayList(l.slice(0, max)) + '<div class="ip-rest" hidden>' + inPlayList(l.slice(max)) + '</div><button type="button" class="inplay-more ip-toggle">Show all ' + cn(l.length) + " tips in play ▾</button>" : inPlayList(l)) : "";
    var accH = A.length ? '<div class="ip-accas"><p class="ip-sub">Accas in play · ' + A.length + "</p>" + A.map(accaLiveRow).join("") + "</div>" : "";
    var cmbH = C.length ? '<div class="ip-accas ip-combos"><p class="ip-sub">Doubles in play · ' + C.length + "</p>" + C.map(comboLiveRow).join("") + "</div>" : "";
    if (multi && l.length) tipsH = '<p class="ip-sub ip-sub-tips">Tips in play · ' + cn(l.length) + "</p>" + tipsH;
    el.innerHTML = tipsH + cmbH + accH;
    var tg = el.querySelector(".ip-toggle");
    if (tg) tg.addEventListener("click", function () { var r = el.querySelector(".ip-rest"), open = r.hidden; r.hidden = !open; tg.textContent = open ? "Show fewer ▴" : "Show all " + cn(l.length) + " tips in play ▾"; });
  }
  window.BMAccaLive = { list: accasLive, row: accaLiveRow };
  function settled() { return TIPS.filter(function (t) { return t.result !== "open" && !isRetired(t); }).sort(byStart); } /* Owner 9 Nov: retired Fine Margins not listed */
  function stakeTxt(s) { return s + (s === 1 ? " pt" : " pts"); }
  function stakeLbl(t) { return t.ew ? stakeTxt(t.stake / 2) + " e/w" : stakeTxt(t.stake); }
  function stakeHTML(t) { return t.ew ? '<span class="ew-wrap">' + stakeTxt(t.stake / 2) + '<small class="ew-under">e/w</small></span>' : stakeTxt(t.stake); }

  /* ---------- shared bits ---------- */
  /* Owner 20 Nov 09:34: NCM is the product we sell, so NCM tips say NCM Free / NCM Pro; TOM tips stay Free */
  function tierWord(t) { var w = t.tier === "pro" ? "Pro" : "Free"; return t.meister === "cruncher" ? "Number Cruncher \u00b7 " + w : t.meister === "ncmr" ? "Racing \u00b7 " + w : t.meister === "ncmp" ? "Premium \u00b7 " + w : t.meister === "combo" ? "Doubles \u00b7 " + w : w; } /* Owner 14 Dec 11:54: plain labels, no NCM/DM codes on badges */
  /* Owner 18 Dec 10:17: every tier pill one size - the Free/Pro word sits in a box as wide as "Free", so Pro and Free pills match in any font */
  function tierWordHTML(t) { var w = tierWord(t), i = w.lastIndexOf(" "); return '<span class="tl">' + (i < 0 ? '<span class="tw"><b>' + w + "</b></span>" : w.slice(0, i + 1) + '<span class="tw"><b>' + w.slice(i + 1) + "</b></span>") + "</span>"; }
  function tierPills(t) {
    var h = '<span class="tier ' + t.tier + (t.meister === "cruncher" ? " ncm" : t.meister === "ncmr" ? " ncmr" : t.meister === "ncmp" ? " ncmp" : t.meister === "combo" ? " combo" : "") + '">' + miniShield() + tierWordHTML(t) + "</span>";
    if (false && t.nap) h += ' <span class="tier nap">' + miniShield() + "NAP</span>";
    if (t.botd) h += ' <span class="tier botd" title="Bet of the Day: our pick of the day, staked at 2 points">' + miniShield() + "Bet of the Day</span>"; /* Owner 5 Dec 15:22 */
    if (false && t.humanNap) h += ' <span class="tier hnap">' + miniShield() + "NAP \u00b7 TOM</span>";
    if (false && isPremium(t)) h += ' <span class="tier premium" title="A Premium League tip: top European leagues, UEFA cups and international tournaments">' + miniShield() + "Premium League</span>"; /* Owner 20 Nov 20:14: Premium League tag, own colour, added on top of every other tag */ /* Owner 19 Nov 10:51: The Original Meister's own NAP, own label and colour */
    if (t.value) h += ' <span class="tier value">' + miniShield() + "Best Value</span>";
    if (t.special) h += ' <span class="tier special">' + miniShield() + "Meister Special</span>";
    if (t.proPick) h += ' <span class="tier propick">' + miniShield() + "Pro Pick</span>";
    if (t.tag) h += ' <span class="tier tag">' + esc(t.tag) + "</span>";
    return h;
  }
  function extraTags(t) {
    var h = "";
    if (false && t.nap) h += '<span class="mini-tag nap">NAP</span>';
    if (false && t.humanNap) h += '<span class="mini-tag hnap" title="The Original Meister\u2019s own NAP of the day: picked by The Original Meister, no AI input; stats added after publication">NAP \u00b7 TOM</span>';
    if (false && isPremium(t)) h += '<span class="mini-tag premium" title="Premium League: top European leagues, UEFA cups and international tournaments">Premium League</span>';
    /* Owner 20 Nov 17:45: TOM is TOM, no separate Human tag (AHT, the AI Hybrid TOM, is retired) */
    if (t.value) h += '<span class="mini-tag value">Best Value</span>';
    if (t.special) h += '<span class="mini-tag special">Meister Special</span>';
    if (t.proPick) h += '<span class="mini-tag propick" title="One of the day\u2019s five Pro Picks (Pro only; never a NAP or Special)">Pro Pick</span>';
    if (t.ownerAgrees) h += '<span class="mini-tag agree" title="The Original Meister backs this tip too: the human and the maths agree">TOM agrees</span>';
    if (t.draft) h += '<span class="mini-tag plain" title="The Original Meister took this from the stats draft">Stats draft</span>';
    if (t.postponed && t.result === "open") h += '<span class="mini-tag postponed">' + (t.originalStart ? "Rescheduled" : "Postponed") + "</span>";
    if (isRemoved(t)) h += '<span class="mini-tag removed">The Drift Meister</span>';
    if (t.shortened && !isRemoved(t)) h += '<span class="mini-tag shortened" title="The price shortened after we tipped it and the exchanges still rate the published price as value">Shortened</span>';
    if (t.liquidity === "thin" && t.result === "open" && !isRemoved(t)) h += '<span class="mini-tag thin" title="Only small stakes are likely to be matched or accepted">Small stakes</span>';
    var e = edgeOf(t), tag = t.tag || (e != null && e > -0.02 && e < 0.02 && t.meister !== "ncmp" ? "Fair price" : ""); /* Owner 25 Nov: NCMP small edges are positive edges, never tagged Fair price */
    /* Owner 5 Dec 10:40: each-way tips - the fair price is in ONE part of the bet; say which part carries the edge instead of a blanket "Fair price" */
    if (!t.tag && tag === "Fair price" && t.ew && t.probPlace && t.prob) {
      var we = t.prob * t.price - 1, pe = t.probPlace * (1 + (t.price - 1) * t.ew.frac) - 1;
      var pc = function (x) { return (x >= 0 ? "+" : "−") + Math.abs(x * 100).toFixed(1) + "%"; };
      tag = "Win part " + pc(we) + " · place part " + pc(pe);
    }
    if (tag) h += '<span class="mini-tag plain">' + esc(tag) + "</span>";
    return h;
  }
  /* Owner 29 Dec 01:48: a first-half bet must say plainly it settles on the HALF-TIME score - selection label and How it settles */
  function fhSel(t) { var x = (t && (t.selection || t.sel)) || ""; return t && !t.combo && isFH((t.market || "") + " " + (t.betType || ""), x) && !/(1st|first)[ -]half/i.test(x) ? x + " (1st half)" : x; }
  function legSel(l) { var x = (l && l.sel) || ""; return isFH(l && l.market, x) && !/(1st|first)[ -]half/i.test(x) ? x + " (1st half)" : x; }
    function isFH(mk, sel) { return /(1st|first)[ -]half/i.test((mk || "") + " " + (sel || "")); }
  var _hcpExpFH = hcpExp;
  hcpExp = function (t) { var h = _hcpExpFH(t); return h && t && isFH((t.market || "") + " " + (t.betType || ""), t.selection) ? h.replace('<b class="hx-h">How it settles</b>', '<b class="hx-h">How it settles - on the HALF-TIME score only</b>') : h; };
  function selHTML(t) {
    return selHTML0(t);
  }
  function selHTML0(t) {
    return (t.cloth ? '<span class="cloth" title="Saddle-cloth number' + (t.draw ? ", drawn " + t.draw : "") + '">' + t.cloth + "</span>" : "") + esc(fhSel(t)) + (t.draw ? ' <span class="draw-no">(draw ' + t.draw + ")</span>" : "");
  }
  /* Owner 20 Nov 09:24: Free v Pro compares NCM only (The Original Meister is always free and has his own boxes); labels NCM Free / NCM Pro. Totals unchanged. */
  function isNF(t) { return t.tier === "free" && t.meister === "cruncher"; }
  function isNP(t) { return t.tier === "pro" && t.meister === "cruncher"; }
  /* Owner 12 Dec 13:52: 'Value pick' pill (new colour) on single tips priced 3.00+ with our fair chance under 35% - priced above its real chance, expected to lose more often than win */
  function isValuePick(t) { var p = parseFloat(t.price), c = parseFloat(t.chance != null ? t.chance : (t.prob != null ? t.prob : t.fairChance)); if (!(c > 0) && t.fair) c = 1 / parseFloat(t.fair); if (!(c > 0) && t.minPrice) c = 1 / parseFloat(t.minPrice); return t.type !== "Combo" && t.meister !== "combo" && !t.legs && p >= 3 && c > 0 && c < 0.35; }
  function tierPill(t) { return '<span class="tier ' + t.tier + (t.meister === "cruncher" ? " ncm" : t.meister === "ncmr" ? " ncmr" : t.meister === "ncmp" ? " ncmp" : t.meister === "combo" ? " combo" : "") + '">' + miniShield() + tierWordHTML(t) + "</span>" + (isValuePick(t) ? ' <span class="tier valuepick" title="Value pick: priced above its real chance, but expect it to lose more often than win">' + miniShield() + "Value pick</span>" : "") + (t.botd ? ' <span class="tier botd" title="Bet of the Day: our pick of the day, staked at 2 points">' + miniShield() + "Bet of the Day</span>" : ""); } /* Owner 5 Dec 15:22: Bet of the Day pill (a box comes later) */
  /* Owner 5 Nov 10:42: show the Meister section (e.g. TOMT) and the sport clearly on every tip since 5 November */
  var SEC_SPORT = { F: "Football", R: "Racing", T: "Tennis", B: "Basketball", U: "US sports", O: "Other sports", E: "eSports" };
  var SEC_PRE = { combo: "CM", ncmp: "NCMP", tomret: "TOM", ncmrold: "NCMROLD", tomold: "AHT", meister: "TOM", cruncher: "NCM", ncmr: "NCM", margins: "FMM" };
  function secOf(t) {
    if (t.section) return t.section;
    if (!SEC_PRE[t.meister]) return "";
    var k = t.sport === "Football" ? "F" : t.sport === "Horse racing" ? "R" : t.sport === "Tennis" ? "T" : t.sport === "Basketball" ? "B" : /(^|\u00b7 )(NBA|NHL|NFL|MLB|NCAA|WNBA)/.test(t.comp || "") ? "U" : "O"; /* Owner 7 Nov 08:49: US sports is its own category */
    return SEC_PRE[t.meister] + k;
  }
  /* Owner 29 Nov 15:30: country tag on EVERY horse (UK / IRE / FR); neutral grey like the sport tags. t.country is set at publish
     from the racecard region; older tips are worked out from the course. */
  var IRE_COURSES = /^(fairyhouse|punchestown|leopardstown|navan|naas|cork|limerick|gowran|thurles|clonmel|down royal|downpatrick|dundalk|tipperary|wexford|tramore|galway|listowel|killarney|ballinrobe|bellewstown|curragh|the curragh|roscommon|sligo|kilbeggan|laytown)/i;
  var FR_COURSES = /^(auteuil|longchamp|chantilly|deauville|saint-cloud|st cloud|pau|compiegne|fontainebleau|vincennes|lyon|cagnes|toulouse|marseille|enghien|clairefontaine|strasbourg|maisons-laffitte|le lion|angers|nantes|bordeaux|vichy|dax|chateaubriant|craon|mauquenchy|pornichet|salon)/i;
  function ctryOf(t) {
    if (!t || !/racing/i.test(t.sport || "")) return "";
    if (t.country) return t.country;
    var c = String(t.comp || t.event || "").trim();
    return IRE_COURSES.test(c) ? "Ireland" : FR_COURSES.test(c) || /\(FR\)/.test(c) ? "France" : "UK";
  }
  var SPORT_HUB = { "Football": "/football-tips", "Tennis": "/tennis-tips", "Basketball": "/basketball-tips", "Ice hockey": "/ice-hockey-tips", "American football": "/nfl-tips", "Esports": "/esports-tips" }; /* 1 Jan (audit I1): ice hockey back */ /* 23 Dec (draft, sports_2312): dropped sports (racing, ice hockey, darts, snooker) no longer link to a sport page - those URLs redirect to /tips */ /* Owner 23 Dec (draft): eSports page */
  function sportHub(t) { return SPORT_HUB[t.sport] || ""; }
  function ctryTag(t) { var c = ctryOf(t); if (!c) return ""; var k = c === "Ireland" ? "IRE" : c === "France" ? "FR" : "UK"; return '<span class="sec-tag ctry" title="Racing in ' + esc(c) + '"><b>' + k + "</b></span>"; }
  function secTag(t) {
    if (t.phase !== 2) return "";
    var c = secOf(t); if (!c) return "";
    var k = t.sport === "Esports" ? "E" : c.slice(-1);
    var hub = t.combo ? "" : sportHub(t); /* Owner 30 Nov 22:21: the sport tag links to that sport's page */
    return (hub ? '<a class="sec-tag sec-link sec-' + k + '" href="' + hub + '" title="All our ' + esc((t.sport || "").toLowerCase()) + ' tips and record">' : '<span class="sec-tag sec-' + k + '" title="' + esc(c) + ": " + esc(meisterById(t.meister).name) + ", " + (t.combo && t.sport === "Mixed" ? "Mixed" : SEC_SPORT[k]) + '">') + (window.BM_PUBLIC ? "" : "<b>" + esc(c) + "</b>") + (hub ? esc(t.sport === "American football" ? "NFL" : t.sport === "Horse racing" ? "Racing" : t.sport) : t.combo && t.sport === "Mixed" ? "Mixed" : SEC_SPORT[k]) + (hub ? "</a>" : "</span>") /* 23 Dec sweep fix (M1): mixed doubles say "Mixed", not "Other sports" */ + (t.usTag ? '<span class="sec-tag sec-U us-tag" title="Also counts as a US game"><b>US</b></span>' : "") + ctryTag(t);
  }
  function whoTag(id) {
    var m = meisterById(id);
    return '<a class="who" href="/meisters#' + m.id + '"><span class="badge ' + m.id + '">' + esc(m.initials) + "</span>" + esc(m.short || m.name) + "</a>";
  }
  function locked(t) { return t.tier === "pro" && t.result === "open" && !isRemoved(t) && !hasAccess(t.meister); }
  function shareText(t) {
    var base = locked(t) ? "New BetMeisters Pro tip: " + t.event : "BetMeisters tip: " + (t.cloth ? "No. " + t.cloth + " " : "") + t.selection + " (" + t.event + ") @ " + fmtOdds(t.price);
    return base + (SITE.url ? " " + SITE.url : "");
  }
  function shareButtons(text, light) {
    var e = encodeURIComponent(text);
    return '<div class="share">' +
      '<a class="share-btn" href="https://wa.me/?text=' + e + '" target="_blank" rel="noopener">' + ICON.wa + "WhatsApp</a>" +
      '<a class="share-btn" href="https://twitter.com/intent/tweet?text=' + e + '" target="_blank" rel="noopener">' + ICON.x + "Post on X</a>" +
      '<button type="button" class="share-btn" data-copy="' + esc(text) + '">' + ICON.link + "Copy</button></div>";
  }
  function toast(msg) {
    var el = document.createElement("div"); el.className = "toast"; el.setAttribute("role", "status"); el.textContent = msg;
    document.body.appendChild(el); setTimeout(function () { el.remove(); }, 2200);
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-copy]"); if (!b) return;
    var text = b.getAttribute("data-copy");
    var done = function () { toast("Copied to clipboard"); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text) ? done() : toast("Copy not available here"); });
    } else { fallbackCopy(text) ? done() : toast("Copy not available here"); }
  });
  function fallbackCopy(text) {
    try { var ta = document.createElement("textarea"); ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0"; document.body.appendChild(ta); ta.select(); var ok = document.execCommand("copy"); ta.remove(); return ok; } catch (e) { return false; }
  }

  function edgeLine(t) {
    if (!t.prob) return "";
    var e = edgeOf(t);
    var tg = !!t.tomMethod; /* Owner 24 Nov 10:54: TOM data-assisted picks show TOM's own chance and edge, with the public market chance beside them */
    var mid = t.ew && t.probPlace ? '<div><dt>Place</dt><dd>' + pct(t.probPlace) + "</dd></div>" : '<div><dt>Bookmaker</dt><dd>' + pct(1 / t.price) + "</dd></div>";
    return '<div class="tip-numbers"><dl class="edge-line"><div><dt>' + (t.ew ? "Win" : "Chance") + '</dt><dd>' + pct(t.prob) + "</dd></div>" + mid + '<div><dt>' + "Edge" + '</dt><dd class="pts ' + cls(e) + '">' + pct(e, true) + "</dd></div></dl>" +
      (t.minPrice ? '<p class="tip-market tip-take">Take ' + fmtOdds(t.minPrice) + " or bigger</p>" : '<p class="tip-market tip-take">&nbsp;</p>') + exchLine(t) + "</div>";
  }
  function exchLine(t) {
    if (t.result !== "open" || isRemoved(t)) return "";
    if (t.tomMethod) return '<details class="tip-market exch-line tom-how"><summary style="font-size:11.5px !important;font-weight:400;color:inherit;padding:0;min-height:0">How TOM priced it</summary>Chance and edge are TOM\u2019s own: the public market chance (' + pct(t.mktProb) + ') plus his grade ' + esc(t.tomGrade || "") + " (" + (t.tomPoints >= 0 ? "+" : "") + t.tomPoints + " pts). Best price checked on Oddschecker.</details>";
    var lq = { deep: "Big stakes usually fine", medium: "Medium stakes", thin: "Small stakes only" }[t.liquidity] || "";
    if (t.exch) {
      var at = fmtTime(t.exch.at);
      return '<p class="tip-market exch-line"><b>Exchange:</b> ' + fmtOdds(t.exch.price) + " on the exchange · £" + Number(t.exch.avail).toLocaleString("en-GB") + " available at " + at.eat + " UK" + (lq ? ' · <span class="lq ' + t.liquidity + '">' + lq + "</span>" : "") + "</p>";
    }
    /* Owner 5 Nov 16:51: every open tip shows an Exchange line (keeps the cards aligned and says where the chance comes from) */
    var lqS = lq ? ' · <span class="lq ' + t.liquidity + '">' + lq + "</span>" : "";
    if (t.fairSrc === "Exchanges") return '<p class="tip-market exch-line"><b>Exchange:</b> chance from the exchanges; bet at the bookmaker price' + lqS + "</p>";
    /* Owner 9 Nov 14:16: checked on Betfair Exchange via the sharp market; exchNone = no current exchange price for this market */
    if (t.exchNone) return '<p class="tip-market exch-line"><b>Exchange:</b> no current exchange price; chance from ' + esc(t.fairSrc ? "the sharp market" : "the bookmakers") /* integration 23 Dec: no bookmaker names on tip cards */ + ", bookmakers only" + lqS + "</p>";
    if (t.fairSrc) return '<p class="tip-market exch-line"><b>Exchange:</b> not checked; chance from the sharp market, bookmakers only' /* integration 23 Dec: fairSrc named a bookmaker */ + lqS + "</p>";
    return '<p class="tip-market exch-line"><b>Exchange:</b> no exchange market, bookmakers only' + lqS + "</p>";
  }
  /* ---------- tip card ---------- */
  function removedLine(t) {
    if (t.shortened && !isRemoved(t)) { var sh = t.shortened, st = sh.at ? fmtTime(sh.at) : null;
      return '<p class="removed-note shortened-note">Shortened' + (st ? " by " + st.day + " " + st.eat + " UK" : "") + ": now " + fmtOdds(sh.price) + ", tipped at " + fmtOdds(t.price) + ". The exchanges make the chance " + (sh.chance * 100).toFixed(1) + "%, so the published price still has an edge of " + (sh.edgeAtPublished >= 0 ? "+" : "") + (sh.edgeAtPublished * 100).toFixed(1) + "%. The market agrees with this tip. Settled at the published price.</p>"; }
    if (!isRemoved(t)) return "";
    var by = t.from ? meisterById(t.from) : null, rt = t.removedAt ? fmtTime(t.removedAt) : null;
    return '<p class="removed-note">' + (t.driftKind === "shortened" ? "Price shortened (old rule, to 1 Nov): withdrawn and moved to The Drift Meister" : "Price drifted: moved to The Drift Meister") + (rt ? " " + rt.day + " " + rt.eat + " UK" : "") + (t.removedPrice ? " at " + fmtOdds(t.removedPrice) : "") +
      (t.removedEdge != null ? " (edge " + (t.removedEdge >= 0 ? "+" : "") + (t.removedEdge * 100).toFixed(1) + "%)" : "") + (t.removedReason ? ". " + esc(t.removedReason) : "") +
      (by ? ". Originally " + esc(by.short || by.name) + "." : ".") + " Still settled at the published price.</p>";
  }
  function tipCard(t) {
    var tm = fmtTime(t.start), lock = locked(t);
    var body = lock
      ? '<p class="tip-event">' + esc(t.event) + "</p>" +
        '<div class="tip-locked">' + ICON.lock + '<p>Pro tip from ' + esc(meisterById(t.meister).name) + '. <a href="/pro" data-join>Subscribe</a> to this Meister or get Full Meister Access to see it.</p></div>'
      : '<h3 class="tip-sel">' + selHTML(t) + '</h3>' + (t.combo && t.legs ? comboLegsHTML(t) : '<p class="tip-event">' + esc(t.event) + '</p>') + '<p class="tip-market">' + esc(t.market) + hcpExp(t) + (t.ew ? " (" + (t.stake / 2) + " pts each way = " + stakeTxt(t.stake) + " total)" : "") + "" /* integration 23 Dec: no bookmaker names on tip cards (was best at <bookie>) */ + "</p>" + (oop(t) && t.result === "open" ? '<p class="tip-market oop-note">Order of play: the start is a "not before" time and often runs later.</p>' : "") + edgeLine(t) + vcTip(t) + removedLine(t);
    var first = t.result === "open"
      ? "<div><dt>" + (oop(t) ? "Not before" : "Start UK") + "</dt><dd>" + tm.eat + "</dd></div>"
      : '<div><dt>Result</dt><dd><span class="res ' + t.result + '"' + resTitle(t) + '>' + resTxt(t) + "</span></dd></div>";
    var third = t.result === "open"
      ? (t.ew ? '<div class="meta-ew"><dt>Stake</dt><dd><span class="ew-wrap">' + stakeTxt(t.stake / 2) + '<small class="ew-under">e/w</small></span></dd></div>' : "<div><dt>Stake</dt><dd>" + stakeTxt(t.stake) + "</dd></div>")
      : '<div><dt>P/L</dt><dd class="pts ' + cls(profit(t)) + '">' + pts(profit(t)) + "</dd></div>";
    var foot = t.result === "open"
      ? '<span class="countdown" data-countdown="' + t.id + '">' + countdown(t) + "</span>"
      : "<span>" + tm.day + " · " + tm.eat + " UK</span>";
    return '<article class="tip" data-tier="' + t.tier + '">' +
      '<div class="tip-head">' + tierPill(t) + whoTag(t.meister) + "</div>" +
      '<div class="tip-body"><div class="tip-chips">' + secTag(t) + '<span class="chip">' + esc(t.sport) + (t.comp && t.comp !== t.sport ? " · " + esc(t.comp) : "") + "</span>" + '<span class="tip-tags">' + extraTags(t) + "</span></div>" + body + "</div>" +
      '<dl class="tip-meta" style="margin:0">' + first +
      "<div><dt>Price</dt><dd>" + (lock ? "–" : fmtOdds(t.price)) + "</dd></div>" + third + "</dl>" +
      '<div class="tip-foot">' + foot + "<span>" + tm.day + " · " + (tm.uk ? tm.uk + " " + ALT_LBL : tm.eat + " UK") + "</span></div>" + pubLine(t) + "</article>";
  }
  /* Owner 6 Nov 09:33: the published time matters, so every tip shows when it went up and how far ahead of the start */
  function leadH(t) { return t.published ? (new Date(t.start) - new Date(t.published)) / 3600000 : null; }
  function leadTxt(h) { if (h == null) return ""; if (h < 1) return Math.round(h * 60) + " min"; if (h < 48) return (Math.round(h * 10) / 10) + " h"; return Math.round(h / 24) + " days"; }
  function pubLine(t) {
    if (!t.published) return "";
    var p = fmtTime(t.published);
    return '<p class="tip-pub">Published ' + p.day + " · " + p.eat + " UK · " + leadTxt(leadH(t)) + " before the start</p>";
  }

  /* ---------- scorecards ---------- */
  function clvLine(list) {
    var c = list.filter(function (t) { return typeof t.close === "number" && t.result !== "open" && t.result !== "void"; });
    if (!c.length) return "";
    var beat = c.filter(function (t) { return t.close < t.price; }), pb = 0;
    beat.forEach(function (t) { pb += profit(t); });
    return '<p class="clv-line"><b>Beat the starting / closing price on ' + cn(beat.length) + " of " + cn(c.length) + "</b> settled tips (" + Math.round(beat.length / c.length * 100) + "%), worth " + pts(pb) + " pts at the published price. Get on early for the best odds.</p>";
  }
  /* Owner 14 Nov 10:29: CLV is THE measure from now. CLV = published price x Pinnacle's closing fair chance - 1 (the edge still there at the off).
     Counted only where the close is matched to the same market; anything beyond +/-30% is treated as a mismatched market and left out. Racing is v SP, shown separately. */
  function clvOf(t) { return typeof t.clv === "number" && Math.abs(t.clv) <= 0.3 ? t.clv : null; }
  function clvStats(list) { var c = list.filter(function (t) { return t.result !== "void" && clvOf(t) != null; }), sum = 0, beat = 0; c.forEach(function (t) { sum += clvOf(t); if (clvOf(t) > 0) beat++; }); return { n: c.length, avg: c.length ? sum / c.length : null, beat: c.length ? beat / c.length : null }; }
  function clvTxt(v) { return v == null ? "\u2013" : (v >= 0 ? "+" : "\u2212") + Math.abs(v * 100).toFixed(1) + "%"; }
  /* Owner 14 Nov 10:29: PREMIUM LEAGUES = senior men's football in the big European leagues, the three UEFA club competitions and the major international tournaments and their qualifiers (no friendlies, no youth, no women's) */
  var PREM_DOM = /^(England[ \u00b7-]+(Premier League|Championship)$|Spain[ \u00b7-]+La ?Liga$|Italy[ \u00b7-]+Serie A$|Germany[ \u00b7-]+Bundesliga$|France[ \u00b7-]+Ligue 1$|Portugal[ \u00b7-]+(Primeira Liga|Liga Portugal)$|Netherlands[ \u00b7-]+Eredivisie$|Scotland[ \u00b7-]+Premiership$)/i;
  var PREM_EU = /^(International Clubs[ \u00b7-]+)?(UEFA[ \u00b7-]+)?(UEFA )?(Champions League|Europa League|Conference League|Europa Conference League)\b/i;
  var PREM_INT = /^International[ \u00b7-]+(UEFA Nations League|CONCACAF Nations League|World Cup|FIFA World Cup|European Championship|Euro 20|Africa Cup of Nations|Copa Am|Asian Cup|AFC Asian Cup|Gold Cup)/i;
  /* Owner 20 Nov 10:45: Premium Leagues widened for NEW picks only (published from 20 Nov 10:45): EFL League One/Two, Belgian Pro League, Turkish Super Lig;
     major domestic cups (FA Cup, Copa del Rey, Coupe de France, DFB-Pokal, Coppa Italia) from the last 32 are flagged per tip (premium: true). Older tips keep the old list. */
  var PREM_NEW = /^(England[ \u00b7-]+(League One|League Two)$|Belgium[ \u00b7-]+(Pro League|Jupiler Pro League|First Division A)$|Turkey[ \u00b7-]+(Super Lig|S\u00fcper Lig)$)/i;
  function isPremium(t) { if (typeof t.premium === "boolean") return t.premium; var c = t.comp || ""; if (!/football/i.test(t.sport || "") || /women|u1\d|u2\d|youth|friendl|reserve/i.test(c + " " + (t.event || ""))) return false; return PREM_DOM.test(c) || PREM_EU.test(c) || PREM_INT.test(c) || (String(t.published || "") >= "2026-11-20T10:45" && PREM_NEW.test(c)); }
  function scoreCard(name, list, opts) {
    opts = opts || {};
    var s = stats(list), recent = list.filter(function (t) { return t.result !== "open"; }).sort(bySettled).slice(-12);
    var head = '<span class="score-mark' + (opts.tier ? " " + opts.tier : " all") + '" aria-hidden="true">' + shield(opts.color || (opts.tier ? TIER_COLOR[opts.tier] : TIER_COLOR.pro)) + "</span>";
    var title = '<div class="score-title"><h3 class="score-name' + (name.length > 12 ? " long" : "") + '">' + esc(name) + (opts.tag ? ' <span class="score-tag" title="' + esc(opts.tagTitle || "") + '">' + esc(opts.tag) + "</span>" : "") + "</h3>" + (opts.sub ? '<p class="score-sub">' + esc(opts.sub) + "</p>" : "") + "</div>";
    if (!list.length) {
      var none = name === "NAP" ? "No NAPs yet" : name.indexOf(" · ") > 0 ? "No tips yet" : "No " + name + " tips yet";
      return '<section class="score empty-score' + (opts.all ? " all" : "") + '" aria-label="' + esc(name) + ' scorecard">' +
        '<div class="score-top">' + title + head + "</div>" +
        '<p class="score-empty">' + none + "</p>" +
        '<p class="score-why">' + (name === "NAP" ? "One a day, always Pro." : "The record starts with the first tip.") + "</p>" +
        "<div></div><p class=\"score-note\">0 open · 0 void</p></section>";
    }
    return '<section class="score' + (opts.all ? " all" : "") + '" style="--sc:' + (opts.color || (opts.tier ? TIER_COLOR[opts.tier] : TIER_COLOR.pro)) + '" aria-label="' + esc(name) + ' scorecard">' +
      '<div class="score-top">' + title + head + "</div>" +
      '<p class="score-big pts ' + cls(s.profit) + '">' + pts(s.profit) + "<small>pts</small></p>" +
      '<dl class="kv"><div><dt>Won–Lost</dt><dd>' + cn(s.won) + "–" + cn(s.lost) + "</dd></div><div><dt>ROI</dt><dd>" + pct(s.roi, true) + "</dd></div><div><dt>Strike</dt><dd>" + pct(s.strike) + "</dd></div><div><dt>CLV</dt><dd>" + (function () { var c = clvStats(list); return c.n ? '<span class="pts ' + cls(c.avg) + '">' + clvTxt(c.avg) + "</span> <small>(" + cn(c.n) + ")</small>" : "\u2013"; })() + "</dd></div></dl>" +
      '<div class="wl-wrap"><div class="wl" aria-label="Last 12 results, oldest on the left, latest on the right">' + (recent.length ? recent.map(function (t, i) { return '<i class="' + t.result + (i === recent.length - 1 ? " latest" : "") + '" title="' + esc(fhSel(t)) + ": " + resTxt(t) + " (" + fmtTime(t.start).day + ')"></i>'; }).join("") + '</div><div class="wl-key"><span>latest &rarr;</span></div>' : '<span class="score-note">No settled tips yet</span></div>') + "</div>" +
      '<p class="score-note">' + s.open + " open · " + s.void + " void</p>" +
      "</section>";
  }
  var REC_KEY = '<p class="rec-key"><b>Won–Lost</b> counts settled tips: 2–1 means two winners and one loser. An each-way tip that only places counts as lost, even though it can still return points. Voids and tips still to run are not counted. <b>ROI</b> is points won or lost ÷ points staked. <b>Strike</b> is the share of settled tips that won.</p>';
  function tierScores(list) {
    return '<div class="score-grid">' +
      scoreCard("All tips", list, { all: true, sub: "Every tier" }) +
      scoreCard("Number Cruncher Free", list.filter(isNF), { tier: "free", color: NCM_FREE }) +
      scoreCard("Number Cruncher Pro", list.filter(isNP), { tier: "pro", color: NCM_PRO }) +
      scoreCard("Best Value", list.filter(function (t) { return t.value; }), { tier: "value" }) + "</div>" + REC_KEY;
  }

  var boardMM = load("boardmm", "without");
  function scoreBoard(el) {
    var withMM = boardMM === "with", base = withMM ? withAll() : active();
    var mm = TIPS.filter(isRemoved);
    var lab = function (f) { return base.filter(f); };
    var segBtn = function (v, txt) { return '<button type="button" data-boardmm="' + v + '" aria-pressed="' + (boardMM === v) + '">' + txt + "</button>"; };
    el.innerHTML =
      '<h3 class="board-h">Totals</h3>' +
      '<div class="score-grid g3 g2">' +
        scoreCard("With The Drift and Close Meisters", withAll(), { all: true, sub: "Every tip, including The Drift Meister (tips we withdrew when the price drifted) and The Close Meister (near misses, notional 0.5 pt)" }) +
        scoreCard("Without The Drift and Close Meisters", active(), { all: true, sub: "The main record: The Original, Number Cruncher and Fine Margins Meisters" }) +
      "</div>" +
      '<div class="board-bar"><h3 class="board-h">By label</h3><span class="board-seg"><span class="seg-label">The Drift and Close Meisters</span><span class="seg seg-light" role="group">' + segBtn("without", "Without") + segBtn("with", "With") + "</span></span></div>" +
      '<div class="score-grid">' +
        scoreCard("Number Cruncher Free", lab(isNF), { tier: "free", color: NCM_FREE, sub: withMM ? "With The Drift and Close Meisters" : "Without The Drift and Close Meisters" }) +
        scoreCard("Number Cruncher Pro", lab(isNP), { tier: "pro", color: NCM_PRO, sub: withMM ? "With The Drift and Close Meisters" : "Without The Drift and Close Meisters" }) +
        scoreCard("Best Value", lab(function (t) { return t.value; }), { tier: "value", sub: withMM ? "With The Drift and Close Meisters" : "Without The Drift and Close Meisters" }) +
        scoreCard("Meister Special", lab(function (t) { return t.special; }), { tier: "special", sub: "Highest edge, from any Meister" }) +
      "</div>" +
      '<h3 class="board-h">By Meister</h3>' +
      '<div class="score-grid g5">' + MEISTERS.map(function (m) {
        return scoreCard(MSHORT[m.id] || m.name, TIPS.filter(function (t) { return t.meister === m.id; }), { color: MCOLOR[m.id], sub: MSUB[m.id] });
      }).join("") + scoreCard(MSHORT.close, BM.CLOSE || [], { color: MCOLOR.close, sub: "Near misses, notional 0.5 pt" }) + "</div>" + REC_KEY;
    $$("[data-boardmm]", el).forEach(function (b) { b.addEventListener("click", function () { boardMM = b.getAttribute("data-boardmm"); save("boardmm", boardMM); scoreBoard(el); }); });
  }
  function meisterCharts(el) {
    var ms = MEISTERS.concat([CM]), src = function (id) { return id === "close" ? (BM.CLOSE || []) : TIPS.filter(function (t) { return t.meister === id; }); };
    /* Owner 3 Nov: row 1 The Original Meister; row 2 Number Cruncher + Fine Margins; row 3 The Drift + The Close Meister */
    el.innerHTML = '<div class="chart-grid five">' + ms.map(function (m) {
      return '<div class="panel mchart"><div class="mchart-h"><span class="mdot" style="background:' + MCOLOR[m.id] + '"></span><h3>' + esc(m.name) + (m.id === "close" ? ' <small class="mchart-note">tracking only, from 3 Nov</small>' : "") + '</h3></div><div class="mc" data-mc="' + m.id + '"></div></div>';
    }).join("") + "</div>";
    ms.forEach(function (m) { cumChart($('[data-mc="' + m.id + '"]', el), src(m.id), MCOLOR[m.id]); });
    var cmEl = $('[data-mc="close"]', el), cmS = stats(BM.CLOSE || []);
    if (cmEl && !cmS.settled && !cmS.void) cmEl.innerHTML = '<p class="empty">0.00 pts so far · ' + cmS.open + ' open. The line starts with the first settled Close Meister tip (tracking began 3 Nov).</p>';
  }
  function totalsChart(el) {
    multiChart(el, [
      { name: "Total with The Drift and Close Meisters", color: "#7A8396", dash: "6 4", test: function () { return true; } },
      { name: "Total without The Drift and Close Meisters", color: "var(--chart-line)", test: function (t) { return !isRemoved(t) && t.meister !== "close"; } }
    ], withAll());
  }
  function allMeistersChart(el) {
    multiChart(el, MEISTERS.map(function (m) { return { name: MSHORT[m.id], color: MCOLOR[m.id], test: function (t) { return t.meister === m.id; } }; })
      .concat([{ name: MSHORT.close, color: MCOLOR.close, from: CM_FROM, test: function (t) { return t.meister === "close"; } }]), withAll());
  }
  /* Owner 31 Dec 21:00 (281): year switch (All time / 2026 / 2027 so far) on the running-profit charts of Performance and Meisters. Year = UK day of the tip (tDay; a double = its last leg), same as the homepage hero (280). Display only. */
  /* 282 (Owner 31 Dec 21:06): "Last 30 days" option = tips whose UK day is within the last 30 UK days, today included (current form) */
  function yrMatch(t, yr) { if (yr === "all") return true; var k = dayKey(tDay(t)); if (yr === "30") return k >= dayKey(Date.now() - 29 * 864e5); return k.slice(0, 4) === yr; }
  function yearTabsOn(el) { var pg = document.body && document.body.getAttribute("data-page"); return !!el && (pg === "performance" || pg === "meisters") && !el.hasAttribute("data-noyears"); }
  function yearTabs(el) {
    var y = el.__bmYear || "all";
    return '<div class="yr-tabs" role="group" aria-label="Period">' + [["all", "All time"], ["2026", "2026"], ["2027", "2027 so far"], ["30", "Last 30 days"]].map(function (o) { return '<button type="button" class="yr-tab' + (o[0] === y ? " on" : "") + '" data-yr="' + o[0] + '" aria-pressed="' + (o[0] === y) + '">' + o[1] + "</button>"; }).join("") + "</div>";
  }
  function yearWire(el, series, pool) {
    $$(".yr-tab", el).forEach(function (b) { b.addEventListener("click", function () { el.__bmYear = b.getAttribute("data-yr"); multiChart(el, series, pool); }); });
  }
  function multiChart(el, series, pool) {
    if (!el) return;
    var yrOn = yearTabsOn(el), yr = el.__bmYear || "all";
    var list = (pool || TIPS).filter(function (t) { return t.result !== "open" && yrMatch(t, yr); }).sort(byStart);
    if (!list.length) { el.innerHTML = (yrOn ? yearTabs(el) : "") + '<p class="empty">' + (yr === "all" ? "The profit lines start with the first settled tip." : (yr === "30" ? "No tips settled in the last 30 days." : "The " + yr + " lines start with the first tip settled in " + yr + " (UK time).")) + "</p>"; if (yrOn) yearWire(el, series, pool); return; }
    var W = Math.max(320, Math.round(el.clientWidth || 600)), H = el.getAttribute("data-h") ? Math.min(+el.getAttribute("data-h"), Math.round(W * 0.55)) : W > 700 ? 300 : Math.round(W * 0.55), L = 50, R = 80, T = 14, B = 30;
    if (!el.__bmMResize) { el.__bmMResize = true; var rt2; window.addEventListener("resize", function () { clearTimeout(rt2); rt2 = setTimeout(function () { multiChart(el, series, pool); }, 150); }); }
    var vals = series.map(function (sr) { var run = 0; return [0].concat(list.map(function (t) { if (sr.test(t)) run += (sr.pf || profit)(t); return run; })); });
    var all = [].concat.apply([0], vals), lo = Math.min.apply(null, all), hi = Math.max.apply(null, all);
    var step = niceStep((hi - lo) || 1); lo = Math.floor(lo / step) * step; hi = Math.ceil(hi / step) * step; if (hi === lo) hi = lo + step;
    var n = list.length;
    var x = function (i) { return L + (W - L - R) * i / n; }, y = function (v) { return T + (H - T - B) * (hi - v) / (hi - lo); };
    var grid = "", v;
    for (v = lo; v <= hi + 1e-9; v += step) grid += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v) + '" y2="' + y(v) + '" style="stroke:var(--grid)" stroke-width="' + (Math.abs(v) < 1e-9 ? 1.5 : 1) + '"/><text class="axis" x="' + (L - 8) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + pts(v).replace("+0.00", "0").replace("−0.00", "0") + "</text>";
    var ends = series.map(function (sr, k) { return { k: k, y: y(vals[k][n]), v: vals[k][n] }; }).sort(function (a, b) { return a.y - b.y; });
    for (var i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 16) ends[i].y = ends[i - 1].y + 16;
    var paths = series.map(function (sr, k) {
      /* a series with "from" (The Close Meister) starts at the first settled tip on or after that date */
      var si = 0; if (sr.from) { var f0 = new Date(sr.from); while (si < n && new Date(list[si].start) < f0) si++; }
      var d = vals[k].map(function (val, i) { return i < si ? "" : (i === si ? "M" : "L") + x(i).toFixed(1) + " " + y(val).toFixed(1); }).join(" ");
      return '<path d="' + d + '" fill="none" style="stroke:' + sr.color + '" stroke-width="' + (sr.faint ? 1.75 : 2.5) + '"' + (sr.faint ? ' stroke-opacity="0.6"' : "") + ' stroke-linejoin="round"' + (sr.dash ? ' stroke-dasharray="' + sr.dash + '"' : "") + "/>" +
        '<circle cx="' + x(n) + '" cy="' + y(vals[k][n]) + '" r="5" style="fill:' + sr.color + '"/>';
    }).join("");
    var labels = series.length > 6 ? "" : ends.map(function (e) { var sr = series[e.k]; return '<text x="' + (x(n) + 10) + '" y="' + (e.y + 5) + '" style="fill:' + sr.color + ';font:700 13px var(--f-data)">' + pts(e.v) + "</text>"; }).join("");
    var legend = '<div class="mlegend">' + series.map(function (sr, k) { return '<span><i style="background:' + sr.color + (sr.dash ? ";background:repeating-linear-gradient(90deg," + sr.color + " 0 6px,transparent 6px 10px)" : "") + '"></i>' + esc(sr.name) + " <b class=\"pts " + cls(vals[k][n]) + '">' + pts(vals[k][n]) + "</b></span>"; }).join("") + "</div>";
    el.innerHTML = (yrOn ? yearTabs(el) : "") + '<div class="chart-wrap"><svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Running profit lines: ' + esc(series.map(function (sr, k) { return sr.name + " " + pts(vals[k][n]); }).join(", ")) + '">' + grid + paths + labels +
      '<text class="axis" x="' + L + '" y="' + (H - 8) + '">' + fmtTime(list[0].start).day + '</text><text class="axis" x="' + (W - R) + '" y="' + (H - 8) + '" text-anchor="end">' + fmtTime(list[n - 1].start).day + "</text>" +
      '<line class="xh" x1="0" x2="0" y1="' + T + '" y2="' + (H - B) + '" style="stroke:var(--ink-3)" stroke-dasharray="3 3" visibility="hidden"/><rect x="' + L + '" y="0" width="' + (W - L - R) + '" height="' + H + '" fill="transparent"/></svg><div class="chart-tip" hidden></div></div>' + legend;
    if (yrOn) yearWire(el, series, pool);
    var svg = $("svg", el), tip = $(".chart-tip", el), xh = $(".xh", el);
    svg.addEventListener("mousemove", function (evt) {
      var r = svg.getBoundingClientRect(), sx = (evt.clientX - r.left) * W / r.width;
      var i = Math.max(1, Math.min(n, Math.round((sx - L) / ((W - L - R) / n))));
      xh.setAttribute("x1", x(i)); xh.setAttribute("x2", x(i)); xh.setAttribute("visibility", "visible");
      tip.hidden = false; tip.style.left = (x(i) * r.width / W) + "px"; tip.style.top = (T * r.height / H + 10) + "px";
      tip.innerHTML = esc(list[i - 1].selection) + " · " + list[i - 1].result + "<br>" + series.map(function (sr, k) { return esc(sr.name) + " <b>" + pts(vals[k][i]) + "</b>"; }).join("<br>");
    });
    svg.addEventListener("mouseleave", function () { tip.hidden = true; xh.setAttribute("visibility", "hidden"); });
  }
  function meisterTable() {
    var cols = [["Number Cruncher Free", "free", isNF], ["Number Cruncher Pro", "pro", isNP], ["Best Value", "value", function (t) { return t.value; }], ["All tips", "all", function () { return true; }]];
    var rows = MEISTERS.map(function (m) {
      var mine = TIPS.filter(function (t) { return t.meister === m.id; });
      return '<div class="mrow"><div class="mrow-who">' + whoTag(m.id) + '</div><div class="mrow-tiles">' + cols.map(function (c) {
        var s = stats(mine.filter(c[2])), none = !s.settled && !s.open;
        return '<div class="mtile ' + c[1] + (none ? " none" : "") + '"><span class="mtile-h">' + c[0] + '</span>' +
          '<span class="mtile-pl pts ' + cls(s.profit) + '">' + pts(s.profit) + "</span>" +
          '<span class="mtile-row"><span>Won–Lost</span><b>' + cn(s.won) + "–" + cn(s.lost) + "</b></span>" +
          '<span class="mtile-row"><span>ROI</span><b class="pts ' + cls(s.roi || 0) + '">' + pct(s.roi, true) + "</b></span></div>";
      }).join("") + "</div></div>";
    }).join("");
    return '<div class="mtable" role="table" aria-label="Profit in points by Meister and tier">' + rows + "</div>" + REC_KEY;
  }

  /* ---------- Acca Meister settled list (Owner 12 Nov 10:11): same look as the settled-tips list, each acca expands into its betslip ---------- */
  var ACCA_FAC = { won: function (p) { return p; }, "half-won": function (p) { return (1 + p) / 2; }, "void": function () { return 1; }, "half-lost": function () { return 0.5; }, lost: function () { return 0; } };
  function accaOdds(p) { var t = fmtOdds(+(+p).toFixed(2)); return /^\d{4,}\.\d+$/.test(t) ? (+t).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : t; }
  function accaPrice(a) { return a.legs.reduce(function (m, l) { return m * l.price; }, 1); }
  function accaChance(a) { return a.legs.reduce(function (m, l) { return m * l.chance; }, 1); }
  function accaState(a) { if (a.legs.some(function (l) { return l.result === "lost"; })) return "lost"; if (a.legs.some(function (l) { return !l.result || l.result === "open"; })) return "open"; return "won"; }
  function accaPts(a) { var st = accaState(a); if (st === "open") return 0; if (st === "lost") return -a.stake; return a.stake * a.legs.reduce(function (m, l) { return m * (ACCA_FAC[l.result] ? ACCA_FAC[l.result](l.price) : 1); }, 1) - a.stake; }
  var LEG_RES = { open: "open", won: "won", lost: "lost", "void": "void", "half-won": "won", "half-lost": "lost" };
  function accaLegRow(l) {
    var r = l.result || "open";
    return '<li><span class="res ' + (LEG_RES[r] || "open") + '">' + esc(r.replace("-", " ")) + '</span><div style="min-width:0"><span class="sel">' + esc(legSel(l)) + '</span><span class="sub">' + esc(l.event) + " · " + fmtTime(l.start).eat + " UK" + (l.score ? " · " + esc(l.score) : "") + '</span></div><span class="num">' + fmtOdds(l.price) + '<small class="leg-edge ' + cls(l.price * l.chance - 1) + '">edge ' + pct(l.price * l.chance - 1, true) + '</small><small class="sub">chance ' + Math.round(l.chance * 100) + "%</small></span></li>";
  }
  function accaWho(a) { /* Owner 21 Nov 02:30: every combo/acca card names its Meister */
    var W = { combo: ["Doubles Meister", "#0E7FB8"], tom: ["Original Combo Meister", "#D99A00"], rcm: ["Doubles Meister", "#B5651D"] };
    var w = /^ACCA-/.test(a.id || "") ? (a.meister === "tom" || a.meister === "meister" ? ["Original Acca Meister", "#D99A00"] : ["Acca Meister", "#5B74D6"]) : (W[a.meister] || ["Doubles Meister", "#0E7FB8"]); /* Owner 23 Nov: OAM accas named correctly */
    return '<span class="acca-who" style="color:' + w[1] + '"><span class="mdot" style="background:' + w[1] + '"></span>' + w[0] + '</span>';
  }
  function accaList(list, extraCls, slotLabel) {
    /* Owner 12 Nov 10:28: each acca shows its first 2 legs; the rest open with "Show all N legs". */
    if (!list.length) return '<p class="empty">No settled accas yet.</p>';
    return '<ul class="res-list acca-list' + (extraCls ? " " + extraCls : "") + '">' + list.map(function (a) {
      var st = accaState(a), P = accaPrice(a), C = accaChance(a), p = accaPts(a);
      var legs = a.legs.slice().sort(function (x, y) { return new Date(x.start) - new Date(y.start); });
      var won = a.legs.filter(function (l) { return /won|void/.test(l.result || ""); }).length;
      return '<li id="' + esc(a.id) + '">' + (slotLabel ? slotLabel(a) : "") + '<div class="acca-sum"><span class="res ' + st + '">' + st + '</span><div style="min-width:0">' + accaWho(a) + '<span class="sel">' + esc(a.title) + ' <b class="acca-px">@ ' + accaOdds(P) + '</b></span>' +
        '<span class="acca-chips"><span class="acca-edge ' + cls(P * C - 1) + '">Edge ' + pct(P * C - 1, true) + '</span><span class="acca-legn">' + legs.length + ' legs</span><span class="acca-chip">Chance 1 in ' + Math.round(1 / C).toLocaleString("en-GB") + '</span></span>' +
        /* Owner 12 Nov 13:13: plain line with start time and what \u00a310 pays; gold countdown under it (in the old second chip row) */
        '<span class="sub acca-line">' + (st === "open" ? "First leg starts " + fmtTime(legs[0].start).eat + " UK" : won + " of " + legs.length + " legs landed") + " \u00b7 \u00a310 pays \u00a3" + Math.round(10 * P).toLocaleString("en-GB") + '</span>' +
        (st === "open" ? (function () { var nx = legs.filter(function (l) { return (!l.result || l.result === "open") && new Date(l.start) > Date.now(); })[0]; if (!nx) return '<span class="countdown acca-cd">In play \u00b7 waiting for the last legs</span>'; var pre = new Date(legs[0].start) <= Date.now() ? legWord(legs, nx) : "Starts in"; return '<span class="cd-line"><span class="countdown acca-cd" data-acca-start="' + nx.start + '" data-acca-pre="' + pre + '">' + countdown({ start: nx.start, result: "open" }).replace("Starts in", pre) + "</span>" + (pre !== "Starts in" ? wonTally(legs) : "") + "</span>"; })() : "") + '</div>' +
        '<span class="res-tags">' + ((a.meister === "tom" || a.meister === "meister") && /^ACCA-/.test(a.id || "") ? '<span class="badge acca tom" title="Original Acca Meister">OA</span>' : '<span class="badge acca" title="Acca Meister">AM</span>') + '</span><span class="num pts ' + cls(p) + '">' + (st === "open" ? "–" : pts(p)) + '</span></div>' +
        (st === "open" && vcMulti(a) && new Date(legs[0].start) > Date.now() ? vcRow(C, P, a.title) : "") + '<ol class="acca-legs">' + legs.slice(0, 2).map(accaLegRow).join("") + "</ol>" +
        (legs.length > 2 ? '<details class="acca-more"><summary>Show all ' + legs.length + ' legs</summary><ol class="acca-legs" start="3">' + legs.slice(2).map(accaLegRow).join("") + "</ol>" + (a.note ? '<p class="acca-note">' + esc(a.note) + "</p>" : "") + '<button type="button" class="acca-less" onclick="this.closest(\'details\').open=false">Show fewer legs \u25b4</button></details>' : (a.note ? '<details class="acca-more"><summary>More details</summary><p class="acca-note">' + esc(a.note) + '</p><button type="button" class="acca-less" onclick="this.closest(\'details\').open=false">Show less \u25b4</button></details>' : "")) + "</li>"; /* Owner 16 Nov 10:43: 2 legs shown, the rest and the note only on expand */
    }).join("") + "</ul>";
  }
  function accaRecord() {
    var set = (BM.ACCAS || []).filter(function (a) { return accaState(a) !== "open"; });
    var w = set.filter(function (a) { return accaState(a) === "won"; }).length, P = set.reduce(function (m, a) { return m + accaPts(a); }, 0), S = set.reduce(function (m, a) { return m + a.stake; }, 0);
    return { settled: set, n: set.length, won: w, pts: P, staked: S, open: (BM.ACCAS || []).filter(function (a) { return accaState(a) === "open"; }).length };
  }
  BM.accaUI = { dayKey: function (d) { return dayKey(d); }, dayLabel: function (k) { return dayLabel(k); }, list: accaList, record: accaRecord, state: accaState, pts: accaPts, price: accaPrice, chance: accaChance, ptsFmt: function (x) { return pts(x); }, legRow: accaLegRow, odds: function (x) { return accaOdds(x); }, time: function (d) { return fmtTime(d); }, esc: esc, cls: cls }; /* Owner 23 Nov 18:05: compact combo/acca rows on Results */

  /* ---------- results list + chart ---------- */
  function resultsList(list) {
    /* Owner 12 Nov 14:11-14:20: each result shows its bet type (cards open on the Results page, not here) */
    return '<ul class="res-list">' + list.map(function (t) {
      var tm = fmtTime(t.combo && t.lastStart ? t.lastStart : t.start); /* Owner 13 Dec 08:58: a double shows the day it settled (its last leg), as it is counted */
      return '<li><span class="res ' + t.result + '"' + resTitle(t) + '>' + resTxt(t) + "</span><div style=\"min-width:0\"><span class=\"sel\">" + selHTML(t) + '</span><span class="sub">' + esc(t.combo ? t.sport : betType(t)) /* 23 Dec sweep fix (M2): a double shows its sport (or "Mixed"), not "Multiple" */ + " · " + esc(t.event) + " · " + tm.day + "</span></div>" +
        '<span class="res-tags">' + tierPills(t) + '<span class="badge ' + t.meister + '" title="' + esc(meisterById(t.meister).name) + '">' + esc(meisterById(t.meister).initials) + '</span></span><span class="num pts ' + cls(profit(t)) + '">' + pts(profit(t)) + "</span></li>";
    }).join("") + "</ul>";
  }
  function niceStep(range) { var raw = range / 4, p = Math.pow(10, Math.floor(Math.log10(raw))), n = raw / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p; }
  function cumChart(el, list, color) {
    list = list.filter(function (t) { return t.result !== "open"; }).sort(byStart);
    if (!list.length) { el.innerHTML = '<p class="empty">The profit line starts with the first settled tip.</p>'; return; }
    var W = Math.max(300, Math.round(el.clientWidth || 600)), H = W > 700 ? 300 : Math.max(200, Math.round(W * 0.42)), L = 50, R = 70, T = 14, B = 30, run = 0;
    /* fill the box: when the chart sits beside a taller panel, stretch it to the panel's height */
    var pnl = el.closest(".panel");
    if (pnl && el.clientWidth && W <= 700) {
      var avail = pnl.getBoundingClientRect().bottom - el.getBoundingClientRect().top - 22;
      if (avail > H) H = Math.round(avail);
    }
    if (!el.__bmResize) { el.__bmResize = true; var rt; window.addEventListener("resize", function () { clearTimeout(rt); rt = setTimeout(function () { if (el.__bmList) cumChart(el, el.__bmList, el.__bmColor); }, 150); }); }
    el.__bmList = list; el.__bmColor = color; var lc = color || "var(--chart-line)";
    var pts_ = [{ v: 0, t: null }].concat(list.map(function (t) { run += profit(t); return { v: run, t: t }; }));
    var lo = Math.min(0, Math.min.apply(null, pts_.map(function (p) { return p.v; }))), hi = Math.max(0, Math.max.apply(null, pts_.map(function (p) { return p.v; })));
    var step = niceStep((hi - lo) || 1); lo = Math.floor(lo / step) * step; hi = Math.ceil(hi / step) * step; if (hi === lo) hi = lo + step;
    var x = function (i) { return L + (W - L - R) * i / (pts_.length - 1); }, y = function (v) { return T + (H - T - B) * (hi - v) / (hi - lo); };
    var grid = "", v;
    for (v = lo; v <= hi + 1e-9; v += step) {
      grid += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v) + '" y2="' + y(v) + '" style="stroke:var(--grid)" stroke-width="' + (Math.abs(v) < 1e-9 ? 1.5 : 1) + '"/>' +
        '<text class="axis" x="' + (L - 8) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + pts(v).replace("+0.00", "0").replace("−0.00", "0") + "</text>";
    }
    var line = pts_.map(function (p, i) { return (i ? "L" : "M") + x(i).toFixed(1) + " " + y(p.v).toFixed(1); }).join(" ");
    var area = line + " L" + x(pts_.length - 1).toFixed(1) + " " + y(0) + " L" + x(0) + " " + y(0) + " Z";
    var dots = pts_.slice(1).map(function (p, i) { return '<circle cx="' + x(i + 1) + '" cy="' + y(p.v) + '" r="4" style="fill:var(--surface);stroke:' + lc + '" stroke-width="2"/>'; }).join("");
    var last = pts_[pts_.length - 1];
    var first = fmtTime(list[0].start).day, lastD = fmtTime(list[list.length - 1].start).day;
    el.innerHTML = '<div class="chart-wrap"><svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Running profit in points after each settled tip, ending at ' + pts(last.v) + '">' + grid +
      '<path d="' + area + '" style="' + (color ? "fill:" + color + ";fill-opacity:0.13" : "fill:var(--chart-fill)") + '"/><path d="' + line + '" fill="none" style="stroke:' + lc + '" stroke-width="2.5" stroke-linejoin="round"/>' + dots +
      '<circle cx="' + x(pts_.length - 1) + '" cy="' + y(last.v) + '" r="6" style="fill:' + lc + '"/>' +
      '<text x="' + (x(pts_.length - 1) + 12) + '" y="' + (y(last.v) + 5) + '" style="fill:var(--ink);font:600 15px var(--f-data)">' + pts(last.v) + "</text>" +
      '<text class="axis" x="' + L + '" y="' + (H - 8) + '">' + first + '</text><text class="axis" x="' + (W - R) + '" y="' + (H - 8) + '" text-anchor="end">' + lastD + "</text>" +
      '<line class="xh" x1="0" x2="0" y1="' + T + '" y2="' + (H - B) + '" style="stroke:var(--ink-3)" stroke-dasharray="3 3" visibility="hidden"/>' +
      '<rect x="' + L + '" y="0" width="' + (W - L - R) + '" height="' + H + '" fill="transparent"/></svg><div class="chart-tip" hidden></div></div>';
    var svg = $("svg", el), tip = $(".chart-tip", el), xh = $(".xh", el);
    function show(evt) {
      var r = svg.getBoundingClientRect(), sx = (evt.clientX - r.left) * W / r.width;
      var i = Math.max(1, Math.min(pts_.length - 1, Math.round((sx - L) / ((W - L - R) / (pts_.length - 1)))));
      var p = pts_[i];
      xh.setAttribute("x1", x(i)); xh.setAttribute("x2", x(i)); xh.setAttribute("visibility", "visible");
      tip.hidden = false; tip.style.left = (x(i) * r.width / W) + "px"; tip.style.top = (y(p.v) * r.height / H) + "px";
      tip.innerHTML = esc(p.t.selection) + " · " + p.t.result + "<br>Running total <b>" + pts(p.v) + "</b>";
    }
    svg.addEventListener("mousemove", show);
    svg.addEventListener("mouseleave", function () { tip.hidden = true; xh.setAttribute("visibility", "hidden"); });
  }

  /* ---------- header & footer ---------- */
  var NAV = [["home", "/", "Home"], ["tips", "/tips", "Tips"], /* Combos tab added below once the first combo exists (Owner 16 Nov 10:17) */ ["results", "/results", "Results"], ["performance", "/performance", "Performance"], ["meisters", "/meisters", "Meisters"], ["newsx", ((window.BM && BM.NEWSFEED && BM.NEWSFEED.base) || "#"), "News ↗"]];
  /* Owner 25 Nov 10:46: Combos page retired (combos are Combo Meister tips) */ /* Owner 16 Nov 10:31: Tips, Combos, Accas */ /* Owner 12 Nov 13:20: products, then proof, then people and reading */
  /* Owner 23 Nov 15:53-16:08: one site, menu Home · Tips · Results · News (BM_MERGE) */
  /* Owner 30 Nov 10:59: menu Home | Tips | Results | News | Guides | Reviews (Meisters under Tips, Guides top level, Best odds index under Reviews, FPL under News) */
  /* Owner 23 Dec 14:23 (draft): menu review - five groups, no Home item (the logo is Home), By sport = what we tip now.
     Retired sports (ice hockey, darts, snooker) leave the menus; their pages and records stay (URL, sport tags on old tips, Retired Meisters). */
  var GNAV = [
    ["tips", "/tips", "Tips", [["Today's tips", "/tips", "tips"], ["__live__"], ["__sports__"], ["__h__", "Tools"], ["Price charts", "/price-charts", "pricecharts"]].concat(VALUE_CHECKER ? [["Value checker", "/value", "value"]] : [])],
    ["results", "/results", "Results", [["Results & record", "/results", "results"], ["Performance", "/performance", "performance"]]],
    ["meisters", "/meisters", "Meisters", [["All Meisters", "/meisters", "meisters"], ["Number Cruncher", "/meisters#cruncher", "m-ncm"], ["Doubles Meister", "/combo", "m-dm"] /* SHARED CHANGE (doubles_2312): menu link to the Doubles page */, ["Retired Meisters", "/meisters#retired", "m-ret"], ["How we pick", "/how-we-pick", "howwepick"] /* 23 Dec (draft) HOW WE PICK: was How we price a tip -> /article-price-first */]],
    ["news", "/news/", "News & guides", [["Latest news", "/news/", "nhome"], ["Match previews", "/news/previews.html", "nprev"], ["Betting guides", "/news/guides.html", "nguides"], ["Industry news", "/news/news.html", "nnews"], ["Fantasy Premier League", "/news/fpl.html", "nfpl"], ["__h__", "Bookmakers"], ["Bookmaker reviews", "/news/bookie-reviews.html", "nrev"], ["Best odds index", "/news/which-uk-bookmaker-has-the-best-odds.html", "nodds"]]],
    ["about", "/news/about.html", "About", [["About us", "/news/about.html", "nabout"], ["How we score reviews", "/news/how-we-score.html", "nhow"], ["Safer gambling", "/news/safer-gambling.html", "nsafe"], ["Privacy and cookies", "/privacy", "privacy"]]],
    ["pro", "/pro", "Pro", []]]; /* [SHARED CHANGE pro_2312] Owner 23 Dec (draft): Pro page in the menu, its own gold item at the end (no drop-down) */
  var activeNav = window.BM_MERGE ? ({ hub: "tips", doubles: "m-dm" /* SHARED CHANGE (doubles_2312) */ }[page] || page) : ({ article: "news", review: "reviews", propicks: "tips", pricecharts: "tips" }[page] || page);
  /* Owner 30 Nov 22:17: sport pages in the Tips menu. Desktop: a "By sport" block (2 columns). Mobile: a "By sport" fold-out inside Tips. */
  var SPORT_PAGES = [["Football", "/football-tips"], ["Basketball", "/basketball-tips"], ["Ice hockey", "/ice-hockey-tips"], ["NFL", "/nfl-tips"], ["Tennis", "/tennis-tips"], ["eSports", "/esports-tips"]]; /* Owner 23 Dec (draft): the sports we tip now */
  function sportsMenu() { var here = location.pathname.replace(/\.html$/, "").replace(/\/$/, "");
    var links = SPORT_PAGES.map(function (x) { return '<a href="' + x[1] + '"' + (here === x[1] ? ' class="on"' : "") + ">" + x[0] + "</a>"; }).join("");
    return '<span class="gn-sp"><span class="gn-mh">By sport</span><span class="gn-sp-g">' + links + "</span></span>"; } /* Owner 23 Dec (draft): one level only on phones (was a fold-out inside the Tips fold-out) */
  /* Owner 23 Dec 14:39 (draft): phone menu = short list + More (desktop keeps the 5 groups) */
  function phoneMenu() { var here = location.pathname.replace(/\.html$/, "").replace(/\/$/, "");
    var L = function (h, t) { return '<a href="' + h + '"' + (here === h.replace(/\/$/, "") ? ' aria-current="page"' : "") + ">" + t + "</a>"; };
    var MORE = [["/news/about.html", "About us"], ["/news/bookie-reviews.html", "Bookmaker reviews"], ["/news/which-uk-bookmaker-has-the-best-odds.html", "Best odds index"], ["/news/how-we-score.html", "How we score reviews"], ["/price-charts", "Price charts"]].concat(VALUE_CHECKER ? [["/value", "Value checker"]] : []).concat([["/how-we-pick", "How we pick"] /* 23 Dec (draft) HOW WE PICK */, ["/news/safer-gambling.html", "Safer gambling"], ["/privacy", "Privacy and cookies"]]);
    return '<div class="pm"><a class="pm-quick" href="/tips">Today\'s tips \u2192</a><div class="pm-lv">' + navLive("pm-l") + "</div>" + /* Owner 23 Dec (draft): In play / Open with live counts */ '<a class="pm-pro" href="/pro"' + (here === "/pro" ? ' aria-current="page"' : "") + '>Pro tips <small>Free for now</small></a>' + /* [SHARED CHANGE pro_2312] */
      '<details class="pm-g"' + (SPORT_PAGES.some(function (x) { return here === x[1]; }) ? " open" : "") + '><summary>Tips by sport <span class="pm-c" aria-hidden="true">\u203a</span></summary><div class="pm-sp">' + SPORT_PAGES.map(function (x) { return L(x[1], x[0]); }).join("") + "</div></details>" +
      L("/results", "Results &amp; record") + L("/meisters", "The Meisters") + L("/news/", "News &amp; guides") + L("/performance", "Performance") +
      '<details class="pm-g pm-more"><summary>More <span class="pm-c" aria-hidden="true">\u203a</span></summary><div class="pm-ml">' + MORE.map(function (x) { return L(x[0], x[1]); }).join("") + "</div></details></div>"; }
  function brand() { return '<a class="brand" href="/" aria-label="BetMeisters home">' + shield("#FFC629") + '<span class="brand-word"><span>BET</span>MEISTERS<small class="brand-tag">TRUST THE MEISTERS</small></span></a>'; }
  function header() {
    var seg = function (key, opts, cur) { return '<span class="seg" role="group">' + opts.map(function (o) { return '<button type="button" data-' + key + '="' + o[0] + '" aria-pressed="' + (o[0] === cur) + '">' + o[1] + "</button>"; }).join("") + "</span>"; };
    return '<div class="utility"><div class="wrap util-grid"><span class="rg"><a class="util-free" href="/pro">Pro tips free for now</a><span class="util-rg"><span class="util-dot"> · </span>18+<span class="util-only"> only</span> · Bet responsibly</span></span>' +
      (window.BM_PUBLIC ? "" : '<span class="util-access"><label class="seg-label" for="access-select">Preview as</label><select id="access-select" class="access-select">' +
      [["full", "Full Meister Access"], ["visitor", "Visitor · no subscription"]].concat(MEISTERS.filter(function (m) { return m.id !== "removed"; }).map(function (m) { return ["sub:" + m.id, m.name + " only"]; }))
        .map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === access ? " selected" : "") + ">" + esc(o[1]) + "</option>"; }).join("") +
      "</select></span>") + /* Owner 23 Nov 09:41: public site hides Preview as, Join now and the test strip until launch (window.BM_PUBLIC) */
      '<span class="util-odds"><span class="seg-label">Odds</span>' + seg("odds", [["dec", 'Dec<span class="seg-lg" data-t="imal" aria-hidden="true"></span>'], ["frac", 'Frac<span class="seg-lg" data-t="tional" aria-hidden="true"></span>'], ["us", "US"]], oddsMode) + "</span></div></div>" +
      /* Owner 23 Nov 09:37 free banner; Owner 28 Nov 12:08 declutter: merged into the utility bar (util-free) */ ''+
      '<header class="mast" id="mast"><div class="wrap">' + brand() +
      '<button type="button" class="menu-btn" aria-expanded="false" aria-controls="site-nav" aria-label="Menu">' + ICON.menu + "</button>" +
      '<nav class="nav" id="site-nav" aria-label="Main">' + (window.BM_MERGE ? phoneMenu() : "") + (window.BM_MERGE ? GNAV.map(function (g) {
        var on = g[3].some(function (c) { return c[2] === activeNav; }) || g[0] === activeNav || (g[0] === "news" && /^(review|reviews)$/.test(activeNav));
        if (!g[3].length) return '<a href="' + g[1] + '"' + (g[0] === "pro" ? ' class="gn-pro"' : "") + (on ? ' aria-current="page"' : "") + ">" + g[2] + "</a>"; /* [SHARED CHANGE pro_2312] */
        return '<span class="gn"' + (on && g[0] !== "home" ? ' data-open="true"' : "") + '><a class="gn-top" href="' + g[1] + '"' + (on ? ' aria-current="page"' : "") + ' aria-haspopup="true">' + g[2] + ' <span class="gn-c" aria-hidden="true">▾</span></a><span class="gn-menu">' + g[3].map(function (c) { if (c[0] === "__sports__") return sportsMenu(); if (c[0] === "__live__") return '<span class="gn-lv">' + navLive() + "</span>"; if (c[0] === "__h__") return '<span class="gn-mh">' + c[1] + "</span>"; return '<a href="' + c[1] + '"' + (c[2] === activeNav ? ' class="on"' : "") + ">" + c[0] + "</a>"; }).join("") + "</span></span>";
      }).join("") : NAV.map(function (n) { return '<a href="' + n[1] + '"' + (n[0] === activeNav ? ' aria-current="page"' : "") + (n[0] === "newsx" ? ' target="_blank" rel="noopener"' : "") + ">" + n[2] + "</a>"; }).join("")) + "</nav>" +
      (window.BM_PUBLIC ? "" : '<a class="join" href="#join" data-join>Join now</a>') + '</div></header>' +
      (SITE.sampleMode && !window.BM_PUBLIC ? '<div class="sample-bar"><div class="wrap"><strong>Test site</strong><span>' + esc(SITE.sampleNote) + "</span></div></div>" : "");
  }
  function footer() {
    return '<footer class="foot"><div class="wrap"><div class="foot-grid"><div>' + brand() +
      '<p>Independent tips from our Meisters: every tip priced against the sharp market, and only tipped when the price has an edge. Every tip is published before the event, priced, and kept on the record whether it wins or loses.</p><p class="foot-contact">Contact: <a href="mailto:tom@betmeisters.com">tom@betmeisters.com</a></p><div class="foot-follow"><span>Follow us</span><a href="https://x.com/TheBetMeisters" target="_blank" rel="noopener" aria-label="BetMeisters on X"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M18.9 2H22l-6.8 7.8L23 22h-6.2l-4.8-6.3L6.4 22H3.3l7.3-8.3L1 2h6.3l4.4 5.8L18.9 2zm-1.1 18h1.7L6.3 3.9H4.5L17.8 20z"/></svg><b>X</b></a><a href="https://www.youtube.com/channel/UCr1opmSykVQ3hsCgVbYBMqA" target="_blank" rel="noopener" aria-label="BetMeisters on YouTube"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M23 7.2a3 3 0 0 0-2.1-2.1C19 4.6 12 4.6 12 4.6s-7 0-8.9.5A3 3 0 0 0 1 7.2 31 31 0 0 0 .5 12a31 31 0 0 0 .5 4.8 3 3 0 0 0 2.1 2.1c1.9.5 8.9.5 8.9.5s7 0 8.9-.5a3 3 0 0 0 2.1-2.1 31 31 0 0 0 .5-4.8 31 31 0 0 0-.5-4.8zM9.7 15.1V8.9l5.8 3.1-5.8 3.1z"/></svg><b>YouTube</b></a><a href="https://www.facebook.com/TheBetMeisters" target="_blank" rel="noopener" aria-label="BetMeisters on Facebook"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M24 12a12 12 0 1 0-13.9 11.9v-8.4H7.1V12h3V9.4c0-3 1.8-4.7 4.5-4.7 1.3 0 2.7.2 2.7.2v2.9h-1.5c-1.5 0-2 .9-2 1.9V12h3.4l-.5 3.5h-2.9v8.4A12 12 0 0 0 24 12z"/></svg><b>Facebook</b></a><a href="https://t.me/TheBetMeisters" target="_blank" rel="noopener" aria-label="BetMeisters on Telegram"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M12 0a12 12 0 1 0 0 24 12 12 0 0 0 0-24zm5.6 8.2-1.9 9c-.1.6-.5.8-1 .5l-2.9-2.1-1.4 1.3c-.2.2-.3.3-.6.3l.2-3 5.4-4.9c.2-.2-.1-.3-.4-.1l-6.7 4.2-2.9-.9c-.6-.2-.6-.6.1-.9l11.3-4.4c.5-.2 1 .1.8.9z"/></svg><b>Telegram</b></a></div></div>' +
      /* Owner 23 Dec (draft): footer columns = the menu groups (Tips with its sports, Results, Meisters, News & guides, About) */
      '<div><h4>Tips</h4><ul><li><a href="/tips">Today\'s tips</a></li><li><a href="/pro">Pro tips</a></li><li>' + navLive("ft-l").split("</a><a").join("</a></li><li><a") + "</li>" + SPORT_PAGES.map(function (x) { return '<li><a href="' + x[1] + '">' + x[0] + "</a></li>"; }).join("") + '<li><a href="/price-charts">Price charts</a></li>' + (VALUE_CHECKER ? '<li><a href="/value">Value checker</a></li>' : '') + '</ul></div>' +
      '<div><h4>Results</h4><ul><li><a href="/results">Results & record</a></li><li><a href="/performance">Performance</a></li></ul></div>' +
      '<div><h4>Meisters</h4><ul><li><a href="/meisters">All Meisters</a></li><li><a href="/meisters#cruncher">Number Cruncher</a></li><li><a href="/combo">Doubles Meister</a></li><li><a href="/meisters#retired">Retired Meisters</a></li><li><a href="/how-we-pick">How we pick</a></li></ul></div>' +
      (window.BM_MERGE ? '<div class="foot-rev"><h4>News & guides</h4><ul><li><a href="/news/">Latest news</a></li><li><a href="/news/previews.html">Match previews</a></li><li><a href="/news/guides.html">Betting guides</a></li><li><a href="/news/news.html">Industry news</a></li><li><a href="/news/fpl.html">Fantasy Premier League</a></li><li><a href="/news/bookie-reviews.html">Bookmaker reviews</a></li><li><a href="/news/which-uk-bookmaker-has-the-best-odds.html">Best odds index</a></li></ul></div>' : '<div class="foot-rev"><h4>BetMeisters.news</h4><ul><li><a href="' + esc((BM.NEWSFEED && BM.NEWSFEED.base) || "#") + '" target="_blank" rel="noopener">News, previews and guides ↗</a></li><li><a href="' + esc((BM.NEWSFEED && BM.NEWSFEED.base) || "#") + '" target="_blank" rel="noopener">Bookmaker reviews ↗</a></li></ul></div>') +
      '<div><h4>About</h4><ul>' + (window.BM_MERGE ? '<li><a href="/news/about.html">About us</a></li><li><a href="/news/how-we-score.html">How we score reviews</a></li><li><a href="/news/safer-gambling.html">Safer gambling</a></li>' : '') + (window.BM_PUBLIC ? '<li><a href="/privacy">Privacy and cookies</a></li><li><a href="#" onclick="window.bmCookies&&window.bmCookies();return false">Cookie settings</a></li>' : '') + '<li><a href="mailto:tom@betmeisters.com">Contact us</a></li></ul></div></div>' +
      '<div class="rg-box"><span class="age">18+</span><p>Only bet what you can afford to lose. Our tips are opinions, not guarantees, and past results do not predict future ones. If gambling stops being fun, get free, confidential help from <a href="https://www.gambleaware.org/" target="_blank" rel="noopener">GambleAware.org</a> or the National Gambling Helpline on <span class="mono">0808 8020 133</span> (UK).</p></div>' +
      '<div class="foot-small"><span>© ' + new Date().getFullYear() + ' BetMeisters.</span><span>' + (window.BM_PUBLIC ? "Times shown in UK time (GMT/BST), with your local time alongside if you are outside the UK." : "Times shown in UK time (GMT/BST), with your local time alongside if you are outside the UK.") + '</span><span>Contact <a href="mailto:tom@betmeisters.com">tom@betmeisters.com</a></span></div></div></footer>';
  }
  /* ===== 23 Dec TRUST STRIP (approved Owner 23 Dec 17:01; shared change) - one slim line under the header on every page.
     Wording from the Tips page ("checked against two sources ... never edited") and the published time every tip card shows.
     The last settle time is the latest settledAt among the Active Meisters' settled tips and doubles (p2(): racing and retired Meisters out). ===== */
  /* 288: fold the long Performance sections behind a one-line "Show" bar. Nothing removed; a link or hash to a section opens it; charts redraw at full width when opened. */
  function perfFold() {
    var F = [["h-each", "Pro and Free for each Meister: points, return, tips"], ["h-mrec", "Every Meister day by day, month by month and to date"], ["h-clv", "How often our price beat the closing price, with charts"], ["h-charts", "Running profit charts for each sport"]];
    F.forEach(function (f) {
      var h = document.getElementById(f[0]); if (!h) return; var sec = h.closest("section"); if (!sec || sec.querySelector(":scope > details.pf-fold")) return;
      var d = document.createElement("details"); d.className = "pf-fold"; d.innerHTML = '<summary><span>' + esc(f[1]) + '</span><b class="pf-fold-o">Show</b><b class="pf-fold-c">Hide</b></summary>';
      var kids = [].slice.call(sec.children).filter(function (c) { return !c.classList.contains("sec-head"); }); kids.forEach(function (c) { d.appendChild(c); }); sec.appendChild(d);
      d.addEventListener("toggle", function () { if (d.open) setTimeout(function () { window.dispatchEvent(new Event("resize")); }, 30); });
    });
    var openFor = function (id) { var h = id && document.getElementById(id.replace(/^#/, "")); var sec = h && h.closest("section"); var d = sec && (sec.querySelector(":scope > details.pf-fold") || sec.querySelector(":scope > details")); if (d && !d.open) d.open = true; }; /* 295: a section whose content is already one details box (Every number) opens it too */
    if (!document.__pfFold) { document.__pfFold = 1;
      document.addEventListener("toggle", function (e) { if (e.target && e.target.open && e.target.tagName === "DETAILS") setTimeout(function () { window.dispatchEvent(new Event("resize")); }, 30); }, true); /* 291: charts inside any opened section redraw at full width */
      document.addEventListener("click", function (e) { var a = e.target.closest && e.target.closest('a[href^="#h-"]'); if (a) openFor(a.getAttribute("href")); });
      window.addEventListener("hashchange", function () { openFor(location.hash); }); }
    openFor(location.hash);
  }
  function trustStrip() {
    var last = 0;
    p2().forEach(function (t) { if (t.result !== "open" && t.settledAt) { var x = new Date(t.settledAt).getTime(); if (x > last && x <= Date.now() + 6e4) last = x; } });
    var when = "";
    /* Owner 23 Dec 17:01: the last settle time shows only when it is within the last 6 hours; otherwise only the three promises */
    if (last && Date.now() - last <= 6 * 3600e3) { var f = fmtTime(new Date(last).toISOString()), today = fmtTime(new Date().toISOString()).day; when = (f.day === today ? "" : f.day + ", ") + f.eat + " UK"; }
    return '<div class="bm-trust" role="note" aria-label="How tips are recorded"><div class="wrap"><span class="bt-g"><span>Every tip timestamped before the start</span><span>settled from two sources</span></span><span class="bt-g"><span>never edited</span>' +
      (when ? '<span class="bt-last">last settled <b>' + when + '</b></span>' : '') + '</span></div></div>';
  }
  /* ===== end TRUST STRIP ===== */
  function mountChrome() {
    var h = $("#bm-header"), f = $("#bm-footer");
    if (h) h.outerHTML = header() + ((document.body && document.body.getAttribute("data-page")) === "results" ? trustStrip() : ""); /* 284 (Owner 31 Dec 21:33): trust strip on the Results page only - frees space on the homepage and every other page */ /* 23 Dec (draft) TRUST STRIP: slim line under the header, every page */
    if (f) f.outerHTML = footer();
    var mast = $("#mast"), btn = $(".menu-btn");
    if (btn) btn.addEventListener("click", function () { var o = mast.getAttribute("data-open") === "true"; mast.setAttribute("data-open", String(!o)); btn.setAttribute("aria-expanded", String(!o)); });
    /* Owner 26 Nov 13:21: mobile menu groups collapsed; tapping a heading opens its links instead of leaving the page */
    $$(".gn-top").forEach(function (a) { a.setAttribute("aria-expanded", a.parentNode.getAttribute("data-open") === "true" ? "true" : "false"); a.addEventListener("click", function (e) {
      if (!window.matchMedia("(max-width: 900px)").matches) return;
      e.preventDefault(); var g = a.parentNode, o = g.getAttribute("data-open") === "true";
      $$(".gn").forEach(function (x) { x.removeAttribute("data-open"); var t = x.querySelector(".gn-top"); if (t) t.setAttribute("aria-expanded", "false"); });
      if (!o) { g.setAttribute("data-open", "true"); a.setAttribute("aria-expanded", "true"); } }); });
    $$("[data-odds]").forEach(function (b) { b.addEventListener("click", function () { oddsMode = b.getAttribute("data-odds"); save("odds2", oddsMode); refresh(); }); });
    var sel = $("#access-select");
    if (sel) sel.addEventListener("change", function () { access = sel.value; save("access2", access); refresh(); toast(sel.options[sel.selectedIndex].text); });
    document.addEventListener("click", function (e) { if (e.target.closest("[data-join]") && !window.BM_PUBLIC) { e.preventDefault(); toast("Memberships open after the test period"); } }); /* [SHARED CHANGE pro_2312] public site: Subscribe opens /pro */
  }
  function syncControls() {
    $$("[data-odds]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-odds") === oddsMode)); });
    var sel = $("#access-select"); if (sel) sel.value = access;
  }

  /* ---------- page sections ---------- */
  /* Owner 23 Nov 07:12: plain explainer for .5 handicaps; the market line keeps the bookmaker's name (Asian handicap) */
  /* Owner 26 Nov 10:28: quarter/whole lines can settle as half won, half lost or stake back: plain words on every result badge */
  function resTxt(t) {
    var r = t.result, line = /handicap|total|spread|draw no bet/i.test((t.market || "") + " " + (t.betType || ""));
    return r === "half-won" ? "\u00bd won" : r === "half-lost" ? "\u00bd lost" : r === "void" && line ? "stake back" : r;
  }
  function resTitle(t) {
    var r = t.result;
    return r === "half-won" ? ' title="Half the stake won at the price, the other half returned"' : r === "half-lost" ? ' title="Half the stake lost, the other half returned"' : r === "void" ? ' title="The stake was returned (no win, no loss)"' : "";
  }
  /* Owner 26 Nov 10:23: quarter and whole lines are back, so EVERY handicap and total carries a plain "How it settles" line,
     worked out from the actual line for each possible score (full win, half win, stake back, half loss, loss). */
  function hcpExp(t) {
    if (!t || t.legs) return "";
    var sel = t.selection || "", mk = (t.market || "") + " " + (t.betType || "");
    var unit = t.sport === "Football" ? "goal" : (/goals/i.test(sel + mk) ? "goal" : "point");
    var U = function (n) { return n + " " + unit + (n === 1 ? "" : "s"); };
    var split = function (L) { var q = Math.round(L * 4); return (Math.abs(q) % 2 === 1) ? [L - 0.25, L + 0.25] : [L]; };
    var res = function (x, Ls) { var o = Ls.map(function (l) { var d = x + l; return d > 1e-9 ? "w" : d < -1e-9 ? "l" : "p"; }).join(""); return o.length === 1 ? o + o : o; };
    var WORD = { ww: "full win", wp: "half wins, half your stake back", pw: "half wins, half your stake back", pp: "stake back", pl: "half your stake back, half lost", lp: "half your stake back, half lost", ll: "lost" };
    var groups = function (vals, lab) { var out = [], cur = null; vals.forEach(function (v) { if (cur && cur.r === v.r) cur.to = v.k; else { cur = { r: v.r, from: v.k, to: v.k }; out.push(cur); } }); return out.map(function (g) { var l = lab(g); return '<span class="hx-row">' + l.charAt(0).toUpperCase() + l.slice(1) + ': <b class="hx-' + g.r.charAt(0) + g.r.charAt(1) + '">' + WORD[g.r] + "</b></span>"; }).join(""); };
    var mt = /\b(over|under)\s+(\d+(?:\.\d+)?)/i.exec(sel);
    if (mt && /total|goals|points/i.test(mk + sel)) {
      var over = /over/i.test(mt[1]), L = +mt[2], Ls = split(L), lo = Math.max(0, Math.floor(L) - 2), hi = Math.ceil(L) + 2, V = [];
      for (var n = lo; n <= hi; n++) V.push({ k: n, r: res(over ? n - 0 : -n, Ls.map(function (l) { return over ? -l : l; })) });
      var txt = groups(V, function (g) { var a = g.from, b = g.to; if (a === lo && b === hi) return "any total"; if (a === lo) return (b === 0 ? "0" : b + " or fewer") + " " + unit + "s"; if (b === hi) return a + " or more " + unit + "s"; return a === b ? "exactly " + U(a) : a + "–" + b + " " + unit + "s"; });
      return '<span class="hcp-exp"><b class="hx-h">How it settles</b>' + txt + "</span>";
    }
    var mh = /^(.*?)\s([+-]\d+(?:\.\d+)?)\b/.exec(sel);
    if (mh && /handicap|spread/i.test(mk)) {
      var team = mh[1].replace(/\s*\(.*$/, ""), L2 = +mh[2], Ls2 = split(L2), top = Math.max(3, Math.ceil(Math.abs(L2)) + 2), W = [];
      for (var m = top; m >= -top; m--) W.push({ k: m, r: res(m, Ls2) });
      var lab = function (g) { var a = g.from, b = g.to; /* a > b */
        var one = function (m) { return m > 0 ? team + " win by " + U(m) : m === 0 ? "draw" : team + " lose by " + U(-m); };
        if (a === top && b === -top) return "any result";
        if (a === top) return b > 0 ? team + " win by " + b + "+" : b === 0 ? team + " win or draw" : team + " win, draw or lose by up to " + U(-b);
        if (b === -top) return a < 0 ? team + " lose by " + (-a) + "+" : a === 0 ? "draw or " + team + " lose" : team + " lose, draw or win by up to " + U(a);
        return a === b ? one(a) : one(a) + " or " + one(b).replace(team + " ", "");
      };
      var hx = groups(W, lab); if (unit === "point") hx = hx.replace(/win, draw or lose/g, "win or lose").replace(/lose, draw or win/g, "lose or win").replace(/<span class="hx-row">Draw:.*?<\/span>/g, "");
      return '<span class="hcp-exp"><b class="hx-h">How it settles</b>' + hx + "</span>";
    }
    if (/draw no bet/i.test(mk + sel)) return '<span class="hcp-exp"><b class="hx-h">How it settles</b><span class="hx-row">Win: <b class="hx-ww">full win</b></span><span class="hx-row">Draw: <b class="hx-pp">stake back</b></span><span class="hx-row">Lose: <b class="hx-ll">lost</b></span></span>';
    return "";
  }

  function heroPicks() {
    /* Owner 22 Nov 18:09: ONE top row on the home page, up to FIVE boxes, any mix of NAP, Special and Pro Pick (Pro Picks no longer have their own home row).
       NAPs always on the left (NCM NAP, then TOM's NAP; several TOM NAPs share one box); then Specials and Pro Picks together in start order.
       Each box shows one tip and drops off when it starts; extra picks queue behind the fifth box ("Next up"). Boxes stay on the Meister, Pro Picks and Performance pages. */
    var up = upcoming().filter(function (t) { return !(t.postponed && !t.originalStart); });
    var naps = up.filter(function (t) { return t.nap; }).sort(byStart);
    var hn = up.filter(function (t) { return !t.nap && t.humanNap; }).sort(byStart);
    var rest = up.filter(function (t) { return !t.nap && !t.humanNap && (t.special || t.proPick); }).sort(byStart);
    var feat = naps.map(function (t) { return { kind: "nap", list: [t] }; });
    if (hn.length) feat.push({ kind: "hnap", list: hn });
    /* Owner 22 Nov 18:17: never a bare row. Fewer than three boxes -> top up with the highest-edge open NCM Pro tips (Top Pro tip), then everything after the NAPs in start order. */
    var short = 3 - feat.length - rest.length;
    if (short > 0) {
      /* Owner 22 Nov 18:24: Pro first, then NCM Free tips if still short (any day, today or tomorrow) */
      var cand = up.filter(function (t) { return !t.nap && !t.humanNap && !t.special && !t.proPick && t.meister === "cruncher" && t.prob && t.price && t.price * t.prob > 1; });
      var byE = function (a, b) { return (b.price * b.prob) - (a.price * a.prob); };
      var fill = cand.filter(function (t) { return t.tier === "pro"; }).sort(byE).concat(cand.filter(function (t) { return t.tier !== "pro"; }).sort(byE)).slice(0, short);
      rest = rest.concat(fill).sort(byStart);
    }
    rest.forEach(function (t) { feat.push({ kind: t.special ? "special" : t.proPick ? "propick" : t.tier === "pro" ? "pro" : "free", list: [t] }); });
    var out = feat.slice(0, 5);
    if (feat.length > 5 && out[4].kind !== "hnap") out[4] = { kind: out[4].kind, list: [out[4].list[0]].concat(feat.slice(5).map(function (g) { return g.list[0]; })) };
    return out;
  }
  function openAcca(fit) {
    /* Owner 12 Nov 10:09: same rules and rotation as Specials/NAPs. The box shows the BIGGEST-EDGE open acca whose first leg has not started
       (and that was published 1h+ before its first leg); when it starts, the next best takes the box. If every open acca has started,
       the box keeps the biggest-edge one still alive (no leg lost, a leg still to play) with "Next leg in"; it leaves when none is left. */
    var now = Date.now();
    var edge = function (a) { return a.legs.reduce(function (m, l) { return m * l.price; }, 1) * a.legs.reduce(function (m, l) { return m * l.chance; }, 1) - 1; };
    var firstStart = function (a) { return Math.min.apply(null, a.legs.map(function (l) { return new Date(l.start).getTime(); })); };
    var alive = (BM.ACCAS || []).filter(function (a) { return (!fit || fit(a)) && a.legs.every(function (l) { return l.result !== "lost"; }) && a.legs.some(function (l) { return (!l.result || l.result === "open") && new Date(l.start).getTime() > now; }); });
    var byEdge = function (x, y) { return edge(y) - edge(x); };
    var fresh = alive.filter(function (a) { return firstStart(a) > now && firstStart(a) - new Date(a.publishedAt).getTime() >= 3600000; }).sort(byEdge);
    /* Owner 16 Nov 08:20: home acca boxes only show accas you can still back (first leg not started); in-play accas live on the Accas page */
    return fresh[0] || alive.filter(function (a) { return firstStart(a) > now; }).sort(byEdge)[0] || null;
  }
  /* Owner 20 Nov 11:34: say which leg is next: "Second leg in", "Third leg in" ... and "Last leg in" for the final one */
  /* Owner 20 Nov 12:30: legs won so far next to the countdown, e.g. "1/2 won", "3/8 won" (voids shown separately) */
  function wonTally(legs) { var w = legs.filter(function (l) { return l.result === "won" || l.result === "half-won"; }).length, v = legs.filter(function (l) { return l.result === "void"; }).length; return ' <span class="won-tally">' + w + "/" + legs.length + " won" + (v ? " \u00b7 " + v + " void" : "") + "</span>"; }
  function legWord(legs, nx) { var i = legs.indexOf(nx), N = ["First", "Second", "Third", "Fourth", "Fifth", "Sixth", "Seventh", "Eighth", "Ninth", "Tenth"]; if (i < 0) return "Next leg in"; if (i === legs.length - 1) return "Last leg in"; return (N[i] || "Next") + " leg in"; }
  var ACCA_COL = "#FF5FA2";
  function accaCard(a, kind) {
    /* Owner 12 Nov 10:27: two acca boxes side by side under the three tip boxes: up to 6 legs, and 7+ legs (long odds). Same structure in both so they line up. */
    var P = a.legs.reduce(function (m, l) { return m * l.price; }, 1), C = a.legs.reduce(function (m, l) { return m * l.chance; }, 1);
    var legs = a.legs.slice().sort(function (x, y) { return new Date(x.start) - new Date(y.start); });
    var first = legs.filter(function (l) { return !l.result || l.result === "open"; })[0] || legs[0], tm = fmtTime(first.start);
    var started = new Date(legs[0].start) <= Date.now(), pre = started ? legWord(legs, first) : "First leg in";
    var cd = countdown({ start: first.start, result: "open" }).replace("Starts in", pre);
    var share = "BetMeisters acca: " + a.title + " @ " + accaOdds(P) + " (" + legs.map(function (l) { return l.sel + " " + fmtOdds(l.price); }).join(", ") + "). \u00a310 returns \u00a3" + Math.round(10 * P).toLocaleString("en-GB") + " if all " + legs.length + " win; our chance about 1 in " + Math.round(1 / C) + ". 18+ BeGambleAware.org" + (SITE.url ? " " + SITE.url + "/acca.html" : "");
    var lab = kind === "long" ? ["Today\u2019s big-odds acca", "Accas with edge \u00b7 7 to 10 legs"] : ["Today\u2019s top acca", "Accas with edge \u00b7 up to 6 legs"];
    var SHOW = legs.length <= 6 ? (legs.length <= 5 ? legs.length : 4) : 4;
    return '<article class="hero-card acca-half" aria-label="' + lab[0] + ': ' + esc(a.title) + '">' +
      '<div class="hc-top"><span class="shield">' + shield(ACCA_COL) + '</span><p class="hc-label">' + lab[0] + '<small>' + lab[1] + '</small></p>' +
      '<a class="who hc-who" href="/acca#' + esc(a.id) + '"><span class="badge acca" title="Acca Meister">AM</span></a></div>' +
      '<div class="ah-title"><h2 class="hc-sel"><a href="/acca#' + esc(a.id) + '">' + legs.length + '-fold</a><small>' + esc(a.type.replace(/ \(.*\)$/, "")) + '</small></h2><span class="ah-price">' + accaOdds(P) + '</span></div>' +
      '<dl class="hc-stats ah-stats"><div><dt>' + (started ? "Next leg" : "First leg") + '</dt><dd>' + tm.eat + ' <small>UK</small>' + ALT(tm, '<small class="hc-uk">', "</small>") + '</dd></div>' +
      '<div><dt>Our chance</dt><dd>1 in ' + Math.round(1 / C).toLocaleString("en-GB") + '</dd></div><div><dt>Edge</dt><dd class="' + cls(P * C - 1) + '">' + pct(P * C - 1, true) + '</dd></div>' +
      '<div><dt>Stake</dt><dd>' + a.stake + ' pt</dd></div><div><dt>\u00a310 returns</dt><dd class="price">\u00a3' + Math.round(10 * P).toLocaleString("en-GB") + '</dd></div></dl>' +
      '<ul class="ac-mini">' + legs.slice(0, SHOW).map(function (l) { return '<li><span><small class="t">' + fmtTime(l.start).eat + '</small>' + esc(legSel(l)) + '</span><b>' + fmtOdds(l.price) + '</b></li>'; }).join("") +
      (legs.length > SHOW ? '<li class="more"><span>+ ' + (legs.length - SHOW) + ' more legs</span></li>' : '') + '</ul>' +
      (vcMulti(a) && !started ? vcLine(C, "m-" + a.id) : "") + '<div class="cd-row"><p class="countdown hc-count" data-acca-start=""' + first.start + '" data-acca-pre="' + pre + '">' + cd + '</p>' + (started ? wonTally(legs) : "") + '</div>' +
      '<div class="ah-foot"><a class="aw-cta" href="/acca#' + esc(a.id) + '">See every leg and the acca record \u2192</a>' +
      '<p class="ac-sep">Separate record \u00b7 not part of the main BetMeisters totals</p>' +
      '<div class="hc-share">' + shareButtons(share) + '</div></div></article>';
  }
  /* live countdown for the acca box (to the first leg, or the next unstarted leg once one has started) */
  setInterval(function () { $$("[data-acca-start]").forEach(function (el) { el.textContent = countdown({ start: el.getAttribute("data-acca-start"), result: "open" }).replace("Starts in", el.getAttribute("data-acca-pre")); }); }, 30000);
  /* Owner 12 Nov 13:32: home tip cards in the acca-card flow (header band, one tag row, title @ price, chips, plain lines, gold countdown) */
  function homeTip(t, o) {
    o = o || {};
    var lock = locked(t), tm = fmtTime(nextLegStart(t)), e = edgeOf(t), m = meisterById(t.meister);
    var badge = '<a class="who hc-who" href="/meisters#' + m.id + '" title="' + esc(m.name) + '" aria-label="' + esc(m.name) + '"><span class="badge ' + m.id + '">' + esc(m.initials) + "</span><span class=\"who-name\">" + esc(({ cruncher: "Number Cruncher", ncmr: "Racing Meister", combo: "Doubles Meister" })[m.id] || m.short || m.name) + "</span></a>"; /* Owner 12 Nov 15:24: one circle per Meister; Owner 5 Dec 10:40: full Meister name beside it so newcomers know who tipped it */
    var left = o.label ? '<span class="shield">' + shield(o.col) + '</span><p class="hc-label" style="color:' + o.col + '">' + o.label + "<small>" + o.sub + "</small></p>" : tierPill(t);
    var tags = secTag(t) + extraTags(t).replace(o.label === "Meister Special" ? /<span class="mini-tag special">Meister Special<\/span>/ : /$^/, "") + (o.label ? '<span class="tier-mini">' + tierWord(t) + "</span>" : "");
    var where = esc(t.sport) + (t.comp && t.comp !== t.sport ? " · " + esc(t.comp) : "");
    var cd = t.result === "open" ? '<p class="countdown htip-cd" data-countdown="' + t.id + '">' + countdown(t) + "</p>" : '<p class="htip-ln htip-res">Result <span class="res ' + t.result + '"' + resTitle(t) + '>' + resTxt(t) + '</span> \u00b7 <b class="pts ' + cls(profit(t)) + '">' + pts(profit(t)) + " pts</b>" + (t.settledNote ? " \u00b7 " + esc(tpNoteLine(t.settledNote)) /* tidy_2312: no feed ids or provider names */ : "") + "</p>";
    if (oop(t) && t.result === "open") cd += '<p class="htip-sm">Order of play: the start is a \u201cnot before\u201d time and often runs later.</p>';
    var body = lock
      ? '<h3 class="htip-sel">Pro tip · subscribers only</h3><p class="htip-ev" title="' + esc(t.event) + '">' + esc(t.event) + '</p><p class="htip-ln">' + where + '</p><p class="htip-ln"><a href="/pro" data-join>Subscribe</a> to ' + esc(m.short || m.name) + " or get Full Meister Access to see it.</p>"
      : '<h3 class="htip-sel">' + selHTML(t) + ' <b class="htip-px">@ ' + fmtOdds(t.price) + "</b></h3>" +
        (t.combo ? comboLegsHTML(t) : '<p class="htip-ev" title="' + esc(t.event + " · " + (t.sport || "") + (t.comp ? " · " + t.comp : "")) + '">' + esc(t.event) + " · " + where + "</p>") +
        '<div class="acca-chips">' + (e != null ? '<span class="acca-edge ' + cls(e) + '">' + (t.tomMethod ? '<span title="TOM\u2019s own assessment: market chance plus his grade">Edge</span> ' : "Edge ") + pct(e, true) + "</span>" : "") + (t.prob ? '<span class="acca-chip">' + (t.ew ? "Win" : "Chance") + " " + pct(t.prob) + "</span>" : "") + (t.ew && t.probPlace ? '<span class="acca-chip">Place ' + pct(t.probPlace) + "</span>" : '<span class="acca-chip">Bookmaker ' + pct(1 / t.price) + "</span>") + "</div>" + vcTip(t);
    var lines = '<p class="htip-ln">' + (oop(t) ? "Not before " : t.combo && t.result === "open" ? (new Date(t.start) <= Date.now() ? "Next leg " : "First leg ") + tm.day + " " : "Starts ") + tm.eat + " UK · " + ALT(tm, "", " · ") + (t.ew ? stakeTxt(t.stake / 2) + " e/w" : stakeTxt(t.stake)) + (!lock && t.minPrice ? " · take " + fmtOdds(t.minPrice) + "+" : "") + "</p>" + cd +
      (lock ? "" : '<p class="htip-sm">' + esc(t.market) + hcpExp(t) + "" /* integration 23 Dec: no bookmaker names on tip cards (was best at <bookie>) */ + "</p>" + exchLine(t).replace('class="tip-market exch-line"', 'class="htip-sm htip-exch"')) +
      pubLine(t).replace('class="tip-pub"', 'class="htip-sm htip-pub"') + '<p class="htip-page"><a href="' + tipURL(t) + '">' + (t.result === "open" ? "Full tip page" : "Full tip and result") + "</a></p>" /* 23 Dec draft: tip pages */ + (o.next || "") + (o.share ? '<div class="htip-share">' + shareButtons(shareText(t)) + "</div>" : "");
    return '<li class="htip' + (o.dark ? " dark" : "") + '" data-tier="' + t.tier + '" data-m="' + t.meister + '"' + (o.label && /^NAP \u00b7 TOM|^TOM\u2019s NAP/.test(o.label) ? " data-hnap" : o.label && /^NAP/.test(o.label) ? " data-nap" : "") + '><div class="htip-hd">' + left + badge + '</div><div class="htip-tags">' + tags + "</div>" + body + lines + "</li>";
  }
  /* sweep 16 Nov: one MMA label (feeds send Ufc_Mma / Mixed-Martial-Arts) */
  (function () { var fx = function (o) { if (o && /^(ufc_mma|mixed-martial-arts)$/i.test(o.sport || "")) o.sport = "MMA"; };
    try { (window.BM.TIPS || []).forEach(fx); (window.BM.ACCAS || []).forEach(function (a) { fx(a); (a.legs || []).forEach(fx); }); } catch (e) {} })();
  function heroCard(g) {
    if (g.list && g.list[0]) {
      var tt = g.list[0], napLab = g.kind === "nap" || g.kind === "hnap", nm = g.kind === "hnap" ? "NAP \u00b7 TOM" : "NAP", lab = napLab ? (dayKey(tt.start) !== dayKey(new Date().toISOString()) ? nm + " \u00b7 " + dayLabel(dayKey(tt.start)).split(" \u00b7 ")[0] : (g.kind === "hnap" ? "TOM\u2019s NAP" : nm) + " of the day") : g.kind === "propick" ? "Pro Pick" : g.kind === "pro" ? "Top Pro tip" : g.kind === "free" ? "Top Free tip" : "Meister Special";
      var nx = g.list[1] ? '<p class="htip-sm hc-next">Next up: <b>' + (locked(g.list[1]) ? "Pro tip" : esc(g.list[1].selection)) + "</b> \u00b7 " + esc(g.list[1].event) + " \u00b7 " + fmtTime(g.list[1].start).eat + " UK" + (g.list.length > 2 ? " \u00b7 then " + (g.list.length - 2) + " more" : "") + "</p>" : "";
      return homeTip(tt, { dark: true, share: true, label: lab, sub: g.kind === "hnap" ? "The Original Meister\u2019s pick of the day" : napLab ? "Our most confident selection" : g.kind === "propick" ? "One of today\u2019s best Pro tips" : g.kind === "pro" ? "Highest edge among our open Pro tips" : g.kind === "free" ? "Highest edge among our open Free tips" : "One of our highest-edge open tips", col: g.kind === "hnap" ? TIER_COLOR.hnap : napLab ? TIER_COLOR.nap : g.kind === "propick" ? TIER_COLOR.propick : g.kind === "pro" ? (MPF[tt.meister] || [TIER_COLOR.pro])[0] : g.kind === "free" ? (MPF[tt.meister] || [0, TIER_COLOR.free])[1] : TIER_COLOR.special, next: nx });
    }
    var meta = {
      nap: { label: "NAP of the day", sub: "Our most confident selection", col: TIER_COLOR.nap, css: "nap" },
      hnap: { label: "TOM\u2019s NAP of the day", sub: "The Original Meister\u2019s pick of the day", col: TIER_COLOR.hnap, css: "hnap" },
      special: { label: "Meister Special", sub: "One of our three highest-edge open tips", col: TIER_COLOR.special, css: "special" },
      value: { label: "Best Value", sub: "Biggest edge at 3+ bookmakers", col: TIER_COLOR.value, css: "value" }
    }[g.kind];
    var t = g.list[0];
    if (!t) return '<article class="hero-card ' + meta.css + ' empty-card"><div class="hc-top"><span class="shield">' + shield(meta.col) + '</span><p class="hc-label">' + meta.label + "<small>None open right now. The next one is added at the next pass.</small></p></div></article>";
    var tm = fmtTime(nextLegStart(t)), lock = locked(t), e = edgeOf(t);
    /* Owner 9 Nov 10:23: NAPs can run for more than a day and there can be several; the box shows the soonest, labelled with its day when not today */
    if (g.kind === "nap" && dayKey(tDay(t)) !== dayKey(new Date().toISOString())) meta = { label: "NAP · " + dayLabel(dayKey(tDay(t))).split(" · ")[0], sub: meta.sub, col: meta.col, css: meta.css };
    var nxt = g.list[1] ? '<p class="hc-next">Next up: <b>' + (locked(g.list[1]) ? "Pro tip" : esc(g.list[1].selection)) + "</b> · " + esc(g.list[1].event) + " · " + fmtTime(g.list[1].start).eat + " UK</p>" : "";
    return '<article class="hero-card ' + meta.css + '" aria-label="' + meta.label + '">' +
      '<div class="hc-top"><span class="shield">' + shield(meta.col) + '</span><p class="hc-label">' + meta.label + "<small>" + meta.sub + " · " + tierWord(t) + " tip</small></p>" + whoTag(t.meister).replace('class="who"', 'class="who hc-who"').replace(/<\/span>[^<]*<\/a>$/, "</span>" + (MCODE[t.meister] || "") + "</a>") + "</div>" +
      '<h2 class="hc-sel">' + (lock ? "Pro tip · subscribers only" : selHTML(t)) + "</h2>" +
      '<p class="hc-event">' + esc(t.event) + " · " + esc(t.market) + "</p>" +
      '<p class="hc-comp">' + esc(t.sport) + (t.comp && t.comp !== t.sport ? " · " + esc(t.comp) : "") + (t.postponed ? ' · <span class="mini-tag postponed">Rescheduled</span>' : "") + "</p>" +
      '<dl class="hc-stats"><div><dt>' + (oop(t) ? "Not before" : "Starts") + '</dt><dd>' + tm.eat + ' <small>UK</small>' + ALT(tm, '<small class="hc-uk">', "</small>") + '</dd></div><div><dt>Price</dt><dd class="price">' + (lock ? "–" : fmtOdds(t.price)) + "</dd></div><div><dt>Stake</dt><dd>" + stakeHTML(t) + "</dd></div>" +
      "<div><dt>" + (t.tomMethod ? "Chance" : "Our chance") + "</dt><dd>" + (t.prob && !lock ? pct(t.ew && t.probPlace ? t.probPlace : t.prob) + (t.ew && t.probPlace ? " <small>place</small>" : "") : "–") + "</dd></div>" +
      "<div><dt>" + "Edge" + "</dt><dd class=\"" + (e != null && !lock ? cls(e) : "") + "\">" + (e != null && !lock ? pct(e, true) : "–") + "</dd></div></dl>" +
      (lock ? "" : exchLine(t).replace('tip-market exch-line', 'hc-exch')) +
      '<p class="countdown hc-count" data-countdown="' + t.id + '">' + countdown(t) + "</p>" + nxt +
      '<div class="hc-share">' + shareButtons(shareText(t)) + "</div></article>";
  }
  function napHero(el) {
    var g = heroPicks();
    /* Owner 12 Nov 12:57: three compact acca cards (same design as the Accas page): best 2-4, best 5-6, best 7-10 legs, each rotating like the Specials */
    var SLOTS = [["4-fold acca", 4, 4], ["Top acca", 5, 6], ["Big-odds acca", 7, 10]];
    /* Owner 17 Nov 10:00: the NEXT THREE open accas still to back (first leg not started, no leg lost), soonest first, each labelled by its size band */
    SLOTS.push(["Long-odds acca", 11, 99]);
    var nowA = Date.now(), fsA = function (x) { return Math.min.apply(null, x.legs.map(function (l) { return new Date(l.start).getTime(); })); };
    var picks = (BM.ACCAS || []).filter(function (x) { return x.legs.length >= 4 && x.legs.every(function (l) { return l.result !== "lost"; }) && fsA(x) > nowA; }).sort(function (x, y) { return fsA(x) - fsA(y); }).slice(0, 3)
      .map(function (a) { var sl = SLOTS.filter(function (z) { return a.legs.length >= z[1] && a.legs.length <= z[2]; })[0]; return { a: a, lab: sl ? sl[0] : "Acca" }; });
    var nOpenA = (BM.ACCAS || []).filter(function (x) { return x.legs.length >= 4 && x.legs.every(function (l) { return l.result !== "lost"; }) && fsA(x) > nowA; }).length;
    if (!picks.length) picks = SLOTS.map(function (sl) { var a = openAcca(function (x) { return x.legs.length >= sl[1] && x.legs.length <= sl[2]; }); return a ? { a: a, lab: sl[0] } : null; }).filter(Boolean);
    var labOf = function (a) { for (var i = 0; i < picks.length; i++) if (picks[i].a === a) { var sl = SLOTS.filter(function (x) { return x[0] === picks[i].lab; })[0];
      /* Owner 12 Nov 12:59: dark header band like the old acca boxes */
      var dayA = dayKey(new Date(Math.min.apply(null, a.legs.map(function (l) { return new Date(l.start).getTime(); }))).toISOString()) === dayKey(new Date().toISOString()) ? "Today" : "Tomorrow";
      return '<div class="acca-hd"><span class="shield">' + shield(ACCA_COL) + '</span><p class="hc-label">' + picks[i].lab + '<small>' + dayA + ' \u00b7 ' + a.legs.length + ' legs \u00b7 not tips</small></p><a class="who hc-who" href="/acca#' + esc(a.id) + '"><span class="badge acca" title="Acca Meister">AM</span></a></div>'; } return ""; };
    var boxes = picks.length ? '<div class="sec-head acca-home-head"><div><p class="eyebrow">Acca Meister \u00b7 separate record</p><h2 class="sec-title">Accas with edge</h2></div><a class="more" href="/acca">All accas (' + nOpenA + ' to back)</a></div>' + accaList(picks.map(function (p) { return p.a; }), "two home-accas", labOf) : "";
    var heroTips = g.map(function (x) { return x.list[0]; }).filter(Boolean);
    /* Owner 16 Nov 07:30 sweep: no featured tips open -> one slim strip instead of three empty boxes */
    /* Owner 22 Nov 14:08: no empty placeholder boxes (same as Pro Picks): only boxes with a tip are shown */
    el.innerHTML = (heroTips.length ? '<ul class="htips hero-row" aria-label="Featured tips">' + g.filter(function (x) { return x.list && x.list.length; }).map(function (x) { var h = heroCard(x).replace(/^<li /, '<li style="border-top-color:' + (TIER_COLOR[x.kind] || TIER_COLOR.special) + '" '); return /^<li/.test(h) ? h : "<li class=\"htip dark empty\">" + h + "</li>"; }).join("") + "</ul>" :
      '<div class="hero-none"><span class="shield">' + shield(TIER_COLOR.special) + '</span><p><b>NAP, Meister Specials and Pro Picks</b><small>None open right now. New ones are added at the next pass.</small></p><a class="more" href="/tips">All open tips</a></div>') +
      '<div class="home-bar">' + tipsBar(heroTips, "the " + heroTips.length + " featured tips") + "</div>" +
      "";
    /* Owner 22 Nov 18:21: ONE "Combos & Accas" row on the home page: combos and accas mixed, soonest first leg first (off time decides), up to five boxes (three in view, swipe/scroll for more); links to All combos and All accas. Pages for each are unchanged. */
    var aEl = $("#acca-home"); if (aEl) aEl.innerHTML = "";
    var cEl = $("#combo-home");
    if (cEl) {
      var nowC = Date.now(), fsC = function (x) { return Math.min.apply(null, x.legs.map(function (l) { return new Date(l.start).getTime(); })); };
      var CL = (BM.COMBOS || []).filter(function (x) { return x.legs.every(function (l) { return l.result !== "lost"; }) && fsC(x) > nowC; });
      var AL = (BM.ACCAS || []).filter(function (x) { return x.legs.length >= 4 && x.legs.every(function (l) { return l.result !== "lost"; }) && fsC(x) > nowC; });
      var isC = function (x) { return CL.indexOf(x) >= 0; };
      var MX = CL.concat(AL).sort(function (x, y) { return fsC(x) - fsC(y); }).slice(0, 5);
      var isT = function (x) { return x.meister === "tom" || x.meister === "meister"; };
      var dlOf = function (x) { var d = dayKey(new Date(fsC(x)).toISOString()); return d === dayKey(new Date().toISOString()) ? "Today" : dayLabel(d).split(" \u00b7 ")[0]; };
      var labC = function (x) {
        if (!isC(x) && isT(x)) return '<div class="acca-hd"><span class="shield">' + shield(ACCA_COL) + '</span><p class="hc-label">OAM ' + x.legs.length + '-fold<small>' + dlOf(x) + ' \u00b7 Original Acca Meister \u00b7 not tips</small></p><a class="who hc-who" href="/acca#' + esc(x.id) + '"><span class="badge acca tom" title="Original Acca Meister">OA</span></a></div>'; /* Owner 22 Nov 19:30 */
        if (!isC(x)) { var sl = SLOTS.filter(function (z) { return x.legs.length >= z[1] && x.legs.length <= z[2]; })[0];
          return '<div class="acca-hd"><span class="shield">' + shield(ACCA_COL) + '</span><p class="hc-label">' + (sl ? sl[0] : "Acca") + '<small>' + dlOf(x) + ' \u00b7 ' + x.legs.length + ' legs \u00b7 not tips</small></p><a class="who hc-who" href="/acca#' + esc(x.id) + '"><span class="badge acca" title="Acca Meister">AM</span></a></div>'; }
        return '<div class="acca-hd"><span class="shield">' + shield("#7FD3FF") + '</span><p class="hc-label">' + esc(x.title) + '<small>' + dlOf(x) + " \u00b7 " + (isT(x) ? "Original Combo Meister" : "Doubles Meister") + '</small></p><a class="who hc-who" href="/tips#' + esc(x.id) + '"><span class="badge acca combo' + (isT(x) ? " tom" : "") + '" title="' + (isT(x) ? "Original Combo Meister" : "Doubles Meister") + '">' + (isT(x) ? "OC" : "DM") + "</span></a></div>"; };
      var items = MX.map(function (x) {
        var h = accaList([x], "", labC).replace(/^<ul[^>]*>/, "").replace(/<\/ul>$/, "");
        if (isC(x)) h = h.split("/acca#").join("/combo#").replace(/<span class="badge acca" title="Acca Meister">AM<\/span>/g, "");
        return h; }).join("");
      cEl.innerHTML = MX.length ? '<section class="acca-home combo-home mixed-ca" aria-label="Doubles"><div class="sec-head acca-home-head"><div><p class="eyebrow">Not tips \u00b7 separate records</p><h2 class="sec-title">Doubles</h2></div><span class="more-pair"><a class="more" href="/tips">All combos (' + CL.length + ')</a><a class="more" href="/acca">All accas (' + AL.length + ')</a></span></div>' +
          '<ul class="res-list acca-list two home-accas">' + items + "</ul></section>" +
          '<div class="home-bar">' + accaBar(MX, isC) + "</div>" :
        '<div class="hero-none" style="border-top-color:#7FD3FF"><span class="shield">' + shield("#7FD3FF") + '</span><p><b>Doubles</b><small>None to back right now. New ones are added at the next pass.</small></p><span class="more-pair"><a class="more" href="/tips">All combos</a><a class="more" href="/acca">All accas</a></span></div>';
    }
  }
  function heroIds() { return heroPicks().map(function (g) { return g.list[0] && g.list[0].id; }).filter(Boolean); }
  function nextTips(el, n) {
    var list = upcoming().slice(0, n || 4);
    el.innerHTML = list.length ? '<ul class="htips d-only">' + list.map(function (t) { return homeTip(t); }).join("") + "</ul>" + '<div class="tlist m-only">' + list.map(tipRow).join("") + "</div>" + '<div class="home-bar">' + tipsBar(list, "the next " + list.length + (list.length === 1 ? " tip" : " tips")) + "</div>" : '<div class="empty">No more open tips right now. New tips are published ' + (window.BM_PUBLIC ? "through the day, from 07:00 UK." : "from 07:00 UK.") + '</div>';
  }
  var dp = { meister: "all", sport: "all", day: "all", sort: "start", all: false };
  /* Owner 12 Nov 12:20: "What the price says" rows as a reusable block (home: only what the home page shows; Tips: under each day) */
  function priceRowHTML(r) {
    return '<div class="data-row"><p class="lbl">' + r.lbl + "<span>" + r.sub + "</span>" + (r.event ? "<span>" + esc(r.event) + "</span>" : "") + "</p>" +
      '<div class="bar-track" role="img" aria-label="Bookmaker chance ' + pct(1 / r.price) + (r.prob ? ", our chance " + pct(r.prob) : "") + '"><div class="bar-fill" style="width:' + (r.lock ? 0 : 100 / r.price).toFixed(1) + '%"></div>' +
      (r.prob && !r.lock ? '<span class="bar-mark" style="left:calc(' + (r.prob * 100).toFixed(1) + '% - 1.5px)"></span>' : "") + "</div>" +
      '<span class="num">' + (r.lock ? "–" : pct(1 / r.price)) + (!r.lock && r.edge != null ? '<span class="edge-chip ' + cls(r.edge) + '" title="Edge">' + pct(r.edge, true) + "</span>" : "") + "</span></div>";
  }
  function tipPriceRow(t) { var lock = locked(t), m = meisterById(t.meister), tm = fmtTime(t.start); return { lbl: lock ? "Pro selection" : selHTML(t), sub: tm.eat + " UK · " + esc(t.sport) + " · " + esc(m.short || m.name), event: t.event, price: t.price, prob: t.prob, edge: edgeOf(t), lock: lock }; }
  var PRICE_LEGEND = '<div class="legend"><span><i style="background:var(--navy-3)"></i>Chance implied by the price</span><span><i style="background:var(--orange)"></i>Our chance</span><span><b class="edge-chip pos">+3.0%</b> Edge' + ix("How much bigger the price is than it should be: our chance \u00d7 price \u2212 1. +6% means about 6p extra value per \u00a31 staked, over time.") + '</span></div>';
  /* Owner 12 Nov 12:28-12:37: "What the price says" fold-out bar (CTA header + chart), used under each Tips day and under each home block */
  function priceBar(rows, what, inner) {
    if (!rows.length) return "";
    var ed = rows.filter(function (r) { return !r.lock && r.edge != null; }), avg = ed.length ? ed.reduce(function (m, r) { return m + r.edge; }, 0) / ed.length : null, top = ed.slice().sort(function (a, b) { return b.edge - a.edge; })[0];
    return '<details class="day-price"><summary><span class="dpx-ic" aria-hidden="true">%</span><span class="dpx-t"><b>What the price says</b><small>Our chance v the bookmaker’s for ' + what + '</small></span>' +
      '<span class="dpx-chips">' + (avg != null ? '<span class="dpx-chip pos">Avg edge ' + pct(avg, true) + '</span>' : "") + (top ? '<span class="dpx-chip">Biggest ' + pct(top.edge, true) + ' · ' + top.lbl.replace(/<[^>]+>/g, "") + '</span>' : "") + '</span><span class="dpx-btn">See the chart</span></summary>' +
      (inner || '<div class="data-rows">' + rows.map(priceRowHTML).join("") + "</div>") + PRICE_LEGEND + "</details>";
  }
  function dayPrice(items) {
    var rows = items.filter(function (t) { return t.price; }).map(tipPriceRow);
    return priceBar(rows, "these " + rows.length + (rows.length === 1 ? " tip" : " tips"));
  }
  function tipsBar(list, what) { var rows = list.filter(function (t) { return t && t.price; }).map(tipPriceRow); return priceBar(rows, what); }
  function accaBar(accas, isCmb) {
    var rows = [], inner = accas.map(function (a) {
      var P = a.legs.reduce(function (m, l) { return m * l.price; }, 1), C = a.legs.reduce(function (m, l) { return m * l.chance; }, 1);
      var legs = a.legs.slice().sort(function (x, y) { return new Date(x.start) - new Date(y.start); });
      var cm = isCmb && isCmb(a);
      var r = { lbl: (cm ? a.title : a.legs.length + "-fold acca") + " @ " + accaOdds(P), sub: (cm ? (a.meister === "tom" || a.meister === "meister" ? "Original Combo Meister" : "Doubles Meister") : (a.meister === "tom" || a.meister === "meister") ? "Original Acca Meister" : "Acca Meister") + " · first leg " + fmtTime(legs[0].start).eat + " UK · our chance 1 in " + Math.round(1 / C).toLocaleString("en-GB"), event: esc(a.type), price: P, prob: C, edge: P * C - 1 };
      rows.push(r);
      return '<div class="data-rows">' + priceRowHTML(r) + '</div><details class="dp-legs"><summary>Show the ' + legs.length + " legs</summary>" + '<div class="data-rows">' + legs.map(function (l) { return priceRowHTML({ lbl: esc(legSel(l)), sub: fmtTime(l.start).eat + " UK", event: l.event, price: l.price, prob: l.chance, edge: l.price * l.chance - 1 }); }).join("") + "</div></details>";
    }).join("");
    return priceBar(rows, "these " + accas.length + (isCmb ? (accas.length === 1 ? " combo or acca" : " combos and accas") : accas.length === 1 ? " acca" : " accas") + " and every leg", inner);
  }
  function homePrice(el) {
    var seen = {}, groups = [];
    var add = function (title, rows) { rows = rows.filter(function (r) { var k = r.key; if (seen[k]) return false; seen[k] = 1; return true; }); if (rows.length) groups.push([title, rows]); };
    var tipR = function (t) { var r = tipPriceRow(t); r.key = t.id; return r; };
    add("Featured tips", heroIds().map(function (id) { return TIPS.filter(function (t) { return t.id === id; })[0]; }).filter(Boolean).map(tipR));
    add("Next tips", upcoming().slice(0, 4).map(tipR));
    var acc = [openAcca(function (a) { return a.legs.length <= 6; }), openAcca(function (a) { return a.legs.length > 6 && a.legs.length <= 10; })].filter(Boolean);
    /* Owner 12 Nov 12:26: each boxed acca is one row in the same style (whole-acca chance v price), with ALL its legs in a fold-out underneath (no de-duplication across accas) */
    var accaHTML = acc.map(function (a) {
      var P = a.legs.reduce(function (m, l) { return m * l.price; }, 1), C = a.legs.reduce(function (m, l) { return m * l.chance; }, 1);
      var legs = a.legs.slice().sort(function (x, y) { return new Date(x.start) - new Date(y.start); });
      var row = priceRowHTML({ lbl: a.legs.length + "-fold acca @ " + accaOdds(P), sub: "Acca Meister \u00b7 first leg " + fmtTime(legs[0].start).eat + " UK \u00b7 our chance 1 in " + Math.round(1 / C).toLocaleString("en-GB"), event: esc(a.type), price: P, prob: C, edge: P * C - 1 });
      return row + '<details class="dp-legs"><summary>Show the ' + legs.length + " legs</summary>" + '<div class="data-rows">' + legs.map(function (l) { return priceRowHTML({ lbl: esc(legSel(l)), sub: fmtTime(l.start).eat + " UK", event: l.event, price: l.price, prob: l.chance, edge: l.price * l.chance - 1 }); }).join("") + "</div></details>";
    }).join("");
    el.innerHTML = groups.length || acc.length ? groups.map(function (g) { return '<h3 class="dp-group">' + g[0] + '</h3><div class="data-rows">' + g[1].map(priceRowHTML).join("") + "</div>"; }).join("") +
      (acc.length ? '<h3 class="dp-group">Accas</h3><div class="data-rows dp-accas">' + accaHTML + "</div>" : "") + PRICE_LEGEND +
      '<p class="dp-more"><a href="/tips">Every open tip, day by day, on the Tips page →</a></p>' : '<p class="empty">The numbers appear with the next tips.</p>';
  }
  function dataPanel(el) {
    var cmUp = BM.CLOSE.filter(function (t) { return t.result === "open" && isP2(t) && new Date(t.start) > Date.now(); }).sort(byStart);
    var src = dp.meister === "close" ? cmUp : upcoming();
    if (!src.length) { el.innerHTML = '<p class="empty">The numbers appear with the next tips.</p>'; return; }
    var days = [], sports = [], ms = [];
    src.forEach(function (t) { var k = dayKey(tDay(t)); if (days.indexOf(k) < 0) days.push(k); if (sports.indexOf(t.sport) < 0) sports.push(t.sport); if (ms.indexOf(t.meister) < 0) ms.push(t.meister); });
    days.sort(); sports.sort();
    var list = src.filter(function (t) { return (dp.meister === "all" || t.meister === dp.meister) && (dp.sport === "all" || t.sport === dp.sport) && (dp.day === "all" || dayKey(tDay(t)) === dp.day); });
    var ek = function (t) { return locked(t) || edgeOf(t) == null ? -9 : edgeOf(t); };
    if (dp.sort === "edge") list.sort(function (x, y) { return ek(y) - ek(x); });
    else if (dp.sort === "chance") list.sort(function (x, y) { return (locked(y) ? 0 : 1 / y.price) - (locked(x) ? 0 : 1 / x.price); });
    var LIMIT = 8, shown = dp.all ? list : list.slice(0, LIMIT);
    var opt = function (v, label, cur) { return '<option value="' + esc(v) + '"' + (cur === v ? " selected" : "") + ">" + esc(label) + "</option>"; };
    var controls = '<div class="narrow dp-ctl">' +
      '<label class="nf"><span class="seg-label">Meister</span><select data-dp="meister">' + opt("all", "All Meisters", dp.meister) + MEISTERS.filter(function (m) { return ms.indexOf(m.id) >= 0; }).map(function (m) { return opt(m.id, m.name, dp.meister); }).join("") + (cmUp.length || dp.meister === "close" ? opt("close", "The Close Meister", dp.meister) : "") + "</select></label>" +
      '<label class="nf"><span class="seg-label">Sport</span><select data-dp="sport">' + opt("all", "All sports", dp.sport) + sports.map(function (x) { return opt(x, x, dp.sport); }).join("") + "</select></label>" +
      '<label class="nf"><span class="seg-label">Day</span><select data-dp="day">' + opt("all", "All days", dp.day) + days.map(function (k) { return opt(k, dayLabel(k), dp.day); }).join("") + "</select></label>" +
      '<label class="nf"><span class="seg-label">Sort</span><select data-dp="sort">' + opt("start", "Start time", dp.sort) + opt("edge", "Biggest edge", dp.sort) + opt("chance", "Most likely", dp.sort) + "</select></label></div>";
    var rows = shown.length ? '<div class="data-rows">' + shown.map(function (t) {
      var lock = locked(t), mkt = 1 / t.price, e = edgeOf(t), tm = fmtTime(t.start), m = meisterById(t.meister);
      return '<div class="data-row"><p class="lbl">' + (lock ? "Pro selection" : selHTML(t)) + "<span>" + tm.eat + " UK · " + esc(t.sport) + " · " + esc(m.short || m.name) + "</span><span>" + esc(t.event) + "</span></p>" +
        '<div class="bar-track" role="img" aria-label="Bookmaker chance ' + pct(mkt) + (t.prob ? ", our chance " + pct(t.prob) : "") + '"><div class="bar-fill" style="width:' + (lock ? 0 : mkt * 100).toFixed(1) + '%"></div>' +
        (t.prob && !lock ? '<span class="bar-mark" style="left:calc(' + (t.prob * 100).toFixed(1) + '% - 1.5px)"></span>' : "") + "</div>" +
        '<span class="num">' + (lock ? "–" : pct(mkt)) + (!lock && e != null ? '<span class="edge-chip ' + cls(e) + '" title="Edge">' + pct(e, true) + "</span>" : "") + "</span></div>";
    }).join("") + "</div>" : '<p class="empty">No open tips match these choices.</p>';
    var more = list.length > LIMIT ? '<p class="dp-more"><button type="button" class="pill small" data-dp-all>' + (dp.all ? "Show top " + LIMIT : "Show all " + list.length) + "</button> <span>" + shown.length + " of " + list.length + " shown</span></p>" : (list.length ? '<p class="dp-more"><span>' + list.length + " shown</span></p>" : "");
    el.innerHTML = controls + rows + more +
      '<div class="legend"><span><i style="background:var(--navy-3)"></i>Chance implied by the price</span><span><i style="background:var(--orange)"></i>Our chance (shown on live tips)</span><span><b class="edge-chip pos">+3.0%</b> <b class="edge-chip neg">−9.8%</b> Edge</span></div>' +
      '<dl class="explain"><div><dt>Implied chance</dt><dd>1 ÷ decimal price. A 2.00 price says 50%. It includes the bookmaker\'s margin, so it runs a little high.</dd></div>' +
      '<div><dt>Our chance</dt><dd>Our own estimate, written down before we look at the odds and kept for checking later.</dd></div>' +
      '<div><dt>Edge</dt><dd>Our chance × price − 1. From 20 Nov every Number Cruncher tip has an edge of +5% to +14%, the band where our record shows real value; +14% or more is treated as a price error and not tipped. NCM Pro = prices 2.00 and above; NCM Free = prices under 2.00, open to everyone. <a href="/how-we-pick">How we pick</a>.</dd></div></dl>';
    $$("[data-dp]", el).forEach(function (sel) { sel.addEventListener("change", function () { dp[sel.getAttribute("data-dp")] = sel.value; dp.all = false; dataPanel(el); }); });
    var mb = $("[data-dp-all]", el); if (mb) mb.addEventListener("click", function () { dp.all = !dp.all; dataPanel(el); });
  }
  /* Owner 12 Nov 14:01: News and Reviews in the card style (header band, one tag row, fixed-height text, CTA) */
  var NEWS_COL = { Method: "#FFC629", Industry: "#FFC629", Preview: "#FFC629", BetMeisters: "#FFC629" };
  function newsCard(s) {
    var col = NEWS_COL[s.category] || "#A9B4C8", d = new Date(s.date + "T12:00:00+03:00");
    var ds = d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
    return '<li class="ccard" style="border-top-color:' + col + '"><a class="ccard-a" href="' + s.href + '"><div class="ccard-hd"><p class="hc-label" style="color:' + col + '">' + esc(s.category) + "<small>" + ds + " · " + s.readMins + " min read</small></p></div>" +
      '<div class="ccard-tags"><span class="ccard-tag" style="box-shadow:inset 3px 0 0 ' + col + '">' + esc(s.category) + '</span><span class="ccard-tag">' + s.readMins + " min</span></div>" +
      '<h3 class="ccard-t">' + esc(s.title) + '</h3><p class="ccard-p">' + esc(s.standfirst) + '</p><span class="ccard-go">Read the story →</span></a></li>';
  }
  function newsBlock(el, n) {
    var list = BM.NEWS.slice().sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; }).slice(0, n || 3);
    el.innerHTML = '<ul class="ccards c3">' + list.map(newsCard).join("") + "</ul>";
  }
  /* Owner 18 Nov 11:30: .com = tips; news and reviews come from BetMeisters.news (news_feed.js, refreshed at every .news batch) */
  var FEED_COL = new Proxy({}, { get: function () { return "#FFC629"; } }) /* one accent for news labels */;
  function feedCard(a) {
    var col = FEED_COL[a.label] || "#A9B4C8", d = new Date(a.date), ds = d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: SITE_TZ });
    return '<li class="ccard nf" style="border-top-color:' + col + '"><a class="ccard-a" href="' + esc(a.href) + '"><div class="ccard-hd"><p class="hc-label" style="color:' + col + '">' + esc(a.label) + "<small>" + ds + (a.read ? " · " + a.read + " min read" : "") + "</small></p></div>" +
      '<h3 class="ccard-t">' + esc(a.title) + '</h3><p class="ccard-p">' + esc(a.dek) + '</p><span class="ccard-go">' + (window.BM_MERGE ? "Read →" : "Read on BetMeisters.news ↗") + '</span></a></li>';
  }
  function feedNews(el) {
    var F = BM.NEWSFEED || { articles: [] }, L = F.articles || [];
    if ($("#news-more") && F.base) $("#news-more").href = F.base;
    if (el.id === "news-block") L = L.slice(0, 4); /* Owner 29 Nov: 4 stories on the homepage */
    el.innerHTML = L.length ? '<ul class="ccards c3 nf-grid">' + L.map(feedCard).join("") + "</ul>" : '<p class="empty">News, previews and guides are on <a href="' + esc(F.base || "#") + '" target="_blank" rel="noopener">BetMeisters.news</a>.</p>';
  }
  function feedReviews(el) {
    if (!el) return; /* Owner 14 Dec: reviews block off the homepage */
    var F = BM.NEWSFEED || {}, R = F.reviews || [];
    el.innerHTML = R.length ? '<ul class="ccards c3">' + R.map(function (r) { return '<li class="ccard rv" style="border-top-color:var(--yellow)"><a class="ccard-a" href="' + esc(r.href) + '"><div class="ccard-hd"><p class="hc-label" style="color:var(--yellow)">' + esc(r.name) + '<small>' + esc(r.kind || "Bookmaker review") + '</small></p></div><p class="ccard-p">' + esc(r.summary) + '</p><span class="ccard-go">' + (window.BM_MERGE ? "Read the review →" : "Read on BetMeisters.news ↗") + '</span></a></li>'; }).join("") + "</ul>" :
      '<div class="nf-soon"><p><b>Bookmaker reviews are coming to BetMeisters.news.</b> Every operator scored on evidence: licence, prices, payments and safer gambling tools.</p><a class="more" href="' + esc(F.base || "#") + '" target="_blank" rel="noopener">Visit BetMeisters.news ↗</a></div>';
  }
  function reviewRegion(r) { var t = r.summary + " " + r.name; return /crypto|Curaçao|Anjouan/i.test(t) ? "Crypto" : /US states|US sportsbook|Big US/i.test(t) ? "US" : /South Africa/i.test(t) ? "South Africa" : "UK & Ireland"; }
  function reviewCard(r) {
    var reg = reviewRegion(r), ini = esc(r.name.replace(/[^A-Za-z0-9]/g, "").slice(0, 2).toUpperCase());
    return '<li class="ccard rv" style="border-top-color:var(--yellow)"><a class="ccard-a" href="' + r.href + '"><div class="ccard-hd"><span class="mono-badge sm" aria-hidden="true">' + ini + '</span><p class="hc-label" style="color:var(--yellow)">' + esc(r.name) + "<small>Bookmaker review</small></p></div>" +
      '<div class="ccard-tags"><span class="ccard-tag" style="box-shadow:inset 3px 0 0 var(--yellow)">' + reg + '</span><span class="ccard-tag">No commissions</span></div>' +
      '<p class="ccard-p">' + esc(r.summary) + '</p><p class="ccard-best"><b>Best for:</b> ' + esc(r.bestFor) + '</p><span class="ccard-go">Read the review →</span></a></li>';
  }
  function reviewCards(el, homeOnly) {
    /* Owner 12 Nov 14:04: rows of three (home: one row; Reviews page: full rows of three) */
    var ord = { "UK & Ireland": 0, US: 1, "South Africa": 2, Crypto: 3 };
    var list = homeOnly ? BM.REVIEWS.slice().sort(function (a, b) { return ord[reviewRegion(a)] - ord[reviewRegion(b)]; }).slice(0, 6) : BM.REVIEWS; /* Owner 12 Nov 14:07: home shows two rows of three, UK & Ireland first */
    el.innerHTML = '<ul class="ccards c3">' + list.map(reviewCard).join("") + "</ul>";
  }

  /* Owner 12 Nov 15:21: tab bar in the filter-pill style, used on Meisters, News and Reviews */
  function tabBar(el, label, tabs, cur, onPick) {
    el.innerHTML = '<div class="filters pg-tabs" role="tablist" aria-label="' + esc(label) + '"><span class="seg-label">' + esc(label) + "</span>" + tabs.map(function (t) {
      return '<button type="button" class="pill" role="tab" data-tab="' + esc(t[0]) + '" aria-pressed="' + (t[0] === cur) + '" aria-selected="' + (t[0] === cur) + '">' + (t[2] ? '<span class="mdot" style="background:' + t[2] + '"></span>' : "") + esc(t[1]) + (t[3] != null ? ' <b class="tab-n">' + cn(t[3]) + "</b>" : "") + "</button>"; }).join("") + "</div>";
    $$("[data-tab]", el).forEach(function (b) { b.addEventListener("click", function () { onPick(b.getAttribute("data-tab")); }); });
  }
  /* ---------- filters (tips & results pages) ---------- */
  /* Owner 30 Nov 21:55-22:09: "Racing today: no bet" card. Data from /racing_today.json (racing_today.py, rebuilt every site build).
     Shown only on the UK day it describes and only when there is no Racing Meister tip that day. Watched horses are not tips and are never counted. */
  var RT = null, RT_WAIT = [];
  function loadRT(cb) { if (RT !== null) return cb(RT); RT_WAIT.push(cb); if (RT_WAIT.length > 1) return;
    try { fetch("/racing_today.json", { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : false; }).then(function (j) { RT = j || false; RT_WAIT.forEach(function (f) { f(RT); }); RT_WAIT = []; }).catch(function () { RT = false; RT_WAIT.forEach(function (f) { f(RT); }); RT_WAIT = []; }); } catch (e) { RT = false; cb(RT); } }
  function ukDay(d) { try { return new Date(d).toLocaleDateString("en-CA", { timeZone: "Europe/London" }); } catch (e) { return String(d).slice(0, 10); } }
  function rtShow(rt) { if (!rt || rt.day !== ukDay(Date.now())) return false;
    return !(BM.TIPS || []).some(function (t) { return t.meister === "ncmr" && !t.hidden && t.racingMethod === "v2" && ukDay(t.start) === rt.day; }); }
  function rtHead(rt) { var n = rt.checked || 0;
    var ukh = +new Date().toLocaleString("en-GB", { timeZone: "Europe/London", hour: "2-digit", hour12: false }); if (!n && rt.finished) return ["no bet", "There was no racing bet today: no horse was far enough above our fair odds (2%+ against the exchange), in a top race, with a racing case behind it. No bet is better than a bet without an edge."]; if (!n && ukh >= 9) return ["no bet yet", "No horse is far enough above our fair odds (2%+ against the exchange), in a top race (Class 1 to 3, Listed or Group, or £15,000+), with a racing case behind it, so we are not betting yet. We check every UK and Irish race every 10 minutes" + (rt.last_off ? " until the last race at " + rt.last_off + " UK" : "") + "."];
    if (!n) return ["checks start at 08:30 UK", "We check every UK and Irish race every 10 minutes from 08:30 UK until the last race. A horse is tipped only when its price is far enough above its fair chance and two bookmakers agree."];
    if (rt.finished) return ["no bet", "We checked " + (rt.races && rt.races >= n ? rt.races : n) + " UK and Irish races today. None had a horse far enough above our fair odds, in a top race, with a racing case behind it, so there was no racing bet. No bet is better than a bet without an edge."];
    return ["no bet yet", "We have checked " + n + (rt.races && rt.races >= n ? " of " + rt.races : "") + " UK and Irish races so far. No horse is far enough above our fair odds (2%+ against the exchange), in a top race (Class 1 to 3, Listed or Group, or £15,000+), with a racing case behind it, so we are not betting yet. We check again every 10 minutes" + (rt.last_off ? " until the last race at " + rt.last_off + " UK" : "") + "."]; }
  function rtCSS() { if (document.getElementById("rt-css")) return; var st = document.createElement("style"); st.id = "rt-css";
    st.textContent = ".rt-card{background:var(--surface,#fff);border:1px solid var(--line,#D9DFEC);border-left:5px solid #22386A;border-radius:12px;padding:14px 16px;margin:10px 0 14px}.rt-card h3{margin:0 0 6px;font-size:18px}.rt-card p{margin:0 0 6px;line-height:1.5}.rt-card ul{margin:6px 0;padding-left:18px}.rt-card li{font-size:14px}.rt-card small{color:var(--ink-3,#55627F);font-size:13px}.rt-line{display:block;background:var(--surface,#fff);border:1px solid var(--line,#D9DFEC);border-left:5px solid #22386A;border-radius:12px;padding:10px 14px;margin:10px 0;font-size:15px;color:inherit;text-decoration:none}.rt-line b{margin-right:4px}.rt-line span{color:var(--ink-3,#55627F)}";
    document.head.appendChild(st); }
  function rtCardHTML(rt) { var h = rtHead(rt), w = rt.watched || [];
    return '<div class="rt-card"><h3>Racing today (' + esc(rt.day_label) + "): " + h[0] + "</h3><p>" + esc(h[1]) + "</p>" + (rt.checked && w.length ? "<p><b>Closest we watched</b> (not tips, not counted in our record):</p><ul>" +
      w.map(function (x) { return "<li>" + esc(x.course) + " " + esc(x.off_uk) + " UK · " + esc(x.horse) + " · best price " + x.price.toFixed(2) + ", our fair price " + x.fair.toFixed(2) + " (+" + x.edge.toFixed(1) + "%)</li>"; }).join("") +
      "</ul><small>These were under our bar, so we did not bet them.</small>" : "") + "</div>"; }
  function rtCard(el) { if (!el) return; loadRT(function (rt) { if (!rtShow(rt)) { el.innerHTML = ""; return; } rtCSS(); el.innerHTML = rtCardHTML(rt); }); }
  function rtLine(el) { if (!el) return; loadRT(function (rt) { if (!rtShow(rt) || el.innerHTML.replace(/\s/g, "")) return; rtCSS(); var h = rtHead(rt);
    el.innerHTML = '<a class="rt-line" href="/tips#racing-today"><b>Racing today: ' + h[0] + "</b><span>" + (rt.checked ? (rt.checked + " races checked · ") : "") + "see why →</span></a>"; }); }
  var filt = { tier: "all", meister: "all", when: "all", day: "all", sport: "all", bt: "all", q: "", edge: 0 };
  /* Owner 23 Dec (draft, Meisters profiles): /results?meister=cruncher|combo opens the results page filtered to that Meister */
  (function () { var q = /[?&]meister=(cruncher|combo)\b/.exec(location.search || ""); if (q) filt.meister = q[1]; })();
  function betType(t) {
    if (t.betType) return t.betType;
    var m = (t.market || "") + " " + (t.selection || "");
    var R = [[/double|treble|acca|accumulator/i, "Multiple"], [/scorecast|wincast/i, "Scorecast"], [/goalscorer|to score/i, "Goalscorer"],
      [/both teams/i, "BTTS"], [/correct score|exact score/i, "Correct score"], [/half.?time ?\/ ?full.?time|ht\/ft/i, "Half-time/Full-time"],
      [/corner/i, "Corners"], [/card|booking/i, "Cards"], [/draw no bet/i, "Draw no bet"], [/double chance/i, "Double chance"],
      [/handicap|spread|puck line/i, "Handicap"], [/player|points|rebounds|assists|shots|aces|passing|rushing|receiving/i, "Player props"],
      [/set betting|sets|frame/i, "Set / frame betting"], [/forecast|tricast/i, "Forecast"], [/first half|1st half|second half|2nd half|quarter|period/i, "Half / period"],
      [/total|over|under/i, "Over/Under"], [/outright|to win the|winner of|top scorer|relegat|promot/i, "Outright"]];
    for (var i = 0; i < R.length; i++) if (R[i][0].test(m)) return R[i][1];
    if (t.ew || /each way/i.test(m)) return "Each way";
    return "Win / match result";
  }
  function dayLabel(k) {
    var today = dayKey(new Date().toISOString()), tmr = dayKey(new Date(Date.now() + 864e5).toISOString()), yst = dayKey(new Date(Date.now() - 864e5).toISOString());
    var d = new Date(k + "T12:00:00+03:00"), nice = new Intl.DateTimeFormat("en-GB", { timeZone: SITE_TZ, weekday: "long", day: "numeric", month: "long" }).format(d);
    return (k === today ? "Today · " : k === tmr ? "Tomorrow · " : k === yst ? "Yesterday · " : "") + nice;
  }
  /* day / sport / search controls; options come from the list on screen */
  function narrowBar(el, list, onChange) {
    if (!el) return;
    var days = [], sports = [], bts = [];
    var onTips = document.body.getAttribute("data-page") === "tips"; /* Owner 25 Nov 11:13: Tips lists only sports and bet types we have open tips in; Results keeps every sport ever tipped */
    list.forEach(function (t) { var k = dayKey(listDay(t)); if (days.indexOf(k) < 0) days.push(k); if (onTips && t.result !== "open") return; if (sports.indexOf(t.sport) < 0) sports.push(t.sport); var bt = betType(t); if (bts.indexOf(bt) < 0) bts.push(bt); });
    days.sort(); sports.sort();
    if (filt.day !== "all" && days.indexOf(filt.day) < 0) days.push(filt.day);
    if (filt.sport !== "all" && sports.indexOf(filt.sport) < 0) sports.push(filt.sport);
    /* Owner 9 Nov 09:45: Search was glitchy. Cause: every keystroke / change re-built the whole bar, so a tap on Search could land on
       a button that had just been replaced. Now the bar is built once and only re-built when its options change; typing is debounced. */
    var sig = JSON.stringify([days, sports, bts.slice().sort(), filt.day, filt.sport, filt.bt]);
    if (el.__bmSig === sig && $("#f-q", el)) { el.__bmOnChange = onChange; if (document.activeElement !== $("#f-q", el)) $("#f-q", el).value = filt.q; return; }
    el.__bmSig = sig; el.__bmOnChange = onChange;
    onChange = function () { el.__bmOnChange(); };
    var hadFocus = document.activeElement && document.activeElement.id === "f-q", caret = hadFocus ? document.activeElement.selectionStart : 0;
    el.innerHTML = '<div class="narrow">' +
      '<label class="nf"><span class="seg-label">Day</span><select id="f-day"><option value="all">All days</option>' + days.map(function (k) { return '<option value="' + k + '"' + (filt.day === k ? " selected" : "") + ">" + esc(dayLabel(k)) + "</option>"; }).join("") + "</select></label>" +
      '<label class="nf"><span class="seg-label">Sport</span><select id="f-sport"><option value="all">All sports</option>' + sports.map(function (x) { return '<option' + (filt.sport === x ? " selected" : "") + ">" + esc(x) + "</option>"; }).join("") + "</select></label>" +
      '<label class="nf"><span class="seg-label">Bet type</span><select id="f-bt"><option value="all">All bet types</option>' + bts.sort().map(function (x) { return '<option' + (filt.bt === x ? " selected" : "") + ">" + esc(x) + "</option>"; }).join("") + "</select></label>" +
      '<label class="nf nf-q"><span class="seg-label">Event</span><input id="f-q" type="search" placeholder="Team or league" value="' + esc(filt.q) + '"></label>' +
      '<div class="nf-btns"><button type="button" class="pill small nf-go" data-search>Search</button><button type="button" class="pill small" data-clear>Clear</button><button type="button" class="pill small" data-expand="1">Expand all</button><button type="button" class="pill small" data-expand="0">Collapse all</button></div></div>';
    $("#f-day", el).addEventListener("change", function (e) { filt.day = e.target.value; onChange(); });
    $("#f-sport", el).addEventListener("change", function (e) { filt.sport = e.target.value; onChange(); });
    $("#f-bt", el).addEventListener("change", function (e) { filt.bt = e.target.value; onChange(); });
    var qT = null;
    $("#f-q", el).addEventListener("input", function (e) { filt.q = e.target.value; clearTimeout(qT); qT = setTimeout(onChange, 250); });
    $("#f-q", el).addEventListener("search", function (e) { filt.q = e.target.value; clearTimeout(qT); onChange(); });
    /* Owner 5 Nov 11:46: explicit Search button (filters also apply as you change them); Enter in the event box searches too */
    var go = function () { clearTimeout(qT); filt.day = $("#f-day", el).value; filt.sport = $("#f-sport", el).value; filt.bt = $("#f-bt", el).value; filt.q = $("#f-q", el).value; onChange(); };
    $("[data-search]", el).addEventListener("click", go);
    $("#f-q", el).addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); go(); } });
    $("[data-clear]", el).addEventListener("click", function () { clearTimeout(qT); filt.day = "all"; filt.sport = "all"; filt.bt = "all"; filt.q = ""; $("#f-q", el).value = ""; onChange(); });
    $$("[data-expand]", el).forEach(function (b) { b.addEventListener("click", function () { var open = b.getAttribute("data-expand") === "1"; $$("details.trow, details.tcx-d, details.rrx").forEach(function (d) { d.open = open; }); }); });
    if (hadFocus) { var q = $("#f-q", el); q.focus(); try { q.setSelectionRange(caret, caret); } catch (e) { } }
  }
  function narrow(list) {
    var q = filt.q.trim().toLowerCase();
    return list.filter(function (t) {
      return (filt.day === "all" || dayKey(listDay(t)) === filt.day) && (filt.sport === "all" || t.sport === filt.sport) && (filt.bt === "all" || betType(t) === filt.bt) &&
        (!q || [t.event, t.comp, t.sport, locked(t) ? "" : t.selection].join(" ").toLowerCase().indexOf(q) >= 0);
    });
  }
  /* compact row: one line per tip, opens to the full card */
  /* Owner 18 Dec 10:50 (3): a double shows where it is in its journey - leg 1 of 2 before the start, leg 1 won while it waits, the leg in play */
  function dblStatus(t) {
    if (!t.combo || !t.legs || t.result !== "open") return "";
    var L = t.legs.slice().sort(function (x, y) { return new Date(x.start) - new Date(y.start); }), n = L.length, won = L.filter(function (l) { return /won|void/.test(l.result || ""); }).length;
    var live = L.filter(legLive)[0], next = L.filter(function (l) { return (!l.result || l.result === "open") && new Date(l.start) > Date.now(); })[0], txt;
    if (live) txt = "Leg " + (L.indexOf(live) + 1) + " of " + n + " in play";
    else if (!won && next) txt = "Leg 1 of " + n + " at " + fmtTime(next.start).eat + " UK";
    else if (next) txt = (won === 1 ? "Leg 1 won" : won + " legs won") + " \u00b7 leg " + (L.indexOf(next) + 1) + " at " + fmtTime(next.start).eat + " UK";
    else return "";
    return '<b class="dbl-st">' + txt + "</b> \u00b7 ";
  }
  function tipRow(t) {
    var done = t.result !== "open", tm = fmtTime(done ? tDay(t) : nextLegStart(t)), lock = locked(t); /* 23 Dec sweep fix (W19): a settled double shows its last leg's time, the UK day and order it is listed by */
    var right = done
      ? '<span class="res ' + t.result + '"' + resTitle(t) + '>' + resTxt(t) + '</span><span class="tr-pl pts ' + cls(profit(t)) + '">' + pts(profit(t)) + "</span>"
      : '<span class="tr-price">' + (lock ? "–" : fmtOdds(t.price)) + '</span><span class="tr-stake">' + stakeLbl(t) + "</span>";
    return '<details class="trow" data-tier="' + t.tier + '"><summary>' +
      '<span class="tr-time">' + tm.eat + ' UK' + ALT(tm, "<small>", "</small>") + '</span>' +
      '<span class="tr-main"><span class="tr-sel">' + (lock ? ICON.lock + " Pro tip" : selHTML(t)) + '</span><span class="tr-ev">' + (t.combo && done && /^(tips|results)$/.test(page) ? '<span class="rrx-legs">' + trLegs(t).map(function (l) { var s = trLegState(l); return '<span class="rrx-leg ' + s + '"><b>' + (s === "w" ? "\u2713" : s === "l" ? "\u2717" : s === "v" ? "\u2013" : "\u00b7") + "</b>" + esc(legSel(l)) + " @ " + fmtOdds(l.price) + " <i>" + esc(l.event || "") + "</i></span>"; }).join("") + "</span>" /* Owner 23 Dec (draft): each leg with its result, like the homepage box */ : t.combo ? dblStatus(t) + t.legs.map(function (l) { return esc(legSel(l)) + " @ " + fmtOdds(l.price) + " (" + esc(l.event) + ")"; }).join(" \u00b7 ") : esc(t.event) + " · " + esc(t.sport) + (t.comp && t.comp !== t.sport ? " · " + esc(t.comp) : "")) + "</span></span>" +
      '<span class="tr-tags">' + tierPill(t) + '<span class="badge ' + t.meister + '" title="' + esc(meisterById(t.meister).name) + '">' + esc(meisterById(t.meister).initials) + "</span>" + secTag(t) + extraTags(t) + "</span>" +
      '<span class="tr-right">' + right + '</span><span class="tr-chev" aria-hidden="true"></span></summary>' +
      '<div class="tr-body"><ul class="htips one">' + homeTip(t) + "</ul></div></details>";
  }
  function tipList(list, emptyMsg, newestFirst, withPrice) {
    if (!list.length) return '<div class="empty">' + emptyMsg + "</div>";
    var groups = [], cur = null;
    list.forEach(function (t) { var k = dayKey(listDay(t)); if (!cur || cur.k !== k) { cur = { k: k, items: [] }; groups.push(cur); } cur.items.push(t); });
    return groups.map(function (g) {
      return '<section class="tday"><h3 class="tday-h">' + esc(dayLabel(g.k)) + ' <span class="count">' + g.items.length + (g.items.length === 1 ? " tip" : " tips") + '</span></h3><div class="tlist">' + g.items.map(tipRow).join("") + "</div>" + (withPrice ? dayPrice(g.items) : "") + "</section>";
    }).join("");
  }
  function filterBar(el, onChange) {
    var tiers = [["all", "All tiers", null], ["free", "Number Cruncher Free", NCM_FREE], ["pro", "Number Cruncher Pro", NCM_PRO], ["dfree", "Doubles Free", "#8CCBEF"], ["dpro", "Doubles Pro", "#1A7DB5"]]; /* Owner 12 Dec: racing + NAP (racing only) retired */ /* Owner 26 Nov: Pro Picks and Meister Special filters retired */ /* Owner 20 Nov 20:21: Premium League filter */
    /* Owner 5 Nov 11:47: Phase 2 has three Meisters; the Drift and Close Meister and Best Value filters are gone (their records stay in the data) */
    if (["allwith", "removed", "close"].indexOf(filt.meister) >= 0) filt.meister = "all";
    if (filt.tier === "value") filt.tier = "all";
    var ms = [["all", "All Meisters"]].concat(MEISTERS.filter(function (m) { return m.id !== "removed"; }).map(function (m) { return [m.id, m.name]; }));
    el.innerHTML = '<div class="filters" role="group" aria-label="Filter by tier"><span class="seg-label">Tier</span>' + tiers.map(function (t) { return '<button type="button" class="pill" data-ft="' + t[0] + '" aria-pressed="' + (filt.tier === t[0]) + '">' + (t[2] ? '<span class="dot" style="background:' + t[2] + '"></span>' : "") + t[1] + "</button>"; }).join("") + "</div>" +
      '<div class="filters" role="group" aria-label="Filter by Meister"><span class="seg-label">Meister</span>' + ms.map(function (m) { return '<button type="button" class="pill" data-fm="' + m[0] + '" aria-pressed="' + (filt.meister === m[0]) + '">' + (MCOLOR[m[0]] ? '<span class="dot" style="background:' + MCOLOR[m[0]] + '"></span>' : "") + esc(m[1]) + "</button>"; }).join("") + "</div>";
    $$("[data-ft]", el).forEach(function (b) { b.addEventListener("click", function () { filt.tier = b.getAttribute("data-ft"); filterBar(el, onChange); onChange(); }); });
    $$("[data-fm]", el).forEach(function (b) { b.addEventListener("click", function () { filt.meister = b.getAttribute("data-fm"); filterBar(el, onChange); onChange(); }); });
    /* Owner 12 Nov 10:41: minimum-edge filter, 1 to 25%, type a number or use the slider */
    var ed = document.createElement("div"); ed.className = "filters edge-filter"; ed.setAttribute("role", "group"); ed.setAttribute("aria-label", "Filter by minimum edge");
    ed.innerHTML = '<span class="seg-label">Min edge</span><input type="range" min="0" max="25" step="1" value="' + filt.edge + '" aria-label="Minimum edge slider"><input type="number" min="1" max="25" step="1" inputmode="numeric" placeholder="1-25" value="' + (filt.edge || "") + '" aria-label="Minimum edge in percent"><span class="edge-unit">%</span><span class="edge-read">' + (filt.edge ? "Edge " + filt.edge + "% or more" : "Any edge") + '</span>' + (filt.edge ? '<button type="button" class="pill" data-fe-clear>Clear</button>' : "");
    el.appendChild(ed);
    var rng = ed.querySelector('input[type="range"]'), num = ed.querySelector('input[type="number"]'), rd = ed.querySelector(".edge-read");
    var setE = function (v, from) { v = Math.max(0, Math.min(25, Math.round(+v || 0))); filt.edge = v; if (from !== "r") rng.value = v; if (from !== "n") num.value = v || ""; rd.textContent = v ? "Edge " + v + "% or more" : "Any edge"; onChange(); };
    rng.addEventListener("input", function () { setE(rng.value, "r"); });
    num.addEventListener("input", function () { setE(num.value, "n"); });
    var clr = ed.querySelector("[data-fe-clear]"); if (clr) clr.addEventListener("click", function () { filt.edge = 0; filterBar(el, onChange); onChange(); });
  }
  function applyFilt(list) {
    return list.filter(function (t) {
      return (filt.tier === "all" || (filt.tier === "nap" ? t.nap : filt.tier === "hnap" ? t.humanNap : filt.tier === "value" ? t.value : filt.tier === "special" ? t.special : filt.tier === "premium" ? isPremium(t) : filt.tier === "propick" ? t.proPick : filt.tier === "human" ? t.human : filt.tier === "free" ? isNF(t) : filt.tier === "pro" ? isNP(t) : filt.tier === "pfree" ? (t.meister === "ncmp" && t.tier !== "pro") : filt.tier === "ppro" ? (t.meister === "ncmp" && t.tier === "pro") : filt.tier === "racing" ? t.meister === "ncmr" : filt.tier === "dfree" ? (t.meister === "combo" && t.tier !== "pro") : filt.tier === "dpro" ? (t.meister === "combo" && t.tier === "pro") : filt.tier === "combo" ? t.meister === "combo" : t.tier === filt.tier)) && (filt.meister === "all" ? !isRemoved(t) : filt.meister === "allwith" ? true : t.meister === filt.meister) && (!filt.edge || (edgeOf(t) != null && edgeOf(t) * 100 >= filt.edge - 1e-9));
    });
  }

  /* ---------- Phase 2 views (rebuild, 6 Nov) ---------- */
  /* Owner 25 Nov 12:24: one short dated list, the same as 'About these numbers' on the Performance page */
  var CHANGE_NOTE = '<p class="change-note">Every tip is published before the start with its price and stake, and stays on the record.</p>'; /* Owner 1 Dec: only the dates that matter to the record (no retired Meisters) */
  var P2M = ["cruncher", "combo"]; /* Owner 12 Dec: NCMR retired */ /* Owner 1 Dec: NCMP retired */ /* Owner 25 Nov 10:46: Combo Meister joins as the 4th Meister */ /* Owner 25 Nov 09:50: NCM Premium Events, own record, in site totals */ /* Owner 25 Nov: TOM retired */ /* Owner 20 Nov 10:53: NCM Racing Meister, own record, still in site totals */ /* Owner 9 Nov 08:15: Fine Margins retired; its tips stay in the site totals and the data, but it has no lines, cards, charts or open-tip rows of its own */
  var SPORTC = { F: "#33415E", R: "#5A6782", T: "#7D88A0", B: "#4A5670", U: "#6B7690", O: "#8E98AE", E: "#A9B1C3" } /* Owner 29 Nov 13:55: sports in greys + line style; colour = Meister, Pro/Free or result only */;
  var SPK = ["F", "T", "B", "U", "O", "E"]; /* Owner 12 Dec: racing retired */ /* Owner 10 Nov 08:57: basketball is its own sport; NBA and college games also carry a US tag */ /* Owner 8 Nov 19:11: eSports is its own sport */
  var SPORTN = { F: "Football", R: "Racing", T: "Tennis", B: "Basketball", U: "US sports", O: "Other sports", E: "eSports" };
  var SPORTDASH = { F: "", R: "7 4", T: "2 4", B: "10 3", U: "4 2 1 2", O: "10 3 2 3", E: "1 3" };
  var MCODE = { combo: "DM", ncmp: "NCMP", tomret: "TOM", ncmrold: "NCMROLD", tomold: "AHT", meister: "TOM", cruncher: "NCM", ncmr: "NCMR", margins: "FMM" };
  function p2() { return TIPS.filter(function (t) { return isP2(t) && !isRemoved(t) && !isRetired(t); }); } /* Owner 16 Nov 07:41: every total counts LIVE Meisters only (retired FMM left out everywhere) */
  function p2Set() { return p2().filter(function (t) { return t.result !== "open"; }).sort(byStart); }
  function sportK(t) { if (t.sport === "Esports") return "E"; var c = secOf(t); return c ? c.slice(-1) : "O"; }
  /* Owner 8 Nov 19:11: TOM's personal (manual, non-stats) picks tracked separately */
  function isPersonal(t) { return t.meister === "meister" && !!t.personal; }
  function measures(list) {
    var s = stats(list), exp = 0, expW = 0, wins = 0, ed = 0, ne = 0, cl = 0, beat = 0;
    list.forEach(function (t) {
      var e = edgeOf(t);
      if (e != null) { ed += e; ne++; }
      /* Owner 28 Nov 18:32: combos measured LEG BY LEG against each leg's own Pinnacle closing chance (every leg that has one,
         settled or still open), instead of waiting for a combo where every leg has a close. */
      if (t.combo && t.legs) t.legs.forEach(function (l) { if (typeof l.closeChance === "number" && l.closeChance > 0 && l.result !== "void") { cl++; if (l.price * l.closeChance > 1) beat++; } });
      if (t.result === "open" || t.result === "void") return;
      if (e != null) exp += t.stake * e;
      if (t.prob) expW += t.prob;
      if (t.result === "won" || t.result === "half-won") wins++;   /* 1 Jan fault fix (audit I4): half-wins counted as wins, as the won column everywhere else */
      if (!t.combo && typeof t.close === "number") { cl++; if (t.close < t.price) beat++; }
    });
    s.exp = exp; s.expW = expW; s.wins = wins; s.avgEdge = ne ? ed / ne : null; s.closeN = cl; s.beat = cl ? beat / cl : null;
    return s;
  }
  function tile(label, big, sub, c) { return '<div class="hl-tile"><p class="hl-label">' + label + '</p><p class="hl-big ' + (c || "") + '">' + big + '</p><p class="hl-sub">' + sub + "</p></div>"; }
  /* Owner 6 Nov 09:46: average odds = simple average of the published price over every non-void tip */
  function avgOdds(list) { var l = list.filter(function (t) { return t.result !== "void" && t.price; }), sum = 0; l.forEach(function (t) { sum += t.price; }); return l.length ? { v: sum / l.length, n: l.length } : null; }
  function oddsTxt(a) { return a ? a.v.toFixed(2) : "–"; }
  function headline(el, list, opt) {
    var m = measures(list), d = m.profit - m.exp, dw = m.wins - m.expW, r1 = function (x) { return Math.round(x * 10) / 10; };
    var h = tile("Running profit", pts(m.profit) + "<small>pts</small>", cn(m.settled) + " settled (voids not counted) · " + pts(m.staked).replace("+", "") + " pts staked · ROI " + pct(m.roi, true), cls(m.profit)) +
      tile("Profit v expected", (d >= 0 ? "+" : "−") + Math.abs(d).toFixed(2) + "<small>pts</small>", "Made " + pts(m.profit) + " pts; our edges expected " + pts(m.exp), cls(d)) +
      (function () { var cv = clvStats(list); return tile("Average CLV", clvTxt(cv.avg), cv.n ? cn(cv.n) + " tips v the fair price at the close" : "Measured from each tip's closing price", cv.avg == null ? "" : cls(cv.avg)); })() +
      tile("Beat SP / closing price", m.beat == null ? "–" : pct(m.beat), m.closeN ? cn(m.closeN) + " tips so far, each v the closing fair price" : "Closing prices tracked for every tip", m.beat == null ? "" : m.beat >= 0.5 ? "pos" : "neg") +
      tile("Average edge", m.avgEdge == null ? "–" : pct(m.avgEdge, true), "Across every tip published", "");
    /* Owner 19 Nov 19:26: even number of boxes everywhere (6 without the odds block, 8 with it) */
    if (!(opt && opt.odds)) { var dec0 = m.won + m.lost; h += tile("Strike rate", dec0 ? pct(m.won / dec0) : "–", cn(m.won) + " won of " + cn(dec0) + " decided (voids out) · our chances expected " + m.expW.toFixed(1), ""); }
    if (opt && opt.odds) {
      var pr = avgOdds(list.filter(isNP)), fr = avgOdds(list.filter(isNF));
      h += tile("Average odds · NCM Pro", oddsTxt(pr), pr ? pr.n + " NCM Pro tips" : "No NCM Pro tips yet", "") + tile("Average odds · NCM Free", oddsTxt(fr), fr ? fr.n + " NCM Free tips" : "No NCM Free tips yet", "");
      var dec = m.won + m.lost; h += tile("Strike rate", dec ? pct(m.won / dec) : "–", cn(m.won) + " won of " + cn(dec) + " decided (voids out) · average odds " + oddsTxt(avgOdds(list)), "");
    }
    if (opt && opt.four) { /* Owner 29 Nov 13:55: Performance keeps 4 boxes; the table below has the rest */
      var dec4 = m.won + m.lost;
      h = tile("Running profit", pts(m.profit) + "<small>pts</small>", cn(m.settled) + " settled (voids not counted) · ROI " + pct(m.roi, true), cls(m.profit)) +
        tile("Beat the closing price", m.beat == null ? "–" : pct(m.beat), m.closeN ? cn(m.closeN) + (function () { var c = list.some(function (t) { return t.combo; }), g = list.some(function (t) { return !t.combo; }); return c && g ? " settled tips and double legs v the fair closing price (doubles counted leg by leg)" : c ? " double legs v the fair closing price (counted leg by leg)" : " settled tips v the fair closing price"; })() : "", m.beat == null ? "" : m.beat >= 0.5 ? "pos" : "neg") + /* 23 Dec sweep fix (W12): say what is counted */
        tile("Average edge", m.avgEdge == null ? "–" : pct(m.avgEdge, true), "Our chance × the price, minus 1, at publication", "") +
        tile("Strike rate", dec4 ? pct(m.won / dec4) : "–", cn(m.won) + " won of " + cn(dec4) + " decided" + (opt.noOdds ? "" : " · average odds " + oddsTxt(avgOdds(list))), "");
      el.innerHTML = '<div class="hl-grid hl4">' + h + "</div>"; return;
    }
    el.innerHTML = '<div class="hl-grid' + (opt && opt.odds ? " hl7" : " hl6") + '">' + h + "</div>";
  }
  function oddsTable(list) {
    var cols = [["All", function () { return true; }], ["Number Cruncher Pro", isNP], ["Number Cruncher Free", isNF]].concat(SPK.map(function (k) { return [SPORTN[k], function (t) { return sportK(t) === k; }]; }));
    cols = cols.filter(function (c, i) { return i === 0 || list.some(c[1]); });
    return '<div class="odds-row"><p class="eyebrow">Average odds</p><div class="odds-cells' + (cols.length > 7 ? " many" : "") + '" style="--n:' + cols.length + '">'  + cols.map(function (c) { var a = avgOdds(list.filter(c[1])); return '<div class="oc"><span>' + c[0] + "</span><b>" + oddsTxt(a) + "</b><small>" + (a ? a.n + (a.n === 1 ? " tip" : " tips") : "none yet") + "</small></div>"; }).join("") + "</div></div>";
  }
  /* Owner 29 Nov 14:09: Performance shows ONE table of every Meister's Pro and Free (the boxes stay on the Meisters page) */
  function perfTierTable(el) {
    if (!el) return;
    var L = p2();
    var form = function (l) { return '<span class="ptt-f">' + l.filter(function (t) { return t.result !== "open" && t.result !== "void"; }).sort(byStart).slice(-10).map(function (t) { return '<i class="' + (/won|placed/.test(t.result) ? "w" : "l") + '"></i>'; }).join("") + "</span>"; };
    var row = function (lab, l, col, cls0) { var m = stats(l), c = clvStats(l), n = m.settled;
      if (!n && !l.length) return "";
      return '<tr class="' + (cls0 || "") + '"><th scope="row">' + (col ? '<i class="gl-dot" style="background:' + col + '"></i>' : "") + lab + '</th><td>' + cn(n) + "</td><td>" + cn(m.won) + "–" + cn(m.lost) + '</td><td class="pts ' + cls(m.profit) + '"><b>' + pts(m.profit) + "</b></td><td>" + pct(m.roi, true) + "</td><td>" + (m.strike == null ? "–" : pct(m.strike)) + '</td><td class="pts ' + (c.avg == null ? "" : cls(c.avg)) + '">' + clvTxt(c.avg) + "</td><td>" + form(l) + "</td></tr>"; };
    var body = P2M.map(function (id) { var ml = L.filter(function (t) { return t.meister === id; });
      var r = '<tr class="ptt-m"><th scope="row" colspan="8"><i class="gl-dot" style="background:' + MPF[id][0] + '"></i><a href="/meisters#' + id + '">' + esc(MSHORT[id] || GL_NAME[id]) + "</a></th></tr>" + /* totals are in Meister v Meister above */
        row((GL_NAME[id] || MCODE[id]) + " Pro", ml.filter(function (t) { return t.tier === "pro"; }), MPF[id][0], "ptt-t") +
        row((GL_NAME[id] || MCODE[id]) + " Free", ml.filter(function (t) { return t.tier !== "pro"; }), MPF[id][1], "ptt-t");
      if (id === "ncmr") { var nl = ml.filter(function (t) { return t.nap; }); if (nl.some(function (t) { return t.result !== "open"; })) r += row("Racing NAP", nl, TIER_COLOR.nap, "ptt-t"); }
      return r; }).join("");
    el.innerHTML = '<div class="panel gl-panel"><div class="gl-wrap"><table class="glance ptt"><thead><tr><th scope="col">Meister and tier</th><th scope="col">Tips</th><th scope="col">Won – lost</th><th scope="col">Points</th><th scope="col">Return</th><th scope="col">Strike</th><th scope="col">CLV</th><th scope="col">Last 10</th></tr></thead><tbody>' + body + '</tbody></table></div><p class="gl-note">Settled tips at the advised stake; voids not counted. Each Meister\u2019s boxes, sports and every result are on <a href="/meisters">the Meisters page</a>.</p></div>';
  }
  function p2Board(el) {
    var L = p2();
    /* Owner 20 Nov 09:36: group the boxes by who feeds them: NCM only, then TOM only, then the boxes any Meister can feed. Each group flows on from the last. */
    var rac = function (f) { return L.filter(function (t) { return sportK(t) === "R" && f(t); }); };
    var grp = function (code, col, title, sub) { return '<div class="perf-group" style="--gc:' + col + '"><p class="perf-group-k">' + code + '</p><div><h3>' + title + '</h3><p>' + sub + "</p></div></div>"; };
    var meisterCard = function (id) { var ml = L.filter(function (t) { return t.meister === id; }); if (window.BM_PERF2) { MKEY = setKey(ml); MOPEN = ml.filter(function (t) { return t.result === "open"; }).length; if (!MKEY) { MEMPTY = true; EMP = []; return ""; } } return scoreCard(MSHORT[id], L.filter(function (t) { return t.meister === id; }), { color: MCOLOR[id], sub: MCODE[id] + " \u00b7 " + MSUB[id] }); };
    var lead = function (t) { return typeof t.leadMin === "number" ? t.leadMin : (new Date(t.start) - new Date(t.published)) / 60000; };
    var v2 = rac(function (t) { return t.racingMethod === "v2" && t.meister === "ncmr"; });
    var NR = function (f) { return L.filter(function (t) { return t.meister === "ncmr" && f(t); }); };
    var NC = function (f) { return L.filter(function (t) { return t.meister === "cruncher" && f(t); }); };
    var TM = function (f) { return L.filter(function (t) { return t.meister === "meister" && f(t); }); };
    var chart = (function () {
        var napL = L.filter(function (t) { return t.nap; }), hnL = L.filter(function (t) { return t.humanNap; });
        var line = function (list) { var c = 0; return list.filter(function (t) { return t.result !== "open"; }).sort(byStart).map(function (t) { c += profit(t); return c; }); };
        var a = line(napL), b = line(hnL), all = [0].concat(a, b), mx = Math.max.apply(null, all.map(Math.abs).concat([1])), n = Math.max(a.length, b.length, 1);
        var W = 520, H = 190, P = 24, X = function (i) { return P + (W - 2 * P) * (i / Math.max(n, 1)); }, Y = function (v) { return H / 2 - (H / 2 - P) * v / mx; };
        var path = function (arr, col) { if (!arr.length) return ""; var d = "M" + X(0) + "," + Y(0) + arr.map(function (v, i) { return " L" + X(i + 1).toFixed(1) + "," + Y(v).toFixed(1); }).join(""); return '<path d="' + d + '" fill="none" stroke="' + col + '" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>' + '<circle cx="' + X(arr.length).toFixed(1) + '" cy="' + Y(arr[arr.length - 1]).toFixed(1) + '" r="4.5" fill="' + col + '"/>'; };
        var lastTxt = function (arr) { return arr.length ? (arr[arr.length - 1] >= 0 ? "+" : "\u2212") + Math.abs(arr[arr.length - 1]).toFixed(2) + " pts" : "no settled NAPs yet"; };
        var svg = '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="NCM NAP v TOM NAP running points" style="width:100%;height:auto;display:block">' +
          '<line x1="' + P + '" x2="' + (W - P) + '" y1="' + Y(0) + '" y2="' + Y(0) + '" stroke="currentColor" stroke-opacity=".25" stroke-dasharray="4 4"/>' + path(a, TIER_COLOR.nap) + path(b, TIER_COLOR.hnap) + "</svg>";
        var chart = '<section class="score napvnap" style="grid-column:span 2;--sc:' + TIER_COLOR.hnap + '"><div class="score-top"><div class="score-title"><h3 class="score-name long">NCM NAP v TOM NAP</h3><p class="score-sub">Running points, each NAP at 1.5 pt, in settled order: the stats against TOM\u2019s pick</p></div><span class="score-mark hnap" aria-hidden="true"></span></div>' +
          '<div style="padding:8px 16px 14px">' + svg + '<p style="margin-top:8px;font-size:14px;color:#4A556B"><b style="color:' + TIER_COLOR.nap + '">\u25cf NAP</b> ' + a.length + " settled \u00b7 " + lastTxt(a) + ' &nbsp; <b style="color:' + TIER_COLOR.hnap + '">\u25cf NAP \u00b7 TOM</b> ' + b.length + " settled \u00b7 " + lastTxt(b) + "</p></div></section>";
        return ""; /* 12 Dec: NAP retired, chart off */
    })();
    /* Owner 25 Nov 11:51 (performance draft, window.BM_PERF2): boxes with no settled tip yet fold into one line under their group, so every group shows only real records */
    var EMP = [];
    var MKEY = "", MOPEN = 0, MEMPTY = false;
    var setKey = function (l) { return l.filter(function (t) { return t.result !== "open" && t.result !== "void"; }).map(function (t) { return t.id; }).sort().join(","); };
    var SC = function (n, l, o) { if (window.BM_PERF2) { var k = setKey(l); if (!k) { EMP.push(n); return ""; } if (k === MKEY) return ""; /* same tips as the Meister's own box */ } return scoreCard(n, l, o); };
    var endG = function () { var h = (MEMPTY ? '<p class="perf-empty"><b>The record starts with the first result.</b> ' + MOPEN + " tip" + (MOPEN === 1 ? " is" : "s are") + " open now; every box fills in as they settle.</p>" : EMP.length ? '<p class="perf-empty">No settled tips yet: ' + EMP.map(esc).join(" · ") + ". They appear here after their first result.</p>" : ""); EMP = []; MEMPTY = false; return "</div>" + h; };
    el.innerHTML =
      /* Owner 20 Nov 18:44: every Meister group is the same shape, two rows of four: row 1 = Meister, NAP (always the first special, the most premium tip), then the next specials; row 2 = tiers and sports. */
      grp("NCM", MCOLOR.cruncher, "Number Cruncher Meister only", "AI-assisted: stats and maths, every sport except horse racing. Every box here is NCM tips only.") +
      '<div class="score-grid g4">' +
      meisterCard("cruncher") +
      SC("Number Cruncher Pro", L.filter(isNP), { tier: "pro", color: NCM_PRO, sub: "Our elite tips: prices 2.00 and above" }) +
      SC("Number Cruncher Free", L.filter(isNF), { tier: "free", color: NCM_FREE, sub: "Open to everyone" }) +
      /* Owner 29 Nov 13:55: sport boxes live on the Meisters page */
      endG() +
      /* Owner 25 Nov: TOM retired, his group removed (record kept in data.js and the Ledger) */
      /* Owner 20 Nov 18:27: NCMR = exchange method from 19 Nov only (old method retired as NCMROLD) */
      /* Owner 12 Dec: NCMR retired - its group removed */
      grp("DM", MCOLOR.combo, "Doubles Meister only", "Doubles, every leg priced above our fair price.") +
      '<div class="score-grid g4">' +
      meisterCard("combo") +
      SC("Doubles Pro", L.filter(function (t) { return t.meister === "combo" && t.tier === "pro"; }), { tier: "pro", color: MPF.combo[0], sub: "Doubles priced 3.50 and up" }) +
      SC("Doubles Free", L.filter(function (t) { return t.meister === "combo" && t.tier !== "pro"; }), { tier: "free", color: MPF.combo[1], sub: "Doubles priced under 3.50" }) +
      endG() +
      /* Owner 26 Nov 10:01: "From any Meister" group removed with Meister Specials */
      REC_KEY;
  }

  /* Owner 14 Nov 09:28: PRO PICKS = the day's best five Pro tips (never a NAP or Special), from 14 Nov; own stat boxes, chart and day-by-day record */
  /* Owner 17 Nov 10:20: Pro Picks made visible every day: home strip, a results line, a page */
  function todaysProPicks() {
    var today = dayKey(new Date().toISOString());
    return p2().filter(function (t) { return t.proPick && (dayKey(t.proPickAt || t.published) === today || dayKey(tDay(t)) === today); }).sort(byStart);
  }
  function priceBand(p) { return p < 1.8 ? "odds-on" : p < 2.2 ? "around evens" : p < 3.1 ? "6/5 to 2/1" : p < 5 ? "2/1 to 4/1" : "4/1 or bigger"; }
  function proPicksLine() {
    var L = p2().filter(function (t) { return t.proPick; });
    if (!L.length) return "";
    var d = new Date(); d.setDate(d.getDate() - 1); var yk = dayKey(d.toISOString());
    var cnt = function (X) { var o = { won: 0, lost: 0, void: 0, open: 0, pts: 0 }; X.forEach(function (t) { if (t.result === "open") o.open++; else if (t.result === "void") o.void++; else if (/won/.test(t.result)) o.won++; else o.lost++; if (t.result !== "open") o.pts += profit(t); }); o.settled = o.won + o.lost; return o; };
    var Y = L.filter(function (t) { return dayKey(tDay(t)) === yk; }), sy = cnt(Y), sa = cnt(L);
    var pts = function (x) { return (x >= 0 ? "+" : "\u2212") + Math.abs(x).toFixed(2) + " pts"; };
    var ys = !Y.length ? "none picked" : sy.settled ? sy.won + " won, " + sy.lost + " lost" + (sy.void ? ", " + sy.void + " void" : "") + ', <b class="' + (sy.pts >= 0 ? "pos" : "neg") + '">' + pts(sy.pts) + "</b>" + (sy.open ? " (" + sy.open + " still running)" : "") : Y.length + " still running";
    return '<p class="pp-line"><span class="pp-dot"></span><b>Pro Picks</b> yesterday: ' + ys + ' \u00b7 all time: ' + sa.settled + ' settled, ' + sa.won + ' won, ' + sa.lost + ' lost' + (sa.void ? ", " + sa.void + " void" : "") + ', <b class="' + (sa.pts >= 0 ? "pos" : "neg") + '">' + pts(sa.pts) + '</b> <a href="/performance">Pro Picks record \u2192</a></p>';
  }
  function proPicksStrip(el) {
    /* Owner 17 Nov 10:32: same boxes as the NAP / Specials row, rows of three, soonest off first; started picks drop off like the Specials */
    if (!el) return;
    var T = todaysProPicks().filter(function (t) { return t.result === "open" && new Date(t.start) > new Date(); });
    var head = '<div class="sec-head"><div><p class="eyebrow">The day\u2019s best five Pro tips \u00b7 one per competition</p><h2 class="sec-title" id="h-pp">Today\u2019s Pro Picks</h2></div><a class="more" href="/performance">Pro Picks record</a></div>';
    el.innerHTML = '<section class="pp-home" aria-labelledby="h-pp">' + head + (T.length ? '<ul class="htips hero-row pp-hero">' + T.slice(0, 3).map(function (t, i) {
        /* Owner 17 Nov 10:35: one row of 3 like the Specials; the rest queue behind and move in as each one starts ("Next up" on the third box) */
        var q = i === 2 ? T.slice(3) : [], nx = q.length ? '<p class="htip-sm hc-next">Next up: <b>' + (locked(q[0]) ? "Pro tip" : esc(q[0].selection)) + "</b> \u00b7 " + esc(q[0].event) + " \u00b7 " + fmtTime(q[0].start).eat + " UK" + (q.length > 1 ? " \u00b7 then " + (q.length - 1) + " more" : "") + "</p>" : "";
        return homeTip(t, { dark: true, share: true, label: "Pro Pick", sub: "One of today\u2019s five best Pro tips", col: TIER_COLOR.propick, next: nx }); }).join("") + "</ul>" : '<p class="pf-note">Today\u2019s Pro Picks have all started. Results are on the record.</p>') + proPicksLine() + "</section>";
    /* match the NAP / Specials box height so every box on the page lines up */
    var fit = function () { var h = 0; document.querySelectorAll("#nap .hero-row > li").forEach(function (x) { h = Math.max(h, x.offsetHeight); }); el.querySelectorAll(".pp-hero > li").forEach(function (x) { x.style.minHeight = h && window.innerWidth > 760 ? h + "px" : ""; }); };
    fit(); setTimeout(fit, 300); window.addEventListener("resize", fit);
  }
  function proPicksBoard(el) {
    var L = p2().filter(function (t) { return t.proPick; }).sort(byStart);
    if (!L.length) { el.innerHTML = '<p class="empty">Pro Picks start on 14 November.</p>'; return; }
    var today = dayKey(new Date().toISOString()), tod = L.slice().sort(byStart).filter(function (t) { return dayKey(tDay(t)) === today || (dayKey(t.proPickAt || t.published) === today); });
    var rows = tod.map(function (t) {
      var ft = fmtTime(t.start), e = edgeOf(t);
      return '<tr><td class="mono">' + esc(ft.eat) + ' <small>UK</small>' + ALT(ft, "<br><small>", "</small>") + '</td><td>' + (locked(t) ? '<b>\ud83d\udd12 Pro selection</b><small class="pp-ev"><br>' + esc(t.sport) + ' \u00b7 for subscribers</small>' : '<b>' + esc(fhSel(t)) + '</b><small class="pp-ev"><br>' + esc(t.event) + ' \u00b7 ' + esc(t.comp || t.sport) + '</small>') + '</td><td class="mono">' + (locked(t) ? esc(priceBand(t.price)) : t.price) + '</td><td class="mono pp-ch">' + (t.prob ? pct(t.prob) : "\u2013") + '</td><td class="mono pos">' + (locked(t) ? "Pro" : e == null ? "\u2013" : pct(e, true)) + '</td><td>' + (t.result === "open" ? "Open" : '<b class="pts ' + cls(profit(t)) + '">' + t.result.toUpperCase() + " " + pts(profit(t)) + "</b>") + "</td></tr>";
    }).join("");
    var byDay = {}; L.forEach(function (t) { var k = dayKey(tDay(t)); (byDay[k] = byDay[k] || []).push(t); });
    var run = 0, dayRows = Object.keys(byDay).sort().map(function (k) { var s = stats(byDay[k]); run += s.profit; return '<tr><td>' + esc(dayLabel(k)) + '</td><td class="mono">' + byDay[k].length + '</td><td class="mono">' + cn(s.won) + "\u2013" + cn(s.lost) + (s.void ? " (" + s.void + " void)" : "") + (s.open ? " \u00b7 " + s.open + " open" : "") + '</td><td class="mono pts ' + cls(s.profit) + '">' + pts(s.profit) + '</td><td class="mono pts ' + cls(run) + '">' + pts(run) + "</td></tr>"; }).reverse().join("");
    el.innerHTML = (tod.length ? '<div class="pf-panel" style="border-top-color:' + TIER_COLOR.propick + '"><div class="pf-hd"><h3>Today\u2019s Pro Picks</h3><p>Up to five NCM Pro tips a day, chosen by the numbers: edge +6% to +12% at the current price, at least 2 hours before the start, highest edge first; never a NAP or a Special.</p></div><div class="pf-body"><table class="tbl pp-tbl"><thead><tr><th>Starts</th><th>Pick</th><th>Price</th><th class="pp-ch">Chance</th><th>Edge</th><th>Result</th></tr></thead><tbody>' + rows + "</tbody></table></div></div>" : "") +
      '<div id="pp-head" style="margin:16px 0"></div>' +
      '<div class="pf-panel" style="border-top-color:' + TIER_COLOR.propick + '"><div class="pf-hd"><h3>Pro Picks running profit</h3><p>Points after each settled Pro Pick, 1 pt each at the published price.</p></div><div class="pf-body"><div id="pp-chart"></div></div></div>' +
      '<div class="pf-panel" style="border-top-color:' + TIER_COLOR.propick + ';margin-top:16px"><div class="pf-hd"><h3>Day by day</h3><p>Every day of Pro Picks, newest first.</p></div><div class="pf-body"><table class="tbl pp-tbl"><thead><tr><th>Day</th><th>Picks</th><th>Won\u2013Lost</th><th>Pts</th><th>Running</th></tr></thead><tbody>' + dayRows + "</tbody></table></div></div>";
    headline($("#pp-head"), L);
    multiChart($("#pp-chart"), [{ name: "Pro Picks", color: TIER_COLOR.propick, test: function () { return true; } }], L);
  }
  /* Owner 14 Nov 10:29: "Measure us by CLV, not profit. Do from now and show me." */
  function clvBoard(el) {
    var L = p2(), all = clvStats(L);
    var since = function (d) { return L.filter(function (t) { return dayKey(tDay(t)) >= d; }); };
    var d7 = new Date(Date.now() - 6 * 864e5).toISOString(), w = clvStats(since(dayKey(d7))), off = clvStats(since("2026-11-14"));
    var ncm = clvStats(L.filter(function (t) { return t.meister === "cruncher"; })), tom = clvStats(L.filter(function (t) { return t.meister === "meister"; }));
    var tl = function (lab, c, sub) { return tile(lab, clvTxt(c.avg), sub, c.avg == null ? "" : cls(c.avg)); };
    var h = tl("Average CLV", all, cn(all.n) + " bets measured, Active Meisters (a double counts once)") +
      tile("Beat the close · per bet", all.beat == null ? "\u2013" : pct(all.beat), "Share of those " + cn(all.n) + " bets with CLV above zero (a double counts once)", all.beat == null ? "" : all.beat >= 0.5 ? "pos" : "neg") +
      tl("Official CLV", off, off.n ? cn(off.n) + " bets with a closing price, measured from when CLV became our measure" /* labels_fix 23 Dec: owner rule, no record-start dates */ : "First closes land as today's games start") +
      tl("Last 7 days", w, cn(w.n) + " tips") + tl("NCM", ncm, cn(ncm.n) + " tips");
    var by = {}; L.forEach(function (t) { if (clvOf(t) == null || t.result === "void") return; var k = dayKey(tDay(t)); (by[k] = by[k] || []).push(clvOf(t)); });
    var ks = Object.keys(by).sort();
    ks.forEach(function (k) { var v = by[k]; by[k].avg = v.reduce(function (x, y) { return x + y; }, 0) / v.length; by[k].beat = v.filter(function (x) { return x > 0; }).length / v.length; });
    /* Owner 15 Nov 09:04: box looked empty and misaligned. Zero line now sits where the data needs it (no dead space), and a second chart (beat the close by day) fills the panel. */
    var barSvg = function (vals, fmt, label, ref) {
      var W = 640, H = 260, top = 24, bot = 26, pmax = Math.max(0, Math.max.apply(null, vals)), nmin = Math.min(0, Math.min.apply(null, vals));
      if (ref != null) pmax = Math.max(pmax, ref);
      var span = (pmax - nmin) || 0.1, ph = H - top - bot - (nmin < 0 ? 16 : 0), zero = top + pmax / span * ph, sc = ph / span;
      var slot = (W - 20) / Math.max(1, vals.length), bw = Math.min(56, slot - 10);
      var out = '<line x1="10" x2="' + (W - 10) + '" y1="' + zero.toFixed(1) + '" y2="' + zero.toFixed(1) + '" stroke="currentColor" opacity=".3"/>';
      if (ref != null) { var ry = zero - ref * sc; out += '<line x1="10" x2="' + (W - 10) + '" y1="' + ry.toFixed(1) + '" y2="' + ry.toFixed(1) + '" stroke="currentColor" stroke-dasharray="4 4" opacity=".35"/>'; }
      out += vals.map(function (a, i) { var k = ks[i], x = 10 + i * slot + (slot - bw) / 2, hg = Math.abs(a) * sc, y = a >= 0 ? zero - hg : zero, good = ref != null ? a >= ref : a >= 0;
        return '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + Math.max(1, hg).toFixed(1) + '" rx="3" fill="' + (good ? "#6CB33F" : "#D9534F") + '"><title>' + dayLabel(k) + ": " + fmt(a) + " over " + by[k].length + ' tips</title></rect>' +
          '<text x="' + (x + bw / 2).toFixed(1) + '" y="' + (a >= 0 ? y - 5 : y + hg + 14).toFixed(1) + '" text-anchor="middle" font-size="14" font-weight="600" fill="currentColor">' + fmt(a) + "</text>" +
          '<text x="' + (x + bw / 2).toFixed(1) + '" y="' + (H - 6) + '" text-anchor="middle" font-size="13" fill="currentColor" opacity=".7">' + k.slice(8) + "/" + k.slice(5, 7) + "</text>"; }).join("");
      return '<svg viewBox="0 0 ' + W + " " + H + '" width="100%" role="img" aria-label="' + label + '">' + out + "</svg>";
    };
    var svg = ks.length ? barSvg(ks.map(function (k) { return by[k].avg; }), clvTxt, "Average CLV by day") : '<p class="panel-sub">No closing prices yet.</p>';
    var svg2 = ks.length ? barSvg(ks.map(function (k) { return by[k].beat; }), function (x) { return pct(x); }, "Beat the close by day", 0.5) : "";
    var groups = [["Number Cruncher Pro", isNP], ["Number Cruncher Free", isNF]]
      .concat(["F", "T", "B", "U"].map(function (k) { return [SPORTN[k], function (t) { return sportK(t) === k; }]; }));
    var rows = groups.map(function (g) { var c = clvStats(L.filter(g[1])); return "<tr><td>" + esc(g[0]) + '</td><td class="n">' + cn(c.n) + '</td><td class="n pts ' + (c.avg == null ? "" : cls(c.avg)) + '">' + clvTxt(c.avg) + '</td><td class="n">' + (c.beat == null ? "\u2013" : pct(c.beat)) + "</td></tr>"; }).join("");
    var R = L.filter(function (t) { return sportK(t) === "R" && t.racingMethod === "v2" && typeof t.close === "number" && t.close > 1 && t.result !== "void"; }), rb = R.filter(function (t) { return t.price > 1 + (t.close - 1) * 0.98; }).length; /* Owner 19 Nov: racing v2 measured against Betfair SP (net of 2% commission) */
    var hb = h.split(/(?=<div class="hl-tile)|(?=<a class="hl-tile)|(?=<section class="hl)/).filter(Boolean); /* Owner 29 Nov 13:55: 3 key figures, the by-day charts folded away */
    el.innerHTML = '<div class="hl-grid hl3">' + (hb.length > 3 ? hb.slice(0, 3).join("") : h) + "</div>" +
      '<div class="panel" style="margin-top:16px"><h3>CLV by group</h3><p class="panel-sub">Tips with a matched closing price.</p><div class="table-box"><table class="data"><thead><tr><th>Group</th><th class="n">Tips</th><th class="n">CLV</th><th class="n">Beat</th></tr></thead><tbody>' + rows + "</tbody></table></div>" +
      (R.length ? '<p class="panel-sub" style="margin-top:10px">Racing v2 (from 19 Nov; v Betfair starting price, net of 2% commission, not part of CLV): beat BSP on <b>' + rb + " of " + R.length + "</b>.</p>" : "") + "</div>" +
      '<details class="pf2-more" style="margin-top:16px"><summary>Open the day-by-day closing price charts</summary><div class="two-col" style="margin-top:12px"><div class="panel"><h3>Average CLV by day</h3><p class="panel-sub">Above the line = our prices were better than the closing price.</p>' + svg + "</div>" + (svg2 ? '<div class="panel"><h3>Beat the close by day</h3><p class="panel-sub">Share of tips priced above the close. Dashed line = 50%.</p>' + svg2 + "</div>" : "") + "</div></details>" +
      '<p class="rec-key"><b>CLV (closing line value)</b> = our published price \u00d7 Pinnacle\u2019s fair chance just before the start \u2212 1. Positive means the edge was still there when the market closed: the best early sign that tips are genuinely good value, long before profit settles down. Left out: markets Pinnacle doesn\u2019t price the same way (team totals, three-way handicaps, set betting, youth and women\u2019s games) and any close beyond \u00b130%, which usually means a mismatched market.</p>';
  }
  /* Owner 26 Nov 11:06: Pro v Free running profit for one Meister (Meister pages and Performance) */
  function pvfChart(el, id) { if (!el) return; var mine = p2().filter(function (t) { return t.meister === id; }); multiChart(el, [{ name: (GL_NAME[id] || MCODE[id]) + " Pro", color: (MPF[id] || [TIER_COLOR.pro])[0], test: function (t) { return t.tier === "pro"; } }, { name: (GL_NAME[id] || MCODE[id]) + " Free", color: (MPF[id] || [0, TIER_COLOR.free])[1], test: function (t) { return t.tier !== "pro"; } }], mine); }
  function p2Total(el) { multiChart(el, [{ name: "Total", color: "var(--chart-line)", test: function () { return true; } }], p2()); }
  /* Owner 10 Nov 14:05: same result, but at the closing price (SP in racing); where no closing price was recorded, the published price is kept (good faith). Shows the gain from getting on early. */
  function closeProfit(t) {
    var c = typeof t.close === "number" && t.close > 1 ? t.close : null;
    if (!c) return profit(t);
    var u = {}; for (var k in t) u[k] = t[k]; u.price = c; delete u.napTopUp; return profit(u);
  }
  function p2Meisters(el) {
    var ser = P2M.map(function (id) { return { name: MSHORT[id], color: MCOLOR[id], test: function (t) { return t.meister === id; } }; });
    ser.push({ name: "NCM at closing prices", color: "#6B46C1", dash: "6 3", faint: true, pf: closeProfit, test: function (t) { return t.meister === "cruncher"; } });
    /* Owner 15 Nov 09:42: second dashed line for TOM at closing prices */
    multiChart(el, ser, p2());
    /* Owner 10 Nov 14:10: beat-the-close figures under the chart (NCM, settled tips with a recorded closing price) */
    var Cof = function (id) { return p2().filter(function (t) { return t.meister === id && t.result !== "open" && t.result !== "void" && typeof t.close === "number" && t.close > 1; }); };
    var C = Cof("cruncher"), CT = Cof("meister");
    if (!C.length) return;
    var av = function (l) { var x = 0; l.forEach(function (t) { x += t.price / t.close - 1; }); return x / l.length; };
    var beat = C.filter(function (t) { return t.close < t.price; }).length;
    var fmt = function (v) { return (v >= 0 ? "+" : "\u2212") + Math.abs(v * 100).toFixed(1) + "%"; };
    var parts = [["F", "Football"], ["B", "Basketball"], ["T", "Tennis"]].map(function (k) {
      var l = C.filter(function (t) { return sportK(t) === k[0]; }); return l.length >= 5 ? "<span>" + k[1] + " <b>" + fmt(av(l)) + "</b></span>" : ""; }).join("");
    var box = el.parentNode.querySelector(".close-strip2"); if (!box) { box = document.createElement("div"); box.className = "close-strip2"; el.parentNode.appendChild(box); }
    box.innerHTML = '<p class="cs2-main">NCM beat the closing price on <b>' + beat + " of " + C.length + "</b> settled tips (" + Math.round(beat / C.length * 100) + "%), by <b>" + fmt(av(C)) + "</b> on average.</p>" + '<p class="cs2-sports">' + parts + "</p>" +
      (CT.length ? (function () { var bt = CT.filter(function (t) { return t.close < t.price; }).length; return '<p class="cs2-main" style="margin-top:10px">TOM beat the closing price on <b>' + bt + " of " + CT.length + "</b> tips (" + Math.round(bt / CT.length * 100) + "%), by <b>" + fmt(av(CT)) + "</b> on average.</p>"; })() : "");
  }
  /* Owner 25 Nov 11:28: homepage preview (home-new.html): compact proof strip split with the lead story, Meisters at a glance, made v expected */
  var GL_NAME = { cruncher: "Number Cruncher", ncmp: "Premium Events", ncmr: "Racing", combo: "Doubles Meister" };
  function glanceFig(list) {
    var S = list.filter(function (t) { return t.result !== "open"; }), m = measures(S), lw = ukWeek(new Date(Date.now() - 7 * 864e5).toISOString()), p7 = 0, n7 = 0;
    var c7 = Date.now() - 7 * 864e5; S.forEach(function (t) { var ts = Date.parse(t.combo && t.lastStart ? t.lastStart : t.start); if (t.result !== "void" && ts >= c7 && ts <= Date.now()) { p7 += profit(t); n7++; } }); /* Owner 15 Dec 22:16: rolling LAST 7 DAYS (current form), was last full week */
    var all = list.slice().sort(byStart);
    m.p7 = p7; m.n7 = n7; m.first = all.length ? all[0].start : null; m.avgEdgeAll = measures(list).avgEdge;
    return m;
  }
  function shortDay(iso) { return iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: SITE_TZ }) : "–"; }
  /* Owner 14 Dec 09:01/11:54: ONE counting rule - weeks by the day the match was played, UK time (Mon-Sun) */
  function ukDay(iso) { try { return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso)); } catch (e) { return String(iso).slice(0, 10); } }
  function ukWeek(iso) { var d = new Date(ukDay(iso) + "T00:00:00Z"), w = (d.getUTCDay() + 6) % 7; d.setUTCDate(d.getUTCDate() - w); return d.toISOString().slice(0, 10); }
  function weekStats(list, fromStart) { var W = {}; list.forEach(function (t) { if (t.result === "open" || t.result === "void") return; var k = ukWeek(t.combo && t.lastStart ? t.lastStart : t.start); W[k] = (W[k] || 0) + profit(t); }); var cur = ukWeek(new Date().toISOString()), f0 = list.reduce(function (m, t) { var d = ukDay(t.start); return !m || d < m ? d : m; }, ""), ks = Object.keys(W).filter(function (k) { return k < cur && (fromStart || k >= f0); }).sort(); /* Owner 24 Dec 13:24: the headline count includes the first (part) week we started, Thu 5 Nov */ /* 23 Dec sweep fix (M6): full UK weeks (Mon-Sun) only - a week that began before the record's first day is a part week */ return { weeks: ks.length, up: ks.filter(function (k) { return W[k] > 0; }).length, last: ks.length ? W[ks[ks.length - 1]] : null, lastKey: ks.length ? ks[ks.length - 1] : null, W: W }; }
  /* Owner 23 Dec 19:29 approved: homepage hero in-play design, variant A (static; no rotation) from proposals/hero_inplay_2312.
     - ONE featured bet: the most recent kick-off (same order as the In play section, newest start first); a double shows its live leg ("Double · leg n of 2")
     - "x winning · y level · z losing" from live.json, refreshed on every live poll
     - a strip of mini score chips (4 desktop, 3 phone; double legs tagged DBL), each linking to its tip page
     - "+N more in play →" to the homepage In play section
     Counts use live() / ipWords() (SWITCH_BACK 105). Locked Pro tips show no selection or price, only the score and minute (no pill), and are counted as "Pro" in the summary. */
  var HIP = { order: [] };
  function hipLeg(t) { return t.combo ? (t.legs || []).filter(legLive)[0] || {} : null; }
  function hipKey(t) { var l = hipLeg(t); return l ? l._k : t.id; }
  function hipSum(L) {
    var c = { w: 0, d: 0, l: 0, n: 0, p: 0 };
    L.forEach(function (t) { var it = window.BMLive ? BMLive.get(hipKey(t)) : null; c[locked(t) ? "p" : it && it.st !== "ns" && it.st !== "unknown" ? BMLive.tone(it) : "n"]++; });
    var p = []; if (c.w) p.push('<span class="hs hs-w">' + cn(c.w) + " winning</span>"); if (c.d) p.push('<span class="hs hs-d">' + cn(c.d) + " level</span>"); if (c.l) p.push('<span class="hs hs-l">' + cn(c.l) + " losing</span>"); if (c.n) p.push("<span>" + cn(c.n) + " no score yet</span>"); if (c.p) p.push("<span>" + cn(c.p) + " Pro</span>");
    return p.join(" \u00b7 ");
  }
  function hipFeat(y) {
    var yl = hipLeg(y), lk = locked(y), n = y.legs ? y.legs.length : 0;
    return '<a class="hip-main" href="' + tipURL(y) + '"><b>' + (lk ? "Pro tip" : esc(yl ? legSel(yl) : fhSel(y)) + ' <em>@ ' + Number(yl ? yl.price : y.price).toFixed(2) + "</em>") + "</b>" +
      '<span class="pf-nx-e">' + esc(yl ? (yl.event || "") : y.event || "") + (yl ? ' <i class="hip-dl">Double \u00b7 leg ' + (y.legs.indexOf(yl) + 1) + " of " + n + (lk ? "" : " \u00b7 @ " + Number(y.price).toFixed(2)) + "</i>" : "") + "</span>" +
      (window.BMLive ? '<span class="pf-nx-lv">' + BMLive.slot(hipKey(y), "chip", lk) + "</span>" : "") + "</a>";
  }
  function hipChip(t, k) {
    var l = hipLeg(t), lk = locked(t);
    return '<a class="hip-chip' + (k >= 3 ? " hip-c4" : "") + '" href="' + tipURL(t) + '"><span class="hip-cs">' + (l ? '<i class="hip-tag" title="Double leg">DBL</i>' : "") + (lk ? "Pro tip" : esc(l ? legSel(l) : fhSel(t))) + "</span>" +
      (window.BMLive ? BMLive.slot(hipKey(t), "chip", lk, '<span class="lv lv-n"><span class="lv-ck">no score yet</span></span>') : "") + "</a>";
  }
  function hipNext(t) { /* one line under the in-play card when an upcoming tip exists */
    if (!t) return "";
    var td = ukDay(t.start) === ukDay(new Date().toISOString());
    var tm = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", weekday: td ? undefined : "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(t.start));
    var s = locked(t) ? "Pro tip" : t.combo ? "Double: " + (t.legs || []).map(function (l) { return l.sel || ""; }).join(" + ") : (t.selection || t.sel || "");
    return '<a class="hip-next" href="' + tipURL(t) + '"><span class="hip-nk">Next tip:</span> <span class="hip-ns">' + esc(s) + '</span><span class="hip-nt">\u00a0\u00b7 ' + esc(tm) + " UK \u2192</span></a>";
  }
  function hipInner(nx) {
    var L = HIP.order, N = L.length, y = L[0], S = L.slice(1, 5), more = N - 1 - S.length, moreM = N - 1 - Math.min(3, S.length);
    if (N === 1) return '<span class="pf-nx-k"><i class="pf-dot"></i>In play now \u00b7 ' + esc((hipLeg(y) || y).sport || "") + "</span>" + hipFeat(y) + '<span class="pf-nx-f">' + tierWord(y) + (nx ? "" : " \u00b7 Next tips go out at the next hourly scan") + " \u00b7 Follow it live \u2192</span>" + hipNext(nx);
    return '<span class="pf-nx-k"><i class="pf-dot"></i>In play now \u00b7 ' + cn(N) + ' bets<span class="hip-w"> (' + ipWords(L) + ")</span></span>" + hipFeat(y) +
      '<p class="hip-sum" data-hip-sum>' + hipSum(L) + "</p>" +
      '<div class="hip-strip">' + S.map(hipChip).join("") + "</div>" +
      (more > 0 || moreM > 0 ? '<a class="hip-more" href="#in-play-sec"><span class="hip-md">' + (more > 0 ? "+" + cn(more) + " more in play" : "See all in play") + '</span><span class="hip-mm">' + (moreM > 0 ? "+" + cn(moreM) + " more in play" : "See all in play") + "</span> \u2192</a>"
        : '<a class="hip-more" href="#in-play-sec">See every bet in play \u2192</a>') + hipNext(nx);
  }
  function heroInPlay(IP, nx) {
    HIP.order = IP.slice().reverse(); /* newest kick-off first */
    setTimeout(hipWire, 0);
    return '<div class="pf-next pf-live hip' + (IP.length > 1 ? " hip-many" : "") + '" id="hero-ip">' + hipInner(nx) + "</div>";
  }
  function hipWire() {
    var el = document.getElementById("hero-ip"); if (!el || el.__w) return; el.__w = 1;
    if (window.BMLive) BMLive.onUpdate(function () { var s = el.querySelector("[data-hip-sum]"); if (s) s.innerHTML = hipSum(HIP.order); });
  }
  function nextTipCard() { var now = Date.now(), O = p2().filter(function (t) { return t.result === "open" && new Date(t.start).getTime() > now; }).sort(byStart); var t = O[0];
    /* Owner 23 Dec 19:29: in play always shown when live, next tip line under it (replaces the 14 Dec rule: In play only when no tip was waiting to start).
       Live = live(): singles under way + doubles with a leg being played (a double counts once), the same list as the In play section and the menu. */
    var IP = live().sort(function (a, b) { return new Date(nextLegStart(a)) - new Date(nextLegStart(b)); });
    if (IP.length) return heroInPlay(IP, t);
    if (!t) { /* Owner 14 Dec 14:38: never leave the hero empty - show what is in play, or the latest result */
      var D = p2Done(); var z = D[D.length - 1]; if (!z) return "";
      return '<a class="pf-next" href="' + tipURL(z) + '"><span class="pf-nx-k">Latest result \u00b7 ' + esc(z.sport || (z.combo ? "Double" : "")) + '</span><b>' + esc(z.combo ? "Double" : (z.selection || z.sel || "")) + ' <em>' + (profit(z) >= 0 ? "+" : "\u2212") + Math.abs(profit(z)).toFixed(2) + ' pts</em></b><span class="pf-nx-e">' + esc(z.event || "") + '</span><span class="pf-nx-f">No tip open right now \u00b7 we scan every hour and post the moment a price is worth it \u00b7 All results \u2192</span></a>'; } var tm = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(t.start));
    return /* 23 Dec draft: tip pages */ '<a class="pf-next" href="' + tipURL(t) + '"><span class="pf-nx-k">Next tip \u00b7 ' + esc(tm) + ' UK \u00b7 ' + esc(t.sport || "") + '</span><b>' + esc(t.selection || t.sel || "") + ' <em>@ ' + Number(t.price).toFixed(2) + '</em></b><span class="pf-nx-e">' + esc(t.event || "") + '</span><span class="pf-nx-f">' + tierWord(t) + (O.length > 1 ? ' \u00b7 +' + (O.length - 1) + ' more today' : '') + ' \u00b7 See the full case \u2192</span></a>'; }
  function rotWire() {   /* Owner 31 Dec: auto-rotate the hero figures every 6 s; a dot jumps to its view; hover/focus pauses */
    var r = document.getElementById("pf-rot"); if (!r || r.__w) return; r.__w = 1;
    var S = r.querySelectorAll(".pf-slide"), D = r.querySelectorAll(".pf-rdot"), cur = 0, hold = false;
    var go = function (i) { cur = (i + S.length) % S.length; for (var k = 0; k < S.length; k++) { S[k].classList.toggle("on", k === cur); if (k === cur) S[k].removeAttribute("aria-hidden"); else S[k].setAttribute("aria-hidden", "true"); D[k].classList.toggle("on", k === cur); } };
    for (var k = 0; k < D.length; k++) D[k].addEventListener("click", (function (i) { return function () { go(i); }; })(k));
    r.addEventListener("mouseenter", function () { hold = true; }); r.addEventListener("mouseleave", function () { hold = false; });
    r.addEventListener("focusin", function () { hold = true; }); r.addEventListener("focusout", function () { hold = false; });
    setInterval(function () { if (!hold && !document.hidden) go(cur + 1); }, 6000);
  }
  function proofStrip(el) {
    if (!el) return;
    var m = measures(p2Set()), F = BM.NEWSFEED || { articles: [] }, A = (F.articles || []).slice(0, 3), lead = A[0];
    var st = function (big, lab, c) { return '<a class="pf-st" href="/performance"><b class="' + (c || "") + '">' + big + "</b><span>" + lab + "</span></a>"; };
    /* Owner 23 Dec 15:19 (draft): hero rearranged (rev 15:37) - headline across the top; left: Next tip, the 4 figures in one row, How it works (compact); right: Latest results box (top and bottom line up with the left); bottom row: buttons + Pro line on the left, the two links on the right. Wording unchanged. */
    el.innerHTML = '<div class="pf-in hx-g"><div class="hx-hd"><h1>Every tip priced. <span>Every result kept.</span></h1>' +
      '<p class="pf-sub">Two Meisters. Every tip published before the start, with its price and our chance. Winners and losers stay on the record.</p></div><div class="hx-left">' + nextTipCard() +
      /* Owner 31 Dec 20:57: the four figures rotate through 3 views with dots under them - 1 site total ever (unchanged), 2 the 2026 year
         (to 23:59 31 Dec UK), 3 2027 so far (from 00:00 1 Jan UK) - each with its own one-line all-in record. Year = the UK day the tip is
         settled on (tDay: a double counts on its last leg's day, as every other day figure on the site). */
      (function () {
        var yr = function (t) { return dayKey(tDay(t)).slice(0, 4); }, ALL = p2Set();
        var V = [{ k: "all", tag: "All time", L: ALL, y: null },
                 { k: "2026", tag: "2026", L: ALL.filter(function (t) { return yr(t) === "2026"; }), y: "2026" },
                 { k: "2027", tag: "2027 so far", L: ALL.filter(function (t) { return yr(t) === "2027"; }), y: "2027" },
                 { k: "30", tag: "Last 30 days", L: ALL.filter(function (t) { return yrMatch(t, "30"); }), y: "30" }]; /* 282 (Owner 21:17): 4th view, last 30 UK days incl. today */
        var slide = function (v, i) {
          var mm = measures(v.L), w = weekStats(v.L, v.y !== "2027" && v.y !== "30"), n = v.L.filter(function (t) { return t.result !== "void"; }).length;
          var lab = v.y === null ? ["points, Active Meisters", "return on stakes", "weeks in profit since 5 Nov (UK weeks)", "settled tips, voids not counted"]
                  : v.y === "2026" ? ["points in 2026, Active Meisters", "return on stakes, 2026", "weeks in profit in 2026 (UK weeks)", "settled tips in 2026"]
                  : v.y === "30" ? ["points, last 30 days", "return on stakes, last 30 days", "full UK weeks in profit, last 30 days", "settled tips, last 30 days"]
                  : ["points in 2027 so far", "return on stakes, 2027", "weeks in profit in 2027 (UK weeks)", "settled tips in 2027"];
          return '<div class="pf-slide' + (i ? "" : " on") + '" data-slide="' + i + '"' + (i ? ' aria-hidden="true"' : "") + '><div class="pf-stats">' +
            st(pts(mm.profit), lab[0], mm.profit >= 0 ? "g" : "") + st(n ? pct(mm.roi, true) : "–", lab[1]) +
            st(w.weeks ? w.up + " of " + w.weeks : "0 of 0", lab[2], w.weeks && w.up * 2 >= w.weeks ? "g" : "") + st(cn(n), lab[3]) + "</div>" + allInLine(true, "ai-one", v.y) + "</div>";
        };
        setTimeout(rotWire, 0);
        return '<div class="pf-rot" id="pf-rot">' + V.map(slide).join("") + '<div class="pf-rdots" role="tablist">' +
          V.map(function (v, i) { return '<button type="button" class="pf-rdot' + (i ? "" : " on") + '" data-dot="' + i + '" aria-label="' + v.tag + '"><i></i><span>' + v.tag + "</span></button>"; }).join("") + "</div></div>";
      })() + /* trust_2412: all-in record line under the four figures (now inside each view) */
      /* Owner 29 Nov 13:55: the hero's news panel (news is lower down) becomes 'How it works' for newcomers */
      '</div>' +
      '<div class="hx-ft"></div>' + (function () { /* Owner 14 Dec 12:25: fill the How it works gap - latest results, computed live from the record */
        var D = p2Done().slice(-5).reverse(), tot = 0; if (!D.length) return "";
        D.forEach(function (t) { tot += profit(t); });
        var w = weekStats(p2Set()), cur = ukWeek(new Date().toISOString()), tw = 0, tn = 0;
        p2Set().forEach(function (t) { if (t.result === "open" || t.result === "void") return; if (ukWeek(t.combo && t.lastStart ? t.lastStart : t.start) === cur) { tw += profit(t); tn++; } });
        var sg = function (v) { return (v > 0 ? "+" : v < 0 ? "\u2212" : "") + Math.abs(v).toFixed(2); };
        /* Owner 23 Dec 14:23 (draft): every row shows its sport; a double shows its combined price and both legs (selection, sport, leg result) */
        var spN = function (x) { x = x || "Football"; return x === "American football" ? "NFL" : x === "Esports" ? "eSports" : x; };
        var legM = function (r) { return /won/.test(r || "") ? ["w", "\u2713"] : /lost/.test(r || "") ? ["l", "\u2717"] : r === "void" ? ["v", "\u2013"] : ["o", "\u00b7"]; };
        return '<div class="hx-card pf-lr"><p class="pf-nk">Latest results</p><ul class="pf-lr-l">' + D.map(function (t) { var pl = profit(t), c = pl > 0 ? "w" : pl < 0 ? "l" : "v";
          var body = t.combo && t.legs ? '<span class="pf-lr-h"><span class="pf-lr-sp dbl">Double</span><a class="pf-lr-t" href="' + tipURL(t) + '">' + t.legs.length + " legs @ " + fmtOdds(t.price) + "</a></span>" +
              '<span class="pf-lr-legs">' + t.legs.map(function (l) { var m = legM(l.result); return '<span class="pf-lr-leg ' + m[0] + '"><b aria-label="' + esc(l.result || "open") + '">' + m[1] + "</b>" + esc(legSel(l)) + " <i>" + esc(spN(l.sport)) + "</i></span>"; }).join("") + "</span>"
            : '<span class="pf-lr-h"><span class="pf-lr-sp">' + esc(spN(t.sport)) + '</span><a class="pf-lr-t" href="' + tipURL(t) + '">' + esc(t.selection || t.sel || "") + "</a></span>"; /* 23 Dec draft: each latest result opens its tip page */
          return '<li class="' + c + (t.combo ? " dbl" : "") + '"><span class="pf-lr-r">' + (c === "w" ? "WON" : c === "l" ? "LOST" : "VOID") + '</span><span class="pf-lr-s">' + body + '</span><span class="pf-lr-p">' + sg(pl) + '</span></li>'; }).join("") + '</ul>' +
          '<div class="pf-lr-w"><span>Last 5: <b class="' + (tot >= 0 ? "g" : "r") + '">' + sg(tot) + ' pts</b></span>' + (w.last != null ? '<span>Last full week: <b class="' + (w.last >= 0 ? "g" : "r") + '">' + sg(w.last) + ' pts</b></span>' : '') /* Owner 15 Dec 22:17: other cards keep the full week, labelled 'Last full week' */ + (tn ? '<span>This week: <b class="' + (tw >= 0 ? "g" : "r") + '">' + sg(tw) + ' pts</b></span>' : '') + '</div>' + '<p class="pf-links hx-links"><a class="pf-all" href="/results">All results →</a><a class="pf-all" href="/meisters">How the Meisters work →</a></p>' + '</div>' +
          '';
      })() + "</div>" + '<div class="pf-in hx-how2">' + '<div class="hx-card pf-how"><p class="pf-nk">How it works</p><ol class="pf-steps">' +
        '<li><b>We price every game</b><span>Our chance comes from the sharp betting market with the bookmaker margin removed.</span></li>' +
        '<li><b>We tip only where the price is bigger</b><span>Every tip goes out before the start with its price, our chance and the stake.</span></li>' +
        '<li><b>Every result stays on the record</b><span>Winners and losers, settled from two sources and never edited.</span></li>' +
      '</ol></div>' + '<p class="pf-founders hx-pro">Pro tips are free for now<span class="hx-sep"> · </span>£1 one-off founding offer from January<span class="hx-sep"> · </span>full prices from 1 April 2027</p></div>';
  }
  /* Owner 29 Nov 13:55: Free v Pro explained on the homepage (Pro goes members-only in January 2027) */
  function freeVPro(el) {
    if (!el) return;
    var L = p2(), P = L.filter(function (t) { return t.tier === "pro"; }), F = L.filter(function (t) { return t.tier !== "pro"; });
    var mp = measures(P.filter(function (t) { return t.result !== "open"; })), mf = measures(F.filter(function (t) { return t.result !== "open"; }));
    var n = function (l) { return l.filter(function (t) { return t.result !== "open" && t.result !== "void"; }).length; };
    var card = function (k, title, line, m, cnt, extra) { return '<div class="fvp-c fvp-' + k + '"><p class="fvp-k">' + title + '</p><p class="fvp-line">' + line + '</p><p class="fvp-n"><b class="pts ' + cls(m.profit) + '">' + pts(m.profit) + ' pts</b><span>' + cn(cnt) + ' settled tips · return ' + pct(m.roi, true) + '</span></p>' + extra + "</div>"; };
    el.innerHTML = '<section aria-labelledby="h-fvp"><div class="sec-head"><div><p class="eyebrow">Two tiers, one record</p><h2 class="sec-title" id="h-fvp">Free v Pro</h2></div><a class="more" href="/performance#h-pvf">Pro v Free charts</a></div>' +
      '<div class="fvp">' + card("free", "Free", "Open to everyone, always. Every Meister has Free tips.", mf, n(F), "") +
      card("pro", "Pro", "Each Meister\u2019s strongest tips by its own rules. Free for everyone for now, then for members.", mp, n(P), "") +
      "</div></section>";
  }
  function meistersGlance(el, chartEl) {
    if (!el) return;
    /* 281: on Performance the table and its chart follow one year switch (All time / 2026 / 2027 so far) - points, return, form for the year */
    var yrOn = yearTabsOn(el), yr = el.__bmYear || "all", P = p2().filter(function (t) { return yrMatch(t, yr); });
    var row = function (lab, list, color, tot) {
      var m = glanceFig(list), lw = m.won + " – " + m.lost, nt = list.filter(function (t) { return t.result !== "open" && t.result !== "void"; }).length;
      return "<tr" + (tot ? ' class="gl-tot"' : "") + '><th scope="row">' + (color ? '<i class="gl-dot" style="background:' + color + '"></i>' : "") + lab + '</th><td class="pts ' + cls(m.profit) + '"><b>' + pts(m.profit) + "</b></td><td>" + pct(m.roi, true) + "</td><td>" + cn(nt) + "</td><td>" + lw + "</td><td>" + (m.avgEdgeAll != null ? pct(m.avgEdgeAll, true) : "–") +
        "</td><td>" + (m.closeN >= 5 ? pct(m.beat) : "–") /* 1 Jan (audit I5): one decimal, as everywhere else */ + '</td><td class="pts ' + cls(m.p7) + '">' + (m.n7 ? pts(m.p7) : "–") + "</td></tr>";
    };
    el.innerHTML = (yrOn ? yearTabs(el) : "") + '<div class="gl-wrap"><table class="glance"><thead><tr><th scope="col">Meister</th><th scope="col">Points</th><th scope="col">Return</th><th scope="col">Tips</th><th scope="col">Won – lost</th><th scope="col" title="Our chance times the price, minus 1, when the tip went out. +8% means about 8p extra value per £1 over time.">Avg edge <i class="gl-i" aria-hidden="true">ⓘ</i></th><th scope="col" title="How often our price was bigger than the closing price. Doubles are measured leg by leg.">Beat close <i class="gl-i" aria-hidden="true">ⓘ</i></th><th scope="col" title="Settled tips from matches played in the last 7 days (rolling)">Last 7 days <i class="gl-i" aria-hidden="true">ⓘ</i></th></tr></thead><tbody>' +
      P2M.map(function (id) { return row('<a href="/meisters#' + id + '">' + GL_NAME[id] + "</a>", P.filter(function (t) { return t.meister === id; }), MCOLOR[id]); }).join("") +
      row("All Active Meisters", P, "", true) /* Owner 23 Dec: total row labelled Active */ + '</tbody></table></div><p class="gl-note">Settled tips at the advised stake. Avg edge = our chance × the price, minus 1, at publication. Beat close = the price we gave was bigger than the closing price (shown once a Meister has 5 or more; doubles are measured leg by leg). <a href="/performance">Every chart and table →</a></p>';
    if (yrOn) $$(".yr-tab", el).forEach(function (b) { b.addEventListener("click", function () { el.__bmYear = b.getAttribute("data-yr"); if (chartEl) chartEl.__bmYear = el.__bmYear; meistersGlance(el, chartEl); }); });
    if (chartEl && yrOn) { chartEl.setAttribute("data-noyears", ""); chartEl.__bmYear = yr; }
    if (chartEl) multiChart(chartEl, P2M.map(function (id) { return { name: GL_NAME[id], color: MCOLOR[id], test: function (t) { return t.meister === id; } }; }).concat([{ name: "All Active Meisters", color: "var(--chart-line)", test: function () { return true; } }]), p2()); /* Owner 25 Nov 11:39: total line on top of the four Meister lines */
  }
  function madeVExpected(el) {
    if (!el) return;
    var rows = P2M.concat(["all"]).map(function (id) {
      var m = measures(p2Set().filter(function (t) { return id === "all" || t.meister === id; }));
      /* Owner 25 Nov 12:08: every live Meister always has a row (Premium Events shows zeros until its first result) */
      return "<tr" + (id === "all" ? ' class="gl-tot"' : "") + '><th scope="row">' + (id === "all" ? "All" : '<i class="gl-dot" style="background:' + MCOLOR[id] + '"></i>' + GL_NAME[id]) + '</th><td class="pts ' + cls(m.exp) + '">' + pts(m.exp) + '</td><td class="pts ' + cls(m.profit) + '"><b>' + pts(m.profit) + "</b></td><td>" + Math.round(m.expW) + " → " + m.wins + "</td></tr>";
    }).join("");
    var a = measures(p2Set()), d = Math.round(a.profit * 100) / 100 - Math.round(a.exp * 100) / 100;   /* 1 Jan (audit I5): the gap is worked out from the two figures as shown, so it adds up on the page */
    el.innerHTML = '<p class="mve-lead">The edge on our tips said <b>' + pts(a.exp) + "</b> points. We have made <b class=\"pts " + cls(a.profit) + '">' + pts(a.profit) + "</b>, " + (d >= 0 ? "<b>" + pts(d) + "</b> more than expected: some of that is luck, and luck can turn." : "<b>" + pts(-d).replace("+", "") + "</b> less than expected: that is bad luck, and the edge is what we control.") + "</p>" + '<p class="mve-note">Each tip\'s edge (our chance × price, minus 1) times its stake gives the points we expect over time. Short runs swing either way; actual and expected results can differ for long spells even when the prices are right, and the gap narrows slowly.</p>' +
      '<div class="gl-wrap"><table class="glance mve"><thead><tr><th scope="col">Meister</th><th scope="col">Edge said</th><th scope="col">Made</th><th scope="col">Winners (exp → won)</th></tr></thead><tbody>' + rows + "</tbody></table></div>" +
      '<div class="mve-chart"><p class="mve-ck">Made v expected, tip by tip</p><div id="mve-chart" data-h="190"></div></div>';
    /* Owner 25 Nov 11:42: small chart under the table: running points made against running points the edge expected */
    multiChart($("#mve-chart"), [{ name: "Expected from the edge", color: "#9AA3B5", dash: "6 4", pf: function (t) { var e = edgeOf(t); return t.result === "void" || e == null ? 0 : t.stake * e; }, test: function () { return true; } },
      { name: "Made", color: "var(--chart-line)", test: function () { return true; } }], p2());
  }
  /* Owner 25 Nov 11:50: home preview news + reviews in the new style (lead story like the header news card, headline list beside it; compact review cards) */
  function newsHome2(el) {
    if (!el) return;
    var F = BM.NEWSFEED || { articles: [] }, A = (F.articles || []).slice(0, 4), lead = A[0]; /* Owner 29 Nov: 4 stories */
    if (!lead) return;
    var meta = function (a) { return '<span class="nh-meta"><i style="background:' + (FEED_COL[a.label] || "#A9B4C8") + '"></i>' + esc(a.label) + " · " + shortDay(a.date) + (a.read ? " · " + a.read + " min read" : "") + "</span>"; };
    var big = function (a) { return '<a class="nh-lead" href="' + esc(a.href) + '">' + meta(a) + (a.kicker ? '<span class="nh-kick">' + esc(a.kicker) + "</span>" : "") + "<b>" + esc(a.title) + '</b><span class="nh-dek">' + esc(a.dek) + '</span><span class="nh-go">Read the story →</span></a>'; };
    /* Owner 25 Nov 11:55: two lead stories stacked (no empty space), the rest as headlines */
    el.innerHTML = '<div class="nh"><div class="nh-leads">' + A.slice(0, 1).map(big).join("") + "</div>" + /* Owner 29 Nov: one lead + three headlines */
      '<div class="nh-list">' + A.slice(1).map(function (a) { return '<a class="nh-item" href="' + esc(a.href) + '">' + meta(a) + "<b>" + esc(a.title) + '</b><span class="nh-idek">' + esc(a.dek) + "</span></a>"; }).join("") + "</div></div>";
  }
  function reviewsHome2(el) {
    if (!el) return;
    var R = (BM.NEWSFEED || {}).reviews || [];
    if (!R.length) return;
    R = R.slice(0, 3); /* Owner 28 Nov 12:08 declutter: 3 reviews on the home page, the rest one click away */
    el.innerHTML = '<ul class="rh">' + R.map(function (r) { var cas = /casino/i.test(r.kind || ""); return '<li><a class="rh-card" href="' + esc(r.href) + '"><span class="rh-top"><b>' + esc(r.name) + '</b><span class="rh-kind' + (cas ? " cas" : "") + '">' + (cas ? "Casino" : "Sportsbook") + '</span></span>' + (r.score != null ? '<span class="rh-score"><b>' + Number(r.score).toFixed(1) + '</b><i>' + (r.desk ? 'Desk review' : 'Score') + '' + '</i></span>' : '') + '<span class="rh-sum">' + esc(r.summary) + '</span><span class="rh-go">Read the review →</span></a></li>'; }).join("") + "</ul>";
  }
  function p2Sections(el) {
    /* Owner 6 Nov 11:45: twelve dashed/dotted lines were unreadable; now four small charts, one per sport, three solid Meister lines each */
    var keyH = '<div class="sm-key">' + P2M.map(function (id) { return '<span><i style="background:' + MCOLOR[id] + '"></i><b>' + (GL_NAME[id] || MCODE[id]) + '</b></span>'; }).join("") + "</div>", kEl = el.id ? $("#" + el.id + "-key") : null;
    if (kEl) kEl.innerHTML = keyH;
    /* Owner 7 Nov 09:44: five sport charts left a gap; the Sport v sport chart moves up into the sixth cell, Pro v Free goes full width below */
    el.innerHTML = (kEl ? "" : keyH) + '<div class="sm-grid">' + ["F", "T", "U", "B", "E", "O", "A"].map(function (k) { return '<div class="sm-cell' + (k === "A" ? ' sm-all' : '') + '" style="--sc:' + (SPORTC[k] || "#0B1A3A") + '"><p class="sm-h">' + (k === "A" ? "Sport v sport" : k === "P" ? "TOM: personal v stats" : SPORTN[k]) + ' <b class="pts" data-smt="' + k + '"></b></p><div data-sm="' + k + '" data-h="210"></div></div>'; }).join("") + "</div>";
    ["F", "T", "U", "B", "E", "O", "A"].forEach(function (k) {
      var pool = p2().filter(function (t) { return k === "A" || sportK(t) === k; }), tot = 0;
      if (k === "A") { pool.forEach(function (t) { if (t.result !== "open") tot += profit(t); }); var ta = $('[data-smt="A"]', el); ta.textContent = pts(tot); ta.className = "pts " + cls(tot); p2Sports($('[data-sm="A"]', el)); return; }
      pool.forEach(function (t) { if (t.result !== "open") tot += profit(t); });
      var tb = $('[data-smt="' + k + '"]', el); tb.textContent = pts(tot); tb.className = "pts " + cls(tot);
      /* Owner 10 Nov 09:21: faint grey line for the retired FMM so TOM + NCM + FMM add up to the header total */
      var ser = P2M.filter(function (id) { return pool.some(function (t) { return t.meister === id; }); }).map(function (id) { return { name: (GL_NAME[id] || MCODE[id]), color: MCOLOR[id], test: function (t) { return t.meister === id; } }; }); /* Owner 29 Nov: only Meisters that tip this sport (no flat 0.00 lines) */
      if (pool.some(function (t) { return t.meister === "margins"; })) ser.push({ name: "FMM (retired)", color: "#9AA3B5", dash: "4 4", faint: true, test: function (t) { return t.meister === "margins"; } });
      multiChart($('[data-sm="' + k + '"]', el), ser, pool);
    });
  }

  function p2Tiers(el) { multiChart(el, [{ name: "Number Cruncher Pro", color: TIER_COLOR.pro, test: isNP }, { name: "Number Cruncher Free", color: TIER_COLOR.free, test: isNF }], p2()); }
  function p2Sports(el) { multiChart(el, SPK.map(function (k) { return { name: SPORTN[k], color: SPORTC[k], test: function (t) { return sportK(t) === k; } }; }), p2()); }
  function mTable(rows) {
    return '<div class="table-box"><table class="data"><thead><tr><th>Group</th><th class="n">Tips</th><th class="n">Won–Lost</th><th class="n">Staked</th><th class="n">P/L</th><th class="n">ROI</th><th class="n">Expected</th><th class="n">Avg edge</th><th class="n">Open</th></tr></thead><tbody>' +
      rows.map(function (r) { var m = measures(r[1]); return "<tr><td>" + r[0] + '</td><td class="n">' + cn(m.n) + '</td><td class="n">' + cn(m.won) + "–" + cn(m.lost) + '</td><td class="n">' + (Math.round(m.staked * 100) / 100) + '</td><td class="n pts ' + cls(m.profit) + '">' + pts(m.profit) + '</td><td class="n">' + pct(m.roi, true) + '</td><td class="n pts ' + cls(m.exp) + '">' + pts(m.exp) + '</td><td class="n">' + (m.avgEdge == null ? "–" : pct(m.avgEdge, true)) + '</td><td class="n">' + m.open + "</td></tr>"; }).join("") +
      "</tbody></table></div>";
  }
  function sectionTable() {
    var L = p2(), rows = [];
    P2M.forEach(function (id) { SPK.forEach(function (k) { var c = MCODE[id] + k; rows.push(['<span class="sec-tag sec-' + k + '"><b>' + c + "</b>" + SPORTN[k] + "</span>", L.filter(function (t) { return t.meister === id && sportK(t) === k; })]); }); });
    return mTable(rows);
  }
  function bandTable(kind) {
    var L = p2(), B = kind === "edge" ? [[-1, 0.02, "Under +2%"], [0.02, 0.03, "+2% to +3%"], [0.03, 0.05, "+3% to +5%"], [0.05, 0.1, "+5% to +10%"], [0.1, 9, "+10% or more"]]
      : [[0, 2, "Under 2.0"], [2, 3, "2.0 to 2.99"], [3, 5, "3.0 to 4.99"], [5, 10, "5.0 to 9.99"], [10, 999, "10.0 or more"]];
    return mTable(B.map(function (b) { return [b[2], L.filter(function (t) { var v = kind === "edge" ? edgeOf(t) : t.price; return v != null && v >= b[0] && v < b[1]; })]; }));
  }
  function p1Line() {
    var s = stats(TIPS.filter(function (t) { return !isP2(t) && !isRemoved(t); }));
    return "Phase 1 (28 Oct to 5 Nov, old rules, three main Meisters): " + cn(s.won) + "–" + cn(s.lost) + ", " + pts(s.profit) + " pts, ROI " + pct(s.roi, true) + ".";
  }

  /* ---------- extra Phase 2 views ---------- */
  function tierMatrix() {
    var L = p2(), cols = [["All", function () { return true; }], ["Number Cruncher Pro", isNP], ["Number Cruncher Free", isNF]];
    var cell = function (list) { var s = stats(list); return list.length ? '<b class="pts ' + cls(s.profit) + '">' + pts(s.profit) + '</b><small>' + cn(s.won) + "–" + cn(s.lost) + (s.roi == null ? "" : " · " + pct(s.roi, true)) + "</small>" : '<small>–</small>'; };
    var rows = P2M.map(function (id) { var mine = L.filter(function (t) { return t.meister === id; }); return "<tr><td>" + whoTag(id) + "</td>" + cols.map(function (c) { return '<td class="n mx">' + cell(mine.filter(c[1])) + "</td>"; }).join("") + "</tr>"; }).join("");
    var tot = "<tr class=\"tot\"><td><b>All tips</b></td>" + cols.map(function (c) { return '<td class="n mx">' + cell(L.filter(c[1])) + "</td>"; }).join("") + "</tr>";
    return '<div class="table-box"><table class="data mxt"><thead><tr><th>Meister</th>' + cols.map(function (c) { return '<th class="n">' + c[0] + "</th>"; }).join("") + "</tr></thead><tbody>" + rows + tot + "</tbody></table></div>";
  }
  function chanceTable() {
    var S = p2Set().filter(function (t) { return t.result !== "void" && t.prob; });
    var B = [[0, 0.2, "Under 20%"], [0.2, 0.35, "20% to 35%"], [0.35, 0.5, "35% to 50%"], [0.5, 0.65, "50% to 65%"], [0.65, 1.01, "65% or more"]];
    return '<div class="table-box"><table class="data"><thead><tr><th>Our chance</th><th class="n">Tips</th><th class="n">Expected winners</th><th class="n">Actual winners</th><th class="n">Difference</th><th class="n">P/L</th></tr></thead><tbody>' +
      B.map(function (b) { var l = S.filter(function (t) { return t.prob >= b[0] && t.prob < b[1]; }), ew = 0, aw = 0, p = 0; l.forEach(function (t) { ew += t.prob; if (t.result === "won") aw++; p += profit(t); }); var d = aw - ew;
        return "<tr><td>" + b[2] + '</td><td class="n">' + cn(l.length) + '</td><td class="n">' + (Math.round(ew * 10) / 10) + '</td><td class="n">' + aw + '</td><td class="n pts ' + cls(d) + '">' + (d > 0 ? "+" : d < 0 ? "−" : "") + Math.abs(Math.round(d * 10) / 10) + '</td><td class="n pts ' + cls(p) + '">' + pts(p) + "</td></tr>"; }).join("") +
      "</tbody></table></div>";
  }
  /* Owner 16 Nov 07:12: fixed results grid by Meister (scales to many Meisters: one row per Meister): last 7 days, month by month, and to date */
  function meisterRecord(el) {
    if (!el) return;
    var S = p2Set(), ids = P2M.slice(), mk = function (t) { return dayKey(tDay(t)).slice(0, 7); };
    var days = []; S.forEach(function (t) { var k = dayKey(tDay(t)); if (days.indexOf(k) < 0) days.push(k); }); days.sort(); days = days.slice(-7).reverse();
    var months = []; S.forEach(function (t) { var k = mk(t); if (months.indexOf(k) < 0) months.push(k); }); months.sort();
    var short = function (k) { var d = new Date(k + "T12:00:00+03:00"); return new Intl.DateTimeFormat("en-GB", { timeZone: SITE_TZ, weekday: "short", day: "numeric", month: "short" }).format(d); };
    var mon = function (k) { var d = new Date(k + "-15T12:00:00+03:00"); return new Intl.DateTimeFormat("en-GB", { timeZone: SITE_TZ, month: "long", year: "numeric" }).format(d); };
    var cell = function (l) { if (!l.length) return '<td class="n mr-c"><span class="mr-nil">–</span></td>'; var s = stats(l); return '<td class="n mr-c"><b class="pts ' + cls(s.profit) + '">' + pts(s.profit) + "</b><small>" + cn(s.won) + "–" + cn(s.lost) + (s.void ? " · " + s.void + "v" : "") + "</small></td>"; };
    var name = function (id) { return '<th scope="row" class="mr-m"><span class="mdot" style="background:' + MCOLOR[id] + '"></span>' + (GL_NAME[id] || MCODE[id]) + "</th>"; };
    var rowsOf = function (colKeys, keyFn) {
      return ids.map(function (id) { var L = S.filter(function (t) { return t.meister === id; }); return "<tr>" + name(id) + colKeys.map(function (k) { return cell(L.filter(function (t) { return keyFn(t) === k; })); }).join("") + "</tr>"; }).join("") +
        '<tr class="mr-tot"><th scope="row" class="mr-m">Total<small>Active Meisters</small></th>' + colKeys.map(function (k) { return cell(S.filter(function (t) { return ids.indexOf(t.meister) >= 0 && keyFn(t) === k; })); }).join("") + "</tr>";
    };
    var t1 = '<div class="mr-scroll"><table class="data mr"><caption>Last 7 days played</caption><thead><tr><th>Meister</th>' + days.map(function (k) { return '<th class="n">' + short(k) + "</th>"; }).join("") + "</tr></thead><tbody>" + rowsOf(days, function (t) { return dayKey(tDay(t)); }) + "</tbody></table></div>";
    var t2 = '<details class="mr-x"><summary>Month by month</summary><div class="mr-scroll"><table class="data mr"><thead><tr><th>Meister</th>' + months.map(function (k) { return '<th class="n">' + mon(k) + "</th>"; }).join("") + "</tr></thead><tbody>" + rowsOf(months, mk) + "</tbody></table></div>";
    var tot = function (id, L, label) { var s = stats(L), c = clvStats(L); return "<tr" + (id ? "" : ' class="mr-tot"') + ">" + (id ? name(id) : '<th scope="row" class="mr-m">' + label + "<small>Active Meisters</small></th>") + '<td class="n">' + cn(s.settled) + '</td><td class="n">' + cn(s.won) + "–" + cn(s.lost) + '</td><td class="n">' + s.staked.toLocaleString("en-GB", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '</td><td class="n pts ' + cls(s.profit) + '"><b>' + pts(s.profit) + '</b></td><td class="n ' + cls(s.roi || 0) + '">' + (s.roi == null ? "–" : pct(s.roi, true)) + '</td><td class="n ' + (c.avg == null ? "" : cls(c.avg)) + '">' + clvTxt(c.avg) + "</td></tr>"; };
    var t3 = '<details class="mr-x"><summary>Total to date <small>Active Meisters</small></summary><div class="mr-scroll"><table class="data mr"><thead><tr><th>Meister</th><th class="n">Settled</th><th class="n">Won–Lost</th><th class="n">Staked</th><th class="n">P/L</th><th class="n">ROI</th><th class="n">CLV</th></tr></thead><tbody>' +
      ids.map(function (id) { return tot(id, S.filter(function (t) { return t.meister === id; })); }).join("") + tot(null, S.filter(function (t) { return ids.indexOf(t.meister) >= 0; }), "Total") + "</tbody></table></div>";
    el.innerHTML = '<div class="table-box mr-box">' + t1 + t2.replace(/<\/div>$/, '</div></details>') + t3.replace(/<\/div>$/, '</div></details>') + '</div><p class="rec-key">Points at advised stakes, by the day each game started (UK time); W–L under each figure, v = void. One row per Active Meister, so new Meisters join the grid automatically. Earlier test Meisters are left out of these rows (their tips stay in the overall record).</p>';
  }
  function dayTable() {
    var S = p2Set(), days = [];
    /* Owner 8 Nov 09:42/09:46: Daily Record groups by the day the event started, Kampala time (same day as the rest of the site), so late results count on their own day */
    var pk = function (t) { return dayKey(tDay(t)); };
    S.forEach(function (t) { var k = pk(t); if (days.indexOf(k) < 0) days.push(k); });
    days.sort();
    var run = 0;
    return '<div class="table-box"><table class="data"><thead><tr><th>Day played</th><th class="n">Tips</th><th class="n">Won–Lost</th><th class="n">NCM</th><th class="n">DM</th><th class="n">Day P/L</th><th class="n">Running</th></tr></thead><tbody>' +
      days.map(function (k) { var l = S.filter(function (t) { return pk(t) === k; }), s = stats(l); run += s.profit;
        var by = function (id) { var p = 0; l.forEach(function (t) { if (t.meister === id) p += profit(t); }); return '<td class="n pts ' + cls(p) + '">' + pts(p) + "</td>"; };
        return "<tr><td>" + dayLabel(k) + '</td><td class="n">' + cn(l.length) + '</td><td class="n">' + cn(s.won) + "–" + cn(s.lost) + "</td>" + by("cruncher") + by("combo") + '<td class="n pts ' + cls(s.profit) + '"><b>' + pts(s.profit) + '</b></td><td class="n pts ' + cls(run) + '">' + pts(run) + "</td></tr>"; }).join("") +
      "</tbody></table></div>" + '<p class="rec-key">By the day each game was played (UK time), so a late finish counts on the day it started. <b>Tips</b> are settled tips only; games still to run are added when they finish. <b>Day P/L</b> and <b>Running</b> include every Active Meisters tip.</p>';
  }
  function todayStrip(el) {
    var today = dayKey(new Date().toISOString()), L = p2().filter(function (t) { return dayKey(listDay(t)) === today && !isRetired(t); }); /* Owner 18 Dec 14:19: an open double sits on its NEXT leg's day (same as the tips list), so a double whose 2nd leg plays today is on today's card */ /* retired FMM not on today's card */ /* Owner 12 Nov 15:14: every number here is TODAY'S EVENTS (games starting today, Kampala), never when the tip was published */
    if (!L.length) { el.innerHTML = ""; return; }
    var s = stats(L), c = function (f) { return L.filter(f).length; };
    el.innerHTML = '<div class="today-strip ts2"><div><p class="hl-label">Today\'s card</p><p class="ts-big">' + L.length + ' tips</p><p class="hl-sub">' + (function () { /* Owner 18 Dec 10:50 (2): the card adds up on its own - settled + in play + waiting on a 2nd leg + to start */
        var ps = [], se = c(function (t) { return t.result !== "open"; }), ip = c(function (t) { return isLive(t); }), wt = c(function (t) { return isWaiting(t); }), ts = c(function (t) { return t.result === "open" && new Date(t.start) > Date.now(); });
        if (se) ps.push(se + " settled"); if (ip) ps.push(ip + " in play"); if (wt) ps.push(wt + " waiting on a 2nd leg"); ps.push(ts + " to start");
        return ps.join(" \u00b7 ") + ix("UK day. Every tip on today\u2019s card is one of these: settled, in play, a double waiting on its second leg, or still to start."); })() + '</p></div>' +
      /* Owner 18 Dec 13:57: In play now, centred between Today's card and Today so far - always shown, 0 included */
      (function () { var LV = live(), sg = LV.filter(function (t) { return !t.combo; }).length, db = LV.length - sg;
        var nx = upcoming().map(function (t) { return t.start; }).concat(waiting().map(nextLegStart)).filter(function (x) { return new Date(x) > Date.now(); }).sort(function (a, b) { return new Date(a) - new Date(b); })[0];
        var hm = nx ? new Intl.DateTimeFormat("en-GB", { timeZone: SITE_TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(nx)) : "";
        var sub = LV.length ? sg + (sg === 1 ? " single" : " singles") + " \u00b7 " + db + (db === 1 ? " double" : " doubles") : "Nothing live right now";
        if (hm) sub += " \u00b7 next starts " + hm;
        return '<div class="ts2-live"><p class="hl-label"><span class="ts2-dot' + (LV.length ? " on" : "") + '"></span>In play now</p><p class="ts-big">' + LV.length + '</p><p class="hl-sub">' + sub + ix("Tips and doubles with a game under way right now. A double counts while one of its legs is playing. Times are UK.") + '</p></div>'; })() +
      /* Owner 25 Nov 11:10: six boxes, each headed by the exact tier pill used on the tips, showing where today's card comes from */
      /* Owner 14 Dec 12:26: one compact card per Meister (Free and Pro counts side by side) instead of four stretched boxes */
      [["Number Cruncher", " ncm", "cruncher", "NC"], ["Doubles Meister", " combo", "combo", "DM"]].map(function (m) {
        var f = c(function (t) { return t.meister === m[2] && t.tier !== "pro"; }), pr = c(function (t) { return t.meister === m[2] && t.tier === "pro"; });
        return '<a class="ts2-m" href="/tips"><span class="ts2-h"><span class="ts2-b badge ' + m[2] + '">' + m[3] + '</span>' + m[0] + '</span><span class="ts2-c"><span class="ts2-n"><b>' + f + '</b><span class="tier free' + m[1] + '">Free</span></span><span class="ts2-n"><b>' + pr + '</b><span class="tier pro' + m[1] + '">Pro</span></span></span></a>'; }).join("") +
      /* Owner 22 Nov 13:51: shorter strip wording (no repeated 'today', voids shown) */
      /* Owner 20 Nov 11:06: NAP / Specials box removed (it only spaced the bar); with NCMR the bar is 8 boxes on one line */
      /* Owner 9 Nov 16:42: same boundary as the Daily Record (games played today, Kampala), so the two always match */
      (function () { var D = p2Set().filter(function (t) { return dayKey(tDay(t)) === today; }), d = stats(D), op = p2().filter(function (t) { return t.result === "open" && dayKey(listDay(t)) === today; }).length;
        return '<div><p class="hl-label">Today so far</p><p class="ts-big pts ' + cls(d.profit) + '">' + (D.length ? pts(d.profit) : "–") + '</p><p class="hl-sub">' + D.filter(function (t) { return /won|placed/.test(t.result); }).length + " won · " + D.filter(function (t) { return /lost/.test(t.result); }).length + " lost" + (D.filter(function (t) { return t.result === "void"; }).length ? " · " + D.filter(function (t) { return t.result === "void"; }).length + " void" : "") + " \u00b7 " + op + " to finish today" + ix("Today\u2019s tips not settled yet: still to start, in play, or a double waiting on its second leg. A double counts on the day its last leg is played.") + "</p></div>"; })() + /* Owner 25 Nov 11:19: one line */
      /* Owner 16 Nov 10:32: site Meisters together first; then the separate records at the end: Combo (blue), then Acca (pink) */
      /* Owner 25 Nov 10:46: Combo box now one of the four Meister boxes */ "</div>";
      /* Owner 25 Nov: Acca Meister retired, its box removed */
  }

  function leadTable() {
    var S = p2Set(), B = [[0, 3, "Under 3 hours"], [3, 6, "3 to 6 hours"], [6, 12, "6 to 12 hours"], [12, 24, "12 to 24 hours"], [24, 1e9, "24 hours or more"]];
    return '<div class="table-box"><table class="data"><thead><tr><th>Published before the start</th><th class="n">Tips</th><th class="n">Won–Lost</th><th class="n">Staked</th><th class="n">P/L</th><th class="n">ROI</th><th class="n">Beat the close</th></tr></thead><tbody>' +
      B.map(function (b) { var l = S.filter(function (t) { var h = leadH(t); return h != null && h >= b[0] && h < b[1]; }), s = stats(l), m = measures(l);
        return "<tr><td>" + b[2] + '</td><td class="n">' + cn(l.length) + '</td><td class="n">' + cn(s.won) + "–" + cn(s.lost) + '</td><td class="n">' + (Math.round(s.staked * 100) / 100) + '</td><td class="n pts ' + cls(s.profit) + '"><b>' + pts(s.profit) + '</b></td><td class="n">' + (s.roi == null ? "–" : pct(s.roi, true)) + '</td><td class="n">' + (m.beat == null ? "–" : pct(m.beat) + " (" + cn(m.closeN) + ")") + "</td></tr>"; }).join("") +
      "</tbody></table></div>";
  }
  function latestSnap(el) {
    var S = p2().filter(function (t) { return t.result !== "open"; }), sum = function (l) { var p = 0; l.forEach(function (t) { p += profit(t); }); return p; };
    var today = dayKey(new Date().toISOString()), yd = dayKey(new Date(Date.now() - 864e5).toISOString()), dk = function (t) { return dayKey(tDay(t)); }; /* Owner 11 Nov 00:04: count by the day the game started (Kampala), same as the Daily Record, so late settlements after midnight stay on their own day */
    var T0 = S.filter(function (t) { return dk(t) === today; }), Y0 = S.filter(function (t) { return dk(t) === yd; });
    var last = S.slice().sort(function (a, b) { return new Date(b.settledAt || b.start) - new Date(a.settledAt || a.start); }).slice(0, 10), lw = last.filter(function (t) { return /won|placed/.test(t.result); }).length, ll = last.filter(function (t) { return /lost/.test(t.result); }).length;
    var best = S.filter(function (t) { return t.result === "won"; }).sort(function (a, b) { return profit(b) - profit(a); })[0];
    var cell = function (lab, big, sub, c) { return '<div class="snap"><p class="hl-label">' + lab + '</p><p class="snap-big pts ' + (c || "") + '">' + big + '</p><p class="hl-sub">' + sub + "</p></div>"; };
    el.innerHTML = '<div class="snap-grid">' +
      cell("Today", T0.length ? pts(sum(T0)) : "–", T0.length + " settled", cls(sum(T0))) +
      cell("Yesterday", Y0.length ? pts(sum(Y0)) : "–", Y0.length + " settled", cls(sum(Y0))) +
      (function () { var cv = clvStats(p2()); return cell("Average CLV", clvTxt(cv.avg), (cv.beat == null ? "" : pct(cv.beat) + " beat the close · ") + cn(cv.n) + " tips", cv.avg == null ? "" : cls(cv.avg)); })() +
      (best ? cell("Biggest winner", pts(profit(best)), esc(best.selection) + " @ " + fmtOdds(best.price), "pos") : "") + "</div>";
  }
  /* ---------- Performance "stat land" (Owner 12 Nov 14:37: internal page, lots of boxes, every sport, every Meister, expected, beating the price) ---------- */
  function pfSvgLine(series, opt) {
    opt = opt || {}; var W = 900, H = opt.h || 260, L = 46, R = 70, T = 12, B = 26;
    var all = []; series.forEach(function (s) { all = all.concat(s.pts); }); all.push(0);
    var lo = Math.min.apply(null, all), hi = Math.max.apply(null, all); if (hi - lo < 1) { hi += 1; lo -= 1; }
    var pad = (hi - lo) * 0.08; lo -= pad; hi += pad;
    var n = Math.max.apply(null, series.map(function (s) { return s.pts.length; }));
    var X = function (i) { return L + (W - L - R) * (n < 2 ? 0 : i / (n - 1)); }, Y = function (v) { return T + (H - T - B) * (1 - (v - lo) / (hi - lo)); };
    var grid = "", step = niceStep(hi - lo); for (var g = Math.ceil(lo / step) * step; g <= hi; g += step) grid += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(g).toFixed(1) + '" y2="' + Y(g).toFixed(1) + '" class="pf-grid' + (Math.abs(g) < 1e-9 ? " zero" : "") + '"/><text x="' + (L - 6) + '" y="' + (Y(g) + 4).toFixed(1) + '" class="pf-ax" text-anchor="end">' + (Math.round(g * 100) / 100) + "</text>";
    var ends = series.filter(function (s) { return s.pts.length && !s.noEnd; }).map(function (s) { var last = s.pts[s.pts.length - 1]; return { s: s, v: last, y: Y(last) + 4 }; }).sort(function (a, b) { return a.y - b.y; });
    for (var k = 1; k < ends.length; k++) if (ends[k].y - ends[k - 1].y < 14) ends[k].y = ends[k - 1].y + 14;
    var lines = series.map(function (s) { var d = s.pts.map(function (v, i) { return (i ? "L" : "M") + X(i).toFixed(1) + " " + Y(v).toFixed(1); }).join(" ");
      return '<path d="' + d + '" fill="none" stroke="' + s.col + '" stroke-width="' + (s.w || 2.2) + '"' + (s.dash ? ' stroke-dasharray="' + s.dash + '"' : "") + "/>"; }).join("") +
      ends.map(function (e) { return '<text x="' + (W - R + 6) + '" y="' + e.y.toFixed(1) + '" class="pf-end" fill="' + e.s.col + '">' + (opt.pct ? (e.v * 100).toFixed(0) + "%" : pts(e.v)) + "</text>"; }).join("");
    var key = '<div class="pf-key">' + series.map(function (s) { return '<span><i style="background:' + s.col + (s.dash ? ';opacity:.6' : "") + '"></i>' + esc(s.name) + "</span>"; }).join("") + "</div>";
    return '<svg viewBox="0 0 ' + W + " " + H + '" class="pf-svg" role="img">' + grid + lines + "</svg>" + key;
  }
  function pfBars(items, opt) {
    opt = opt || {}; if (!items.length) return '<p class="empty">No data yet.</p>';
    var mx = Math.max.apply(null, items.map(function (x) { return Math.abs(x.v); })) || 1;
    return '<div class="pf-bars">' + items.map(function (x) { var w = Math.abs(x.v) / mx * 50;
      return '<div class="pf-bar"><span class="pf-bl">' + x.label + '</span><span class="pf-bt"><span class="pf-bf ' + (x.v >= 0 ? "pos" : "neg") + '" style="' + (x.v >= 0 ? "left:50%" : "right:50%") + ";width:" + w.toFixed(1) + '%"></span><span class="pf-b0"></span></span><span class="pf-bv ' + cls(x.v) + '">' + (opt.fmt ? opt.fmt(x.v) : pts(x.v)) + (x.sub ? "<small>" + x.sub + "</small>" : "") + "</span></div>"; }).join("") + "</div>";
  }
  function pfBox(label, big, sub, c) { return '<div class="pf-box"><p class="pf-bl2">' + label + '</p><p class="pf-big ' + (c || "") + '">' + big + '</p><p class="pf-sub">' + sub + "</p></div>"; }
  function pfPanel(title, sub, body, col) { return '<section class="pf-panel" style="border-top-color:' + (col || "var(--yellow)") + '"><div class="pf-hd"><h3>' + title + "</h3>" + (sub ? "<p>" + sub + "</p>" : "") + '</div><div class="pf-body">' + body + "</div></section>"; }
  function streaks(list) { var w = 0, l = 0, bw = 0, bl = 0; list.forEach(function (t) { if (t.result === "won" || t.result === "half-won" || t.result === "placed") { w++; l = 0; } else if (t.result === "lost" || t.result === "half-lost") { l++; w = 0; } bw = Math.max(bw, w); bl = Math.max(bl, l); }); return { w: bw, l: bl }; }
  function perfX(el) {
    var A = p2Set().filter(function (t) { return !isRetired(t) || true; }), S = A.filter(function (t) { return t.result !== "void"; });
    var m = measures(A), st = streaks(S), r2 = function (x) { return (Math.round(x * 100) / 100).toFixed(2); };
    var won = S.filter(function (t) { return /won|placed/.test(t.result); }), lost = S.filter(function (t) { return /lost/.test(t.result); }); /* Owner 29 Nov 14:52: one rule - placed each-way and half-won count as won */
    var avgW = won.length ? won.reduce(function (a, t) { return a + t.price; }, 0) / won.length : 0, avgL = lost.length ? lost.reduce(function (a, t) { return a + t.price; }, 0) / lost.length : 0;
    var best = S.slice().sort(function (a, b) { return profit(b) - profit(a); })[0];
    var days = {}; A.forEach(function (t) { var k = dayKey(tDay(t)); days[k] = (days[k] || 0) + profit(t); }); var dk = Object.keys(days).sort();
    var bestD = dk.slice().sort(function (a, b) { return days[b] - days[a]; })[0], worstD = dk.slice().sort(function (a, b) { return days[a] - days[b]; })[0];
    var upDays = dk.filter(function (k) { return days[k] > 0; }).length;
    var withC = A.filter(function (t) { return typeof t.close === "number" && t.close > 1; }), clvAvg = withC.length ? withC.reduce(function (a, t) { return a + (t.price / t.close - 1); }, 0) / withC.length : null;
    var closeP = A.reduce(function (a, t) { return a + closeProfit(t); }, 0);
    var stk = function (l) { return l.reduce(function (a, t) { return a + t.stake; }, 0); };
    var roiOf = function (l) { var s = stats(l); return s.staked ? s.profit / s.staked : null; };
    var pro = A.filter(isNP), fre = A.filter(isNF), nap = A.filter(function (t) { return t.nap; }), spc = A.filter(function (t) { return t.special; });
    var boxes = [
      pfBox("Settled tips", String(cn(m.settled)), cn(m.won) + " won · " + cn(m.lost) + " lost · " + cn(m.void) + " void, not counted"), /* 23 Dec sweep fix (W11): voids not counted, as everywhere else */
      pfBox("Points", pts(m.profit), m.staked.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " pts staked", cls(m.profit)), /* 23 Dec sweep fix (M3): thousands comma */
      pfBox("Return on stakes", pct(m.roi, true), "Profit ÷ staked", cls(m.roi)),
      pfBox("Strike rate", pct(m.won / Math.max(1, m.won + m.lost)), "Winners ÷ decided tips"),
      pfBox("Expected points", pts(m.exp), "Sum of edge × stake", cls(m.exp)),
      pfBox("Actual v expected", pts(m.profit - m.exp), "Luck so far (+ = running hot)", cls(m.profit - m.exp)),
      pfBox("Winners v expected", (m.wins - m.expW >= 0 ? "+" : "−") + Math.abs(m.wins - m.expW).toFixed(1), m.wins + " won from " + m.expW.toFixed(1) + " expected", cls(m.wins - m.expW)),
      pfBox("Average edge", m.avgEdge == null ? "–" : pct(m.avgEdge, true), "Across every tip published", "pos"),
      pfBox("Beat the close", m.beat == null ? "–" : pct(m.beat), cn(m.closeN) + " settled tips and double legs v the fair closing price", m.beat >= 0.5 ? "pos" : "neg"), /* 23 Dec sweep fix (W12): same count and wording as the top box */
      pfBox("Average CLV", clvTxt(clvStats(p2()).avg), clvStats(p2()).n + " tips v the close", clvStats(p2()).avg == null ? "" : cls(clvStats(p2()).avg)),
      pfBox("At closing prices", pts(closeP), "Same tips settled at the close", cls(closeP)),
      pfBox("Value of getting on early", pts(m.profit - closeP), "Published price v close", cls(m.profit - closeP)),
      pfBox("Average odds (winners)", avgW.toFixed(2), won.length + " winners"),
      pfBox("Average odds (losers)", avgL.toFixed(2), lost.length + " losers"),
      pfBox("Biggest winner", best ? pts(profit(best)) : "–", best ? esc(best.selection) + " @ " + fmtOdds(best.price) : "", "pos"),
      pfBox("Longest winning run", String(st.w), "Settled tips in a row"),
      pfBox("Longest losing run", String(st.l), "Settled tips in a row", "neg"),
      pfBox("Winning days", upDays + " of " + dk.length, "Days in profit (by start day)"),
      pfBox("Best day", bestD ? pts(days[bestD]) : "–", bestD ? dayLabel(bestD) : "", "pos"),
      pfBox("Worst day", worstD ? pts(days[worstD]) : "–", worstD ? dayLabel(worstD) : "", "neg"),
      pfBox("Tips per day", ((m.settled + m.void) / Math.max(1, dk.length)).toFixed(1), cn((m.settled + m.void)) + " settled tips · " + dk.length + " days"),
      /* Owner 20 Nov 11:06: five more boxes so the board is 5 even rows of 6: one per Meister, then the labels on their own */
      (function () { return P2M.map(function (id) { var l = A.filter(function (t) { return t.meister === id; }), q = stats(l); return pfBox((GL_NAME[id] || MCODE[id]) + " points", pts(q.profit), cn(l.length) + " tips · ROI " + (q.staked ? pct(q.profit / q.staked, true) : "–"), cls(q.profit)); }).join(""); })(),
      pfBox("NCM Pro ROI", roiOf(pro) == null ? "–" : pct(roiOf(pro), true), pro.length + " NCM Pro tips · " + pts(stats(pro).profit) + " pts", cls(stats(pro).profit)),
      pfBox("NCM Free ROI", roiOf(fre) == null ? "–" : pct(roiOf(fre), true), fre.length + " NCM Free tips · " + pts(stats(fre).profit) + " pts", cls(stats(fre).profit)),
      /* Owner 1 Dec: NCMP retired; its two ROI boxes replaced by DM Pro, DM Free and NCMR so the last row stays six across */
      (function () { var l = A.filter(function (t) { return t.meister === "combo" && t.tier === "pro"; }); return pfBox("DM Pro ROI", roiOf(l) == null ? "\u2013" : pct(roiOf(l), true), cn(l.length) + " DM Pro doubles \u00b7 " + pts(stats(l).profit) + " pts", cls(stats(l).profit)); })(),
      (function () { var l = A.filter(function (t) { return t.meister === "combo" && t.tier !== "pro"; }); return pfBox("DM Free ROI", roiOf(l) == null ? "\u2013" : pct(roiOf(l), true), cn(l.length) + " DM Free doubles \u00b7 " + pts(stats(l).profit) + " pts", cls(stats(l).profit)); })(),
    ].join("");
    /* charts */
    var run = 0, ex = 0, cl = 0, aP = [], eP = [], cP = []; A.forEach(function (t) { run += profit(t); ex += t.result === "void" ? 0 : t.stake * (edgeOf(t) || 0); cl += closeProfit(t); aP.push(run); eP.push(ex); cP.push(cl); });
    var ch1 = pfSvgLine([{ name: "Actual points", pts: aP, col: "#0B1A3A", w: 2.6 }, { name: "Expected (edge × stake)", pts: eP, col: "#8E9AB0", dash: "6 5" }, { name: "At closing prices", pts: cP, col: "#D99A00", dash: "2 4" }]);
    var bc = 0, bn = 0, bcs = []; withC.forEach(function (t) { bn++; if (t.close < t.price) bc++; bcs.push(bc / bn); });
    var ch2 = bcs.length ? pfSvgLine([{ name: "Share of tips beating the close (cumulative)", pts: bcs, col: "#6B46C1" }, { name: "50% line", pts: bcs.map(function () { return 0.5; }), col: "#A9B4C8", dash: "4 4", w: 1.4, noEnd: true }], { pct: true, h: 220 }) : '<p class="empty">No closing prices yet.</p>';
    var mser = P2M.map(function (id) { var r = 0, arr = []; A.forEach(function (t) { if (t.meister === id) r += profit(t); arr.push(r); }); return { name: MSHORT[id], pts: arr, col: MCOLOR[id] }; });
    var ch3 = pfSvgLine(mser, { h: 240 });
    var sser = SPK.filter(function (k) { return A.some(function (t) { return sportK(t) === k; }); }).map(function (k) { var r = 0, arr = []; A.forEach(function (t) { if (sportK(t) === k) r += profit(t); arr.push(r); }); return { name: SPORTN[k], pts: arr, col: SPORTC[k] }; });
    var ch4 = pfSvgLine(sser, { h: 260 });
    var dayBars = pfBars(dk.map(function (k) { return { label: dayLabel(k).split(" · ").pop(), v: days[k] }; }));
    /* sport cards */
    var sportCards = SPK.map(function (k) { var l = A.filter(function (t) { return sportK(t) === k; }); if (!l.length) return ""; var q = measures(l), s2 = streaks(l.filter(function (t) { return t.result !== "void"; }));
      var r = 0, arr = []; l.forEach(function (t) { r += profit(t); arr.push(r); });
      return '<div class="pf-sport" style="border-top-color:' + SPORTC[k] + '"><div class="pf-sh"><b>' + SPORTN[k] + "</b><span class=\"pts " + cls(q.profit) + '">' + pts(q.profit) + "</span></div>" +
        '<div class="pf-mini">' + pfSvgLine([{ name: "", pts: arr, col: SPORTC[k] }], { h: 120 }).replace(/<div class="pf-key">.*<\/div>$/, "") + "</div>" +
        '<dl class="pf-dl"><div><dt>Tips</dt><dd>' + cn(q.n) + "</dd></div><div><dt>W–L</dt><dd>" + q.won + "–" + q.lost + "</dd></div><div><dt>ROI</dt><dd class=\"" + cls(q.roi || 0) + '">' + (q.roi == null ? "–" : pct(q.roi, true)) + "</dd></div><div><dt>Strike</dt><dd>" + pct(q.won / Math.max(1, q.won + q.lost)) + "</dd></div>" +
        "<div><dt>Expected</dt><dd>" + pts(q.exp) + "</dd></div><div><dt>Avg edge</dt><dd>" + (q.avgEdge == null ? "–" : pct(q.avgEdge, true)) + "</dd></div><div><dt>Beat close</dt><dd>" + (q.beat == null ? "–" : pct(q.beat)) + "</dd></div><div><dt>CLV</dt><dd class=\"" + (clvStats(l).avg == null ? "" : cls(clvStats(l).avg)) + '">' + clvTxt(clvStats(l).avg) + "</dd></div></dl></div>"; }).join("");
    /* breakdown bars */
    var grp = function (keyFn, minN) { var g = {}; A.forEach(function (t) { var k = keyFn(t); if (!k) return; (g[k] = g[k] || []).push(t); }); return Object.keys(g).filter(function (k) { return g[k].length >= (minN || 1); }).map(function (k) { var s = stats(g[k]); return { label: esc(k), v: s.profit, sub: cn(g[k].length) + " tips · " + (s.staked ? pct(s.profit / s.staked, true) : "–") }; }).sort(function (a, b) { return b.v - a.v; }); };
    var WD = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    var byBet = pfBars(grp(betType, 3)), byComp = grp(function (t) { return t.comp || t.sport; }, 3), byWd = pfBars(grp(function (t) { return WD[new Date(dayKey(tDay(t)) + "T12:00:00Z").getUTCDay()]; }));
    var byHour = pfBars(grp(function (t) { var h = +new Intl.DateTimeFormat("en-GB", { timeZone: SITE_TZ, hour: "2-digit", hourCycle: "h23" }).format(new Date(t.start)); var b = h < 6 ? "00–06 UK" : h < 12 ? "06–12 UK" : h < 18 ? "12–18 UK" : "18–24 UK"; return b; }));
    var compTop = pfBars(byComp.slice(0, 8)), compBot = pfBars(byComp.slice(-8).reverse());
    var msBars = pfBars([].concat.apply([], P2M.map(function (id) { return SPK.map(function (k) { var l = A.filter(function (t) { return t.meister === id && sportK(t) === k; }); if (!l.length) return null; var s = stats(l); return { label: MCODE[id] + " · " + SPORTN[k], v: s.profit, sub: cn(l.length) + " tips" }; }).filter(Boolean); })).sort(function (a, b) { return b.v - a.v; }));
    el.innerHTML =
      pfPanel("Stat board", "Every settled Active Meisters tip, advised stakes at the published price", '<div class="pf-boxes">' + boxes + "</div>", "#0B1A3A") +
      pfPanel("Actual v expected v closing price", "Running points: what we made, what our edges said we should make, and the same tips at the closing price", ch1, "#0B1A3A") +
      '<div class="pf-two">' + pfPanel("Beating the closing price", "Share of tips whose price was bigger than the close, as it builds up", ch2, "#6B46C1") + pfPanel("Every Meister", "Running points by Meister", ch3, "#0B1A3A") + "</div>" +
      pfPanel("Every sport", "Running points by sport", ch4, "#0B1A3A") +
      pfPanel("Sport by sport", "Each sport on its own: points, record, return, expected, edge, beating the close and longest runs", '<div class="pf-sports">' + sportCards + "</div>", "#0B1A3A") +
      pfPanel("Day by day", "Points by the day the games started (UK)", dayBars, "#5AA9FF") +
      '<div class="pf-two">' + pfPanel("Meister × sport", "Points for every Meister in every sport", msBars, "#0B1A3A") + pfPanel("By bet type", "Bet types with 3+ tips", byBet, "#0B1A3A") + "</div>" +
      '<div class="pf-two">' + pfPanel("Best competitions", "3+ tips, most points first", compTop, "#6CB33F") + pfPanel("Worst competitions", "3+ tips, fewest points first", compBot, "#D9534F") + "</div>" +
      '<div class="pf-two">' + pfPanel("By weekday", "Day of the start (UK)", byWd, "#5AA9FF") + pfPanel("By time of day", "Start time (UK)", byHour, "#5AA9FF") + "</div>" +
      pfPanel("By edge band", "Return by the edge we had at publication", bandTable("edge"), "#0B1A3A") + pfPanel("By price band", "Return by the published price", bandTable("price"), "#0B1A3A") +
      pfPanel("Are our chances right?", "Each settled tip grouped by the chance we gave it. If our chances are right, actual winners land close to expected winners in every band; a small sample swings either way.", chanceTable(), "#6B46C1") +
      pfPanel("Meister × tier", "", tierMatrix(), "#0B1A3A") +
      pfPanel("Every section", "Expected = the profit our edges said we should make on the settled tips. We judge a section only after about 50 tips.", sectionTable(), "#0B1A3A") +
      pfPanel("By published time", "Settled tips grouped by how long before the start they were published. Early tips get the best prices but the thinnest markets.", leadTable(), "#5AA9FF") +
      pfPanel("Daily record", "", dayTable(), "#A9B4C8");
  }
  /* ---------- pages ---------- */
  /* ===== Owner 23 Dec (draft): Tips + Results redesign - display only. Every list, count and figure comes from the same functions as before
     (upcoming / live / waiting / settled / p2 / profit / stats / dayKey); nothing is recalculated a new way. ===== */
  var TRX = { wk: 0, mon: 0, sp: "all" };
  function trSpN(x) { x = x || "Football"; return x === "American football" ? "NFL" : x === "Esports" ? "eSports" : (x === "Multiple sports" || x === "Mixed") ? "Mixed" : x; } /* integration 23 Dec: sweep fix M1 renamed the double sport to "Mixed" */
  function trLegSport(l) { return l.sport || (/basketball|nba|euroleague|ncaa|cba|lnb|acb|bbl/i.test((l.comp || "") + " " + (l.lg || "")) ? "Basketball" : "Football"); }
  function trLegs(t) { return (t.legs || []).slice().sort(function (x, y) { return new Date(x.start) - new Date(y.start); }); }
  function trLegState(l) { var r = l.result || "open"; if (/won/.test(r)) return "w"; if (/lost/.test(r)) return "l"; if (r === "void") return "v"; return new Date(l.start) <= Date.now() ? "live" : "soon"; }
  function trDur(ms) { ms = Math.max(0, ms); var m = Math.floor(ms / 60000), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mm = m % 60; return d ? d + "d " + h + "h" : h ? h + "h " + (mm < 10 ? "0" : "") + mm + "m" : mm + "m"; }
  function trCd(iso) { var ms = new Date(iso) - Date.now(); if (!(ms > 0)) return "Starting"; var s = Math.floor(ms / 1000), d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), x = s % 60, p = function (n) { return (n < 10 ? "0" : "") + n; };
    return d ? d + "d " + h + "h " + p(m) + "m" : h ? h + "h " + p(m) + "m " + p(x) + "s" : m + "m " + p(x) + "s"; }
  function trSg(v) { var r = Math.round(v * 100) / 100; return (r > 0 ? "+" : r < 0 ? "\u2212" : "") + Math.abs(r).toFixed(2); }
  /* the chance gauge: the bookmaker's chance (1 / price) as a tick, our chance as the fill; the gold sliver between them is the edge */
  function trGauge(t) {
    if (!(t.prob > 0) || !(t.price > 1)) return "";
    var ours = t.prob, bk = 1 / t.price, e = edgeOf(t), lo = Math.min(ours, bk), hi = Math.max(ours, bk);
    var P = function (x) { return (Math.max(0, Math.min(1, x)) * 100).toFixed(1) + "%"; };
    return '<div class="tg" role="img" aria-label="Our chance ' + pct(ours) + ", bookmaker " + pct(bk) + '"><div class="tg-bar"><span class="tg-fill" style="width:' + P(lo) + '"></span><span class="tg-gap" style="left:' + P(lo) + ";width:" + ((hi - lo) * 100).toFixed(1) + '%"></span><span class="tg-bk" style="left:' + P(bk) + '"></span></div>' +
      '<div class="tg-lab"><span>Our chance <b>' + pct(ours) + '</b></span><span>Bookmaker <b>' + pct(bk) + "</b></span>" + (e != null ? '<span class="tg-e ' + cls(e) + '">Edge <b>' + pct(e, true) + "</b></span>" : "") + "</div></div>";
  }
  function trWhy(t) {
    var e = edgeOf(t), parts = [];
    if (t.combo) { if (e != null && t.prob > 0) parts.push("Each leg beats our fair price; together the double is priced " + pct(e, true).replace("+", "") + " above its fair price of " + (1 / t.prob).toFixed(2) + "."); }
    else if (t.prob > 0 && e != null) parts.push("The price is " + pct(e, true).replace("+", "") + " bigger than our fair price of " + (1 / t.prob).toFixed(2) + ".");
    if (t.case === "neutral") parts.push("Team news and form checked: nothing found against.");
    else if (t.case === "yes") parts.push("The sporting case backs it.");
    return parts.length ? '<p class="tcx-why"><b>Why</b> ' + esc(parts.join(" ")) + "</p>" : "";
  }
  function trLegList(t, big) {
    return '<ol class="tlg' + (big ? " big" : "") + '">' + trLegs(t).map(function (l) { var s = trLegState(l), tm = fmtTime(l.start), sc = (l.score || "").replace(/\s*FT.*$/, "").replace(/\s*\(.*$/, "");
      var ic = s === "w" ? "\u2713" : s === "l" ? "\u2717" : s === "v" ? "\u2013" : s === "live" ? "" : "";
      var st = s === "w" ? "Landed" + (sc ? " \u00b7 " + esc(sc) : "") : s === "l" ? "Lost" : s === "v" ? "Void" : s === "live" ? (window.BMLive ? BMLive.slot(l._k, "full", false, "In play now") : "In play now") : "To come \u00b7 " + tm.day + " " + tm.eat + " UK";
      return '<li class="tlg-' + s + '"><i class="tlg-i" aria-hidden="true">' + ic + '</i><span class="tlg-b"><b>' + esc(legSel(l)) + ' <em>@ ' + fmtOdds(l.price) + '</em></b><span class="tlg-e">' + esc(l.event || "") + ' <span class="tlg-sp">' + esc(trSpN(trLegSport(l))) + '</span></span><span class="tlg-s">' + st + "</span></span></li>"; }).join("") + "</ol>";
  }
  /* one open tip as a card: Upcoming, In play and Open all use it; mode only changes the status line */
  function tipCardX(t, mode) {
    var lock = locked(t), m = meisterById(t.meister), nx = nextLegStart(t), tm = fmtTime(nx), L = t.combo ? trLegs(t) : null;
    var chip = t.combo ? '<span class="tcx-sp dbl">Double</span>' : '<span class="tcx-sp">' + esc(trSpN(t.sport)) + "</span>";
    var where = t.combo ? L.length + " legs" : esc(t.comp && t.comp !== t.sport ? t.comp : "");
    var status;
    if (mode === "live") { var lv = t.combo ? L.filter(legLive)[0] : null, st0 = lv ? lv.start : t.start;
      status = '<span class="tcx-live"><i class="tcx-dot"></i>' + (lv ? (L.filter(legLive).length > 1 ? L.filter(legLive).length + " legs live" : "Leg " + (L.indexOf(lv) + 1) + " of " + L.length + " live") : "Live") + "</span><span class=\"tcx-t\">Started " + fmtTime(st0).eat + " UK \u00b7 " + trDur(Date.now() - new Date(st0)) + " ago</span>"; }
    else if (mode === "wait") status = '<span class="tcx-wait">Leg landed</span><span class="tcx-t">Next leg ' + tm.day + " " + tm.eat + ' UK \u00b7 in <span data-trcd="' + esc(nx) + '">' + trCd(nx) + "</span></span>";
    else status = '<span class="tcx-t"><b>' + tm.eat + " UK</b> " + (dayKey(nx) === dayKey(new Date().toISOString()) ? "" : tm.day + " ") + (oop(t) ? "not before \u00b7 " : "") + "\u00b7 in " + '<span data-trcd="' + esc(nx) + '">' + trCd(nx) + "</span></span>";
    var head = '<div class="tcx-top">' + chip + '<span class="tcx-comp">' + where + "</span>" + '<span class="tcx-st">' + status + "</span></div>";
    var main = lock ? '<h3 class="tcx-sel">Pro tip \u00b7 subscribers only</h3><p class="tcx-ev">' + esc(t.event) + "</p>"
      : t.combo ? '<h3 class="tcx-sel">Double <span class="tcx-x">@ ' + fmtOdds(t.price) + "</span></h3>" + trLegList(t, true)
        : '<h3 class="tcx-sel">' + selHTML(t) + "</h3>" + '<p class="tcx-ev">' + esc(t.event) + "</p>";
    var price = lock ? "" : '<div class="tcx-px"><div class="tcx-pb"><span class="tcx-pl">Price</span><b>' + fmtOdds(t.price) + "</b>" + (t.minPrice ? '<span class="tcx-take">take ' + fmtOdds(t.minPrice) + "+</span>" : t.prob > 0 ? '<span class="tcx-take">fair ' + (1 / t.prob).toFixed(2) + "</span>" : "") + "</div>" + trGauge(t) + "</div>";
    var single = mode === "live" && !t.combo ? (window.BMLive ? '<div class="tcx-lv">' + BMLive.slot(t.id, "full", lock, '<span class="lv lv-n"><span class="lv-ck">Live score shows here once the feed has it</span></span>') + "</div>" : "") + '<p class="tcx-note">Result goes up when the match is settled, checked against two sources.</p>' : "";
    var foot = '<div class="tcx-ft">' + tierPill(t) + '<a class="tcx-who" href="/meisters#' + m.id + '"><span class="badge ' + m.id + '">' + esc(m.initials) + "</span>" + esc(({ cruncher: "Number Cruncher", combo: "Doubles Meister" })[m.id] || m.short || m.name) + '</a><span class="tcx-stake">' + stakeLbl(t) + "</span></div>";
    return '<article class="tcx" id="tip-' + esc(t.id) + '" data-tier="' + t.tier + '" data-m="' + t.meister + '" data-mode="' + mode + '">' + head + '<div class="tcx-body">' + main + price + "</div>" + (lock ? "" : trWhy(t)) + single + foot +
      '<details class="tcx-d"><summary>Full tip and published time</summary><ul class="htips one">' + homeTip(t) + "</ul></details></article>";
  }
  function tipCardsX(list, mode, empty) { return list.length ? '<div class="tcx-grid">' + list.map(function (t) { return tipCardX(t, mode); }).join("") + "</div>" : '<div class="tcx-empty">' + empty + "</div>"; }
  /* a settled tip in the homepage Latest-results style (WON/LOST pill, sport chip, doubles with both legs), opening to the full card */
  function resRowX(t) {
    var p = profit(t), c = p > 0 ? "w" : p < 0 ? "l" : "v", tm = fmtTime(tDay(t));
    var lab = /half-won/.test(t.result) ? "\u00bd WON" : /half-lost/.test(t.result) ? "\u00bd LOST" : c === "w" ? "WON" : c === "l" ? "LOST" : t.result === "void" ? "VOID" : String(resTxt(t)).toUpperCase();
    var body = t.combo && t.legs ? '<span class="rrx-h"><span class="tcx-sp dbl">Double</span><span class="rrx-t">' + t.legs.length + " legs @ " + fmtOdds(t.price) + "</span></span>" +
        '<span class="rrx-legs">' + trLegs(t).map(function (l) { var s = trLegState(l); return '<span class="rrx-leg ' + s + '"><b>' + (s === "w" ? "\u2713" : s === "l" ? "\u2717" : s === "v" ? "\u2013" : "\u00b7") + "</b>" + esc(legSel(l)) + " <i>" + esc(trSpN(trLegSport(l))) + "</i></span>"; }).join("") + "</span>"
      : '<span class="rrx-h"><span class="tcx-sp">' + esc(trSpN(t.sport)) + '</span><span class="rrx-t">' + esc(fhSel(t)) + " <em>@ " + fmtOdds(t.price) + '</em></span></span><span class="rrx-ev">' + esc(t.event || "") + "</span>";
    return '<details class="rrx ' + c + '"><summary><span class="rrx-r">' + lab + '</span><span class="rrx-m">' + body + '</span><span class="rrx-p"><b>' + trSg(p) + '</b><small>' + tm.eat + " UK</small></span></summary>" +
      '<div class="rrx-body"><ul class="htips one">' + homeTip(t) + "</ul></div></details>";
  }
  function resListX(list, empty) {
    if (!list.length) return '<div class="tcx-empty">' + empty + "</div>";
    var g = [], cur = null; list.forEach(function (t) { var k = dayKey(tDay(t)); if (!cur || cur.k !== k) { cur = { k: k, items: [] }; g.push(cur); } cur.items.push(t); });
    return g.map(function (x) { var s = 0; x.items.forEach(function (t) { s += profit(t); }); return '<section class="rrx-day"><h3 class="tday-h">' + esc(dayLabel(x.k)) + ' <span class="count">' + x.items.length + (x.items.length === 1 ? " tip" : " tips") + '</span><span class="rrx-dt pts ' + cls(s) + '">' + trSg(s) + ' pts</span></h3><div class="rrx-list">' + x.items.map(resRowX).join("") + "</div></section>"; }).join("");
  }
  /* Tips page: the Now board under the header - next start (counting down), in play now, today so far (UK day; same sums as the homepage Today's card) */
  function nowBoard() {
    var head = $(".page-head"); if (!head) return;
    var box = $("#now-board"); if (!box) { box = document.createElement("div"); box.id = "now-board"; box.className = "wrap nowb"; head.appendChild(box); head.classList.add("ph-now"); }
    var now = Date.now(), today = dayKey(new Date().toISOString());
    var nxt = upcoming().concat(waiting()).filter(function (t) { return new Date(nextLegStart(t)) > now; }).sort(function (a, b) { return new Date(nextLegStart(a)) - new Date(nextLegStart(b)); })[0];
    var LV = live(), W = waiting();
    var L = p2().filter(function (t) { return dayKey(listDay(t)) === today && !isRetired(t); }), S = L.filter(function (t) { return t.result !== "open"; });
    var sp = 0, w = 0, lo = 0; S.forEach(function (t) { sp += profit(t); if (/won|placed/.test(t.result)) w++; else if (/lost/.test(t.result)) lo++; });
    var toGo = L.filter(function (t) { return t.result === "open"; }).length;
    var nxH = nxt ? (function () { var iso = nextLegStart(nxt), tm = fmtTime(iso), lk = locked(nxt);
        return '<a class="nb-c nb-next" href="#' + (isWaiting(nxt) ? "open-wait-sec" : "tip-" + esc(nxt.id)) + '"><span class="nb-k">Next start \u00b7 ' + tm.eat + " UK" + (dayKey(iso) !== today ? " " + tm.day : "") + '</span><b class="nb-cd" data-trcd="' + esc(iso) + '">' + trCd(iso) + '</b><span class="nb-s">' + (lk ? "Pro tip" : nxt.combo ? (isWaiting(nxt) ? "Double, next leg" : "Double") + " @ " + fmtOdds(nxt.price) : esc(nxt.selection) + " @ " + fmtOdds(nxt.price)) + '</span><span class="nb-e">' + esc(nxt.combo ? (trLegs(nxt).filter(function (l) { return l.start === iso; })[0] || {}).event || "" : nxt.event) + "</span></a>"; })()
      : '<div class="nb-c nb-next"><span class="nb-k">Next start</span><b class="nb-cd nb-none">None open</b><span class="nb-s">New tips go out through the day, before the start.</span></div>';
    var ipH = '<a class="nb-c nb-ip" href="#in-play-sec"><span class="nb-k"><i class="tcx-dot' + (LV.length ? "" : " off") + '"></i>In play now</span><b class="nb-n">' + cn(LV.length) + "</b>" +
      (LV.length ? '<span class="nb-ipl">' + LV.slice().sort(function (a, b) { return new Date(nextLegStart(a)) - new Date(nextLegStart(b)); }).slice(0, 3).map(function (t) { var lv = t.combo ? trLegs(t).filter(legLive)[0] : null; return '<span><b>' + (locked(t) ? "Pro tip" : esc(lv ? lv.sel : t.selection)) + "</b>" + (lv ? " <i>double leg</i>" : "") + " \u00b7 " + trDur(now - new Date(lv ? lv.start : t.start)) + (window.BMLive ? " " + BMLive.slot(lv ? lv._k : t.id, "chip", locked(t)) : "") + "</span>"; }).join("") + (LV.length > 3 ? "<span>+ " + (LV.length - 3) + " more</span>" : "") + "</span>" : '<span class="nb-s">Nothing being played right now.</span>') +
      (W.length ? '<span class="nb-sub">' + W.length + (W.length === 1 ? " double" : " doubles") + " between legs (Open)</span>" : "") + "</a>";
    var tdH = '<a class="nb-c nb-today" href="#h-settled"><span class="nb-k">Today so far \u00b7 UK day</span><b class="nb-n pts ' + cls(sp) + '">' + (S.length ? trSg(sp) : "0.00") + '<small> pts</small></b><span class="nb-s">' + (S.length ? w + " won \u00b7 " + lo + " lost" + (S.length - w - lo ? " \u00b7 " + (S.length - w - lo) + " void" : "") : "Nothing settled yet today") + "</span>" +
      '<span class="nb-sub">' + cn(L.length) + " on today\u2019s card \u00b7 " + toGo + " still running or to start</span></a>";
    box.innerHTML = nxH + ipH + tdH;
    var jump = $("#tips-jump"); tjWire(jump); if (jump) jump.innerHTML = [["#h-open", "Coming up", upcoming().length], ["#in-play-sec", "In play", LV.length, LV.length ? "live" : ""], ["#open-wait-sec", "Open", W.length], ["#h-settled", "Settled<span class=\"tj-x\"> today</span>", S.length]].map(function (x) { return '<a href="' + x[0] + '" data-tj="' + x[0] + '"' + (x[3] || jump.__cur === x[0] ? ' class="' + (x[3] ? "on-live" : "") + (jump.__cur === x[0] ? " tj-on" : "") + '"' : "") + ">" + (x[3] ? '<i class="tcx-dot"></i>' : "") + x[1] + (x[2] != null ? " <b>" + cn(x[2]) + "</b>" : "") + "</a>"; }).join("");
  }
  /* 286 (Owner 31 Dec 21:45): the Tips jump pills stay on screen while scrolling (sticky) and light up the section in view. Nothing hidden. */
  function tjWire(jump) {
    if (!jump || jump.__tj || !("IntersectionObserver" in window)) return; jump.__tj = 1;
    var ids = ["#h-open", "#in-play-sec", "#open-wait-sec", "#h-settled"], vis = {}, secOf = {};
    var mark = function () { var cur = null; ids.forEach(function (id) { if (!cur && vis[id]) cur = id; }); if (!cur) return; jump.__cur = cur; $$("a[data-tj]", jump).forEach(function (a) { a.classList.toggle("tj-on", a.getAttribute("data-tj") === cur); }); };
    jump.__mark = mark;
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { vis[secOf[e.target.__tjk]] = e.isIntersecting; }); mark(); }, { rootMargin: "-80px 0px -55% 0px" });
    ids.forEach(function (id, k) { var el = $(id); if (!el) return; var sec = el.tagName === "SECTION" ? el : (el.closest("section") || el); sec.__tjk = k; secOf[k] = id; io.observe(sec); });
  }

  setInterval(function () { $$("[data-trcd]").forEach(function (el) { el.textContent = trCd(el.getAttribute("data-trcd")); }); }, 1000);
  /* Menu: In play and Open with their live counts (same lists as the Tips page sections) */
  /* Owner 23 Dec 19:52: Up next (n) first = the Tips page Coming up section (upcoming(), same count as its jump bar), then In play, then Open - the page's own order */
  function navLive(cls0) { var a = live().length, b = waiting().length, u = upcoming().length;
    return '<a class="' + (cls0 || "gn-live") + '" href="/tips#h-open"><i class="tcx-clock" aria-hidden="true"></i>Up next <b data-navc="up">(' + cn(u) + ')</b></a><a class="' + (cls0 || "gn-live") + '" href="/tips#in-play-sec"><i class="tcx-dot' + (a ? "" : " off") + '" aria-hidden="true"></i>In play <b data-navc="ip" title="' + ipWords(live()) + ' in play">(' + cn(a) + ')</b></a><a class="' + (cls0 || "gn-live") + '" href="/tips#open-wait-sec"><i class="tcx-ring" aria-hidden="true"></i>Open <b data-navc="op">(' + cn(b) + ")</b></a>"; }
  function navCounts() { var a = "(" + cn(live().length) + ")", b = "(" + cn(waiting().length) + ")", at = ipWords(live()) + " in play"; $$('[data-navc="ip"]').forEach(function (e) { e.textContent = a; e.title = at; }); $$('[data-navc="op"]').forEach(function (e) { e.textContent = b; }); var u = "(" + cn(upcoming().length) + ")"; $$('[data-navc="up"]').forEach(function (e) { e.textContent = u; }); }
  /* Results page: sport chips (current sports, plus Retired sports for past results from sports we no longer tip) */
  var TR_SP = [["all", "All sports"], ["Football", "Football"], ["Basketball", "Basketball"], ["American football", "NFL"], ["Tennis", "Tennis"], ["Esports", "eSports"], ["Ice hockey", "Ice hockey"], ["mixed", "Mixed doubles"], ["retired", "Retired sports"]]; /* 31 Dec audit fix: ice hockey is tipped again (V82) - its own chip, not Retired */
  /* every settled tip or double sits under exactly one chip, so the chips add up to All: a double goes under its sport when both legs share it
     (the double's own sport field, set from its legs), a double with legs in different sports under Mixed doubles; anything else is Retired sports */
  function trChipOf(t) { if (t.combo && (!t.sport || t.sport === "Multiple sports" || t.sport === "Mixed")) return "mixed"; /* integration 23 Dec: "Mixed" after sweep fix M1 */ for (var i = 1; i < 7; i++) if (TR_SP[i][0] === t.sport) return t.sport; return "retired"; }
  function trSpMatch(t, k) { return k === "all" || trChipOf(t) === k; }
  function sportChips(el, list, onChange) {
    if (!el) return;
    el.innerHTML = '<div class="rsc" role="group" aria-label="Show results for">' + TR_SP.map(function (x) { var n = stats(list.filter(function (t) { return trSpMatch(t, x[0]); })).settled; /* settled = won + lost, voids out, as the summary line */ if (!n && x[0] !== "all" && TRX.sp !== x[0]) return "";
      return '<button type="button" class="rsc-b' + (x[0] === "retired" ? " ret" : "") + '" data-rsc="' + x[0] + '" aria-pressed="' + (TRX.sp === x[0]) + '">' + x[1] + " <b>" + cn(n) + "</b></button>"; }).join("") + "</div>" +
      (TRX.sp === "retired" ? '<p class="rsc-note">Past results from sports we no longer tip (darts, snooker, handball, volleyball and others). They stay on the record; there are no new tips in them.</p>' : TRX.sp === "mixed" ? '<p class="rsc-note">Doubles with legs in two different sports. A double with both legs in one sport is under that sport.</p>' : "");
    $$("[data-rsc]", el).forEach(function (b) { b.addEventListener("click", function () { TRX.sp = b.getAttribute("data-rsc"); onChange(); }); });
  }
  /* Results story: this week day by day (UK days), best recent winners, and the month view (summary + heat calendar) */
  function trDayAdd(k, n) { var d = new Date(k + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function trByDay(list) { var G = {}, D = {}; list.forEach(function (t) { if (t.result === "open") return; var k = dayKey(tDay(t)); (G[k] = G[k] || []).push(t); }); Object.keys(G).forEach(function (k) { var x = stats(G[k]); D[k] = { p: x.profit, w: x.won, l: x.lost, n: x.settled }; }); return D; } /* same stats() as the results summary: settled = won + lost, voids out */
  function resStory(el, list, onDay) {
    if (!el) return;
    var D = trByDay(list), today = dayKey(new Date().toISOString()), mon = trDayAdd(ukWeek(new Date().toISOString()), 7 * TRX.wk);
    var days = [0, 1, 2, 3, 4, 5, 6].map(function (i) { return trDayAdd(mon, i); }), mx = 0.5;
    days.forEach(function (k) { if (D[k]) mx = Math.max(mx, Math.abs(D[k].p)); });
    var wp = 0, ww = 0, wl = 0, wn = 0; days.forEach(function (k) { if (D[k]) { wp += D[k].p; ww += D[k].w; wl += D[k].l; wn += D[k].n; } });
    var dn = function (k) { var d = new Date(k + "T12:00:00Z"); return { wd: d.toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" }), dd: d.getUTCDate() }; };
    var cols = days.map(function (k) { var x = D[k], f = k > today, h = x ? Math.max(4, Math.round(Math.abs(x.p) / mx * 54)) : 0, n = dn(k);
      return '<button type="button" class="wk-d' + (k === today ? " now" : "") + (f ? " fut" : "") + (x ? (x.p > 0.0001 ? " up" : x.p < -0.0001 ? " dn" : " lv") : " none") + '" data-day="' + k + '"' + (x ? "" : " disabled") + ' aria-label="' + n.wd + " " + n.dd + (x ? ": " + trSg(x.p) + " points, " + x.w + " won " + x.l + " lost" : ": no settled tips") + '">' +
        '<span class="wk-v">' + (x ? trSg(x.p) : f ? "" : "\u2013") + '</span><span class="wk-bar"><span class="wk-up">' + (x && x.p > 0 ? '<i style="height:' + h + 'px"></i>' : "") + '</span><span class="wk-dn">' + (x && x.p < 0 ? '<i style="height:' + h + 'px"></i>' : "") + "</span></span>" +
        '<span class="wk-n"><b>' + n.wd + "</b> " + n.dd + '</span><span class="wk-wl">' + (x ? x.w + "\u2013" + x.l : f ? "to come" : "no tips") + "</span></button>"; }).join("");
    var lab = TRX.wk === 0 ? "This week" : TRX.wk === -1 ? "Last week" : "Week of " + dn(mon).dd + " " + new Date(mon + "T12:00:00Z").toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" });
    var week = '<div class="rs-card rs-week"><div class="rs-hd"><div><p class="rs-k">' + lab + ' \u00b7 UK days, Monday to Sunday</p><p class="rs-big pts ' + cls(wp) + '">' + trSg(wp) + ' <small>pts</small></p><p class="rs-sub">' + cn(wn) + " settled \u00b7 " + ww + " won \u00b7 " + wl + ' lost</p></div><div class="rs-nav"><button type="button" data-wk="-1" aria-label="Previous week">\u2039</button><button type="button" data-wk="1" aria-label="Next week"' + (TRX.wk >= 0 ? " disabled" : "") + ">\u203a</button></div></div>" +
      '<div class="wk">' + cols + '</div><p class="rs-tip">Tap a day to see its tips in the table below.</p></div>';
    var cut = trDayAdd(today, -6), B = list.filter(function (t) { return t.result !== "open" && profit(t) > 0 && dayKey(tDay(t)) >= cut; }).sort(function (a, b) { return profit(b) - profit(a) || setT(b) - setT(a); }).slice(0, 3);
    var best = B.length ? '<div class="rs-card rs-best"><p class="rs-k">Best winners \u00b7 last 7 days</p><ol class="bw">' + B.map(function (t) { var tm = fmtTime(tDay(t));
        return '<li><span class="bw-p">' + trSg(profit(t)) + '</span><span class="bw-m"><span class="rrx-h">' + (t.combo ? '<span class="tcx-sp dbl">Double</span>' : '<span class="tcx-sp">' + esc(trSpN(t.sport)) + "</span>") + '<b>' + (t.combo ? t.legs.length + " legs" : esc(fhSel(t))) + " <em>@ " + fmtOdds(t.price) + '</em></b></span><span class="bw-e">' + (t.combo ? trLegs(t).map(function (l) { return esc(legSel(l)); }).join(" + ") : esc(t.event || "")) + " \u00b7 " + tm.day + "</span></span></li>"; }).join("") + "</ol></div>" : "";
    el.innerHTML = '<div class="rs-g">' + week + best + "</div>" + resMonths(list, D);
    $$("[data-wk]", el).forEach(function (b) { b.addEventListener("click", function () { TRX.wk = Math.min(0, TRX.wk + +b.getAttribute("data-wk")); resStory(el, list, onDay); }); });
    $$("[data-mon]", el).forEach(function (b) { b.addEventListener("click", function () { TRX.mon = Math.min(0, TRX.mon + +b.getAttribute("data-mon")); resStory(el, list, onDay); }); });
    $$("[data-day]", el).forEach(function (b) { b.addEventListener("click", function () { onDay(b.getAttribute("data-day")); }); });
  }
  function resMonths(list, D) {
    var G = {}, M = {}; list.forEach(function (t) { if (t.result === "open") return; var k = dayKey(tDay(t)).slice(0, 7); (G[k] = G[k] || []).push(t); }); Object.keys(G).forEach(function (k) { var x = stats(G[k]); M[k] = { n: x.settled, w: x.won, l: x.lost, p: x.profit, roi: x.roi }; });
    var ks = Object.keys(M).sort().reverse(), mn = function (k) { return new Date(k + "-15T12:00:00Z").toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }); };
    if (!ks.length) return "";
    var rows = ks.map(function (k) { var x = M[k], roi = x.roi; return "<tr><th>" + mn(k) + "</th><td>" + cn(x.n) + "</td><td>" + cn(x.w) + "\u2013" + cn(x.l) + '</td><td class="pts ' + cls(x.p) + '">' + trSg(x.p) + '</td><td class="pts ' + cls(roi) + '">' + (roi == null ? "\u2013" : pct(roi, true)) + "</td></tr>"; }).join("");
    var cur = dayKey(new Date().toISOString()).slice(0, 7), base = new Date(cur + "-15T12:00:00Z"); base.setUTCMonth(base.getUTCMonth() + TRX.mon);
    var prev = new Date(base); prev.setUTCMonth(prev.getUTCMonth() - 1);
    var cal = function (dt) { var y = dt.getUTCFullYear(), mo = dt.getUTCMonth(), k = y + "-" + (mo < 9 ? "0" : "") + (mo + 1), first = new Date(Date.UTC(y, mo, 1, 12)), nd = new Date(Date.UTC(y, mo + 1, 0, 12)).getUTCDate(), off = (first.getUTCDay() + 6) % 7, mx = 0.5, today = dayKey(new Date().toISOString());
      for (var i = 1; i <= nd; i++) { var dk = k + "-" + (i < 10 ? "0" : "") + i; if (D[dk]) mx = Math.max(mx, Math.abs(D[dk].p)); }
      var cells = ""; for (var j = 0; j < off; j++) cells += '<span class="hc-x"></span>';
      for (var d = 1; d <= nd; d++) { var key = k + "-" + (d < 10 ? "0" : "") + d, x = D[key], lv = x ? Math.min(4, Math.max(1, Math.ceil(Math.abs(x.p) / mx * 4))) : 0;
        cells += x ? '<button type="button" class="hc-d ' + (x.p > 0.0001 ? "up" : x.p < -0.0001 ? "dn" : "lv") + " l" + lv + (key === today ? " now" : "") + '" data-day="' + key + '" title="' + d + " " + mn(k).split(" ")[0] + ": " + trSg(x.p) + " pts \u00b7 " + x.w + "\u2013" + x.l + '">' + d + "</button>" : '<span class="hc-d none' + (key === today ? " now" : "") + '">' + d + "</span>"; }
      var s = M[k]; return '<div class="hc"><p class="hc-h"><b>' + mn(k) + "</b>" + (s ? ' <span class="pts ' + cls(s.p) + '">' + trSg(s.p) + " pts</span> \u00b7 " + cn(s.w) + "\u2013" + cn(s.l) : " \u00b7 no settled tips") + '</p><div class="hc-g"><span class="hc-w">M</span><span class="hc-w">T</span><span class="hc-w">W</span><span class="hc-w">T</span><span class="hc-w">F</span><span class="hc-w">S</span><span class="hc-w">S</span>' + cells + "</div></div>"; };
    return '<div class="rs-card rs-month"><div class="rs-hd"><div><p class="rs-k">Month by month \u00b7 UK days</p><p class="rs-sub">Green days made points, red days lost them; the deeper the colour, the bigger the day. Tap a day to see its tips.</p></div><div class="rs-nav"><button type="button" data-mon="-1" aria-label="Earlier months">\u2039</button><button type="button" data-mon="1" aria-label="Later months"' + (TRX.mon >= 0 ? " disabled" : "") + ">\u203a</button></div></div>" +
      '<div class="rs-mg"><div class="hc-two">' + cal(prev) + cal(base) + '</div><div class="ms-wrap"><table class="ms"><thead><tr><th>Month</th><th>Settled</th><th>W\u2013L</th><th>Points</th><th>ROI</th></tr></thead><tbody>' + rows + "</tbody></table></div></div></div>";
  }
  var RENDER = {
    home: function () {
      /* Owner 12 Dec: racing retired - no racing line */ if (false) rtLine($("#nap")); /* Owner 30 Nov 22:09: racing 'no bet' one-liner in the NAP spot when there is no racing tip today */
      (function () { var e = $("#nap"); if (!e) return; /* Owner 29 Nov 13:55: the Racing NAP gets its own spot when one is open */
        var N = (BM.TIPS || []).filter(function (t) { return t.nap && t.meister === "ncmr" && !t.hidden && t.result === "open" && new Date(t.start) > Date.now(); }).sort(byStart);
        e.innerHTML = N.length ? '<section class="nap-home" aria-labelledby="h-nap"><div class="sec-head"><div><p class="eyebrow">Racing · our strongest horse today</p><h2 class="sec-title" id="h-nap">NAP of the day</h2></div><a class="more" href="/tips#nap">All NAPs</a></div><ul class="htips one">' + homeTip(N[0]) + "</ul></section>" : ""; })(); /* Owner 25 Nov 10:26: top Free/Pro/NAP/Specials row removed; NAP, Specials and Pro Picks show as tags on the Next tips boxes */
      (function () { var e = $("#propicks-home"); if (e) e.innerHTML = ""; })(); /* Owner 22 Nov 18:09: Pro Picks join the single top row */
      nextTips($("#next-tips"), 6);
      /* Owner 18 Dec 10:45: link counts every unsettled tip (to start, in play, between legs) and says how many finish after today, so it squares with "N to finish today" */
      (function () { var oc = $("#open-count"); if (!oc) return; var tdy = dayKey(new Date().toISOString()), O = open(), later = O.filter(function (t) { return dayKey(tDay(t)) !== tdy; }), tmr = dayKey(new Date(Date.now() + 864e5).toISOString()), allTmr = later.every(function (t) { return dayKey(tDay(t)) === tmr; });
        oc.innerHTML = "All " + O.length + " open tips" + (later.length ? ' <small class="oc-later">· ' + later.length + (allTmr ? (later.length === 1 ? " finishes tomorrow" : " finish tomorrow") : (later.length === 1 ? " finishes after today" : " finish after today")) + "</small>" : "");
        if (!oc.parentElement.classList.contains("oc-wrap")) { var w = document.createElement("span"); w.className = "oc-wrap"; oc.parentNode.insertBefore(w, oc); w.appendChild(oc); } /* Owner 18 Dec: (i) sits next to the link */
        if (!oc.nextElementSibling || !oc.nextElementSibling.classList.contains("ix")) oc.insertAdjacentHTML("afterend", ix("Every tip not settled yet: still to start, in play, or a double waiting on its second leg. Some finish after today, so this can be bigger than today\u2019s \u2018to finish\u2019 number."));
      })();
      inPlaySection($("#in-play-sec"), $("#in-play"), $("#in-play-n"), 3);
      todayStrip($("#today-strip"));
      $("#latest-list").innerHTML = resultsList(p2Done().filter(function (t) { return !isRetired(t); }).slice(-5).reverse()); /* 289 (Owner 31 Dec 22:00): five, matching the hero panel */
      /* Owner 9 Nov 08:27: small boxes under Last six, measuring only those six tips (form and activity) */
      (function () {
        var L6 = p2Done().filter(function (t) { return !isRetired(t); }).slice(-5), tot = 0; /* 289: last five */
        L6.forEach(function (t) { tot += profit(t); });
        var n = function (f) { return L6.filter(f).length; };
        var w = n(function (t) { return /won|placed/.test(t.result); }), l = n(function (t) { return /lost/.test(t.result); });
        var pro = n(isNP), fr = n(isNF);
        var ncr = n(function (t) { return t.meister === "ncmr"; }), ncm = n(function (t) { return t.meister === "cruncher"; });
        var box = function (lab, big, sub, c) { return '<div class="ls-box"><p class="hl-label">' + lab + '</p><p class="ls-big ' + (c || "") + '">' + big + '</p><p class="hl-sub">' + sub + "</p></div>"; };
        $("#latest-list").insertAdjacentHTML("beforeend", '<div class="ls-boxes">' +
          box("Last five", pts(tot), w + " won · " + l + " lost", "pts " + cls(tot)) +
          (window.BM_HOME2 ? box("By Meister", P2M.map(function (id) { var k = n(function (t) { return t.meister === id; }); return k ? k + " " + (GL_NAME[id] || MCODE[id]) : ""; }).filter(Boolean).join(" · "), "in the last five", "ls-small") + box("Pro v Free", n(function (t) { return t.tier === "pro"; }) + " / " + n(function (t) { return t.tier === "free"; }), "every Meister, in the last five") :
          box("NCM Pro v Free", pro + " / " + fr, "in the last five") +
          box("NCM v DM", ncm + " / " + n(function (t) { return t.meister === "combo"; }), "in the last five")) + "</div>");
      })();
      /* Owner 16 Nov 11:05 (flow): latest settled combo and acca under Last six, each linking to its own record */
      (function () {
        var lr = function (l) { var r = l.result || "open", p = l.price; return r === "won" ? p : r === "void" ? 1 : r === "half-won" ? (1 + p) / 2 : r === "half-lost" ? 0.5 : r === "lost" ? 0 : null; };
        var done = function (a) { return a.legs.some(function (l) { return l.result === "lost"; }) || a.legs.every(function (l) { return l.result && l.result !== "open"; }); };
        var last = function (a) { return Math.max.apply(null, a.legs.map(function (l) { return new Date(l.start).getTime(); })); };
        var pick = function (L) { return (L || []).filter(done).sort(function (x, y) { return last(y) - last(x); })[0]; };
        var line = function (a, kind, href, lab) { if (!a) return "";
          var lost = a.legs.some(function (l) { return l.result === "lost"; }), ret = lost ? 0 : a.legs.reduce(function (m, l) { return m * lr(l); }, 1), pt = lost ? -a.stake : a.stake * ret - a.stake;
          var P = a.legs.reduce(function (m, l) { return m * l.price; }, 1), d = dayLabel(dayKey(new Date(last(a)).toISOString())).split(" \u00b7 ")[0];
          return '<a class="ls-multi ' + kind + '" href="' + href + "#" + esc(a.id) + '"><span class="ls-m-k">' + lab + '</span><span class="ls-m-t">' + esc(a.title || (a.legs.length + "-fold")) + " @ " + accaOdds(P) + "<small>" + d + " · " + (lost ? "Lost" : "Won") + '</small></span><b class="pts ' + cls(pt) + '">' + pts(pt) + "</b></a>"; };
        var h = line(pick(BM.COMBOS), "combo", "/combo", "Latest combo"); /* Owner 25 Nov: Acca Meister retired */
        if (h) $("#latest-list").insertAdjacentHTML("beforeend", '<div class="ls-multis">' + h + "</div>");
      })();
      p2Total($("#latest-chart"));
      if ($("#latest-snap")) latestSnap($("#latest-snap"));
      feedNews($("#news-block"));
      feedReviews($("#review-cards"));
      if (window.BM_HOME2) (function () { /* Owner 25 Nov 11:42: form strip of the last 30 settled tips under Last six (fills the panel, shows the losers too) */
        var L = p2Done().slice(-30), tot = 0, w = 0, l = 0; L.forEach(function (t) { tot += profit(t); if (/won|placed/.test(t.result)) w++; else if (/lost/.test(t.result)) l++; });
        $("#latest-list").insertAdjacentHTML("beforeend", '<div class="form30"><p class="mve-ck">Form, last 30 settled tips <span>oldest → newest</span></p><div class="f30">' + L.map(function (t) { var r = /won|placed/.test(t.result) ? "w" : /lost/.test(t.result) ? "l" : "v"; return '<i class="' + r + '" title="' + esc(t.selection + " · " + MCODE[t.meister] + " · " + pts(profit(t))) + '" style="--mc:' + ((MPF[t.meister] || [])[t.tier === "pro" ? 0 : 1] || MCOLOR[t.meister]) + '"></i>'; }).join("") + '</div><p class="f30-sum">' + w + " won · " + l + ' lost · <b class="pts ' + cls(tot) + '">' + pts(tot) + "</b> pts · the lower band is the Meister, dark for Pro and light for Free</p><p class='f30-key'>" + [["Number Cruncher", "cruncher"], ["Doubles", "combo"]].map(function (k) { return '<span><i style="background:' + MPF[k[1]][0] + '"></i><i style="background:' + MPF[k[1]][1] + '"></i>' + k[0] + ' Pro / Free</span>'; }).join("") + "</p></div>");
      })();
      if (window.BM_HOME2) { newsHome2($("#news-block")); reviewsHome2($("#review-cards")); proofStrip($("#proof")); meistersGlance($("#glance"), $("#glance-chart")); freeVPro($("#fvp")); madeVExpected($("#mve")); }
      /* Owner 26 Nov 11:04: second homepage chart, Pro v Free running profit (the main sales hook) */
      if ($("#pvf-chart")) multiChart($("#pvf-chart"), [{ name: "Pro", color: TIER_COLOR.pro, test: function (t) { return t.tier === "pro"; } }, { name: "Free", color: TIER_COLOR.free, test: function (t) { return t.tier === "free"; } }], p2()); /* Owner 29 Nov 12:58: DM Pro/Free doubles count in the site-wide Pro v Free */
    },
    /* Owner 18 Dec 10:13: "What the price says" for every open tip, on its own page, charts already open (one per UK day) */
    pricecharts: function () {
      var el = $("#price-charts"); if (!el) return;
      var list = upcoming(), groups = [], cur = null;
      list.forEach(function (t) { var k = dayKey(listDay(t)); if (!cur || cur.k !== k) { cur = { k: k, items: [] }; groups.push(cur); } cur.items.push(t); });
      var n = $("#pc-n"); if (n) n.textContent = list.length;
      el.innerHTML = groups.length ? groups.map(function (g) {
        return '<section class="tday"><h3 class="tday-h">' + esc(dayLabel(g.k)) + ' <span class="count">' + g.items.length + (g.items.length === 1 ? " tip" : " tips") + "</span></h3>" + dayPrice(g.items).replace('<details class="day-price">', '<details class="day-price pc-open" open>') + "</section>";
      }).join("") : '<div class="empty">No open tips right now. New tips are published through the day, from 07:00 UK.</div>';
    },
    tips: function () {
      var draw = function () {
        var today = dayKey(new Date().toISOString()), tmr = dayKey(new Date(Date.now() + 864e5).toISOString());
        var CMOPEN = BM.CLOSE.filter(function (t) { return t.result === "open" && isP2(t) && new Date(t.start) > Date.now(); }).sort(byStart), CMSET = BM.CLOSE.filter(function (t) { return t.result !== "open"; }).sort(byStart);
        var src = filt.meister === "close" ? CMOPEN : filt.meister === "removed" || filt.meister === "allwith" ? (filt.meister === "allwith" ? withAll() : TIPS).filter(function (t) { return (filt.meister === "allwith" || isRemoved(t)) && t.result === "open" && isP2(t) && new Date(t.start) > Date.now(); }).sort(byStart) : upcoming();
        var base = applyFilt(src), allSettled = applyFilt(filt.meister === "close" ? CMSET : filt.meister === "allwith" ? settled().concat(CMSET).sort(byStart) : settled());
        narrowBar($("#when-bar"), base.concat(allSettled), draw);
        var o = narrow(base), s = narrow(allSettled).slice().sort(function (a, b) { return new Date(tDay(b)) - new Date(tDay(a)); }).slice(0, 20); /* Owner 14 Dec: one header per match day */
        /* Owner 23 Dec (draft): In play as cards - the same list and order inPlaySection used (applyFilt(live()), newest start first); the section stays on screen when empty */
        (function () { var sec = $("#in-play-sec"); if (!sec) return; var l = applyFilt(live()).sort(function (x, y) { return new Date(nextLegStart(y)) - new Date(nextLegStart(x)); }); sec.hidden = false; ipCount($("#in-play-n"), l);
          $("#in-play").innerHTML = tipCardsX(l, "live", "Nothing in play right now. When a tip starts it moves here until its result is confirmed."); })();
        (function () { var ot = $("#open-tips"), rc = $("#racing-today"); if (!ot) return; if (!rc) { rc = document.createElement("div"); rc.id = "racing-today"; ot.parentNode.insertBefore(rc, ot); }
          rc.innerHTML = ""; /* Owner 12 Dec: racing retired */ })();
        $("#open-tips").innerHTML = (function () { if (!o.length) return '<div class="tcx-empty">No open tips match these filters.</div>'; var g = [], cur = null; o.forEach(function (t) { var k = dayKey(listDay(t)); if (!cur || cur.k !== k) { cur = { k: k, items: [] }; g.push(cur); } cur.items.push(t); });
          return g.map(function (x) { return '<section class="tday"><h3 class="tday-h">' + esc(dayLabel(x.k)) + ' <span class="count">' + x.items.length + (x.items.length === 1 ? " tip" : " tips") + "</span></h3>" + tipCardsX(x.items, "up", "") + "</section>"; }).join(""); })(); /* Owner 23 Dec (draft): cards, one header per day as before */ /* Owner 18 Dec 10:13: "What the price says" bars moved to /price-charts */
        $("#settled-tips").innerHTML = resListX(s, "No settled tips match these filters."); /* Owner 23 Dec (draft): homepage-style result rows, same 20 */
        $("#open-n").textContent = o.length; if ($("#open-nw")) $("#open-nw").textContent = o.length === 1 ? "tip" : "tips";
        (function () { var ws = $("#open-wait-sec"); if (!ws) return; var W = narrow(applyFilt(waiting())); ws.hidden = false; $("#open-wait-n").textContent = W.length; $("#open-wait").innerHTML = tipCardsX(W, "wait", "No doubles between legs right now. A double moves here when its first leg has landed and its next leg has not started yet."); /* Owner 12 Dec 17:18: no "What the price says" bar on Open (between legs) - upcoming only */ })();
      };
      if (location.hash === "#nap") filt.tier = "nap";
      filterBar($("#tip-filters"), draw); draw(); nowBoard();
      (function () { var h = location.hash; if (/^#(in-play-sec|open-wait-sec|open-tips|h-open|h-settled)$/.test(h)) setTimeout(function () { var e = $(h); if (e) e.scrollIntoView(); }, 60); })(); /* the sections are filled after load, so a menu link lands on them */
    },
    performance: function () {
      /* Owner 12 Nov 12:20: the numbers and the charts moved off the home page */
      if ($("#pf-today")) todayStrip($("#pf-today")); /* Owner 29 Nov: Today removed from Performance */
      headline($("#p2-headline"), p2(), { four: true });
      if ($("#p2-headline")) $("#p2-headline").insertAdjacentHTML("beforeend", allInLine(false)); /* trust_2412: all-in record line under The numbers */
      if ($("#pf-allin-about")) $("#pf-allin-about").innerHTML = allInAbout(); /* trust_2412: How the record is counted */
      if (window.BM_PERF2) perfTierTable($("#scorecards")); else p2Board($("#scorecards"));
      if (window.BM_PERF2) { meistersGlance($("#glance"), $("#glance-chart")); madeVExpected($("#mve")); }
      if (window.BM_PERF2) perfFold(); /* 288 (Owner 31 Dec 21:45): lead with The numbers + Meister v Meister + Pro v Free; the long tables and chart sets fold away */
      if ($("#pf-mrec")) meisterRecord($("#pf-mrec"));
      if ($("#pf-pvf")) ["cruncher", "combo"].forEach(function (id) { pvfChart($('[data-pvfp="' + id + '"]'), id); }); /* Owner 26 Nov 11:06 */
      if ($("#pf-clv")) clvBoard($("#pf-clv"));
      p2Meisters($("#all-meisters-chart"));
      p2Sections($("#sections-chart"));
      if ($("#tiers-chart")) p2Tiers($("#tiers-chart"));
      if ($("#pvf-chart") && window.BM_PERF2) multiChart($("#pvf-chart"), [{ name: "Pro", color: TIER_COLOR.pro, test: function (t) { return t.tier === "pro"; } }, { name: "Free", color: TIER_COLOR.free, test: function (t) { return t.tier !== "pro"; } }], p2()); /* Owner 29 Nov: site-wide Pro v Free moved here from the homepage */
      if ($("#pf-x")) { if (window.BM_PERF2 && $("#pf-x-d")) { var xd = $("#pf-x-d"); if (xd.open) perfX($("#pf-x")); else if (!xd.__bm) { xd.__bm = 1; xd.addEventListener("toggle", function () { if (xd.open && !$("#pf-x").innerHTML) perfX($("#pf-x")); }); } } else perfX($("#pf-x")); }
    },
    propicks: function () {
      if ($("#pp-line")) $("#pp-line").innerHTML = proPicksLine();
      if ($("#pf-propicks")) proPicksBoard($("#pf-propicks"));
    },
    results: function () {
      if ($("#pp-line")) $("#pp-line").innerHTML = proPicksLine();
      /* Owner 12 Nov 14:48/14:50: Results is just the results (every settled tip and acca, with the filter chart), no duplicates; every other chart, grid and table lives on Performance */
      if ($("#res-headline")) headline($("#res-headline"), p2());
      if ($("#res-m3")) p2Meisters($("#res-m3"));
      var resLimit = window.innerWidth < 761 ? 20 : 40;
      var draw = function () {
        var cmSet = BM.CLOSE.filter(function (t) { return t.result !== "open"; }), all = applyFilt(filt.meister === "close" ? cmSet.sort(byStart) : filt.meister === "allwith" ? settled().concat(cmSet).sort(byStart) : settled()), run = 0;
        narrowBar($("#res-narrow"), all, draw);
        /* Owner 23 Dec (draft): sport chips, then the story (week, best winners, months) - the story ignores the day filter, a tapped day filters the table */
        var d0 = filt.day; filt.day = "all"; var noDay = narrow(all); filt.day = d0;
        sportChips($("#res-sports"), noDay, draw);
        resStory($("#res-story"), noDay.filter(function (t) { return trSpMatch(t, TRX.sp); }), function (k) { filt.day = filt.day === k ? "all" : k; draw(); var h = $("#h-all"); if (h) h.scrollIntoView({ behavior: "smooth", block: "start" }); });
        var list = narrow(all).filter(function (t) { return trSpMatch(t, TRX.sp); });
        var dl = $("#res-dayline"); if (dl) { dl.innerHTML = filt.day !== "all" ? '<p class="rs-dayon">Showing ' + esc(dayLabel(filt.day)) + ' only <button type="button" class="pill small" id="rs-dayoff">Show every day</button></p>' : ""; var bo = $("#rs-dayoff"); if (bo) bo.addEventListener("click", function () { filt.day = "all"; draw(); }); }
        if ($("#res-chart")) cumChart($("#res-chart"), list);
        var s = stats(list);
        $("#res-summary").textContent = cn(s.settled) + " settled · " + cn(s.won) + " won · " + cn(s.lost) + " lost · " + pts(s.profit) + " pts · ROI " + pct(s.roi, true);
        resExtra($("#res-extra"), list); /* Owner 21 Dec 21:54 */
        /* Owner 12 Nov 14:52: same day-grouped list as the Tips page; every tip drops down into its card */
        var rows = list.slice().sort(function (a, b) { return new Date(tDay(b)) - new Date(tDay(a)) || new Date(b.lastStart || b.start) - new Date(a.lastStart || a.start); }), total = rows.length; /* Owner 14 Dec: newest match day first, one header per day (was settle order, so days repeated) */
        var allR = rows; rows = rows.slice(0, resLimit);
        $("#res-table").innerHTML = tipList(rows, "No settled tips match these filters.") + (total > rows.length ? '<p style="text-align:center;margin-top:14px"><button type="button" class="pill" id="res-more">Show ' + Math.min(40, total - rows.length) + " more (" + cn(allR.slice(rows.length).filter(function (t) { return t.result !== "void"; }).length) + " settled tips hidden)</button></p>" : "");
        var mb = $("#res-more"); if (mb) mb.addEventListener("click", function () { resLimit += 40; draw(); });
      };
      filterBar($("#res-filters"), draw); draw();
    },
    meisters: function () {
      /* Owner 23 Dec (draft): Meisters page = one profile per Active Meister (method, running total, figures, best recent wins,
         by sport, by bet type, Pro and Free, open tips now, link to full results), then a compact Retired Meisters block.
         Every figure comes from the same p2() / stats() / profit() / measures() as the rest of the site; nothing is recalculated differently. */
      var MS = MEISTERS.filter(function (m) { return P2M.indexOf(m.id) >= 0; });
      var LIGHT = { cruncher: MPF.cruncher[1], combo: MPF.combo[1] };
      var STEPS = {
        cruncher: [
          ["Price every game", "A fair chance for each selection from the sharp market and the exchanges, with the bookmaker margin taken out. Fair price = 1 \u00f7 chance."],
          ["Look only where the price is bigger", "We tip when the best UK price (Oddschecker first) beats the fair price by 5% or more (3% in our top-graded football leagues on an Oddschecker price), checked again on the live market just before it goes out."],
          ["Keep the price honest", "One bookmaker is enough, but a price more than 8% above the next bookmaker is published at that next price, and nothing older than 15 minutes is used."],
          ["No opinions on top", "No tipster opinion or team-news vetoes: the price and the edge decide, and every turned-down bet is resulted too."]
        ],
        combo: [
          ["Every leg priced on the live market", "Each leg beats our fair price on the live sharp market by 3% or more, with at most one leg under 5%, priced 1.70 to 3.00."],
          ["One bookmaker is enough", "One bookmaker\u2019s price is enough for any leg; the double needs a combined chance of 25% or more and a price under 5.00."],
          ["An edge on the double", "The two legs together need a combined edge of 8% to 20% and at least a 25% chance, with at most one leg over 2.50."],
          ["Check again, then publish", "Two legs, so the combined price carries an edge too. Every leg is checked again just before the double goes out."]
        ]
      };
      var FACTS = {
        cruncher: ["Football, basketball, NFL, tennis and eSports", "Football: handicaps, win bets and unders", "Singles at 1 point", "Free under 2.00, Pro at 2.00 and above", "Published early: take the published price or bigger"],
        combo: ["Doubles only, 1 point each", "Legs priced 1.70 to 3.00", "At most one leg over 2.50", "Free under 3.50, Pro at 3.50 and above", "Both legs must win"]
      };
      var WHAT = { cruncher: "Value tips priced against the sharp market: the price and the edge decide.", combo: "Doubles where every leg has its own edge and the double has a combined edge." };
      /* groups: every settled bet falls in exactly one row, so the rows add up to the Meister's total */
      var SPN = { "Football": "Football", "Basketball": "Basketball", "American football": "NFL", "Tennis": "Tennis", "Esports": "eSports", "Ice hockey": "Ice hockey" }; /* 31 Dec audit fix */
      var sportG = function (t) { if (t.combo && (t.sport === "Multiple sports" || t.sport === "Mixed")) return "Mixed sports"; /* integration 23 Dec: "Mixed" after sweep fix M1 */ return SPN[t.sport] || "Retired sports"; };
      var btS = function (t) { return ((t.betType || "") + " " + (t.market || "")).toLowerCase(); };
      var typeS = function (t) { var b = btS(t); return /handicap|spread/.test(b) ? "Handicaps" : /total|over|under/.test(b) ? "Over / under" : /match result|match winner|money line|^win\b|draw no bet/.test(b) ? "Win bets" : "Other markets"; };
      var legK = function (l) { var s = (l.market || "") + " " + (l.sel || ""); return /handicap|spread/i.test(l.market || "") || (!/^(over|under)\b/i.test(l.sel || "") && /\s[+-]\d+(\.\d+)?\b/.test(l.sel || "")) ? 0 : /total|^(over|under)\b|\b(over|under)\s+\d/i.test(s) ? 1 : 2; };
      var PAIR = [["Two handicaps", "Handicap + total", "Handicap + win bet"], [null, "Two totals", "Total + win bet"], [null, null, "Two win bets"]];
      var typeD = function (t) { var k = (t.legs || []).map(legK).sort(); return k.length === 2 ? PAIR[k[0]][k[1]] : "Other"; };
      var LAST = { "Retired sports": 1, "Other markets": 1, "Other": 1 };
      var groupRows = function (mine, keyFn, cap) {
        var done = mine.filter(function (t) { return t.result !== "open"; }), G = {};
        done.forEach(function (t) { var k = keyFn(t); (G[k] = G[k] || []).push(t); });
        var rows = Object.keys(G).map(function (k) { return { k: k, s: stats(G[k]) }; }).filter(function (r) { return r.s.settled || r.s.void; });
        rows.sort(function (a, b) { return (LAST[a.k] ? 1 : 0) - (LAST[b.k] ? 1 : 0) || b.s.settled - a.s.settled; });
        var mx = Math.max.apply(null, rows.map(function (r) { return Math.abs(r.s.profit); }).concat([1e-9]));
        return '<table class="mp-tbl"><caption class="mp-sr">' + esc(cap) + '</caption><thead><tr><th scope="col"></th><th scope="col" class="n">Settled</th><th scope="col" class="n mp-wl">Won\u2013lost</th><th scope="col" class="mp-barh">Points</th><th scope="col" class="n">ROI</th></tr></thead><tbody>' +
          rows.map(function (r) { var w = Math.abs(r.s.profit) / mx * 50, pos = r.s.profit >= 0;
            return '<tr' + (LAST[r.k] ? ' class="mp-old"' : "") + '><th scope="row">' + esc(r.k) + '</th><td class="n">' + cn(r.s.settled) + '</td><td class="n mp-wl">' + cn(r.s.won) + "\u2013" + cn(r.s.lost) + '</td><td class="mp-barc"><span class="mp-bar" aria-hidden="true"><i class="' + (pos ? "up" : "dn") + '" style="' + (pos ? "left:50%" : "right:50%") + ";width:" + w.toFixed(1) + '%"></i></span><b class="pts ' + cls(r.s.profit) + '">' + pts(r.s.profit) + '</b></td><td class="n ' + cls(r.s.roi || 0) + '">' + pct(r.s.roi, true) + "</td></tr>"; }).join("") + "</tbody></table>";
      };
      var chipS = function (t) { return t.combo ? '<span class="mp-sp dbl">Double</span>' : '<span class="mp-sp">' + esc(t.sport === "American football" ? "NFL" : t.sport === "Esports" ? "eSports" : t.sport) + "</span>"; };
      var legLines = function (t) { return '<span class="mp-legs">' + t.legs.map(function (l) { var r = l.result, c = r === "won" || r === "half-won" ? "w" : r === "lost" || r === "half-lost" ? "l" : r === "void" ? "v" : legLive(l) ? "p" : "o";
        return '<span class="mp-leg ' + c + '"><b aria-hidden="true">' + ({ w: "\u2713", l: "\u2717", v: "\u2013", p: "\u25cf", o: "\u25cb" })[c] + '</b><span class="mp-sr">' + ({ w: "won", l: "lost", v: "void", p: "in play", o: "to come" })[c] + ": </span>" + esc(legSel(l)) + ' <span class="mp-px">@ ' + fmtOdds(l.price) + '</span><small>' + esc(l.event) + "</small></span>"; }).join("") + "</span>"; };
      var openRow = function (t) { var lock = locked(t), live = isLive(t), nx = t.combo && t.legs && new Date(t.start) <= Date.now() ? t.legs.filter(function (l) { return (!l.result || l.result === "open") && new Date(l.start) > Date.now(); })[0] : null, tm = fmtTime(nx ? nx.start : t.start); /* a double whose first leg is done shows when its next leg starts */
        return '<li><span class="mp-when">' + (live ? '<span class="res live">In play</span>' : (nx ? "<small>Next leg</small>" : "") + "<b>" + tm.day + "</b><small>" + (oop(t) ? "nb " : "") + tm.eat + " UK</small>") + '</span><div class="mp-what"><span class="mp-hd">' + chipS(t) + '<span class="mp-sel">' + (lock ? "Pro tip \u00b7 members only" : t.combo ? "2 legs" : selHTML(t)) + "</span></span>" +
          (lock ? '<small class="mp-ev">' + esc(t.combo ? "Double" : t.event) + "</small>" : t.combo ? legLines(t) : '<small class="mp-ev">' + esc(t.event) + " \u00b7 " + esc(t.market) + "</small>") + '<span class="mp-tags">' + tierPill(t) + '</span></div><span class="mp-num">' + (lock ? "\u2013" : fmtOdds(t.price)) + "</span></li>"; };
      var winRow = function (t) { var p = profit(t), d = fmtTime(tDay(t)).day;
        return '<li><span class="mp-when"><span class="res ' + t.result + '"' + resTitle(t) + ">" + resTxt(t) + "</span><small>" + d + '</small></span><div class="mp-what"><span class="mp-hd">' + chipS(t) + '<span class="mp-sel">' + (t.combo ? "2 legs @ " + fmtOdds(t.price) : selHTML(t) + ' <span class="mp-px">@ ' + fmtOdds(t.price) + "</span>") + "</span></span>" +
          (t.combo ? legLines(t) : '<small class="mp-ev">' + esc(t.event) + "</small>") + '</div><span class="mp-num pts pos">' + pts(p) + "</span></li>"; };
      var fig = function (v, l, c) { return '<div class="mp-fig"><b class="' + (c || "") + '">' + v + "</b><span>" + l + "</span></div>"; };
      var figs = function (list) { var s = stats(list), m = measures(list);
        return '<div class="mp-figs">' + fig(pts(s.profit), "points", cls(s.profit)) + fig(pct(s.roi, true), "return on stakes", cls(s.roi || 0)) + fig(cn(s.settled), "settled, voids not counted") + fig(cn(s.won) + "\u2013" + cn(s.lost), "won\u2013lost") + "</div>" +
          '<p class="mp-also"><span>Strike rate <b>' + (s.settled ? pct(s.won / s.settled) : "\u2013") + "</b></span><span>Average edge <b>" + (m.avgEdge == null ? "\u2013" : pct(m.avgEdge, true)) + "</b></span><span>Beat the closing price <b>" + (m.beat == null ? "\u2013" : pct(m.beat)) + "</b>" + (m.closeN ? " of " + cn(m.closeN) : "") + "</span></p>"; };
      var P = function (cl, h, sub, body) { return '<section class="mp-card ' + cl + '"><div class="mp-ch"><h3>' + h + "</h3>" + (sub ? "<p>" + sub + "</p>" : "") + "</div>" + body + "</section>"; };
      var cut30 = dayKey(Date.now() - 29 * 864e5);
      var html = MS.map(function (m) {
        var id = m.id, nm = GL_NAME[id] || m.name, mine = p2().filter(function (t) { return t.meister === id; });
        var done = mine.filter(function (t) { return t.result !== "open"; });
        var nextAt = function (t) { if (!t.combo || !t.legs) return new Date(t.start).getTime(); var o = t.legs.filter(function (l) { return !l.result || l.result === "open"; }).map(function (l) { return new Date(l.start).getTime(); }).sort(function (a, b) { return a - b; }); return o.length ? o[0] : new Date(t.start).getTime(); }; /* doubles sort by their next open leg, so a double with yesterday's first leg done sits by its leg still to come */
        var openL = mine.filter(function (t) { return t.result === "open"; }).sort(function (a, b) { return (isLive(b) ? 1 : 0) - (isLive(a) ? 1 : 0) || nextAt(a) - nextAt(b); });
        var wins = done.filter(function (t) { return profit(t) > 0 && dayKey(tDay(t)) >= cut30; }).sort(function (a, b) { return profit(b) - profit(a) || setT(b) - setT(a); }).slice(0, 5);
        var tierL = function (pro) { return mine.filter(function (t) { return pro ? t.tier === "pro" : t.tier !== "pro"; }); };
        var tierRow = function (lbl, sub, L, col) { var s = stats(L); return '<div class="mp-tier"><i style="background:' + col + '"></i><div><b>' + lbl + "</b><small>" + sub + '</small></div><span class="pts ' + cls(s.profit) + '">' + pts(s.profit) + "</span><small>" + cn(s.won) + "\u2013" + cn(s.lost) + " \u00b7 ROI " + pct(s.roi, true) + "</small></div>"; };
        var nOpen = openL.length, SHOW = 6;
        return '<section class="mp" id="' + id + '" aria-labelledby="h-' + id + '" style="--mc:' + MCOLOR[id] + ";--ml:" + LIGHT[id] + '">' +
          '<div class="mp-hero"><div class="mp-id"><div class="mp-who"><span class="avatar ' + id + '" aria-hidden="true">' + esc(m.initials) + '</span><div><h2 id="h-' + id + '">' + esc(nm) + "</h2><p>" + esc(m.who) + "</p></div></div>" +
            '<p class="mp-lede">' + WHAT[id] + "</p>" + figs(mine) + '<p class="mp-links"><a class="mp-btn" href="/results?meister=' + id + '">All ' + cn(stats(mine).settled) + " settled " + nm + " results</a><a class=\"mp-btn2\" href=\"/tips\">Today\u2019s tips</a></p></div>" +
            '<div class="mp-chart"><p class="mp-ct">Running total, points</p><div class="mc" data-mpc="' + id + '"></div></div></div>' +
          '<div class="mp-grid">' +
            P("mp-how", "How it picks", "Every " + nm + " " + (id === "combo" ? "double" : "tip") + " goes through these four steps before it is published.", '<ol class="mp-steps">' + STEPS[id].map(function (s) { return "<li><b>" + s[0] + "</b><span>" + s[1] + "</span></li>"; }).join("") + '</ol><ul class="mp-facts">' + FACTS[id].map(function (f) { return "<li>" + f + "</li>"; }).join("") + "</ul>") +
            P("mp-open", (id === "combo" ? "Open doubles" : "Open tips") + ' <span class="tab-n">' + cn(nOpen) + "</span>", "In play first, then the next to start", nOpen ? '<ul class="mp-list">' + openL.slice(0, SHOW).map(openRow).join("") + "</ul>" + (nOpen > SHOW ? '<a class="mp-more" href="/tips">' + (nOpen - SHOW) + " more on today\u2019s tips</a>" : "") : '<p class="mp-empty">Nothing open right now. New ' + (id === "combo" ? "doubles" : "tips") + ' go up through the day on <a href="/tips">today\u2019s tips</a>.</p>') +
            P("mp-sport", "By sport", id === "combo" ? "Doubles with both legs in one sport, and mixed doubles" : "Settled tips, advised stakes at the published price", groupRows(mine, sportG, nm + " by sport")) +
            P("mp-type", "By bet type", id === "combo" ? "What the two legs were" : "Handicaps, totals and win bets", groupRows(mine, id === "combo" ? typeD : typeS, nm + " by bet type")) +
            P("mp-wins", "Best recent wins", "Biggest winners settled in the last 30 days (UK)", wins.length ? '<ul class="mp-list">' + wins.map(winRow).join("") + "</ul>" : '<p class="mp-empty">No winners settled in the last 30 days.</p>') +
            P("mp-tiers", "Pro and Free", "Running total of each tier", '<div class="mp-tierrow">' + tierRow((id === "combo" ? "Doubles" : nm) + " Pro", id === "combo" ? "Doubles at 3.50 and above" : "Prices 2.00 and above", tierL(true), MPF[id][0]) + tierRow((id === "combo" ? "Doubles" : nm) + " Free", id === "combo" ? "Doubles under 3.50" : "Prices under 2.00", tierL(false), MPF[id][1]) + '</div><div class="mc" data-h="220" data-mpv="' + id + '"></div>') +
          "</div></section>";
      }).join("");
      /* Owner 22 Dec: Retired Meisters - every settled bet not in the two Active Meisters, one group, same counting as the homepage.
         Hidden tips stay out (voided before the start = 0 pts) except these 11 real bets hidden by the 4 Nov one-hour rule. */
      var RET_IN = ["BM-20261104-023","BM-20261104-034","BM-20261104-047","BM-20261104-062","BM-20261104-134","BM-20261104-139","BM-20261104-140","BM-20261104-068","BM-20261104-069","BM-20261104-070","BM-20261104-165"];
      function retMulti(a) { /* the same maths as the Doubles Meister's doubles */
        var L = a.legs.slice().sort(function (x, y) { return new Date(x.start) - new Date(y.start); });
        var P = L.reduce(function (m, l) { return m * l.price; }, 1), C = L.reduce(function (m, l) { return m * (l.chance || 0); }, 1);
        var lost = L.some(function (l) { return l.result === "lost"; }), open = L.some(function (l) { return !l.result || l.result === "open"; });
        var f = L.reduce(function (m, l) { var r = l.result; return m * (r === "won" ? l.price : r === "void" ? 1 : r === "half-won" ? (1 + l.price) / 2 : r === "half-lost" ? 0.5 : 1); }, 1);
        return { id: a.id, combo: true, legs: L, comboRet: lost ? 0 : f, price: Math.round(P * 100) / 100, prob: C, stake: a.stake || 1, start: L[0].start, lastStart: (lost && L[L.length - 1].start >= "2026-12-25T00:00:00Z" ? L.filter(function (l) { return l.result === "lost"; })[0].start : L[L.length - 1].start) /* Owner 25 Dec 09:33: a double counts on the day of its FINAL OUTCOME - a lost double on the day its losing leg was played, a winner on its last leg's day */, sport: "Multiple",
          result: lost ? "lost" : open ? "open" : f > 1.0001 ? "won" : f < 0.9999 ? "lost" : "void" };
      }
      var RET = (function () {
        var act = {}, seen = {}, out = []; p2().forEach(function (t) { act[t.id] = 1; });
        /* 23 Dec sweep fix (B1): racing is retired and left out of every figure, Retired Meisters included (same racing tests as BM.TIPS_NCMR / BM.COMBOS_RACING above) */
        var rac = function (t) { return t.meister === "ncmr" || t.meister === "ncmrold" || /racing/i.test(t.sport || "") || t.betType === "Each way"; };
        var racM = function (a) { return a.racing || (a.legs || []).some(function (l) { return /racing/i.test(l.sport || "") || / \d{1,2}:\d{2} /.test(l.event || ""); }); };
        BM.ALL_POSTED.tips.forEach(function (t) { if (act[t.id] || (t.hidden && RET_IN.indexOf(t.id) < 0) || rac(t)) return; out.push(t); });
        BM.ALL_POSTED.multis.forEach(function (a) { if (act[a.id] || seen[a.id] || a.hidden || !a.legs || racM(a)) return; seen[a.id] = 1; out.push(retMulti(a)); });
        return out;
      })();
      var RS = RET.filter(function (t) { return t.result !== "open"; }), rs = stats(RS);
      var retired = '<section class="mp-ret" id="retired" aria-labelledby="h-retired"><span class="mp-ret-mark" aria-hidden="true">' + shield("#9AA3B5") + '</span><div class="mp-ret-t"><h2 id="h-retired">Retired Meisters</h2><p>Methods we tested and retired, grouped as one. Every bet stays on the record and none of it counts in the Active Meisters\u2019 figures above. This block covers every bet since launch, before 5 Nov too, so it covers more bets than the retired share of the since-5-Nov All-in line.</p></div>' +
        '<div class="mp-ret-f">' + figs(RS) + "</div></section>";
      var pick = '<section aria-labelledby="h-mvm"><div class="sec-head"><div><p class="eyebrow">Two Active Meisters, plus Retired Meisters</p><h2 class="sec-title" id="h-mvm">Choose a Meister</h2></div><a class="more" href="/performance#h-mvm">Side by side on Performance</a></div>' +
        '<div class="mcards mp-pick">' + MS.map(function (m) { var id = m.id, l = p2().filter(function (t) { return t.meister === id; }), g = glanceFig(l), n = l.filter(function (t) { return t.result !== "open" && t.result !== "void"; }).length;
          return '<a class="mcard" href="#' + id + '" style="--mc:' + MPF[id][0] + '"><span class="mc-code">' + MCODE[id] + "</span><h3>" + esc(GL_NAME[id]) + '</h3><p class="mc-what">' + WHAT[id] + '</p><p class="mc-pts pts ' + cls(g.profit) + '">' + pts(g.profit) + ' pts</p><p class="mc-sub">' + cn(n) + " settled tips \u00b7 return " + pct(g.roi, true) + '</p><span class="mc-go">See the profile \u2193</span></a>'; }).join("") +
        '</div><p class="mp-retlink"><a href="#retired">Retired Meisters \u2193</a></p></section>';
      $("#meister-list").innerHTML = pick + html + retired;
      MS.forEach(function (m) {
        var mine = p2().filter(function (t) { return t.meister === m.id; });
        multiChart($('[data-mpc="' + m.id + '"]'), [{ name: "Running total", color: LIGHT[m.id], test: function () { return true; } }], mine);
        pvfChart($('[data-mpv="' + m.id + '"]'), m.id);
      });
      var h0 = (location.hash || "").slice(1); if (h0) { var tg = document.getElementById(h0); if (tg) setTimeout(function () { tg.scrollIntoView(); }, 0); } /* deep links (#cruncher, #combo, #retired) land on the profile once it is drawn */
    },
    /* ===== DRAFT 23 Dec (doubles_2312): Doubles section page (combo.html, data-page="doubles"). Doubles Meister only, doubles only (trebles stay off the site).
       Every figure comes from the same p2() list, profit() and measures() the Meisters page uses, so the hero matches the DM card exactly. ===== */
    doubles: function () {
      var D = p2().filter(function (t) { return t.meister === "combo" && t.combo && t.legs && t.legs.length === 2; });
      var S = D.filter(function (t) { return t.result !== "open"; }), m = measures(S), nSet = S.filter(function (t) { return t.result !== "void"; }).length;
      var today = dayKey(new Date().toISOString()), now = Date.now();
      var sgn = function (v) { return (v > 0 ? "+" : v < 0 ? "\u2212" : "") + Math.abs(v).toFixed(2); };
      var uk = function (iso) { return fmtTime(iso).eat; };
      var ukDayShort = function (iso) { var k = dayKey(iso); return k === today ? "Today" : k === dayKey(new Date(now + 864e5).toISOString()) ? "Tomorrow" : fmtTime(iso).day; };
      /* hero */
      var fig = function (v, lab, c) { return '<div class="dx-fig"><b class="' + (c || "") + '">' + v + '</b><span>' + lab + "</span></div>"; };
      var TD = D.filter(function (t) { return t.result === "open" || dayKey(tDay(t)) === today; }); /* 302: settled doubles count on the record's UK day (last leg, or first lost leg) - site audit F8 */
      var st = function (t) { if (t.result !== "open") return /won/.test(t.result) ? "won" : t.result === "void" ? "void" : "lost"; if (t.legs.some(legLive)) return "live"; if (t.legs.some(function (l) { return l.result && l.result !== "open"; })) return "wait"; return "soon"; };
      var ORD = { live: 0, wait: 1, soon: 2, won: 3, lost: 4, void: 5 };
      TD.sort(function (a, b) { var x = ORD[st(a)] - ORD[st(b)]; if (x) return x; return st(a) === "won" || st(a) === "lost" || st(a) === "void" ? new Date(b.lastStart) - new Date(a.lastStart) : new Date(nextLegStart(a)) - new Date(nextLegStart(b)); });
      var cnt = { live: 0, wait: 0, soon: 0, won: 0, lost: 0, void: 0 }; TD.forEach(function (t) { cnt[st(t)]++; });
      var nextLeg = null; D.forEach(function (t) { if (t.result !== "open") return; t.legs.forEach(function (l) { if ((!l.result || l.result === "open") && new Date(l.start) > now && (!nextLeg || new Date(l.start) < new Date(nextLeg.l.start))) nextLeg = { l: l, t: t }; }); });
      var bar = function () { var tot = TD.length || 1, seg = function (k, lab) { return cnt[k] ? '<i class="dx-seg ' + k + '" style="flex:' + cnt[k] + '" title="' + cnt[k] + " " + lab + '"></i>' : ""; };
        return '<div class="dx-bar" aria-hidden="true">' + seg("won", "won") + seg("lost", "lost") + seg("void", "void") + seg("live", "in play") + seg("wait", "waiting on leg 2") + seg("soon", "to come") + "</div>"; };
      var key = function (k, lab) { return cnt[k] ? '<li class="' + k + '"><i></i><b>' + cnt[k] + "</b> " + lab + "</li>" : ""; };
      $("#dx-hero").innerHTML = '<div class="dx-hero-in"><div class="dx-hl"><h1>Doubles Meister</h1>' +
        '<p class="dx-sub">Doubles built from two legs that each beat the fair price by 3% or more (at most one leg under 5%), so the combined price carries an edge too. Both legs must win.</p>' /* wording from meisters.html and the existing 'How a double works' line */ +
        '<div class="dx-figs">' + fig(pts(m.profit), "points", m.profit >= 0 ? "g" : "r") + fig(pct(m.roi, true), "return on stakes") + fig(cn(nSet), "settled doubles, voids not counted") + fig(cn(m.won), "doubles landed") + "</div>" +
        '<p class="dx-free">Pro tips are free for now. Founding offer from January: a one-off £1 gets you in as a founding member. Full prices from 1 April 2027.</p></div>' +
        '<aside class="dx-today-sum" aria-label="Today\u2019s doubles at a glance"><p class="dx-k">Today\u2019s doubles</p>' +
        (TD.length ? '<p class="dx-big"><b>' + TD.length + "</b> " + (TD.length === 1 ? "double" : "doubles") + " on the card</p>" + bar() + '<ul class="dx-key">' + key("won", "won") + key("lost", "lost") + key("void", "void") + key("live", "in play") + key("wait", "first leg landed, second to come") + key("soon", "to come") + "</ul>" +
          (nextLeg ? '<p class="dx-next">Next leg <b>' + ukDayShort(nextLeg.l.start) + " " + uk(nextLeg.l.start) + " UK</b> \u00b7 " + (locked(nextLeg.t) ? "Pro double" : esc(legSel(nextLeg.l))) + "</p>" : "") +
          '<a class="dx-go" href="#dx-today">See today\u2019s doubles \u2193</a>'
          : '<p class="dx-none">No doubles on today\u2019s card yet. New ones are added at the next pass.</p>') + "</aside></div>";
      /* leg helpers */
      var legSport = function (l) { var s = l.sport; if (s) return s === "American football" ? "NFL" : s === "Esports" ? "eSports" : s; var c = l.comp || "";
        return /basket|nba|euroleague|eurocup|\bacb\b|\bbbl\b|\btbl\b|b league|\bnbl\b|\bcba\b|\blnb\b|aba league|vtb|liga endesa/i.test(c) ? "Basketball" : /\batp\b|\bwta\b|\bitf\b|challenger|utr/i.test(c) ? "Tennis" : /\bnfl\b/i.test(c) ? "NFL" : /cs2|counter-strike|dota|league of legends|valorant|esports/i.test(c) ? "eSports" : "Football"; };
      var score = function (l) { var s = String(l.score || ""); if (/postpon/i.test(s)) return "Postponed"; var mm = s.match(/(\d+)\s*-\s*(\d+)(\s*sets)?/i); return mm ? mm[1] + "\u2013" + mm[2] + (mm[3] ? " sets" : "") : ""; };
      var legState = function (l) { var r = l.result || "open"; if (/won/.test(r)) return "w"; if (/lost/.test(r)) return "l"; if (r === "void") return "v"; return new Date(l.start) <= now ? "live" : "soon"; };
      var MARK = { w: "\u2713", l: "\u2717", v: "\u2013", live: "", soon: "" };
      var legWord = function (l, dead) { var s = legState(l), sc = score(l), r = l.result || "";
        if (s === "w") return (r === "half-won" ? "Half won" : "Landed") + (sc ? " \u00b7 " + sc : "");
        if (s === "l") return (r === "half-lost" ? "Half lost" : "Lost") + (sc ? " \u00b7 " + sc : "");
        if (s === "v") return "Void" + (sc && sc !== "Postponed" ? " \u00b7 " + sc : sc ? " \u00b7 Postponed" : "");
        if (s === "live" && window.BMLive) return BMLive.slot(l._k, "full", false, now - new Date(l.start) > 150 * 60000 ? "Awaiting result" : "In play" + (sc ? " \u00b7 " + sc : " since " + uk(l.start))); /* livescores_2312 (approved 23 Dec): live score, clock, Winning/Level/Losing; old words until live.json has the leg */
        if (s === "live") return now - new Date(l.start) > 150 * 60000 ? "Awaiting result" : "In play" + (sc ? " \u00b7 " + sc : " since " + uk(l.start));
        if (dead) return "Not needed";
        return ukDayShort(l.start) + " " + uk(l.start) + " UK"; };
      var legHTML = function (l, i, lock, dead) { var s = legState(l); dead = dead && (s === "live" || s === "soon");
        return '<li class="dx-leg ' + s + (dead ? " dead" : "") + '"><span class="dx-node" aria-hidden="true">' + MARK[s] + '</span><div class="dx-lb"><p class="dx-ls">' + (lock ? "Leg " + (i + 1) + " \u00b7 Pro double" : esc(legSel(l))) + (lock ? "" : ' <span class="dx-lp">@ ' + fmtOdds(l.price) + "</span>") + "</p>" +
          '<p class="dx-le"><span class="dx-sp">' + esc(legSport(l)) + "</span>" + (lock ? "" : esc(l.event)) + (l.comp && !lock ? " \u00b7 " + esc(l.comp) : "") + "</p></div>" +
          '<p class="dx-lw">' + legWord(l, dead) + "</p></li>"; };
      var STW = { live: ["In play", "live"], wait: ["Leg 1 landed", "wait"], soon: ["To come", "soon"], won: ["Won", "won"], lost: ["Lost", "lost"], void: ["Void", "void"] };
      /* today's doubles */
      var card = function (t) { var s = st(t), lock = locked(t), pl = profit(t), L = t.legs.slice().sort(function (a, b) { return new Date(a.start) - new Date(b.start); });
        var foot = s === "won" || s === "lost" || s === "void" ? '<b class="pts ' + cls(pl) + '">' + sgn(pl) + " pts</b>" : "<span>" + t.stake + " pt stake \u00b7 wins <b>" + sgn(t.stake * (t.price - 1)) + " pts</b> if both legs land</span>";
        return '<article class="dx-card s-' + s + '" id="' + esc(t.id) + '"><header class="dx-ch"><span class="dx-tier ' + (t.tier === "pro" ? "pro" : "free") + '">Doubles ' + (t.tier === "pro" ? "Pro" : "Free") + '</span><b class="dx-px">Double @ ' + fmtOdds(t.price) + '</b><span class="dx-st ' + STW[s][1] + '">' + (s === "live" ? '<span class="live-dot" aria-hidden="true"></span>' : "") + STW[s][0] + "</span></header>" +
          '<ol class="dx-legs">' + L.map(function (l, i) { return legHTML(l, i, lock, s === "lost"); }).join("") + "</ol>" + '<footer class="dx-cf">' + foot + "</footer></article>"; };
      $("#dx-today").innerHTML = '<div class="sec-head"><div><h2 class="sec-title" id="h-dx-today">Today\u2019s doubles</h2><p class="dx-shead">In play first, then waiting on a second leg, then to come; today\u2019s settled doubles last. Times are UK.</p></div><a class="more" href="/tips">All of today\u2019s tips</a></div>' +
        (TD.length ? '<div class="dx-grid">' + TD.map(card).join("") + "</div>" : '<div class="dx-empty"><b>No doubles on today\u2019s card yet.</b> New ones are added at the next pass.</div>');
      /* doubles landed */
      var W = S.filter(function (t) { return t.result === "won"; }).sort(function (a, b) { return new Date(b.lastStart) - new Date(a.lastStart); }).slice(0, 12);
      $("#dx-landed").innerHTML = W.length ? '<div class="sec-head"><div><h2 class="sec-title" id="h-dx-landed">Doubles landed</h2><p class="dx-shead">The latest winning doubles, both legs shown. Losers are in the full results below.</p></div></div>' +
        '<div class="dx-strip" tabindex="0" aria-label="Recent winning doubles, scroll sideways for more">' + W.map(function (t) { var L = t.legs.slice().sort(function (a, b) { return new Date(a.start) - new Date(b.start); });
          return '<article class="dx-stub"><p class="dx-sd">' + esc(dayLabel(dayKey(t.lastStart)).replace(/^(Today|Yesterday) \u00b7 /, "$1, ")) + '</p><p class="dx-sw"><b>' + sgn(profit(t)) + ' pts</b><span>Double @ ' + fmtOdds(t.price) + "</span></p>" +
            '<ol class="dx-sl">' + L.map(function (l) { return '<li><span aria-hidden="true">\u2713</span><div><b>' + esc(legSel(l)) + ' <i>@ ' + fmtOdds(l.price) + '</i></b><small>' + esc(l.event) + (score(l) ? " \u00b7 " + score(l) : "") + "</small></div></li>"; }).join("") + "</ol></article>"; }).join("") + "</div>" : "";
      /* running total chart */
      $("#dx-chart-h").innerHTML = '<div class="sec-head"><div><h2 class="sec-title" id="h-dx-chart">Running total</h2><p class="dx-shead">Points after each settled double at the advised stake, with Pro (3.50 and up) and Free (under 3.50) on their own lines.</p></div><a class="more" href="/meisters#combo">Doubles Meister on the Meisters page</a></div>';
      multiChart($("#dx-chart"), [{ name: "Doubles Meister", color: MCOLOR.combo, test: function () { return true; } }, { name: "Doubles Pro", color: MPF.combo[0], dash: "6 4", faint: true, test: function (t) { return t.tier === "pro"; } }, { name: "Doubles Free", color: MPF.combo[1], dash: "2 4", faint: true, test: function (t) { return t.tier !== "pro"; } }], D);
      /* full results */
      var F = { r: "all", n: 25 };
      var drawRes = function () {
        var L = S.filter(function (t) { return F.r === "all" || (F.r === "won" ? /won/.test(t.result) : F.r === "lost" ? /lost/.test(t.result) : F.r === "pro" ? t.tier === "pro" : t.tier !== "pro"); }).sort(function (a, b) { return new Date(b.lastStart) - new Date(a.lastStart); });
        var shown = L.slice(0, F.n), days = [], byDay = {};
        shown.forEach(function (t) { var k = dayKey(tDay(t)); if (!byDay[k]) { byDay[k] = []; days.push(k); } byDay[k].push(t); });
        var dayAll = function (k) { return L.filter(function (t) { return dayKey(tDay(t)) === k; }); };
        var row = function (t) { var pl = profit(t), c = /won/.test(t.result) ? "w" : /lost/.test(t.result) ? "l" : "v", Lg = t.legs.slice().sort(function (a, b) { return new Date(a.start) - new Date(b.start); });
          return '<li class="dx-r ' + c + '"><details><summary><span class="dx-pill ' + c + '">' + (c === "w" ? "WON" : c === "l" ? "LOST" : "VOID") + '</span><span class="dx-rm"><b>Double @ ' + fmtOdds(t.price) + ' <i class="dx-tt ' + (t.tier === "pro" ? "pro" : "free") + '">' + (t.tier === "pro" ? "Pro" : "Free") + "</i></b>" +
            '<span class="dx-rl">' + Lg.map(function (l) { var s = legState(l); return '<span class="' + s + '"><i aria-hidden="true">' + (MARK[s] || "\u00b7") + "</i>" + esc(legSel(l)) + "</span>"; }).join("") + '</span></span><b class="dx-rp pts ' + cls(pl) + '">' + sgn(pl) + '</b></summary>' +
            '<ol class="dx-legs dx-legs-x">' + Lg.map(function (l, i) { return legHTML(l, i, false, c === "l"); }).join("") + "</ol>" +
            '<p class="dx-how">Both legs must win (' + fmtOdds(Lg[0].price) + " \u00d7 " + fmtOdds(Lg[1].price) + " = " + fmtOdds(t.price) + "). One loser and it loses; a void leg leaves the other as a single; quarter-line legs settle by halves, as bookmakers do.</p></details></li>"; };
        $("#dx-res-list").innerHTML = (L.length ? days.map(function (k) { var A = dayAll(k), p = 0, w = 0, lo = 0; A.forEach(function (t) { p += profit(t); if (/won/.test(t.result)) w++; else if (/lost/.test(t.result)) lo++; });
            return '<section class="dx-day"><h3><span>' + esc(dayLabel(k)) + '</span><small>' + A.length + (A.length === 1 ? " double" : " doubles") + " \u00b7 " + w + "\u2013" + lo + '</small><b class="pts ' + cls(p) + '">' + sgn(p) + ' pts</b></h3><ul class="dx-rows">' + byDay[k].map(row).join("") + "</ul></section>"; }).join("") : '<p class="dx-empty">No settled doubles in this view.</p>') +
          (L.length > F.n ? '<button type="button" class="dx-more">Show 25 more (' + cn(L.length - F.n) + " hidden)</button>" : "");
        var mb = $(".dx-more", $("#dx-res-list")); if (mb) mb.addEventListener("click", function () { F.n += 25; drawRes(); });
      };
      var won = S.filter(function (t) { return /won/.test(t.result); }).length, lost = S.filter(function (t) { return /lost/.test(t.result); }).length;
      $("#dx-res-h").innerHTML = '<div class="sec-head"><div><h2 class="sec-title" id="h-dx-res">Every double, every result</h2><p class="dx-shead">' + cn(nSet) + " settled \u00b7 " + cn(won) + " won \u00b7 " + cn(lost) + " lost \u00b7 " + pts(m.profit) + " pts. Newest first, grouped by the UK day of the last leg. Tap a double to see both legs.</p></div></div>";
      var drawTabs = function () { tabBar($("#dx-res-tabs"), "Show", [["all", "All", null, S.length], ["won", "Won", null, won], ["lost", "Lost", null, lost], ["pro", "Doubles Pro", MPF.combo[0], S.filter(function (t) { return t.tier === "pro"; }).length], ["free", "Doubles Free", MPF.combo[1], S.filter(function (t) { return t.tier !== "pro"; }).length]], F.r, function (r) { F.r = r; F.n = 25; drawTabs(); drawRes(); }); };
      drawTabs(); drawRes();
    },
    /* ===== end DRAFT doubles page ===== */
    news: function () {
      /* Owner 12 Nov 15:21: News page in the card style, with category tabs */
      var all = BM.NEWS.slice().sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; }), cur = (location.hash || "").slice(1) || "all";
      var cats = ["BetMeisters", "Method", "Industry", "Preview"];
      var draw = function () {
        tabBar($("#news-tabs"), "Show", [["all", "All stories", null, all.length]].concat(cats.map(function (c) { return [c, c, NEWS_COL[c], all.filter(function (s) { return s.category === c; }).length]; })), cur, function (t) { cur = t; try { history.replaceState(null, "", t === "all" ? location.pathname : "#" + t); } catch (e) { } draw(); });
        var L = cur === "all" ? all : all.filter(function (s) { return s.category === cur; });
        $("#news-list").innerHTML = L.length ? '<ul class="ccards c3">' + L.map(newsCard).join("") + "</ul>" : '<p class="empty">No stories in this section yet.</p>';
      };
      draw();
    },
    article: function () {
      var el = $("#share"); if (el) el.innerHTML = shareButtons(document.title + (SITE.url ? " " + SITE.url : ""));
    },
    reviews: function () {
      /* Owner 12 Nov 15:21: Reviews page in the card style, with region tabs */
      var regs = ["UK & Ireland", "US", "South Africa", "Crypto"], cur = "all";
      var draw = function () {
        tabBar($("#review-tabs"), "Region", [["all", "All bookmakers", null, BM.REVIEWS.length]].concat(regs.map(function (r) { return [r, r, null, BM.REVIEWS.filter(function (x) { return reviewRegion(x) === r; }).length]; })), cur, function (t) { cur = t; draw(); });
        var L = cur === "all" ? BM.REVIEWS : BM.REVIEWS.filter(function (x) { return reviewRegion(x) === cur; });
        $("#review-cards").innerHTML = L.length ? '<ul class="ccards c3">' + L.map(reviewCard).join("") + "</ul>" : '<p class="empty">No reviews for this region yet.</p>';
      };
      draw();
    },
    review: function () { RENDER.article(); }
  };

  /* ===== SHARED CHANGE (doubles_2312, approved 23 Dec 17:01, applied): homepage teaser card for today's doubles, in the existing empty #combo-home slot.
     Same list and maths as the Doubles page. Remove this block to drop the teaser; nothing else depends on it. ===== */
  function dblTeaser(el) {
    if (!el) return;
    var D = p2().filter(function (t) { return t.meister === "combo" && t.combo && t.legs && t.legs.length === 2; }), today = dayKey(new Date().toISOString()), now = Date.now();
    var S = D.filter(function (t) { return t.result !== "open"; }), m = measures(S);
    var TD = D.filter(function (t) { return t.result === "open" || dayKey(tDay(t)) === today; }); /* 302: settled doubles count on the record's UK day (last leg, or first lost leg) - site audit F8 */
    var st = function (t) { if (t.result !== "open") return /won/.test(t.result) ? "won" : t.result === "void" ? "void" : "lost"; if (t.legs.some(legLive)) return "live"; if (t.legs.some(function (l) { return l.result && l.result !== "open"; })) return "wait"; return "soon"; };
    var ORD = { live: 0, wait: 1, soon: 2, won: 3, lost: 4, void: 5 };
    TD.sort(function (a, b) { return ORD[st(a)] - ORD[st(b)] || new Date(nextLegStart(a)) - new Date(nextLegStart(b)); });
    var cnt = { live: 0, wait: 0, soon: 0, won: 0, lost: 0, void: 0 }; TD.forEach(function (t) { cnt[st(t)]++; });
    var node = function (l) { var r = l.result || "open"; return /won/.test(r) ? '<i class="dt-n w">\u2713</i>' : /lost/.test(r) ? '<i class="dt-n l">\u2717</i>' : r === "void" ? '<i class="dt-n v">\u2013</i>' : new Date(l.start) <= now ? '<i class="dt-n live"></i>' : '<i class="dt-n soon"></i>'; };
    var W = { live: "In play", wait: "Leg 1 landed", soon: "To come", won: "Won", lost: "Lost", void: "Void" };
    var row = function (t) { var s = st(t), lock = locked(t), L = t.legs.slice().sort(function (a, b) { return new Date(a.start) - new Date(b.start); });
      return '<li class="dt-row s-' + s + '"><span class="dt-legs">' + L.map(function (l) { return '<span class="dt-leg">' + node(l) + (lock ? "Pro double" : esc(legSel(l))) + "</span>"; }).join("") + '</span><span class="dt-r"><b>@ ' + fmtOdds(t.price) + '</b><small>' + (s === "soon" ? fmtTime(nextLegStart(t)).eat + " UK" : W[s]) + "</small></span></li>"; };
    var parts = [["live", "in play"], ["wait", "waiting on leg 2"], ["soon", "to come"], ["won", "won"], ["lost", "lost"]].filter(function (p) { return cnt[p[0]]; }).map(function (p) { return cnt[p[0]] + " " + p[1]; });
    el.innerHTML = '<section class="dt-card" aria-labelledby="h-dt"><div class="dt-hd"><div><h2 class="sec-title" id="h-dt">Today\u2019s doubles</h2><p class="dt-sub">' + (TD.length ? TD.length + " on the card \u00b7 " + parts.join(" \u00b7 ") : "None on today\u2019s card yet. New ones are added at the next pass.") + '</p></div>' +
      '<p class="dt-rec"><b class="pts ' + cls(m.profit) + '">' + pts(m.profit) + ' pts</b><span>Doubles Meister \u00b7 ' + cn(m.won) + " doubles landed</span></p></div>" +
      (TD.length ? '<ul class="dt-list">' + TD.slice(0, 4).map(row).join("") + "</ul>" : "") +
      '<a class="more dt-all" href="/combo">' + (TD.length > 4 ? "All " + TD.length + " of today\u2019s doubles" : "The Doubles page") + " \u2192</a></section>";
  }
  var _homeR = RENDER.home; RENDER.home = function () { _homeR.apply(this, arguments); dblTeaser($("#combo-home")); };
  /* ===== end SHARED CHANGE homepage teaser ===== */
  function refresh() { syncControls(); (RENDER[page] || function () { })(); navCounts(); }
  /* ===== 23 Dec (draft) HOW WE PICK page (how-we-pick.html, data-page="howwepick"): fills the worked example from data.js with the
     site's own helpers (edgeOf, profit, pct, pts, fmtTime, stats, cn). Nothing is calculated differently from the rest of the site.
     The example is one real settled Number Cruncher tip; if it is not in the data the example stays hidden (no made-up figures). ===== */
  var HWP_ID = "BM-20261222-016";
  RENDER.howwepick = function () {
    var t = TIPS.filter(function (x) { return x.id === HWP_ID && x.result !== "open" && x.prob && x.price; })[0];
    if (!t) return;
    var d2 = function (x) { return (+x).toFixed(2); };
    var ukw = function (iso) { var f = fmtTime(iso); return f.day + ", " + f.eat + " UK"; };
    var pl = profit(t), won = /won|placed/.test(t.result), lost = /lost/.test(t.result);
    var score = String(t.settledNote || "").split(/\s*Sources?:/)[0].replace(/\s*\((FT|AET|AP)\)/, "");
    var all = stats(p2().filter(function (x) { return x.result !== "open"; }));
    var V = {
      sport: t.sport, sel: t.selection, price: d2(t.price), event: t.event, comp: t.comp,
      meister: (t.meister === "cruncher" ? "Number Cruncher" : "Doubles Meister") + (t.tier === "pro" ? " · Pro" : " · Free"),
      implied: pct(1 / t.price), chance: pct(t.prob), fair: d2(1 / t.prob), edge: pct(edgeOf(t), true),
      also: t.alsoAt && t.alsoAt.price ? d2(t.alsoAt.price) : "", take: t.minPrice ? d2(t.minPrice) : d2(1 / t.prob),
      "case": "Edge confirmed on the live price",
      caseNote: (t.alsoAt ? "Also priced by a second bookmaker; the price was read again just before it went out." : "The price was read again just before it went out."),
      pub: ukw(t.published), start: ukw(t.start), stake: t.stake + (t.stake === 1 ? " point" : " points"),
      pill: won ? "Won" : lost ? "Lost" : resTxt(t), pl: pts(pl), score: score, settled: ukw(t.settledAt),
      honest: all.settled ? "This one won. Of " + cn(all.settled) + " settled tips from our Active Meisters, " + cn(all.lost) + " lost, and every one of them is on the record." : ""
    };
    $$("#hwp-ex [data-x], .hwp-step [data-x]").forEach(function (el) { var k = el.getAttribute("data-x"); if (V[k] != null) el.textContent = V[k]; });
    $$("[data-x-row]").forEach(function (el) { if (!V[el.getAttribute("data-x-row")]) el.hidden = true; });
    var pill = $('.hwp-pill'); if (pill) pill.className = "hwp-pill " + (won ? "w" : lost ? "l" : "v");
    var plb = $('.hwp-res [data-x="pl"]'); if (plb) plb.className = cls(pl);
    var h = $('[data-x="honest"]'); if (h && won && V.honest) h.hidden = false;
    $$("#hwp-ex, .hwp-slip").forEach(function (el) { el.hidden = false; });
  };
  /* ===== end HOW WE PICK ===== */
  /* ===== 23 Dec (draft, tippages_2312): TIP PAGES + SEARCH. One page per tip (/tip/<id>, generated static pages with their own share tags)
     and a tip search (/search, or BM.mountSearch(el) inside any page). Display only: every figure comes from the functions above
     (profit, stats, edgeOf, locked, fmtOdds, fmtTime), so nothing here can disagree with the rest of the site. ===== */
  function tipURL(t) { return "/tip/" + encodeURIComponent(t.id); }
  function tipById(id) { var L = p2(); for (var i = 0; i < L.length; i++) if (String(L[i].id) === String(id)) return L[i]; return null; }
  /* No bookmaker or data-feed names on the public pages: a shared list, plus every bookmaker named in the data itself */
  var TP_BOOKS = (function () {
    var s = { "Pinnacle": 1, "Betfair": 1, "Smarkets": 1, "the exchange": 1, "Bet365": 1, "William Hill": 1, "Ladbrokes": 1, "Coral": 1, "Paddy Power": 1, "Sky Bet": 1, "Betway": 1, "Unibet": 1, "BetVictor": 1, "Boyle Sports": 1, "BoyleSports": 1, "888Sport": 1, "Betfred": 1, "BWin": 1, "10Bet": 1, "Kwiff": 1, "Midnite": 1, "Star Sports": 1, "Spreadex": 1, "LiveScore Bet": 1, "Virgin Bet": 1, "Betano": 1, "Fitzdares": 1, "Oddschecker": 1, "bet365": 1, "Casumo": 1, "Grosvenor": 1, "LeoVegas": 1 }; /* tidy_2312: lower-case bet365 and the other Kambi-feed books named in notes */
    (BM.ALL_POSTED ? BM.ALL_POSTED.tips : []).forEach(function (t) { if (t.bookie) s[t.bookie] = 1; if (t.alsoAt && t.alsoAt.book) s[t.alsoAt.book] = 1; });
    ((BM.ALL_POSTED && BM.ALL_POSTED.multis) || []).forEach(function (a) { (a.legs || []).forEach(function (l) { if (l.book) s[l.book] = 1; if (l.secondBook) s[l.secondBook] = 1; }); });
    return Object.keys(s).filter(function (k) { return k && k.length > 2 && !/^(?:the |another )?exchanges?$/i.test(k); }) /* tidy_2312: the public build renames the exchange to "the exchange"; never turn that wording into "a bookmaker" */.sort(function (a, b) { return b.length - a.length; });
  })();
  function tpScrub(x) {
    x = String(x || "");
    /* tidy_2312 (owner go 18:16, fault fix): Kambi is a sportsbook platform / price feed and OddsPapi a data feed - neither is named on public pages */
    x = x.replace(/\(Kambi feed (\d{1,2}:\d{2}(?: UK)?)\)/g, "(price at $1)").replace(/Only Kambi bookmakers checked\.?/g, "Only one price feed checked.")
      .replace(/Kambi-powered bookmakers\s*\(one shared price feed\)/g, "bookmakers on one shared price feed").replace(/Kambi-powered bookmakers\s*\([^)]*\)/g, "bookmakers on one shared price feed")
      .replace(/Kambi(?:-powered)? bookmakers/g, "bookmakers on one shared price feed").replace(/\bthe Kambi name for\b/g, "the feed\u2019s name for")
      .replace(/\s*\((?:[A-Za-z ]+\/)?Kambi\)/g, "").replace(/\bKambi feed\b/g, "price feed").replace(/\bKambi\b/gi, "the price feed")
      .replace(/\s*\(OddsPapi\)/g, "").replace(/\bOddsPapi\b/g, "a second odds feed");
    TP_BOOKS.forEach(function (b) { x = x.split(b).join(b === "Pinnacle" ? "the sharp market" : "a bookmaker"); });
    return x.replace(/\bBB-NEWS:?\s*/g, "").replace(/\(quick check\)\s*/gi, "").replace(/\s*\((?:Flashscore|web search)[^)]*\d{1,2}:\d[\dx]\s*EAT[^)]*\)/gi, "").replace(/(?:web\s+)?search\s*\d{1,2}:\d[\dx]\s*(UK|EAT)\s*:?\s*/gi, "")  /* 301: also times written with an x (00:0x) and the bracketed Flashscore note */.replace(/not published yet on Flashscore;?\s*/gi, "")
      .replace(/odds-api(?:\.io)?|OddsMatrix|the odds feed/gi, "a second odds feed").replace(/\s*https?:\/\/[^\s);,]+/g, "") /* tidy_2312: bare odds-api and pasted links */.replace(/\s{2,}/g, " ").trim();
  }
  function tpCap(s) { s = String(s || "").trim().replace(/[;,.\s]+$/, ""); return s ? s.charAt(0).toUpperCase() + s.slice(1) + "." : ""; }
  /* The written case: sporting checks and the plain 'why the price' words from the tip's own note; numbers come from the tip fields */
  function tpWhy(t) {
    var n = String(t.note || "").replace(/\s*\((?:Flashscore|web search)[^)]*\d{1,2}:\d[\dx]\s*EAT[^)]*\)/gi, ""), out = { checks: [], form: "", why: [], rules: [] };   /* 301 re-review: Kampala-time bracket removed before the note is split */
    var ck = /Checked:\s*([\s\S]*?)(?:\s*Why the price:|$)/.exec(n);
    if (ck) out.checks = ck[1].split(/;\s*/).map(function (s) { s = tpScrub(s); var lp = /^\(([^)]+)\):\s*(.+)$/.exec(s); if (lp) s = lp[2].replace(/[.\s]+$/, "") + " (" + lp[1] + ")"; return tpCap(s); }).filter(function (s) { return s.length > 3; });
    var fm = /Form:\s*([^\n]*?)(?:\.\s|$)/.exec(n); if (fm && !ck) out.form = tpCap(tpScrub(fm[1]));
    var wy = /Why the price:\s*([\s\S]*)$/.exec(n);
    if (wy) out.why = wy[1].split(/;\s*/).filter(function (s) { return !/fair|2nd|looks|edge|exchange|\bv\b|\d\.\d{2,3}\b/i.test(s); }).map(function (s) { return tpCap(tpScrub(s)); }).filter(function (s) { return s.length > 3; });
    (n.match(/(Quarter line:[^.]*\.|Whole line:[^.]*\.|90 minutes only\.|Overtime counts\.|Extra time counts\.)/g) || []).forEach(function (s) { if (out.rules.indexOf(s) < 0) out.rules.push(s); });
    return out;
  }
  /* 'Score (FT), note. Sources: A (id) + B (id)' -> the words and a clean list of where the result was checked */
  function tpSettle(s) {
    s = String(s || ""); if (!s) return null;
    var src = [], m = /\(?\s*Sources?:\s*(.*)$/i.exec(s);
    if (m) { var ss = m[1].replace(/[.\s]+$/, ""); if ((ss.match(/\)/g) || []).length > (ss.match(/\(/g) || []).length) ss = ss.replace(/\)\s*$/, ""); ss = ss.replace(/\([^()]*\)/g, "").replace(/\([^()]*\)/g, "") /* tidy_2312: drop bracketed asides before splitting (a comma inside one made a fake source) */; src = ss.split(/\s*(?:\+|,|;| and )\s*/); s = s.slice(0, m.index); }
    else { var p = /\(([A-Za-z][\w .-]*(?:\s*\+\s*[A-Za-z][\w .-]*)+)\)\s*$/.exec(s); if (p) { src = p[1].split(/\s*\+\s*/); s = s.slice(0, p.index); } }
    src = src.map(function (x) { return x.replace(/\(.*?\)/g, "").replace(/\bid\s+\w+/i, "").replace(/auto-settled/i, "").trim(); })
      .map(function (x) { var k = /^(?:https?:\/\/)?(?:www\.)?(flashscore|sofascore|espn|aiscore|fotmob|sportinglife)\b/i.exec(x) || /^(Flashscore|Sofascore|ESPN|AiScore|FotMob|the sharp market|OddsMatrix|odds-api\.io)\b/i.exec(x); /* tidy_2312: a source name followed by an id or a url -> just the name */
        if (!k && /^https?:\/\//i.test(x)) return x.replace(/^https?:\/\/(?:www\.)?([^\/]+).*$/i, "$1");
        return k ? ({ flashscore: "Flashscore", sofascore: "Sofascore", espn: "ESPN", aiscore: "AiScore", fotmob: "FotMob", sportinglife: "Sporting Life" })[k[1].toLowerCase()] || k[1] : /^[\d\s:.\/-]*(?:[A-Z][a-z]{2})?[\d\s:.\/-]*$/.test(x) ? "" : x; }).filter(Boolean)
      .map(function (x) { return /odds-api|sharp market|oddsmatrix|^OAIO$/i.test(x) ? "second results feed" : x; });
    s = s.replace(/\((?:Flashscore )?id \w+\)\s*/gi, "").replace(/\s*\(\s*\)\s*/g, " ").replace(/[\s,;]+$/, "").trim();
    return { text: tpScrub(s), src: src.filter(function (x, i) { return src.indexOf(x) === i; }) };
  }
  /* tidy_2312 (owner go 18:16, fault fix): the public result line on cards = the score words plus a clean source list, never feed ids
     ('Erzurumspor 6-0 Antalyaspor (Flashscore id X) (FT) (Sources: Flashscore + odds feed; auto-settled)' -> 'Erzurumspor 6-0 Antalyaspor (FT) · Sources: Flashscore + second results feed') */
  var TP_RSRC = "(?:the sharp market|Flashscore|Sofascore|AiScore|ESPN|FotMob)";
  function tpNoteLine(s) {
    var r = tpSettle(s); if (!r) return "";
    var txt = r.text, src = r.src.map(function (x) { return tpScrub(x).replace(/^the sharp market$/i, "second results feed"); });
    if (!src.length) {
      var m = new RegExp("\\.\\s+(" + TP_RSRC + "(?:\\s*(?:,|and|\\+)\\s*" + TP_RSRC + ")+)\\.?$", "i").exec(txt);
      if (m) { src = m[1].split(/\s*(?:,|\band\b|\+)\s*/).filter(Boolean).map(function (x) { return /sharp market/i.test(x) ? "second results feed" : x; }); txt = txt.slice(0, m.index + 1); }
    }
    src = src.filter(function (x, i) { return x && src.indexOf(x) === i; });
    return txt + (src.length ? " \u00b7 Sources: " + src.join(" + ") : "");
  }
  function tpDate(iso, long) { var f = fmtTime(iso); return f.day + " · " + f.eat + " UK" + (f.uk ? ' <small class="tp-alt">(' + f.uk + " " + ALT_LBL + ")</small>" : ""); }
  function tpResWord(t) { return t.result === "open" ? (new Date(t.start) <= Date.now() ? "In play" : "Open") : resTxt(t); }
  /* The price line: our fair price, the closing price and the price we published, on one scale. Bigger number = better for the bettor. */
  function tpPriceLine(t, lock) {
    if (lock || !t.prob) return "";
    var fair = 1 / t.prob, pub = t.price, close = typeof t.close === "number" && t.close > 1 ? t.close : null;
    var vals = [fair, pub].concat(close ? [close] : []), lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals), pad = Math.max((hi - lo) * 0.35, pub * 0.02);
    lo -= pad; hi += pad; var X = function (v) { return ((v - lo) / (hi - lo) * 100).toFixed(2); };
    var mk = function (v, cl, lab, val, up) { return '<span class="tp-mk ' + cl + (up ? " up" : "") + '" style="left:' + X(v) + '%"><i></i><b>' + val + "</b><small>" + lab + "</small></span>"; };
    var e = edgeOf(t), beat = close ? close < pub : null;
    var l = Math.min(X(fair), X(pub)), w = Math.abs(X(pub) - X(fair));
    return '<div class="tp-pl' + (close && Math.abs(close - fair) >= 0.005 ? " has-up" : "") + '" role="img" aria-label="Fair price ' + fair.toFixed(2) + ", published " + pub.toFixed(2) + (close ? ", closing " + close.toFixed(2) : "") + '">' +
      '<div class="tp-pl-track"><span class="tp-pl-edge ' + cls(e) + '" style="left:' + l + "%;width:" + w + '%"></span>' +
      (close && Math.abs(close - fair) < 0.005 ? mk(fair, "fair close", "Fair and closing price", fair.toFixed(2), false) : mk(fair, "fair", "Our fair price", fair.toFixed(2), false) + (close ? mk(close, "close", "Closing price", close.toFixed(2), true) : "")) + mk(pub, "pub", "We published", pub.toFixed(2), false) + "</div>" +
      '<p class="tp-pl-cap">Edge <b class="' + cls(e) + '">' + pct(e, true) + "</b> at publication" + (close ? " · " + (beat ? '<b class="pos">beat the closing price</b>' : '<b class="neg">did not beat the closing price</b>') : t.result === "open" ? " · closing price recorded at the start" : "") + "</p></div>";
  }
  function tpFacts(t, lock) {
    var f = function (k, v, c) { return v == null || v === "" ? "" : "<div><dt>" + k + '</dt><dd' + (c ? ' class="' + c + '"' : "") + ">" + v + "</dd></div>"; };
    var e = edgeOf(t), close = typeof t.close === "number" && t.close > 1 ? t.close : null, m = meisterById(t.meister);
    return '<dl class="tp-facts">' +
      f("Meister", '<a href="/meisters#' + esc(m.id) + '">' + esc(m.name) + "</a>") + f("Tier", esc(tierWord(t))) +
      f("Sport", esc(t.sport === "Esports" ? "eSports" : t.sport)) + (t.combo ? "" : f("League", esc(t.comp || ""))) + f("Market", lock ? "" : esc(t.market || "")) +
      f(t.combo ? "First leg" : oop(t) ? "Not before" : "Kick-off", tpDate(t.start)) + f("Stake", stakeTxt(t.stake)) +
      f("Price we published", lock ? "Shown to subscribers" : fmtOdds(t.price)) + (t.result === "open" && t.minPrice && !lock ? f("Take", fmtOdds(t.minPrice) + " or bigger") : "") +
      f("Our chance", lock || !t.prob ? "" : pct(t.prob)) + f("Our fair price", lock || !t.prob ? "" : (1 / t.prob).toFixed(2)) + f("Edge", lock || e == null ? "" : pct(e, true), cls(e)) +
      f("Closing price", close ? close.toFixed(2) + (t.combo ? ' <small class="tp-alt">(both legs)</small>' : "") : t.result === "open" ? "Recorded at the start" : "Not recorded") +
      (close ? f("Beat the close", close < t.price ? "Yes, by " + pct(t.price / close - 1) : "No", close < t.price ? "pos" : "neg") : "") +
      f("Published", t.published ? tpDate(t.published) + '<small class="tp-sub">' + leadTxt(leadH(t)) + " before the start</small>" : "") +
      (t.result !== "open" ? f("Result", '<span class="res ' + t.result + '"' + resTitle(t) + ">" + resTxt(t) + "</span>") + f("Profit / loss", pts(profit(t)) + " pts", cls(profit(t))) : "") +
      "</dl>";
  }
  function tpSources(r) { return r && r.src.length ? '<p class="tp-src">Result checked against: ' + r.src.map(esc).join(" + ") + "</p>" : ""; }
  function tpLegs(t, lock) {
    return '<ol class="tp-legs">' + t.legs.map(function (l, i) {
      var r = l.result && l.result !== "open" ? l.result : "", mark = r === "won" || r === "half-won" ? "\u2713" : r === "lost" || r === "half-lost" ? "\u2717" : r === "void" ? "\u2013" : "";
      var e = l.chance ? l.chance * l.price - 1 : null, cc = typeof l.closeChance === "number" && l.closeChance > 0 ? 1 / l.closeChance : null, st = tpSettle(l.score || l.settledNote);
      var single = p2().filter(function (s) { return !s.combo && s.event === l.event && s.selection === l.sel; })[0];
      var stTxt = r ? '<span class="res ' + r + '">' + (r === "half-won" ? "\u00bd won" : r === "half-lost" ? "\u00bd lost" : r) + "</span>" : legLive(l) ? '<span class="res open">In play</span>' : '<span class="res open">To play</span>';
      return '<li class="tp-leg' + (r ? " r-" + r : "") + '"><div class="tp-leg-hd"><span class="tp-leg-n">Leg ' + (i + 1) + (mark ? ' <b aria-hidden="true">' + mark + "</b>" : "") + "</span>" + stTxt + "</div>" +
        '<h3 class="tp-leg-sel">' + (lock ? "Pro leg · subscribers only" : esc(legSel(l)) + ' <b class="tp-gold">@ ' + fmtOdds(l.price) + "</b>") + "</h3>" +
        '<p class="tp-leg-ev">' + esc(l.event) + '</p><p class="tp-leg-meta">' + esc(l.sport || "Football") + (l.comp ? " · " + esc(l.comp) : "") + " · " + tpDate(l.start) + "</p>" +
        (lock ? "" : '<dl class="tp-mini">' + (l.chance ? "<div><dt>Our chance</dt><dd>" + pct(l.chance) + "</dd></div><div><dt>Fair price</dt><dd>" + (1 / l.chance).toFixed(2) + "</dd></div>" : "") +
          (e != null ? '<div><dt>Edge</dt><dd class="' + cls(e) + '">' + pct(e, true) + "</dd></div>" : "") +
          (cc ? '<div><dt>Closing price</dt><dd>' + cc.toFixed(2) + ' <small class="' + (cc < l.price ? "pos" : "neg") + '">' + (cc < l.price ? "beat" : "not beaten") + "</small></dd></div>" : "") + "</dl>") +
        (st ? '<p class="tp-leg-score">' + esc(st.text) + "</p>" + tpSources(st) : "") +
        (single && !lock ? '<p class="tp-leg-also">Also a single: <a href="' + tipURL(single) + '">see its full case</a></p>' : "") + "</li>";
    }).join("") + "</ol>";
  }
  function tpShare(t, lock) {
    var url = (SITE.url || location.origin) + tipURL(t), txt;
    if (lock) txt = "New BetMeisters Pro tip: " + t.event;
    else if (t.result === "open") txt = "BetMeisters tip: " + (t.combo ? "Double @ " + fmtOdds(t.price) + " (" + t.legs.map(function (l) { return l.sel; }).join(" + ") + ")" : t.selection + " @ " + fmtOdds(t.price) + " (" + t.event + ")");
    else txt = resTxt(t).toUpperCase() + " " + pts(profit(t)) + " pts: " + (t.combo ? "Double @ " + fmtOdds(t.price) + " (" + t.legs.map(function (l) { return l.sel; }).join(" + ") + ")" : t.selection + " @ " + fmtOdds(t.price) + " (" + t.event + ")") + ". Published " + leadTxt(leadH(t)) + " before the start.";
    return '<div class="tp-share"><h2 class="tp-h2">Share this tip</h2>' + shareButtons(txt + " " + url) + '<p class="tp-url"><span>' + esc(url.replace(/^https?:\/\//, "")) + "</span></p></div>";
  }
  function tipPageHTML(t) {
    var lock = locked(t), done = t.result !== "open", why = t.combo ? null : tpWhy(t), st = done && !t.combo ? tpSettle(t.settledNote) : null, e = edgeOf(t);
    var hub = sportHub(t), crumbs = '<nav class="tp-crumbs" aria-label="Breadcrumb"><a href="/results">Results</a><span aria-hidden="true">/</span>' + (hub ? '<a href="' + hub + '">' + esc(t.sport === "Esports" ? "eSports" : t.sport) + "</a>" : "<span>" + esc(t.combo ? "Doubles" : t.sport) + "</span>") + (t.combo ? "" : '<span aria-hidden="true">/</span><a href="/search?q=' + encodeURIComponent(t.comp || "") + '">' + esc(t.comp || "") + "</a>") + "</nav>";
    var stamp = done ? '<div class="tp-stamp r-' + t.result + '"><span class="res ' + t.result + '"' + resTitle(t) + ">" + resTxt(t) + '</span><b class="' + cls(profit(t)) + '">' + pts(profit(t)) + " pts</b></div>"
      : '<div class="tp-stamp r-open"><span class="res open">' + tpResWord(t) + '</span><b class="tp-cd" data-countdown="' + esc(t.id) + '">' + countdown(t) + "</b></div>";
    var title = lock ? "Pro tip · subscribers only" : t.combo ? "Double" : selHTML(t);
    var hero = '<header class="tp-hero"><div class="tp-in">' + crumbs +
      '<div class="tp-tags">' + (t.combo ? '<span class="sec-tag">' + esc(t.legs.map(function (l) { var s = l.sport || "Football"; return s === "Esports" ? "eSports" : s === "American football" ? "NFL" : s; }).filter(function (s, i, A) { return A.indexOf(s) === i; }).join(" + ")) + "</span>" : secTag(t)) + tierPill(t) + "</div>" +
      '<div class="tp-top"><div class="tp-title"><h1>' + title + (lock ? "" : ' <span class="tp-px">@ ' + fmtOdds(t.price) + "</span>") + "</h1>" +
      '<p class="tp-ev">' + (t.combo ? t.legs.length + " legs · " + t.legs.map(function (l) { return esc(l.sel && !lock ? legSel(l) : l.event); }).join(" + ") : esc(t.event)) + "</p>" +
      '<p class="tp-when">' + (t.combo ? "First leg " : oop(t) ? "Not before " : "Kick-off ") + tpDate(t.start) + " · " + esc(meisterById(t.meister).name) + "</p></div>" + stamp + "</div>" +
      tpPriceLine(t, lock) + "</div></header>";
    var main = "";
    if (lock) main += '<section class="tp-card tp-lock">' + ICON.lock + "<div><h2 class=\"tp-h2\">The selection is for subscribers</h2><p>This is a Pro tip from " + esc(meisterById(t.meister).name) + '. <a href="#join" data-join>Subscribe</a> to this Meister or get Full Meister Access to see it. Pro tips are free for now. Founding offer from January: a one-off £1 gets you in as a founding member. Full prices from 1 April 2027.</p><p>The full tip, the price and the result show here for everyone once it is settled.</p></div></section>';
    if (done && st) main += '<section class="tp-card tp-res r-' + t.result + '"><h2 class="tp-h2">The result</h2><p class="tp-score">' + esc(st.text) + "</p>" + tpSources(st) + (t.settledAt ? '<p class="tp-sub">Settled ' + tpDate(t.settledAt) + "</p>" : "") + "</section>";
    if (t.combo) main += '<section class="tp-card"><h2 class="tp-h2">The two legs</h2><p class="tp-lede">' + (lock ? "" : "Both legs must win: " + t.legs.map(function (l) { return fmtOdds(l.price); }).join(" \u00d7 ") + " = " + fmtOdds(t.price) + ". One loser and the double loses; a void leg leaves the other as a single.") + "</p>" + tpLegs(t, lock) + (t.note && !lock ? '<p class="tp-note">' + esc(tpScrub(t.note)) + "</p>" : "") + "</section>";
    else if (!lock) {
      var conf = t.oneBook ? "One bookmaker had this price, so the edge was checked again on the live sharp market before it went out." : t.alsoAt && t.alsoAt.price ? "A second bookmaker confirmed it at " + fmtOdds(t.alsoAt.price) + "." : "";
      var ex = t.exchPrice || (t.exch && t.exch.price) || null;
      main += '<section class="tp-card tp-why"><h2 class="tp-h2">Why we tipped it</h2>' +
        (t.prob ? '<p class="tp-lede">We published <b>' + fmtOdds(t.price) + "</b>. The sharp market, with the bookmaker margin taken out, makes this <b>" + pct(t.prob) + "</b>, a fair price of <b>" + (1 / t.prob).toFixed(2) + "</b>. That is an edge of <b class=\"" + cls(e) + '">' + pct(e, true) + "</b>.</p>" : "") +
        (conf || ex ? '<p>' + conf + (ex ? " Exchange price at the time: " + fmtOdds(ex) + "." : "") + "</p>" : "") +
        (t.case ? '<h3 class="tp-h3">The sporting case: ' + (t.case === "yes" ? "backs the bet" : t.case === "neutral" ? "nothing found against" : esc(t.case)) + "</h3>" : "") +
        (why.checks.length ? '<ul class="tp-checks">' + why.checks.map(function (c) { return "<li>" + esc(c) + "</li>"; }).join("") + "</ul>" : why.form ? '<ul class="tp-checks"><li>Form: ' + esc(why.form) + "</li></ul>" : "") +
        (why.why.length ? '<h3 class="tp-h3">Why the price was there</h3><p>' + why.why.map(esc).join(" ") + "</p>" : "") +
        (hcpExp(t) ? hcpExp(t).replace(/<b class="hx-h">(How it settles[^<]*)<\/b>/, function (m, h) { return '<b class="hx-h">' + h + (why.rules.length ? ": " + esc(why.rules.join(" ")) : "") + "</b>"; }) : why.rules.length ? '<h3 class="tp-h3">How it settles</h3><p>' + why.rules.map(esc).join(" ") + "</p>" : "") + "</section>";
    }
    var side = '<aside class="tp-side"><section class="tp-card"><h2 class="tp-h2">The tip</h2>' + tpFacts(t, lock) + "</section>" +
      (t.comp && !t.combo ? '<a class="tp-more" href="/search?q=' + encodeURIComponent(t.comp) + '">Every ' + esc(t.comp) + " tip and its record</a>" : "") +
      '<a class="tp-more" href="/search">Search every tip</a></aside>';
    return hero + '<div class="tp-body"><div class="tp-main">' + main + tpShare(t, lock) + '<p class="tp-rg">18+ only. Bet with money you can afford to lose. <a href="https://www.begambleaware.org" target="_blank" rel="noopener">BeGambleAware.org</a></p></div>' + side + "</div>";
  }
  RENDER.tip = function () {
    var el = $("#tip-page"); if (!el) return;
    var id = document.body.getAttribute("data-tip") || (/[?&]id=([^&]+)/.exec(location.search) || [])[1];
    var t = id ? tipById(decodeURIComponent(id)) : null;
    if (!t) { el.innerHTML = '<div class="wrap tp-missing"><h1>Tip not found</h1><p>This tip is not on our Active Meisters record. It may be from a retired Meister (kept in our full record) or the link may be wrong.</p><p><a href="/search">Search every tip</a> or see <a href="/results">all results</a>.</p></div>'; return; }
    el.innerHTML = tipPageHTML(t);
  };
  /* ---------- search ---------- */
  /* Country words people type (Turkish, Spanish...) also find the names the feeds use (Turkiye, Spain...) */
  var SX_ALIAS = [["turkish", "turkey", "turkiye"], ["english", "england"], ["spanish", "spain"], ["italian", "italy"], ["german", "germany"], ["french", "france"], ["portuguese", "portugal"], ["dutch", "netherlands", "holland"],
    ["brazilian", "brazil"], ["argentine", "argentinian", "argentina"], ["mexican", "mexico"], ["japanese", "japan"], ["chinese", "china"], ["greek", "greece"], ["polish", "poland"], ["swedish", "sweden"], ["swiss", "switzerland"],
    ["czech", "czechia", "czech republic"], ["scottish", "scotland"], ["israeli", "israel"], ["danish", "denmark"], ["belgian", "belgium"], ["norwegian", "norway"], ["uruguayan", "uruguay"], ["australian", "australia"], ["indian", "india"],
    ["korean", "korea"], ["welsh", "wales"], ["irish", "ireland"], ["croatian", "croatia"], ["serbian", "serbia"], ["romanian", "romania"], ["austrian", "austria"], ["finnish", "finland"], ["american", "usa"], ["egyptian", "egypt"],
    ["saudi", "saudi arabia"], ["chilean", "chile"], ["colombian", "colombia"], ["lithuanian", "lithuania"], ["slovenian", "slovenia"], ["hungarian", "hungary"], ["bulgarian", "bulgaria"], ["thai", "thailand"], ["indonesian", "indonesia"]];
  function sxNorm(s) { s = String(s || "").toLowerCase(); if (s.normalize) s = s.normalize("NFD").replace(/[\u0300-\u036f]/g, ""); return s.replace(/\u0131/g, "i"); }
  function sxTerms(q) {
    return sxNorm(q).split(/\s+/).filter(Boolean).map(function (w) { var g = SX_ALIAS.filter(function (a) { return a.indexOf(w) >= 0; })[0]; return g || [w]; });
  }
  function sxText(t, lock) { return sxNorm([t.event, t.comp, t.sport === "Esports" ? "esports" : t.sport, lock ? "" : t.selection].concat((t.legs || []).map(function (l) { return [l.event, l.comp, l.lg, l.sport || "football", lock ? "" : l.sel].join(" "); })).join(" | ")); }
  function sxMatch(t, terms) { if (!terms.length) return true; var x = sxText(t, locked(t)); return terms.every(function (g) { return g.some(function (w) { return x.indexOf(w) >= 0; }); }); }
  function sxLegHit(l, terms) { var x = sxNorm([l.event, l.comp, l.lg, l.sel].join(" ")); return terms.length && terms.every(function (g) { return g.some(function (w) { return x.indexOf(w) >= 0; }); }); }
  function sxRecord(lab, l, strong) {
    var s = stats(l);
    return "<tr" + (strong ? ' class="sx-all"' : "") + "><th scope=\"row\">" + lab + '</th><td class="n">' + cn(s.settled) + '</td><td class="n">' + s.won + "\u2013" + s.lost + '</td><td class="n ' + cls(s.profit) + '">' + pts(s.profit) + '</td><td class="n ' + cls(s.roi) + '">' + pct(s.roi, true) + '</td><td class="n">' + (s.open || "\u2013") + "</td></tr>";
  }
  function sxRow(t, terms) {
    var lock = locked(t), tm = fmtTime(tDay(t)), done = t.result !== "open";
    var sel = lock ? ICON.lock + " Pro tip" : t.combo ? "Double @ " + fmtOdds(t.price) : selHTML(t) + ' <b class="sx-px">@ ' + fmtOdds(t.price) + "</b>";
    var sub = t.combo ? t.legs.map(function (l) { var r = l.result && l.result !== "open" ? l.result : ""; return '<span class="sx-leg' + (sxLegHit(l, terms) ? " hit" : "") + '">' + (r ? '<b class="' + (/won/.test(r) ? "pos" : /lost/.test(r) ? "neg" : "") + '">' + (/won/.test(r) ? "\u2713" : /lost/.test(r) ? "\u2717" : "\u2013") + "</b> " : "") + esc(lock ? l.event : legSel(l)) + " <small>" + esc(l.comp || l.lg || "") + "</small></span>"; }).join("")
      : '<span class="sx-ev">' + esc(t.event) + " <small>" + esc(t.comp || "") + "</small></span>";
    return '<li><a class="sx-r" href="' + tipURL(t) + '"><span class="sx-d">' + tm.day + '<small>' + tm.eat + " UK</small></span>" +
      '<span class="sx-m"><span class="sx-tags"><span class="sx-sport">' + esc(t.combo ? "Double" : t.sport === "Esports" ? "eSports" : t.sport) + "</span>" + tierWord(t) + '</span><span class="sx-sel">' + sel + "</span>" + sub + "</span>" +
      '<span class="sx-r-r">' + (done ? '<span class="res ' + t.result + '">' + resTxt(t) + '</span><b class="' + cls(profit(t)) + '">' + pts(profit(t)) + "</b>" : '<span class="res open">' + tpResWord(t) + "</span>") + "</span></a></li>";
  }
  function mountSearch(el, opt) {
    if (typeof el === "string") el = $(el); if (!el) return;
    opt = opt || {};
    var q0 = (/[?&]q=([^&]*)/.exec(location.search) || [])[1];
    var S = { q: q0 ? decodeURIComponent(q0.replace(/\+/g, " ")) : (opt.q || ""), sport: "all", m: "all", tier: "all", lim: 40 };
    var ALL = p2().slice().sort(function (a, b) { return new Date(tDay(b)) - new Date(tDay(a)); });
    var sports = []; ALL.forEach(function (t) { var s = t.combo ? "Doubles" : t.sport; if (sports.indexOf(s) < 0) sports.push(s); }); sports.sort();
    var SUG = ["Turkish", "Premier League", "NBA", "EuroLeague", "Spanish", "Tennis"];
    el.innerHTML = '<div class="sx">' +
      '<form class="sx-form" role="search" onsubmit="return false"><label class="sx-lab" for="sx-q">Team, league or country</label>' +
      '<div class="sx-box"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M20 20l-4-4" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg><input id="sx-q" type="search" autocomplete="off" placeholder="e.g. Turkish, Fenerbahce, NBA" value="' + esc(S.q) + '"></div>' +
      '<p class="sx-sug">Try: ' + SUG.map(function (s) { return '<button type="button" data-sx-q="' + esc(s) + '">' + esc(s) + "</button>"; }).join("") + "</p>" +
      '<div class="sx-f"><label><span>Sport</span><select data-sx="sport"><option value="all">All sports</option>' + sports.map(function (s) { return "<option>" + esc(s === "Esports" ? "eSports" : s) + "</option>"; }).join("") + "</select></label>" +
      '<label><span>Meister</span><select data-sx="m"><option value="all">Active Meisters</option><option value="cruncher">Number Cruncher</option><option value="combo">Doubles Meister</option></select></label>' +
      '<label><span>Tier</span><select data-sx="tier"><option value="all">Free and Pro</option><option value="free">Free</option><option value="pro">Pro</option></select></label></div></form>' +
      '<div class="sx-out" aria-live="polite"></div></div>';
    var out = $(".sx-out", el), inp = $("#sx-q", el), T = null;
    function draw() {
      var terms = sxTerms(S.q);
      var L = ALL.filter(function (t) { return (S.sport === "all" || (S.sport === "Doubles" ? t.combo : !t.combo && (t.sport === S.sport || (S.sport === "eSports" && t.sport === "Esports")))) && (S.m === "all" || t.meister === S.m) && (S.tier === "all" || t.tier === S.tier) && sxMatch(t, terms); });
      var sing = L.filter(function (t) { return !t.combo; }), dbl = L.filter(function (t) { return t.combo; });
      var lab = S.q.trim() ? "\u201c" + esc(S.q.trim()) + "\u201d" : "Every tip";
      out.innerHTML = !L.length ? '<p class="sx-empty">No tips match ' + lab + ". Try a team name, a league or a country, such as Turkish or NBA.</p>" :
        '<div class="sx-rec"><h2>' + lab + ': the record</h2><div class="sx-tw"><table class="sx-t"><thead><tr><th scope="col"></th><th scope="col" class="n">Settled</th><th scope="col" class="n">Won\u2013lost</th><th scope="col" class="n">Points</th><th scope="col" class="n">ROI</th><th scope="col" class="n">Open</th></tr></thead><tbody>' +
        sxRecord("All", L, true) + (sing.length && dbl.length ? sxRecord("Singles", sing) + sxRecord("Doubles", dbl) : "") + "</tbody></table></div>" +
        '<p class="sx-key">Settled tips at the advised stake; voids and open tips are not in won\u2013lost. ' + (dbl.length ? "A double counts here when either leg matches; its result depends on both legs. " : "") + 'ROI is points \u00f7 points staked.</p></div>' +
        '<ul class="sx-list">' + L.slice(0, S.lim).map(function (t) { return sxRow(t, terms); }).join("") + "</ul>" +
        (L.length > S.lim ? '<p class="sx-more"><button type="button" class="pill" data-sx-more>Show ' + Math.min(40, L.length - S.lim) + " more of " + cn(L.length - S.lim) + "</button></p>" : "");
      var mb = $("[data-sx-more]", out); if (mb) mb.addEventListener("click", function () { S.lim += 40; draw(); });
      if (opt.syncURL !== false) try { history.replaceState(null, "", location.pathname + (S.q.trim() ? "?q=" + encodeURIComponent(S.q.trim()) : "")); } catch (e) { }
    }
    inp.addEventListener("input", function () { S.q = inp.value; S.lim = 40; clearTimeout(T); T = setTimeout(draw, 200); });
    $$("[data-sx]", el).forEach(function (s) { s.addEventListener("change", function () { S[s.getAttribute("data-sx")] = s.value; S.lim = 40; draw(); }); });
    $$("[data-sx-q]", el).forEach(function (b) { b.addEventListener("click", function () { inp.value = S.q = b.getAttribute("data-sx-q"); S.lim = 40; draw(); }); });
    draw();
  }
  RENDER.search = function () { mountSearch("#search-app"); };
  BM.mountSearch = mountSearch;
  /* For the build: the exact list of tips the site shows, with the words each page's share tags need (open Pro selections never included) */
  BM.tipIndex = function () {
    return p2().map(function (t) {
      var hide = t.tier === "pro" && t.result === "open";
      return { id: t.id, combo: !!t.combo, tier: t.tier, meister: meisterById(t.meister).name, tierWord: tierWord(t), sport: t.sport === "Esports" ? "eSports" : t.sport, comp: t.comp || "", event: t.event, start: t.start, published: t.published || null,
        kick: fmtTime(t.start).day + " " + fmtTime(t.start).eat + " UK", result: t.result, resWord: t.result === "open" ? "Open" : resTxt(t), pl: t.result === "open" ? null : pts(profit(t)),
        sel: hide ? null : t.combo ? "Double" : fhSel(t), price: hide ? null : fmtOdds(t.price), edge: hide ? null : edgeOf(t) == null ? null : pct(edgeOf(t), true), lead: leadTxt(leadH(t)),
        legs: t.combo ? t.legs.map(function (l) { return { sel: hide ? null : legSel(l), event: l.event, comp: l.comp || "", result: l.result || "open" }; }) : null,
        score: t.result !== "open" && !t.combo && t.settledNote ? (tpSettle(t.settledNote) || {}).text : null };
    });
  };
  /* ===== end TIP PAGES + SEARCH ===== */
  /* ===== [ALL-IN RECORD trust_2412] Owner 24 Dec 01:37-01:39 (approved): the all-in record line, small writing under the main Active Meisters figures
     (homepage, Results header, Performance "The numbers") and a point in "How the record is counted". Every settled tip published in Phase 2
     (from 5 Nov 06:00 UK): Active and Retired Meisters, singles, doubles and the retired trebles and 4+ leg accas. Hidden tips (taken down before the
     start because our price data was wrong) out; racing (retired) out with the same racing tests as BM.TIPS_NCMR / BM.COMBOS_RACING. Same stats() and
     profit() as every figure on the site; multiples priced with the Doubles Meister's leg maths. Also feeds the build's tips.csv (com/tips_csv.js). ===== */
  function allInList(opt) {
    opt = opt || {};
    var FROM = new Date("2026-11-05T06:00:00Z").getTime();
    var rac = function (t) { return t.meister === "ncmr" || t.meister === "ncmrold" || /racing/i.test(t.sport || "") || t.betType === "Each way" || t.section === "TOMR"; };  /* reviewer must-fix 24 Dec: TOM racing doubles stored as singles (sport Multiples) */
    var racM = function (a) { return a.racing || (a.legs || []).some(function (l) { return /racing/i.test(l.sport || "") || / \d{1,2}:\d{2} /.test(l.event || ""); }); };
    var multi = function (a) {
      var L = a.legs.slice().sort(function (x, y) { return new Date(x.start) - new Date(y.start); });
      var P = L.reduce(function (m, l) { return m * l.price; }, 1);
      var lost = L.some(function (l) { return l.result === "lost"; }), open = L.some(function (l) { return !l.result || l.result === "open"; });
      var f = L.reduce(function (m, l) { var r = l.result; return m * (r === "won" ? l.price : r === "void" ? 1 : r === "half-won" ? (1 + l.price) / 2 : r === "half-lost" ? 0.5 : 1); }, 1);
      return { id: a.id, combo: true, legs: L, nLegs: L.length, comboRet: lost ? 0 : f, price: Math.round(P * 100) / 100, stake: a.stake || 1, start: L[0].start, lastStart: (lost && L[L.length - 1].start >= "2026-12-25T00:00:00Z" ? L.filter(function (l) { return l.result === "lost"; })[0].start : L[L.length - 1].start) /* Owner 25 Dec 09:33: a double counts on the day of its FINAL OUTCOME - a lost double on the day its losing leg was played, a winner on its last leg's day */, meister: a.meister, tier: a.tier, src: a, racing: racM(a),
        result: lost ? "lost" : open ? "open" : f > 1.0001 ? "won" : f < 0.9999 ? "lost" : "void" };
    };
    var out = [], seen = {};
    BM.ALL_POSTED.tips.forEach(function (t) { if (t.phase !== 2 || t.hidden || rac(t) || t.meister === "close") return; out.push(t); });
    BM.ALL_POSTED.multis.forEach(function (a) { if (seen[a.id] || a.hidden || !a.legs || !a.legs.length) return; seen[a.id] = 1; var m = multi(a);
      if (new Date(a.publishedAt || a.published || m.start).getTime() < FROM || m.racing) return; out.push(m); });
    return out.filter(function (t) { return t.result && t.result !== "open"; });
  }
  function allInLine(dark, cls, year) {   /* Owner 31 Dec: optional year (UK day of the tip's settling day) for the rotating hero views */
    var inY = function (t) { if (!year) return true; var k = dayKey(t.combo && t.lastStart ? t.lastStart : (t.lastStart || t.start)); return year === "30" ? k >= dayKey(Date.now() - 29 * 864e5) : k.slice(0, 4) === year; };
    var A = stats(allInList().filter(inY)), act = stats(p2Set().filter(inY));
    if (cls && cls.indexOf("ai-one") >= 0)   /* one line: fits under the four figures */
      return '<p class="ai-line' + (dark ? " ai-dark" : "") + " " + cls + '" data-allin="1"><b>Active</b> ' + pts(act.profit) + '<span class="ai-u"> pts</span><span class="ai-sep" aria-hidden="true">\u00b7</span><b>All-in incl. retired</b> ' + pts(A.profit) + '<span class="ai-u"> pts</span> on ' + cn(A.settled) + '<span class="ai-u"> tips</span><a href="/performance#h-about">How it\u2019s counted</a></p>';
    return '<p class="ai-line' + (dark ? " ai-dark" : "") + (cls ? " " + cls : "") + '" data-allin="1"><b>Active Meisters</b> ' + pts(act.profit) + ' pts<span class="ai-sep" aria-hidden="true">\u00b7</span><b>All-in record</b> (incl. retired methods) <span style="white-space:nowrap">' + pts(A.profit) + " pts on " + cn(A.settled) + ' tips</span><a href="/performance#h-about">How it\u2019s counted</a></p>';
  }
  function allInAbout() {
    var A = stats(allInList());
    return '<b>All-in record:</b> every settled tip published since 5 Nov 2026, from the Active Meisters and the retired methods, singles, doubles and the retired trebles and accas, with the same points rules as every other figure. Racing (retired) is left out, and so are tips taken down before the start because our price data was wrong. Currently ' + pts(A.profit) + " pts on " + cn(A.settled) + " settled tips, " + pct(A.roi, true) + " on stakes.";
  }
  window.BM_ALLIN = function () { var L = allInList(), s = stats(L), act = {}; p2().forEach(function (t) { act[t.id] = t; }); s.list = L; s.site = function (t) { return act[t.id] || null; }; s.name = function (id) { return meisterById(id).name; }; s.profitOf = profit; return s; };
  window.BM_ALLIN_LINE = allInLine;
  /* ===== end ALL-IN RECORD ===== */
  /* ===== [PRO PAGE pro_2312] Owner 23 Dec (draft): the Pro page (/pro). Every figure comes from p2() through the same stats() and profit() as Performance and Results; nothing is recalculated another way. ===== */
  RENDER.pro = function () {
    var L = p2(), isPro = function (t) { return t.tier === "pro"; };
    var P = L.filter(isPro), F = L.filter(function (t) { return !isPro(t); });
    var sP = stats(P), sF = stats(F);
    var sg = function (v) { return (v > 0 ? "+" : v < 0 ? "\u2212" : "") + Math.abs(v).toFixed(2); };
    var spN = function (x) { x = x || "Football"; return x === "American football" ? "NFL" : x === "Esports" ? "eSports" : x; };
    var legM = function (r) { return /won/.test(r || "") ? ["w", "\u2713"] : /lost/.test(r || "") ? ["l", "\u2717"] : r === "void" ? ["v", "\u2013"] : ["o", "\u00b7"]; };
    var fig = function (big, lab, c) { return '<div class="pro-fig"><b class="' + (c || "") + '">' + big + "</b><span>" + lab + "</span></div>"; };
    /* hero: the Pro record, then the latest settled Pro tips (same rows as the homepage's Latest results) */
    var rec = $("#pro-rec");
    if (rec) {
      var D = p2Done().filter(isPro).slice(-6).reverse(), tot = 0; D.forEach(function (t) { tot += profit(t); });
      var openN = P.filter(function (t) { return t.result === "open" && new Date(t.start) > Date.now(); }).length;
      rec.innerHTML = '<p class="pf-nk">The Pro record</p>' +
        '<div class="pro-figs">' + fig(pts(sP.profit), "points, Pro tips", sP.profit >= 0 ? "g" : "r") + fig(pct(sP.roi, true), "return on stakes") + fig(cn(sP.won) + "\u2013" + cn(sP.lost), "won \u2013 lost") + fig(cn(sP.settled), "settled Pro tips, voids not counted") + "</div>" +
        (D.length ? '<p class="pro-lr-h">Latest Pro results</p><ul class="pf-lr-l">' + D.map(function (t) { var pl = profit(t), c = pl > 0 ? "w" : pl < 0 ? "l" : "v";
          var body = t.combo && t.legs ? '<span class="pf-lr-h"><span class="pf-lr-sp dbl">Double</span><span class="pf-lr-t">' + t.legs.length + " legs @ " + fmtOdds(t.price) + "</span></span>" +
              '<span class="pf-lr-legs">' + t.legs.map(function (l) { var m = legM(l.result); return '<span class="pf-lr-leg ' + m[0] + '"><b aria-label="' + esc(l.result || "open") + '">' + m[1] + "</b>" + esc(legSel(l)) + " <i>" + esc(spN(l.sport)) + "</i></span>"; }).join("") + "</span>"
            : '<span class="pf-lr-h"><span class="pf-lr-sp">' + esc(spN(t.sport)) + '</span><span class="pf-lr-t">' + esc(t.selection || t.sel || "") + " @ " + fmtOdds(t.price) + "</span></span>";
          return '<li class="' + c + (t.combo ? " dbl" : "") + '"><span class="pf-lr-r">' + (c === "w" ? "WON" : c === "l" ? "LOST" : "VOID") + '</span><span class="pf-lr-s">' + body + '</span><span class="pf-lr-p">' + sg(pl) + "</span></li>"; }).join("") + "</ul>" +
          '<div class="pf-lr-w"><span>Last 6 Pro: <b class="' + (tot >= 0 ? "g" : "r") + '">' + sg(tot) + " pts</b></span><span>" + (openN ? '<a href="/tips">' + openN + (openN === 1 ? " Pro tip" : " Pro tips") + " still to start \u2192</a>" : '<a href="/tips">Today\u2019s tips \u2192</a>') + "</span></div>" : "");
    }
    /* Free v Pro: the record line under each column of the comparison */
    var fv = function (id, s) { var e = $(id); if (e) e.innerHTML = '<b class="pts ' + cls(s.profit) + '">' + pts(s.profit) + " pts</b> \u00b7 return " + pct(s.roi, true) + " \u00b7 " + cn(s.settled) + " settled"; };
    fv("#pro-cmp-free", sF); fv("#pro-cmp-pro", sP);
    /* the record table: Pro by Meister, then Free for comparison (same rows and rules as the Performance table) */
    var tb = $("#pro-table");
    if (tb) {
      var form = function (l) { return '<span class="ptt-f">' + l.filter(function (t) { return t.result !== "open" && t.result !== "void"; }).sort(byStart).slice(-10).map(function (t) { return '<i class="' + (/won|placed/.test(t.result) ? "w" : "l") + '"></i>'; }).join("") + "</span>"; };
      var row = function (lab, l, col, c0) { var m = stats(l); if (!l.length) return "";
        return '<tr class="' + (c0 || "") + '"><th scope="row">' + (col ? '<i class="gl-dot" style="background:' + col + '"></i>' : "") + lab + "</th><td>" + cn(m.settled) + "</td><td>" + cn(m.won) + "\u2013" + cn(m.lost) + '</td><td class="pts ' + cls(m.profit) + '"><b>' + pts(m.profit) + "</b></td><td>" + pct(m.roi, true) + "</td><td>" + (m.strike == null ? "\u2013" : pct(m.strike)) + "</td><td>" + form(l) + "</td></tr>"; };
      var byM = function (l, id) { return l.filter(function (t) { return t.meister === id; }); };
      tb.innerHTML = '<div class="gl-wrap"><table class="glance ptt pro-ptt"><thead><tr><th scope="col">Tier</th><th scope="col">Tips</th><th scope="col">Won \u2013 lost</th><th scope="col">Points</th><th scope="col">Return</th><th scope="col">Strike</th><th scope="col">Last 10</th></tr></thead><tbody>' +
        row("All Pro tips", P, TIER_COLOR.pro, "ptt-m pro-tot") +
        P2M.map(function (id) { return row((GL_NAME[id] || MCODE[id]) + " Pro", byM(P, id), MPF[id][0], "ptt-t"); }).join("") +
        row("All Free tips", F, TIER_COLOR.free, "ptt-m") +
        P2M.map(function (id) { return row((GL_NAME[id] || MCODE[id]) + " Free", byM(F, id), MPF[id][1], "ptt-t"); }).join("") +
        '</tbody></table></div><p class="gl-note">Settled tips at the advised stake and the published price; voids not counted. Every Pro and Free number is also on <a href="/performance">Performance</a>.</p>';
    }
    if ($("#pro-chart")) multiChart($("#pro-chart"), [{ name: "Pro", color: TIER_COLOR.pro, test: isPro }, { name: "Free", color: TIER_COLOR.free, test: function (t) { return !isPro(t); } }], p2()); /* same series as Performance's Pro v Free chart */
  };
  mountChrome();
  refresh();
  /* Owner 15 Nov 09:57: mobile review. Preview selector into the menu, one-line test note, filters folded behind a button (tier row stays), results day summary. */
  (function mobileUX() {
    var mob = window.matchMedia && window.matchMedia("(max-width: 760px)").matches;
    var mast = $("#mast"); if (mast) document.documentElement.style.setProperty("--mast-h", mast.offsetHeight + "px");
    var sb = $(".sample-bar"); if (sb) sb.addEventListener("click", function () { sb.classList.toggle("open"); });
    /* Owner 16 Nov 10:31: the selector follows the window width both ways (a widened window put it back in the yellow bar, label above the dropdown in the menu) */
    (function placeAccess() {
      var ua = $(".util-access"), nav = $("#site-nav"), home = $(".utility .util-grid"), odds = $(".util-odds"); if (!ua || !nav || !home) return;
      var mq = window.matchMedia("(max-width: 760px)");
      var put = function () { if (mq.matches) { if (!ua.classList.contains("in-nav")) { ua.classList.add("in-nav"); nav.appendChild(ua); } } else if (ua.classList.contains("in-nav")) { ua.classList.remove("in-nav"); home.insertBefore(ua, odds); } };
      put(); if (mq.addEventListener) mq.addEventListener("change", put); else if (mq.addListener) mq.addListener(put);
    })();
    var fold = function (boxSel, extraSel) {
      var box = $(boxSel); if (!box || box.getAttribute("data-folded")) return;
      box.setAttribute("data-folded", "1");
      var btn = document.createElement("button"); btn.type = "button"; btn.className = "pill more-filt"; btn.setAttribute("aria-expanded", "false"); btn.textContent = "More filters \u25be";
      box.parentNode.insertBefore(btn, box.nextSibling);
      var targets = function () { var t = $$(".filters", box).slice(1); (extraSel || []).forEach(function (x) { var e = $(x); if (e) t.push(e); }); return t; };
      var set = function (open) { targets().forEach(function (e) { e.classList.toggle("m-fold", !open); }); btn.setAttribute("aria-expanded", String(open)); btn.textContent = open ? "Fewer filters \u25b4" : "More filters \u25be"; };
      btn.addEventListener("click", function () { set(btn.getAttribute("aria-expanded") !== "true"); });
      set(false);
      new MutationObserver(function () { if (btn.getAttribute("aria-expanded") !== "true") set(false); }).observe(box, { childList: true });
    };
    if (mob) fold("#ac-filters"); fold("#tip-filters", ["#when-bar"]); fold("#res-filters", ["#res-narrow"]); /* Owner 23 Dec (draft): Tips + Results filters fold behind "More filters" on every screen */
    if (page === "results") {
      var S = p2().filter(function (t) { return t.result !== "open"; }), dk = function (t) { return dayKey(tDay(t)); };
      var td = dayKey(new Date().toISOString()), yd = dayKey(new Date(Date.now() - 864e5).toISOString());
      var line = function (lab, l) { var p = 0, w = 0, lo = 0; l.forEach(function (t) { p += profit(t); if (/won|placed/.test(t.result)) w++; else if (/lost/.test(t.result)) lo++; }); return '<span><b>' + lab + '</b> <b class="pts ' + cls(p) + '">' + pts(p) + "</b> \u00b7 " + w + "\u2013" + lo + " (" + cn(l.length) + " settled)</span>"; };
      var m = $("main.wrap"); if (m && !$(".res-sum")) { var d = document.createElement("div"); d.className = "res-sum"; d.innerHTML = line("Today", S.filter(function (t) { return dk(t) === td; })) + line("Yesterday", S.filter(function (t) { return dk(t) === yd; })); var rt = $("#res-table"); if (rt) rt.parentNode.insertBefore(d, rt); else m.insertBefore(d, m.firstChild); } /* Owner 23 Nov 18:14: filters straight under the header like Tips; the Today/Yesterday line sits above the results list */
    }
  })();
  var liveCount = live().length;
  setInterval(function () {
    if (live().length !== liveCount) { liveCount = live().length; refresh(); return; }
    $$("[data-countdown]").forEach(function (el) {
      var t = TIPS.filter(function (x) { return x.id === el.getAttribute("data-countdown"); })[0]; if (t) el.textContent = countdown(t);
    });
  }, 30000);
})();

/* Owner 18 Dec 11:29 (2): mark wide tables that overflow on phones, so only they get the swipe hint */
(function () { function mark() { var ws = document.querySelectorAll(".gl-wrap"); for (var i = 0; i < ws.length; i++) ws[i].classList.toggle("gl-over", ws[i].scrollWidth > ws[i].clientWidth + 2); }
  if (typeof window !== "undefined") { window.addEventListener("load", function () { setTimeout(mark, 300); setTimeout(mark, 1500); }); window.addEventListener("resize", mark); } })();
