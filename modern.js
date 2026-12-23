/* BetMeisters MODERN layer (Owner 23 Nov 15:29). Runs after app.js: adds the home hero and folds tip-card detail behind 'Details'. */
(function () {
  var home = document.body.getAttribute('data-page') === 'home';
  var sg = function (v) { return (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(2); };
  function hero(f) {
    if (!home || window.BM_HOME2 || document.querySelector('.mh')) return; /* Owner 25 Nov: the home preview has its own compact strip */
    var root = document.querySelector('[data-page-root] main') || document.querySelector('main');
    if (!root) return;
    var r = (f && f.record) || null, c = f && f.clv;
    var h = document.createElement('section'); h.className = 'mh'; h.setAttribute('aria-label', 'BetMeisters');
    var nx = ((f && f.next) || []).slice(0, 3), uk = function (iso) { try { return new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso)); } catch (e) { return ''; } };
    var esc = function (x) { return String(x == null ? '' : x).replace(/[&<>"]/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]; }); };
    var side = nx.length ? '<aside class="mh-next" aria-label="Next tips"><p class="mh-nk">Up next · free to read</p>' + nx.map(function (t) {
      return '<a class="mh-nt" href="/tips"><span class="mh-nm">' + uk(t.start) + ' UK · ' + esc(t.sport) + ' · ' + esc(t.who) + '</span><b>' + esc(t.sel) + ' <em>@ ' + Number(t.price).toFixed(2) + '</em></b><span class="mh-ne">' + esc(t.event) + (t.chance ? ' · our chance ' + Math.round(t.chance * 100) + '%' : '') + '</span></a>';
    }).join('') + '<a class="mh-all" href="/tips">All of today\'s tips →</a></aside>' : '';
    h.innerHTML = '<div class="in"><div class="mh-l"><h1>Every tip priced.<br><span>Every result kept.</span></h1>' +
      '<p>Our Meisters publish every tip before the start, with the price and the chance we give it. Winners and losers stay on the record. Pro tips are free for now. Founding offer from January: a one-off £1 gets you in as a founding member. Full prices from 1 April 2027.</p>' + '' +
      '<div class="acts"><a class="cta" href="/tips">See today\'s tips →</a><a class="cta2" href="/meisters">How the Meisters work</a></div>' +
      (r ? '<div class="st"><div><b class="' + (r.pts >= 0 ? 'g' : '') + '">' + sg(r.pts) + '</b><span>points, Active Meisters</span></div><div><b>' + (r.tips >= 1000 ? Number(r.tips).toLocaleString('en-GB') : r.tips) + '</b><span>settled tips, voids not counted</span></div><div><b>' + (r.roi >= 0 ? '+' : '−') + Math.abs(r.roi).toFixed(1) + '%</b><span>return on stakes</span></div>' +
        (c ? '<div><b>' + c.pct + '%</b><span>beat the closing price</span></div>' : '') + '</div>' : '') + '</div>' + side + '</div>';
    if (side) h.classList.add('has-next');
    root.insertBefore(h, root.firstChild);
  }
  function details() {
    Array.prototype.forEach.call(document.querySelectorAll('.htip'), function (t) {
      if (t.querySelector('.md-btn') || !t.querySelector('.htip-sm, .htip-pub')) return;
      var b = document.createElement('button'); b.type = 'button'; b.className = 'md-btn'; b.setAttribute('aria-expanded', 'false'); b.textContent = 'Details ▾';
      b.addEventListener('click', function () { var o = t.classList.toggle('md-open'); b.setAttribute('aria-expanded', o ? 'true' : 'false'); b.textContent = o ? 'Less ▴' : 'Details ▾'; });
      var cd = t.querySelector('.htip-cd') || t.querySelector('.htip-ln');
      if (cd && cd.parentNode === t) cd.insertAdjacentElement('afterend', b); else t.appendChild(b);
    });
  }
  /* Owner 23 Nov 17:44: long explainer boxes move to the bottom of the page (still visible, nothing hidden);
     a one-line pointer stays where the box was. Applies to the separate-record notes and the Meister change note. */
  function moveNotes() {
    var main = document.querySelector('[data-page-root] main') || document.querySelector('main');
    if (!main) return;
    Array.prototype.forEach.call(document.querySelectorAll('.ac-note, .change-note'), function (n) {
      if (n.getAttribute('data-moved')) return;
      n.setAttribute('data-moved', '1');
      var acca = /Acca Meister results/.test(n.textContent), combo = /Combo Meister results/.test(n.textContent);
      var box0 = document.getElementById('about-record');
      if (box0) { box0.appendChild(n); return; }
      var line = document.createElement('p'); line.className = 'mv-line';
      line.innerHTML = (acca || combo ? '<b>Separate record:</b> not part of the main BetMeisters totals. ' : '<b>Record notes:</b> how the Meister records changed. ') + '<a href="#about-record">Why ↓</a>';
      n.parentNode.insertBefore(line, n);
      var box = document.getElementById('about-record');
      if (!box) { box = document.createElement('section'); box.id = 'about-record'; box.className = 'mv-box'; box.innerHTML = '<h2 class="sec-title">About this record</h2>'; main.appendChild(box); }
      box.appendChild(n);
    });
  }
  moveNotes();
  new MutationObserver(function () { moveNotes(); }).observe(document.body, { childList: true, subtree: true });
  /* Owner 23 Nov 17:55: Tips and Results headers as big as the home hero on wide screens, with a side panel
     (Tips: next tips; Results: latest results). Phones unchanged. */
  function sidePanel(f) {
    var pg = document.body.getAttribute('data-page');
    if (pg !== 'results') return; /* Owner 23 Dec (draft): Tips has the Now board instead of a side panel */
    var head = document.querySelector('.page-head'), w = head && head.querySelector('.wrap');
    if (!w || head.querySelector('.ph-side')) return;
    var esc = function (x) { return String(x == null ? '' : x).replace(/[&<>"]/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]; }); };
    var uk = function (iso) { try { return new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso)); } catch (e) { return ''; } };
    var html = '';
    if (pg === 'tips') {
      var nx = ((f && f.next) || []).slice(0, 3); if (!nx.length) return;
      html = '<p class="mh-nk">Up next · free to read</p>' + nx.map(function (t) {
        return '<a class="mh-nt" href="#next"><span class="mh-nm">' + uk(t.start) + ' UK · ' + esc(t.sport) + ' · ' + esc(t.who) + '</span><b>' + esc(t.sel) + ' <em>@ ' + Number(t.price).toFixed(2) + '</em></b><span class="mh-ne">' + esc(t.event) + (t.chance ? ' · our chance ' + Math.round(t.chance * 100) + '%' : '') + '</span></a>';
      }).join('');
    } /* Owner 23 Dec (draft): Results drops the Latest results side panel (it is on the homepage); the week story leads the page instead */
    var side = document.createElement('aside'); side.className = 'mh-next ph-side'; side.innerHTML = html;
    var left = document.createElement('div'); left.className = 'ph-l';
    while (w.firstChild) left.appendChild(w.firstChild);
    if (pg === 'results' && f && f.record) {
      var r = f.record, c = f.clv, sgn = function (v) { return (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(2); };
      var st = document.createElement('div'); st.className = 'st ph-st';
      st.innerHTML = '<div><b class="' + (r.pts >= 0 ? 'g' : '') + '">' + sgn(r.pts) + '</b><span>points, Active Meisters</span></div><div><b>' + (r.tips >= 1000 ? Number(r.tips).toLocaleString('en-GB') : r.tips) + '</b><span>settled tips, voids not counted</span></div><div><b>' + (r.roi >= 0 ? '+' : '−') + Math.abs(r.roi).toFixed(1) + '%</b><span>return on stakes</span></div>' + (c ? '<div><b>' + c.pct + '%</b><span>beat the closing price</span></div>' : '');
      left.appendChild(st);
    }
    /* trust_2412 (approved Owner 24 Dec 01:37-01:39): all-in record line (computed live by app.js) and the CSV download, under the four figures */
    if (pg === 'results' && window.BM_ALLIN_LINE) left.insertAdjacentHTML('beforeend', window.BM_ALLIN_LINE(true, 'ai-head') + '<p class="ai-csv"><a href="/tips.csv" download>\u2193 Download every tip (CSV)</a><span>every settled tip since 5 Nov 2026 (no racing), updated after each settle</span></p>');
    w.appendChild(left); if (html) w.appendChild(side); head.classList.add('ph-big'); if (!html) head.classList.add('ph-solo');
  }
  if (/^(tips|results)$/.test(document.body.getAttribute('data-page') || '')) fetch('tips_feed.json', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(sidePanel).catch(function () { sidePanel(null); });
  /* Owner 23 Nov 17:58: a 'next step' link at the bottom of the three main pages (Home -> Tips -> Results -> Meisters) */
  (function nextStep() {
    var pg = document.body.getAttribute('data-page');
    var N = { home: ['/tips', 'See today\'s tips', 'Every open tip with its price, chance and edge.'],
      tips: ['/results', 'See how they did', 'Every result, winners and losers, on the record.'],
      results: ['/meisters', 'Meet the Meisters', 'Who picks the tips, and each Meister\'s own record.'] }[pg];
    var main = document.querySelector('[data-page-root] main') || document.querySelector('main');
    if (!N || !main || main.querySelector('.nx-step')) return;
    var a = document.createElement('a'); a.className = 'nx-step'; a.href = N[0];
    a.innerHTML = '<span class="nx-k">Next</span><b>' + N[1] + ' →</b><span class="nx-d">' + N[2] + '</span>';
    var box = document.getElementById('about-record'); if (box) main.insertBefore(a, box); else main.appendChild(a);
  })();
  if (home) fetch('tips_feed.json', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(hero).catch(function () { hero(null); });
  details();
  new MutationObserver(function () { details(); }).observe(document.body, { childList: true, subtree: true });
})();
/* ===== speed_2312 (approved 23 Dec 17:08): sign-up box for visitors not ready for Pro (Telegram channel; email only once a provider is chosen). Shared change. ===== */
(function signupBox() {
  var pg = document.body.getAttribute('data-page') || '';
  if (!/^(home|tips|results|performance|meisters|hub)$/.test(pg)) return;
  var TG = 'https://t.me/TheBetMeisters';
  /* Email stays off until the owner picks a provider: set window.BM_SIGNUP_ACTION to its form URL to show the email row. */
  var ACT = window.BM_SIGNUP_ACTION || '';
  var ICON = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M21.9 4.3 18.7 19.4c-.2 1-.9 1.3-1.8.8l-4.8-3.6-2.3 2.2c-.3.3-.5.5-1 .5l.3-4.9 8.9-8c.4-.3-.1-.5-.6-.2L6.4 13.1l-4.7-1.5c-1-.3-1-1 .2-1.5L20.5 3c.9-.3 1.6.2 1.4 1.3z"/></svg>';
  function email() {
    if (!ACT) return '';
    return '<form class="su-mail" action="' + ACT + '" method="post"><label for="su-e-' + pg + '">Or by email</label><div class="su-row"><input id="su-e-' + pg + '" type="email" name="email" required autocomplete="email" placeholder="you@example.com"><button type="submit">Sign me up</button></div><p class="su-small">' + ''  /* Owner 23 Dec 17:08: email row off, no placeholder text */ + '<a href="/privacy">Privacy policy</a></p></form>';
  }
  function box(kind) {
    var d = document.createElement('section'); d.className = 'su-box' + (kind === 'empty' ? ' su-empty' : ''); d.setAttribute('aria-label', 'Free tips on Telegram');
    d.innerHTML = '<div class="su-ic">' + ICON + '</div><div class="su-tx">' +
      (kind === 'empty' ? '<h3>Nothing open here right now</h3><p>New tips go out through the day, from 07:00 UK. Join the Telegram channel for each morning\'s card.</p>'
        : '<h3>Get the day\'s tips on Telegram</h3><p>One post each morning: today\'s tips card and yesterday\'s results, with a link to every tip. Free to join, leave any time.</p>') +
      '</div><a class="su-btn" href="' + TG + '" target="_blank" rel="noopener">Join on Telegram</a>' + email();
    if (/^\[/.test(ACT)) d.addEventListener('submit', function (e) { e.preventDefault(); var s = d.querySelector('.su-small'); if (s) s.textContent = 'Email sign-up is not switched on yet.'; });
    return d;
  }
  var main = document.querySelector('[data-page-root] main') || document.querySelector('main');
  if (main && !main.querySelector('.su-box:not(.su-empty)')) main.appendChild(box('foot'));
  var ot = document.getElementById('open-tips');
  if (pg === 'tips' && ot) {
    var sync = function () {
      var empty = ot.children.length === 1 && ot.firstElementChild.classList.contains('empty');
      var cur = ot.parentNode.querySelector('.su-empty'), foot = main && main.querySelector('.su-box:not(.su-empty)');
      if (empty && !cur) ot.parentNode.insertBefore(box('empty'), ot.nextSibling);
      if (!empty && cur) cur.remove();
      if (foot) foot.hidden = empty;
    };
    sync(); new MutationObserver(sync).observe(ot, { childList: true });
  }
})();
/* ===== end speed_2312 sign-up box ===== */
