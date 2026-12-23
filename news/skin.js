/* BetMeisters News inside betmeisters.com/news (Owner 23 Nov 16:08: one site, one look).
   Runs after app.js: swaps the old .news masthead and footer for the BetMeisters.com ones,
   keeps the news section menu as a slim bar under the main menu, and adds the review honesty note. */
(function () {
  if (window.__mxSkin) return; window.__mxSkin = 1;
  var page = document.body.getAttribute('data-page') || '';
  /* Owner 30 Nov: which section an article sits in (for the menu and the breadcrumb) */
  var mxArt = null; try { var _id = window.BMN_ID || (location.hash || '').slice(1); mxArt = ((window.BMN || {}).articles || []).filter(function (x) { return x.id === _id; })[0] || null; } catch (e) {}
  window.__mxGuide = !!(mxArt && mxArt.section === 'guides');
  /* Owner 30 Nov 10:59: same menu as the .com header */
  /* Owner 23 Dec 14:23 (draft): the same five groups as the .com menu (app.js GNAV); By sport = what we tip now */
  var G = [
    ["Tips", "/tips", [["Today's tips", "/tips"], ["__h__", "By sport"], ["Football", "/football-tips"], ["Basketball", "/basketball-tips"], ["NFL", "/nfl-tips"], ["Tennis", "/tennis-tips"], ["eSports", "/esports-tips"], ["__h__", "Tools"], ["Price charts", "/price-charts"], ["Value checker", "/value"]]],
    ["Results", "/results", [["Results & record", "/results"], ["Performance", "/performance"]]],
    ["Meisters", "/meisters", [["All Meisters", "/meisters"], ["Number Cruncher", "/meisters#cruncher"], ["Doubles Meister", "/meisters#combo"], ["Retired Meisters", "/meisters#retired"], ["How we price a tip", "/article-price-first"]]],
    ["News & guides", "/news/", [["Latest news", "/news/"], ["Match previews", "/news/previews.html"], ["Betting guides", "/news/guides.html"], ["Industry news", "/news/news.html"], ["Fantasy Premier League", "/news/fpl.html"], ["__h__", "Bookmakers"], ["Bookmaker reviews", "/news/bookie-reviews.html"], ["Best odds index", "/news/which-uk-bookmaker-has-the-best-odds.html"]]],
    ["About", "/news/about.html", [["About us", "/news/about.html"], ["How we score reviews", "/news/how-we-score.html"], ["Safer gambling", "/news/safer-gambling.html"], ["Privacy and cookies", "/privacy"]]]];
  var mxAbout = /^(how-we-score)$/.test(page) || /\/news\/(about|safer-gambling|how-we-score)\.html$/.test(location.pathname);
  var nav = G.map(function (g) {
    var on = mxAbout ? g[0] === 'About' : g[0] === 'News & guides';
    return '<span class="mx-gn"' + (on ? ' data-open="true"' : '') + '><a class="mx-top" href="' + g[1] + '"' + (on ? ' aria-current="page"' : '') + '>' + g[0] + ' <span class="mx-c" aria-hidden="true">▾</span></a><span class="mx-menu">' +
      g[2].map(function (c) { return c[0] === '__h__' ? '<span class="mx-mh">' + c[1] + '</span>' : '<a href="' + c[1] + '">' + c[0] + '</a>'; }).join('') + '</span></span>';
  }).join('');
  function mxBand(keep) {
    /* Owner 23 Nov 17:40: News gets a proper section band like Tips/Results (big on section pages, slim on articles) */
    var big = /^(home|news|previews|reviews|fpl|section|bonuses)$/.test(page);
    var T = { home: ['BetMeisters <span>News</span>', 'Previews, news, guides and honest bookmaker reviews, with the real chances behind the prices.'],
      news: ['Industry <span>news</span>', 'Betting and sports industry news, with the numbers behind each story.'],
      previews: ['Match <span>previews</span>', 'Football and other sports, with fair chances from the sharp market.'],
      reviews: ['Bookmaker <span>reviews</span>', 'Scored on a published method. No score is for sale.'],
      fpl: ['Fantasy <span>Premier League</span>', 'Deadlines, chips, captains and transfers, with the market behind every call.'],
      section: ['Betting <span>guides</span>', 'Plain-English guides: odds, margins, handicaps, each way and more.'],
      bonuses: ['BetMeisters <span>News</span>', ''] };
    /* Owner 24 Nov 15:32: online casino section (casino news + casino reviews pages) */
    var bid = window.BMN_ID || (location.hash || '').slice(1);
    if (page === 'reviews' && bid === 'casino') T.reviews = ['Online casino <span>reviews</span>', 'UK-licensed casinos scored on a published method. No score is for sale.'];
    else if (page === 'reviews' && bid !== 'bookies') T.reviews = ['Bookmaker <span>reviews</span>', 'Scored on a published method. No score is for sale.'];
    if (page === 'news' && bid === 'online-casino') T.news = ['Online casino <span>news</span>', 'Online casino, slots and live casino news for UK players, from primary sources.'];
    var isCas = false; try { var _o = ((window.BMN || {}).operators || []).filter(function (x) { return x.id === bid; })[0]; isCas = !!(_o && (_o.tags || [])[0] === 'Online casino'); } catch (e) {}
    var t = T[page] || ['BetMeisters <span>News</span>', ''];
    var kick = { article: 'BetMeisters News', review: isCas ? 'Casino review' : 'Bookmaker review', plain: 'BetMeisters News' }[page] || 'BetMeisters News';
    /* Owner 30 Nov 10:59: articles and reviews get a one-line breadcrumb, not a second menu band */
    if (!big) {
      var SEC = { previews: ['Previews', '/news/previews.html'], guides: ['Guides', '/news/guides.html'], news: ['Industry news', '/news/news.html'], fpl: ['Fantasy Premier League', '/news/fpl.html'] };
      var cr = page === 'review' ? [['Reviews', '/news/bookie-reviews.html']] : (page === 'how-we-score' ? [['Reviews', '/news/bookie-reviews.html']] :
        (mxArt && mxArt.section === 'guides') ? [['Guides', '/news/guides.html']] : [['News', '/news/']].concat(mxArt && SEC[mxArt.section] ? [SEC[mxArt.section]] : []));
      return '<nav class="mx-crumb" aria-label="Breadcrumb"><div class="mx-wrap"><a href="/">Home</a>' + cr.map(function (c) { return '<span aria-hidden="true">›</span><a href="' + c[1] + '">' + c[0] + '</a>'; }).join('') + '</div></nav>';
    }
    return '<div class="mx-band' + (big ? '' : ' slim') + '"><div class="mx-wrap">' +
      (big ? (page === 'home' ? '' : '<p class="mx-k">BetMeisters News</p>') + '<h1 class="mx-h">' + t[0] + '</h1>' + (t[1] ? '<p class="mx-d">' + t[1] + '</p>' : '') : '<p class="mx-k">' + kick + '</p>') +
      (keep ? '<div class="mx-tabs">' + keep + '</div>' : '') + '</div></div>';
  }
  /* Owner 23 Nov 17:46: Reviews last everywhere for now (thin, no affiliate deals yet); traffic comes through the news */
  (function () {
    var nav = document.querySelector('#hdr nav.sections');
    if (nav) { var r = Array.prototype.filter.call(nav.children, function (c) { var a = c.matches('a') ? c : c.querySelector('a'); return a && /reviews\.html/.test(a.getAttribute('href') || ''); })[0]; if (r) nav.appendChild(r); }
    if (page === 'home') {
      var main = document.getElementById('main'), hs = main ? main.querySelectorAll('.sec-h') : [];
      Array.prototype.forEach.call(hs, function (h) {
        if (!/^\s*Reviews/.test(h.textContent)) return;
        var group = [h], n = h.nextElementSibling;
        while (n && !n.classList.contains('sec-h') && !n.classList.contains('signup')) { group.push(n); n = n.nextElementSibling; }
        group.forEach(function (g) { main.appendChild(g); });
      });
    }
  })();
  /* Owner 23 Nov 18:18: news util bar matches .com (odds switch, same saved setting as the tips pages) */
  var mxOdds = 'dec'; try { mxOdds = localStorage.getItem('bm-odds2') || 'dec'; } catch (e) {}
  var hdr = document.getElementById('hdr');
  var secNav = hdr && hdr.querySelector('nav.sections');
  if (hdr) {
    var keep = secNav ? secNav.outerHTML : '';
    hdr.innerHTML = '<div class="mx-util"><div class="mx-wrap"><span class="mx-ut"><span class="mx-uf">Pro tips free until 1 Jan 2027</span><span class="mx-ud"> · </span><span class="mx-ur">18+ only · Bet responsibly</span></span><span class="mx-odds"><span class="mx-ol">Odds</span><span class="mx-seg" role="group" aria-label="Odds format">' + [['dec','Decimal'],['frac','Fractional'],['us','US']].map(function (o) { return '<button type="button" data-mxodds="' + o[0] + '" aria-pressed="' + (o[0] === mxOdds ? 'true' : 'false') + '"><span class="l">' + o[1] + '</span><span class="s">' + ({dec:'Dec',frac:'Frac',us:'US'})[o[0]] + '</span></button>'; }).join('') + '</span></span></div></div>' +
      '<header class="mx-mast" id="mx-mast"><div class="mx-wrap"><a class="mx-brand" href="/" aria-label="BetMeisters home"><img src="/favicon.svg" alt="" width="34" height="38"><span><b>BET</b>MEISTERS</span></a>' +
      '<button type="button" class="mx-btn" aria-expanded="false" aria-controls="mx-nav" aria-label="Menu"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button>' +
      '<nav class="mx-nav" id="mx-nav" aria-label="Main"><div class="pm"><a class="pm-quick" href="/tips">Today\'s tips \u2192</a><details class="pm-g"><summary>Tips by sport <span class="pm-c" aria-hidden="true">\u203a</span></summary><div class="pm-sp"><a href="/football-tips">Football</a><a href="/basketball-tips">Basketball</a><a href="/nfl-tips">NFL</a><a href="/tennis-tips">Tennis</a><a href="/esports-tips">eSports</a></div></details><a href="/results">Results &amp; record</a><a href="/meisters">The Meisters</a><a href="/news/" aria-current="page">News &amp; guides</a><a href="/performance">Performance</a><details class="pm-g pm-more"><summary>More <span class="pm-c" aria-hidden="true">\u203a</span></summary><div class="pm-ml"><a href="/news/about.html">About us</a><a href="/news/bookie-reviews.html">Bookmaker reviews</a><a href="/news/which-uk-bookmaker-has-the-best-odds.html">Best odds index</a><a href="/news/how-we-score.html">How we score reviews</a><a href="/price-charts">Price charts</a><a href="/value">Value checker</a><a href="/article-price-first">How we price a tip</a><a href="/news/safer-gambling.html">Safer gambling</a><a href="/privacy">Privacy and cookies</a></div></details></div>' + nav + '</nav></div></header>' +
      mxBand(keep);
    var b = hdr.querySelector('.mx-btn'), m = hdr.querySelector('.mx-mast');
    Array.prototype.forEach.call(hdr.querySelectorAll('[data-mxodds]'), function (x) { x.addEventListener('click', function () { mxOdds = x.getAttribute('data-mxodds'); try { localStorage.setItem('bm-odds2', mxOdds); } catch (e) {} Array.prototype.forEach.call(hdr.querySelectorAll('[data-mxodds]'), function (y) { y.setAttribute('aria-pressed', y === x ? 'true' : 'false'); }); }); });
    if (b) b.addEventListener('click', function () { var o = m.getAttribute('data-open') === 'true'; m.setAttribute('data-open', String(!o)); b.setAttribute('aria-expanded', String(!o)); });
    /* Owner 26 Nov 13:21: mobile menu groups collapsed; tap a heading to open it */
    [].forEach.call(document.querySelectorAll('.mx-top'), function (a) { a.setAttribute('aria-expanded', a.parentNode.getAttribute('data-open') === 'true' ? 'true' : 'false'); a.addEventListener('click', function (e) {
      if (!window.matchMedia('(max-width: 900px)').matches) return;
      e.preventDefault(); var g = a.parentNode, o = g.getAttribute('data-open') === 'true';
      [].forEach.call(document.querySelectorAll('.mx-gn'), function (x) { x.removeAttribute('data-open'); var t = x.querySelector('.mx-top'); if (t) t.setAttribute('aria-expanded', 'false'); });
      if (!o) { g.setAttribute('data-open', 'true'); a.setAttribute('aria-expanded', 'true'); } }); });
  }
  var ftr = document.getElementById('ftr');
  if (ftr) ftr.innerHTML = '<footer class="mx-foot"><div class="mx-wrap"><div class="mx-fcols">' +
    '<div><a class="mx-brand" href="/"><img src="/favicon.svg" alt="" width="30" height="34"><span><b>BET</b>MEISTERS</span></a><p>Independent tips from our Meisters, every one priced and kept on the record, plus news, previews, guides and bookmaker reviews. We are not a bookmaker and take no bets.</p><p>Contact: tom@betmeisters.com</p><div class="foot-follow"><span>Follow us</span><a href="https://x.com/TheBetMeisters" target="_blank" rel="noopener" aria-label="BetMeisters on X"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M18.9 2H22l-6.8 7.8L23 22h-6.2l-4.8-6.3L6.4 22H3.3l7.3-8.3L1 2h6.3l4.4 5.8L18.9 2zm-1.1 18h1.7L6.3 3.9H4.5L17.8 20z"/></svg><b>X</b></a><a href="https://www.youtube.com/channel/UCr1opmSykVQ3hsCgVbYBMqA" target="_blank" rel="noopener" aria-label="BetMeisters on YouTube"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M23 7.2a3 3 0 0 0-2.1-2.1C19 4.6 12 4.6 12 4.6s-7 0-8.9.5A3 3 0 0 0 1 7.2 31 31 0 0 0 .5 12a31 31 0 0 0 .5 4.8 3 3 0 0 0 2.1 2.1c1.9.5 8.9.5 8.9.5s7 0 8.9-.5a3 3 0 0 0 2.1-2.1 31 31 0 0 0 .5-4.8 31 31 0 0 0-.5-4.8zM9.7 15.1V8.9l5.8 3.1-5.8 3.1z"/></svg><b>YouTube</b></a><a href="https://www.facebook.com/TheBetMeisters" target="_blank" rel="noopener" aria-label="BetMeisters on Facebook"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M24 12a12 12 0 1 0-13.9 11.9v-8.4H7.1V12h3V9.4c0-3 1.8-4.7 4.5-4.7 1.3 0 2.7.2 2.7.2v2.9h-1.5c-1.5 0-2 .9-2 1.9V12h3.4l-.5 3.5h-2.9v8.4A12 12 0 0 0 24 12z"/></svg><b>Facebook</b></a><a href="https://t.me/TheBetMeisters" target="_blank" rel="noopener" aria-label="BetMeisters on Telegram"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M12 0a12 12 0 1 0 0 24 12 12 0 0 0 0-24zm5.6 8.2-1.9 9c-.1.6-.5.8-1 .5l-2.9-2.1-1.4 1.3c-.2.2-.3.3-.6.3l.2-3 5.4-4.9c.2-.2-.1-.3-.4-.1l-6.7 4.2-2.9-.9c-.6-.2-.6-.6.1-.9l11.3-4.4c.5-.2 1 .1.8.9z"/></svg><b>Telegram</b></a></div></div>' +
    /* Owner 23 Dec 14:23 (draft): footer columns = the menu groups */
    '<div><h4>Tips</h4><a href="/tips">Today\'s tips</a><a href="/football-tips">Football</a><a href="/basketball-tips">Basketball</a><a href="/nfl-tips">NFL</a><a href="/tennis-tips">Tennis</a><a href="/esports-tips">eSports</a><a href="/price-charts">Price charts</a><a href="/value">Value checker</a></div>' +
    '<div><h4>Results</h4><a href="/results">Results & record</a><a href="/performance">Performance</a></div>' +
    '<div><h4>Meisters</h4><a href="/meisters">All Meisters</a><a href="/meisters#cruncher">Number Cruncher</a><a href="/meisters#combo">Doubles Meister</a><a href="/meisters#retired">Retired Meisters</a><a href="/article-price-first">How we price a tip</a></div>' +
    '<div><h4>News &amp; guides</h4><a href="/news/">Latest news</a><a href="/news/previews.html">Match previews</a><a href="/news/guides.html">Betting guides</a><a href="/news/news.html">Industry news</a><a href="/news/fpl.html">Fantasy Premier League</a><a href="/news/bookie-reviews.html">Bookmaker reviews</a><a href="/news/which-uk-bookmaker-has-the-best-odds.html">Best odds index</a></div>' +
    '<div><h4>About</h4><a href="/news/about.html">About us</a><a href="/news/how-we-score.html">How we score reviews</a><a href="/news/safer-gambling.html">Safer gambling</a><a href="/privacy">Privacy and cookies</a><a href="#" onclick="window.bmCookies&&window.bmCookies();return false">Cookie settings</a><a href="mailto:tom@betmeisters.com">Contact us</a></div></div>' +
    '<p class="mx-honest"><b>No tip is sold.</b> Every tip comes from the numbers (our Meisters) and is only published when the price has an edge. <b>No review score is for sale.</b></p>' +
    '<div class="mx-rg"><span class="mx-age">18+</span><p>Only bet what you can afford to lose. Tips are opinions, not guarantees. Free, confidential help: <a href="https://www.gambleaware.org" rel="noopener">GambleAware.org</a> or the National Gambling Helpline on 0808 8020 133 (UK); 1-800-GAMBLER (US).</p></div>' +
    '<p class="mx-small">© 2026 BetMeisters. Times are UK time unless stated.</p></div></footer>';
  if (/^(review|reviews|how-we-score)$/.test(page)) {
    var main = document.getElementById('main');
    if (main && !main.querySelector('.mx-note')) { var n = document.createElement('p'); n.className = 'mx-note';
      n.innerHTML = '<b>No score is for sale.</b> We have no affiliate deals at present. If we ever earn commission from an operator, its review will say so, and the score will still come only from our published checks.';
      main.insertBefore(n, main.firstChild); }
    /* Owner 23 Nov 17:50 + 18:33 sweep: explanation boxes go to the bottom of the page; a one-line pointer stays at the top */
    if (main && !document.getElementById('about-review')) {
      var boxes = Array.prototype.slice.call(main.querySelectorAll('.mx-note, .desk-note'));
      if (boxes.length) {
        var sec = document.createElement('section'); sec.id = 'about-review'; sec.className = 'mx-about';
        sec.innerHTML = '<h2>About this ' + (page === 'review' ? 'review' : 'page') + '</h2>';
        boxes.forEach(function (x) { sec.appendChild(x); });
        var host = main.querySelector('.page') || main; host.appendChild(sec);
        var line = document.createElement('p'); line.className = 'mx-line';
        line.innerHTML = (page === 'review' ? 'Desk review · ' : '') + 'No score is for sale · <a href="#about-review">how we did this ↓</a>';
        var h1 = main.querySelector('h1'); if (h1 && h1.parentNode) h1.parentNode.insertBefore(line, h1); else main.insertBefore(line, main.firstChild);
      }
    }
  }

  /* Owner 30 Nov 10:59 (site review 5-6): easier reading on articles and reviews.
     Contents list (sticky on desktop, tap-to-open on phones), FAQs as tap-to-open questions with FAQPage data,
     breadcrumb data, a quick-facts box on reviews. Runs once (the prerender bakes it into the HTML). */
  (function () {
    if (!/^(article|review)$/.test(page)) return;
    var art = document.querySelector('#main article.art'); if (!art || art.getAttribute('data-mx') === '1') return;
    art.setAttribute('data-mx', '1');
    /* reviews: the body's sections are peers, so every section heading becomes an H2 (one H1, then H2s) */
    if (page === 'review') [].slice.call(art.querySelectorAll('.body h3, h3.rev-h')).forEach(function (h) { var n = document.createElement('h2'); n.className = h.className || 'rev-h'; n.innerHTML = h.innerHTML; if (h.id) n.id = h.id; h.parentNode.replaceChild(n, h); });
    var slug = function (t) { return t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60); };
    var heads = [].slice.call(art.querySelectorAll(page === 'review' ? '.body h2, h2.rev-h' : '.body h2'));
    var used = {};
    heads.forEach(function (h) { if (!h.id) { var id = slug(h.textContent) || 'part'; while (used[id]) id += '-2'; h.id = id; } used[h.id] = 1; });
    /* FAQs: a heading called FAQs / Common questions, then <p><b>Question?</b> answer</p> lines */
    var faq = [];
    heads.forEach(function (h) {
      if (!/^(faqs?|common questions|frequently asked)/i.test(h.textContent.trim())) return;
      var n = h.nextElementSibling;
      while (n && n.tagName === 'P') {
        var b = n.firstElementChild, nx = n.nextElementSibling;
        if (b && b.tagName === 'B' && /\?\s*$/.test(b.textContent) && n.firstChild === b) {
          var q = b.textContent.trim(); n.removeChild(b); var a = n.innerHTML.replace(/^\s+/, '');
          var d = document.createElement('details'); d.className = 'mx-faq';
          d.innerHTML = '<summary>' + q.replace(/</g, '&lt;') + '</summary><div class="mx-faq-a"><p>' + a + '</p></div>';
          n.parentNode.replaceChild(d, n); faq.push([q, d.querySelector('.mx-faq-a').textContent.trim()]);
        } else if (!b) { break; }
        n = nx;
      }
    });
    var ld = function (id, obj) { if (document.getElementById(id)) return; var s = document.createElement('script'); s.type = 'application/ld+json'; s.id = id; s.textContent = JSON.stringify(obj); document.head.appendChild(s); };
    if (faq.length) ld('mx-ld-faq', { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map(function (x) { return { '@type': 'Question', name: x[0], acceptedAnswer: { '@type': 'Answer', text: x[1] } }; }) });
    var crumbs = [].slice.call(document.querySelectorAll('.mx-crumb a'));
    var title = (art.querySelector('h1') || {}).textContent || document.title;
    if (crumbs.length) ld('mx-ld-crumb', { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: crumbs.map(function (a, i) { return { '@type': 'ListItem', position: i + 1, name: a.textContent, item: 'https://betmeisters.com' + a.getAttribute('href') }; }).concat([{ '@type': 'ListItem', position: crumbs.length + 1, name: title.trim() }]) });
    /* Quick facts on reviews */
    if (page === 'review') {
      var o = null; try { o = ((window.BMN || {}).operators || []).filter(function (x) { return x.id === (window.BMN_ID || (location.hash || '').slice(1)); })[0]; } catch (e) {}
      var top = art.querySelector('.rev-top');
      if (o && top && !art.querySelector('.mx-facts')) {
        var sc = o.score != null ? o.score : o.provisional;
        var F = [['Our score', sc != null ? sc.toFixed(1) + ' out of 10' + (o.desk ? ' (desk review)' : '') : 'Not yet scored'],
          ['Licence', (o.licences || []).map(function (l) { return l.reg; }).filter(function (v, i, A) { return A.indexOf(v) === i; }).join(', ') || 'See below'],
          ['Accepts', o.allowed || 'See below'],
          ['Main product', (o.mainProduct || 'Sportsbook') + ' (this review covers sports betting only)'],
          ['Last checked', o.deskChecked || o.checked || ''],
          ['Commission', 'None. No operator pays BetMeisters']].filter(function (x) { return x[1]; });
        var box = document.createElement('div'); box.className = 'mx-facts';
        box.innerHTML = '<h2 class="mx-facts-h">Quick facts</h2><dl>' + F.map(function (x) { return '<div><dt>' + x[0] + '</dt><dd>' + String(x[1]).replace(/</g, '&lt;') + '</dd></div>'; }).join('') + '</dl>';
        top.parentNode.insertBefore(box, top.nextSibling);
      }
    }
    /* Contents list */
    var list = heads.filter(function (h) { var t = h.textContent.trim(); return t.length > 2 && !/^not so good$/i.test(t); });
    if (list.length >= 4) {
      var items = list.map(function (h) { return '<li><a href="#' + h.id + '">' + h.textContent.trim().replace(/</g, '&lt;') + '</a></li>'; }).join('');
      var wrap = document.createElement('div'); wrap.className = 'mx-read';
      art.parentNode.insertBefore(wrap, art); wrap.appendChild(art);
      var side = document.createElement('aside'); side.className = 'mx-toc'; side.setAttribute('aria-label', 'On this page');
      side.innerHTML = '<p class="mx-toc-h">On this page</p><ol>' + items + '</ol>';
      wrap.appendChild(side);
      var mob = document.createElement('details'); mob.className = 'mx-toc-m';
      mob.innerHTML = '<summary>On this page (' + list.length + ' sections)</summary><ol>' + items + '</ol>';
      var first = art.querySelector('.body') || art.querySelector('.bars');
      var anchor = page === 'review' ? (art.querySelector('.mx-facts') || art.querySelector('.rev-top')) : null;
      if (anchor) anchor.parentNode.insertBefore(mob, anchor.nextSibling); else if (first) first.parentNode.insertBefore(mob, first);
    }
  })();
  /* live: highlight the section in view */
  (function () {
    var links = [].slice.call(document.querySelectorAll('.mx-toc a')); if (!links.length || !('IntersectionObserver' in window)) return;
    var map = {}; links.forEach(function (a) { map[a.getAttribute('href').slice(1)] = a; });
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { links.forEach(function (a) { a.classList.remove('on'); }); var a = map[e.target.id]; if (a) a.classList.add('on'); } }); }, { rootMargin: '0px 0px -70% 0px' });
    Object.keys(map).forEach(function (id) { var h = document.getElementById(id); if (h) io.observe(h); });
  })();
})();
