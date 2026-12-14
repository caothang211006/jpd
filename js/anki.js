/* Giao diện Ôn Anki (ôn lặp ngắt quãng 2 chiều).
     #/anki                 danh sách deck
     #/anki/<deck>          bộ lọc, bắt đầu ôn, thẻ đã bỏ
     #/anki/<deck>/study    màn ôn (hết thẻ thì hiện màn kết thúc)
     #/anki/settings        giới hạn mỗi ngày, dung lượng, sao lưu
   Thuật toán: js/srs.js · deck + mặt thẻ: js/decks.js · senses: data/anki-senses.js.
   Lưu trữ (không đụng khóa cũ): jpd.srs.v1 (tiến độ), jpd.srs.settings.v1,
   jpd.srs.filters.v1. Ghi sau mỗi lần trả lời; lỗi quota thì hiện cảnh báo. */
(function () {
  'use strict';
  window.Views = window.Views || {};

  var KEY_P = 'jpd.srs.v1', KEY_S = 'jpd.srs.settings.v1', KEY_F = 'jpd.srs.filters.v1';
  var QUOTA = 5000000;
  var DEFAULTS = { deckNew: 20, deckRev: 200, totalNew: 50, totalRev: 500 };

  var progress = readJSON(KEY_P) || SRS.emptyProgress();
  if (!progress.cards) progress.cards = {};
  var settings = merge(DEFAULTS, readJSON(KEY_S) || {});
  var filters = readJSON(KEY_F) || { v: 1, decks: {} };
  if (!filters.decks) filters.decks = {};
  var storageFull = false;

  var results = {};                     // deck id -> kết quả source (dựng một lần, giữ trong bộ nhớ trang)
  var booksWait = null, booksReady = false;
  var lazyQueue = [], lazyRunning = null, lazyWait = {};   // deck tải theo yêu cầu (CSV): tuần tự
  var seq = 0;                          // mỗi lần vẽ trang tăng; callback cũ tự bỏ
  var activeKey = null;                 // listener bàn phím của màn ôn
  var undo = null, undoDeck = null;     // ngăn hoàn tác của phiên ôn hiện tại
  var pendingImport = null;

  /* ------------------------------------------------------------ lưu trữ */
  function readJSON(k) { try { var r = localStorage.getItem(k); return r ? JSON.parse(r) : null; } catch (e) { return null; } }
  function writeJSON(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); return true; }
    catch (e) { storageFull = true; showWarn(); return false; }
  }
  function saveProgress() { progress.v = 1; return writeJSON(KEY_P, progress); }
  function saveSettings() { settings.v = 1; return writeJSON(KEY_S, settings); }
  function saveFilters() { filters.v = 1; return writeJSON(KEY_F, filters); }
  function merge(a, b) { var o = {}, k; for (k in a) o[k] = a[k]; for (k in b) o[k] = b[k]; return o; }
  function limits() {
    return { deckNew: num(settings.deckNew, 20), deckRev: num(settings.deckRev, 200),
             totalNew: num(settings.totalNew, 50), totalRev: num(settings.totalRev, 500) };
  }
  function num(x, d) { x = parseInt(x, 10); return isFinite(x) && x >= 0 ? x : d; }
  function usage() {
    var n = 0;
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && k.indexOf('jpd.srs.') === 0) n += k.length + (localStorage.getItem(k) || '').length;
      }
    } catch (e) {}
    return n;
  }
  var WARN = 'Bộ nhớ trình duyệt đầy, tiến độ vừa rồi chưa được lưu. Hãy xuất sao lưu ở trang Cài đặt.';
  function warnHtml() { return '<div class="anki-warn" id="ankiWarn"' + (storageFull ? '' : ' hidden') + '>' + esc(WARN) + '</div>'; }
  function showWarn() { var el = document.getElementById('ankiWarn'); if (el) el.hidden = false; }

  /* -------------------------------------------------------------- deck */
  function deckEnv() {
    return { books: JPD.books, senses: window.ANKI_SENSES || [], loadLessons: window.loadLessons,
             protocol: location.protocol, fetchText: fetchText };
  }
  function fetchText(url, cb) {
    var called = false;
    function once(e, st, t) { if (!called) { called = true; cb(e, st, t); } }
    if (!window.fetch) { once(new Error('no fetch')); return; }
    fetch(url, { cache: 'no-cache' })
      .then(function (r) { return r.text().then(function (t) { once(null, r.status, t); }); })
      .catch(function (e) { once(e); });
  }
  /* Deck sách (cần 30 bài): dựng cùng lúc một lần. */
  function ensureBooks(cb) {
    if (booksReady) { cb(); return; }
    if (booksWait) { booksWait.push(cb); return; }
    booksWait = [cb];
    var decks = JPDDecks.list().filter(function (d) { return !d.lazy; }), left = decks.length;
    if (!left) { booksReady = true; booksWait.forEach(function (f) { f(); }); booksWait = null; return; }
    decks.forEach(function (d) {
      JPDDecks.load(d, deckEnv(), function (res) {
        results[d.id] = res;
        if (--left === 0) { booksReady = true; var w = booksWait; booksWait = null; w.forEach(function (f) { f(); }); }
      });
    });
  }
  /* Deck tải theo yêu cầu (lazy, VD CSV N5–N1): một file một lúc; mở deck thì
     deck đó được đưa lên đầu hàng. */
  function requestLazy(decl, first, cb) {
    if (results[decl.id]) { if (cb) cb(); return; }
    (lazyWait[decl.id] = lazyWait[decl.id] || []).push(cb || function () {});
    if (lazyRunning === decl.id) return;
    var at = lazyQueue.indexOf(decl.id);
    if (at >= 0) { if (!first) return; lazyQueue.splice(at, 1); }
    if (first) lazyQueue.unshift(decl.id); else lazyQueue.push(decl.id);
    pump();
  }
  function pump() {
    if (lazyRunning || !lazyQueue.length) return;
    var id = lazyRunning = lazyQueue.shift(), decl = JPDDecks.get(id);
    JPDDecks.load(decl, deckEnv(), function (res) {
      results[id] = res; lazyRunning = null;
      var w = lazyWait[id] || []; delete lazyWait[id];
      w.forEach(function (f) { f(); });
      pump();
    });
  }
  function ensureDeck(decl, cb) { if (decl.lazy) requestLazy(decl, true, cb); else ensureBooks(cb); }
  function deckFilter(id) { return filters.decks[id] || { lessons: [], kata: false }; }
  function deckCards(decl) {
    var r = results[decl.id];
    return r && r.status === 'ok' ? JPDDecks.filterCards(decl, r.cards, deckFilter(decl.id)) : [];
  }
  function lessonText(card) {
    var id = (card.lessons || [])[0], m = id && JPD.meta(id);
    if (!m) return card.line ? 'dòng ' + card.line : '';
    return bookLabel(m.book) + ' · Bài ' + m.lesson.n + (card.lessons.length > 1 ? ' (+' + (card.lessons.length - 1) + ' bài)' : '');
  }

  /* ------------------------------------------------------------ mặt thẻ */
  /* Render mô hình của JPDDecks.buildFace thành HTML, cùng lớp CSS với
     flashcard gốc (js/flash.js: kanjiFaces, vocabFaces, compoundFaces). */
  function labelled(label, html) { return '<div class="kv-label">' + label + '</div>' + html; }
  function renderPart(f, part) {
    switch (part) {
      case 'jp':
        return '<div class="big jp">' + esc(f.reading || f.word) + '</div>' +
               (f.hasKanji ? '<div class="kana jp">' + esc(f.word) + '</div>' : '');
      case 'word': return '<div class="big jp">' + esc(f.word) + '</div>';
      case 'reading': return '<div class="kana jp">' + esc(f.reading) + '</div>';
      case 'kanji': return '<div class="big jp kanji-solo">' + esc(f.word) + '</div>';
      case 'onkun': return '<div class="onkun jp">' + esc(f.onkun) + '</div>';
      case 'vi':
        var mean = '<div class="mean-big">' + vtMeaning({ vt: f.vt }, f.meaning) + '</div>';
        return f.hv ? labelled('Âm Hán Việt', '<div class="mean-big hanviet">' + esc(f.hv) + '</div>') +
                      labelled('Nghĩa tiếng Việt', mean) : mean;
      case 'exJp': return '<div class="card-ex">' + esc(f.exJp) + '</div>';
      case 'exVi': return '<div class="card-ex-vi">VD: ' + esc(f.exVi) + '</div>';
      case 'tag': return '<div class="card-tag">' + esc(f.tag) + '</div>';
      case 'note': return '<div class="anki-note">' + esc(f.note) + '</div>';
      // kanji đơn (Prompt 3): "HÁN VIỆT: nghĩa" · "On: … / Kun: …" · từ ghép "学生(がくせい), …"
      case 'hvMean':
        return '<div class="anki-hvmean">' + (f.hv ? '<span class="hanviet">' + esc(f.hv) + '</span>' + (f.meaning ? ': ' : '') : '') +
               esc(f.meaning) + '</div>';
      case 'onkunLine':
        return '<div class="anki-onkun jp">' + [f.on ? 'On: ' + esc(f.on) : '', f.kun ? 'Kun: ' + esc(f.kun) : '']
                 .filter(Boolean).join(' / ') + '</div>';
      case 'compsLine':
        return '<div class="anki-comps jp">' + f.comps.map(function (c) {
          return esc(c.w) + (c.k ? '(' + esc(c.k) + ')' : '');
        }).join(', ') + '</div>';
      // từ ghép: nghĩa trơn + dòng Hán Việt tách theo chữ "大 (ĐẠI) + 学 (HỌC)"
      case 'mean': return '<div class="mean-big">' + esc(f.meaning) + '</div>';
      case 'hvLine':
        return '<div class="anki-hvsplit">' + (f.hvParts ? f.hvParts.map(function (p) {
          return '<span class="jp">' + esc(p.c) + '</span> (' + esc(p.hv) + ')';
        }).join(' + ') : esc(f.hv)) + '</div>';
    }
    return '';
  }
  function renderFace(f, side) { return f[side].map(function (p) { return renderPart(f, p); }).join(''); }
  window.AnkiFace = { render: renderFace };

  /* ------------------------------------------------------------ router */
  window.Views.anki = function (root, parts) {
    var token = ++seq;
    if (activeKey) { document.removeEventListener('keydown', activeKey); activeKey = null; }
    if (parts[0] === 'settings') { renderSettings(root); return; }
    root.innerHTML = '<div class="empty">Đang tải…</div>';
    if (!parts.length) {
      ensureBooks(function () {
        if (token !== seq) return;               // đã sang trang khác
        renderList(root);
        // deck tải theo yêu cầu: tải nền lần lượt, xong cái nào cập nhật danh sách
        JPDDecks.list().forEach(function (d) {
          if (d.lazy && !results[d.id]) requestLazy(d, false, function () { if (token === seq) renderList(root); });
        });
      });
      return;
    }
    var decl = JPDDecks.get(parts[0]);
    if (!decl) { go('#/anki'); return; }
    ensureDeck(decl, function () {
      if (token !== seq) return;
      if (parts[1] === 'study') renderStudy(root, decl);
      else renderDeck(root, decl);
    });
  };

  function head(title, sub) {
    return '<h1>' + esc(title) + '</h1>' + (sub ? '<p class="sub">' + sub + '</p>' : '') + warnHtml();
  }

  /* ------------------------------------------------------ danh sách deck */
  function renderList(root) {
    undo = null;
    var now = Date.now(), groups = [], byGroup = {};
    JPDDecks.list().forEach(function (d) {
      if (!byGroup[d.group]) { byGroup[d.group] = []; groups.push(d.group); }
      byGroup[d.group].push(d);
    });
    var h = head('Ôn Anki', 'Ôn lặp ngắt quãng hai chiều (Nhật → Việt, Việt → Nhật). Tiến độ dùng chung giữa các deck cùng loại.') +
      '<div class="toolbar"><a class="btn" href="#/anki/settings">Cài đặt và sao lưu</a></div>';
    groups.forEach(function (g) {
      h += '<h2 class="anki-group">' + esc(g) + '</h2><div class="anki-decks">';
      byGroup[g].forEach(function (d) {
        var row = results[d.id] ? JPDDecks.summarize(d, results[d.id], progress, limits(), deckFilter(d.id), now, SRS)
                                : { status: 'loading', text: 'Đang tải…' };
        h += '<div class="anki-deck" data-status="' + esc(row.status) + '">' +
          '<div class="anki-deck-head"><a class="anki-deck-name" href="#/anki/' + esc(d.id) + '">' + esc(d.label) + '</a></div>';
        if (row.status !== 'ok') {
          h += '<div class="anki-deck-status">' + esc(row.text) + '</div>';
        } else {
          h += '<div class="anki-counts">' +
              count('anki-n-new', row.fresh, 'mới') + count('anki-n-learn', row.learn, 'đang học') +
              count('anki-n-due', row.review, 'đến hạn') + '</div>' +
            '<div class="anki-deck-meta">' + row.total + ' thẻ' + (row.suspended ? ' · ' + row.suspended + ' đã bỏ' : '') +
              (results[d.id].warnings && results[d.id].warnings.length ? ' · ' + results[d.id].warnings.length + ' cảnh báo' : '') +
              (filterActive(d) ? ' · đang lọc' : '') + '</div>' +
            '<div class="anki-deck-actions"><a class="btn btn-sm primary" href="#/anki/' + esc(d.id) + '/study">Học</a>' +
            '<a class="btn btn-sm" href="#/anki/' + esc(d.id) + '">Bộ lọc</a></div>';
        }
        h += '</div>';
      });
      h += '</div>';
    });
    root.innerHTML = h;
  }
  function count(cls, n, label) { return '<span class="anki-count ' + cls + '"><b>' + n + '</b> ' + label + '</span>'; }
  function filterActive(d) { var f = deckFilter(d.id); return (f.lessons && f.lessons.length) || (f.kata && d.kind === 'kotoba'); }

  /* ------------------------------------------------------------ trang deck */
  function renderDeck(root, decl) {
    undo = null;
    var res = results[decl.id];
    var h = head(decl.label, '<a class="anki-link" href="#/anki">← Tất cả deck</a>');
    if (!res || res.status !== 'ok') {
      root.innerHTML = h + '<div class="empty">' + esc(JPDDecks.statusText(res || { status: 'error' })) + '</div>';
      return;
    }
    var f = deckFilter(decl.id), book = decl.filters && decl.filters.lessons &&
      JPD.books.filter(function (b) { return b.id === decl.filters.lessons; })[0];
    var cards = deckCards(decl);
    var q = SRS.buildQueue(cards, progress, limits(), decl.id, Date.now());
    h += '<div class="anki-panel"><div class="anki-counts">' +
      count('anki-n-new', q.counts.fresh, 'mới') + count('anki-n-learn', q.counts.learn, 'đang học') +
      count('anki-n-due', q.counts.review, 'đến hạn') + '</div>' +
      '<div class="anki-deck-meta">' + cards.length + ' thẻ theo bộ lọc · ' + res.cards.length + ' thẻ trong deck</div>' +
      '<button class="btn primary" id="ankiStart">Bắt đầu ôn</button></div>';

    h += '<div class="anki-panel"><h2>Bộ lọc</h2>';
    if (book) {
      h += '<div class="anki-label">Bài (không chọn = tất cả)</div><div class="anki-chips">' +
        book.lessons.filter(function (l) { return l.file; }).map(function (l) {
          return '<button class="btn btn-sm" data-lesson="' + esc(l.id) + '" aria-pressed="' +
            ((f.lessons || []).indexOf(l.id) >= 0) + '">Bài ' + esc(l.n) + '</button>';
        }).join('') +
        '<button class="btn btn-sm" id="ankiAllLessons">Tất cả bài</button></div>';
    }
    if (decl.kind === 'kotoba' && decl.filters && decl.filters.kata) {
      h += '<div class="toolbar"><button class="btn" id="ankiKata" aria-pressed="' + !!f.kata + '">Chỉ katakana</button></div>';
    }
    h += '</div>';

    var susp = res.cards.filter(function (c) { return progress.susp && progress.susp[c.id]; });
    h += '<div class="anki-panel"><h2>Thẻ đã bỏ (' + susp.length + ')</h2>';
    if (susp.length) {
      h += '<div class="toolbar"><button class="btn btn-sm" id="ankiUnsuspAll">Khôi phục tất cả</button></div><div class="anki-susp">' +
        susp.map(function (c) {
          return '<div class="anki-susp-row"><span class="jp">' + esc(c.w) + '</span>' +
            '<span class="anki-susp-dir">' + dirLabel(c) + '</span>' +
            '<button class="btn btn-sm" data-unsusp="' + esc(c.id) + '">Khôi phục</button></div>';
        }).join('') + '</div>';
    } else h += '<p class="note">Chưa bỏ thẻ nào.</p>';
    h += '</div>';
    h += warningsPanel(res.warnings || [], decl.id);
    root.innerHTML = h;
    var wt = root.querySelector('#ankiWarnToggle');
    if (wt) wt.addEventListener('click', function () {
      var open = wt.getAttribute('aria-expanded') !== 'true';
      wt.setAttribute('aria-expanded', open ? 'true' : 'false');
      root.querySelector('#ankiWarnList').hidden = !open;
      warnOpen[decl.id] = open;
    });

    root.querySelector('#ankiStart').addEventListener('click', function () { go('#/anki/' + decl.id + '/study'); });
    on(root, '[data-lesson]', 'click', function (b) {
      var id = b.getAttribute('data-lesson'), cur = (f.lessons || []).slice(), i = cur.indexOf(id);
      if (i >= 0) cur.splice(i, 1); else cur.push(id);
      f.lessons = cur; filters.decks[decl.id] = f; saveFilters(); renderDeck(root, decl);
    });
    var all = root.querySelector('#ankiAllLessons');
    if (all) all.addEventListener('click', function () { f.lessons = []; filters.decks[decl.id] = f; saveFilters(); renderDeck(root, decl); });
    var kata = root.querySelector('#ankiKata');
    if (kata) kata.addEventListener('click', function () { f.kata = !f.kata; filters.decks[decl.id] = f; saveFilters(); renderDeck(root, decl); });
    on(root, '[data-unsusp]', 'click', function (b) { SRS.unsuspend(progress, b.getAttribute('data-unsusp')); saveProgress(); renderDeck(root, decl); });
    var ua = root.querySelector('#ankiUnsuspAll');
    if (ua) ua.addEventListener('click', function () { susp.forEach(function (c) { SRS.unsuspend(progress, c.id); }); saveProgress(); renderDeck(root, decl); });
  }
  var warnOpen = {};
  var WARN_MAX = 200;
  /* Cảnh báo khi dựng deck: chuỗi (deck sách) hoặc {line, text, level} (CSV). */
  function warningsPanel(list, id) {
    if (!list.length) return '';
    var open = !!warnOpen[id];
    var items = list.slice(0, WARN_MAX).map(function (w) {
      if (typeof w === 'string') return '<li>' + esc(w) + '</li>';
      return '<li' + (w.level === 'info' ? ' class="anki-w-info"' : '') + '>' + (w.line ? '<b>dòng ' + esc(w.line) + ':</b> ' : '') + esc(w.text) + '</li>';
    }).join('');
    return '<div class="anki-panel"><button class="btn btn-sm" id="ankiWarnToggle" aria-expanded="' + open +
      '" aria-controls="ankiWarnList">' + list.length + ' cảnh báo dữ liệu</button>' +
      '<ul class="anki-wlist" id="ankiWarnList"' + (open ? '' : ' hidden') + '>' + items +
      (list.length > WARN_MAX ? '<li>… và ' + (list.length - WARN_MAX) + ' cảnh báo khác</li>' : '') + '</ul></div>';
  }
  function dirLabel(c) { return c.dir === 'jp2vi' ? 'Nhật → Việt' : c.dir === 'vi2jp' ? 'Việt → Nhật' : 'Kanji'; }

  /* -------------------------------------------------------------- màn ôn */
  function renderStudy(root, decl) {
    var res = results[decl.id];
    if (!res || res.status !== 'ok') { renderDeck(root, decl); return; }
    if (!undo || undoDeck !== decl.id) { undo = SRS.makeUndo(20); undoDeck = decl.id; }
    var cards = deckCards(decl), byId = {};
    cards.forEach(function (c) { byId[c.id] = c; });
    var cur = null, shown = false, forced = null;

    function next() {
      var now = Date.now();
      var q = SRS.buildQueue(cards, progress, limits(), decl.id, now);
      cur = null;
      if (forced && byId[forced] && !(progress.susp && progress.susp[forced])) cur = byId[forced];
      forced = null;
      if (!cur) cur = SRS.nextCard(q);
      shown = false;
      if (!cur) { finished(q); return; }
      draw(q);
    }

    function draw(q) {
      var face = JPDDecks.buildFace(cur), now = Date.now();
      var pv = SRS.preview(progress.cards[cur.id] || null, now);
      root.innerHTML = '<div class="anki-study" id="ankiStudy">' + warnHtml() +
        '<div class="anki-top"><a href="#/anki/' + esc(decl.id) + '">' + esc(decl.label) + '</a>' +
          '<span class="anki-counts">' + count('anki-n-new', q.counts.fresh, 'mới') +
          count('anki-n-learn', q.counts.learn, 'đang học') + count('anki-n-due', q.counts.review, 'ôn') + '</span></div>' +
        '<div class="anki-card">' +
          '<div class="anki-dir">' + dirLabel(cur) + (lessonText(cur) ? ' · ' + esc(lessonText(cur)) : '') + '</div>' +
          '<div class="anki-front anki-face">' + renderFace(face, 'front') + '</div>' +
          '<div class="anki-back anki-face" id="ankiBack"' + (shown ? '' : ' hidden') + '>' + renderFace(face, 'back') + '</div>' +
        '</div>' +
        '<div class="anki-actions" id="ankiShowRow"' + (shown ? ' hidden' : '') + '>' +
          '<button class="btn primary anki-show" id="ankiShow">Hiện đáp án</button></div>' +
        '<div class="anki-grades" id="ankiGrades"' + (shown ? '' : ' hidden') + '>' +
          grade(1, 'Again', 'Quên', pv[1]) + grade(2, 'Hard', 'Khó', pv[2]) + grade(3, 'Good', 'Được', pv[3]) + grade(4, 'Easy', 'Dễ', pv[4]) +
        '</div>' +
        '<div class="toolbar toolbar-center">' +
          '<button class="btn btn-sm" id="ankiUndo"' + (undo.size() ? '' : ' disabled') + '>Hoàn tác</button>' +
          '<button class="btn btn-sm" id="ankiSusp">Bỏ thẻ</button></div>' +
        '<p class="anki-keys">Space/Enter: hiện đáp án · 1–4: chấm điểm · Z: hoàn tác · B: bỏ thẻ</p>' +
      '</div>';
      root.querySelector('#ankiShow').addEventListener('click', reveal);
      on(root, '[data-grade]', 'click', function (b) { rate(+b.getAttribute('data-grade')); });
      root.querySelector('#ankiUndo').addEventListener('click', doUndo);
      root.querySelector('#ankiSusp').addEventListener('click', doSuspend);
    }
    function grade(n, en, vi, ms) {
      return '<button class="btn anki-grade anki-g' + n + '" data-grade="' + n + '">' +
        '<span class="anki-ivl">' + esc(SRS.formatInterval(ms)) + '</span>' +
        '<span class="anki-gname">' + en + ' · ' + vi + '</span></button>';
    }
    function reveal() {
      if (!cur || shown) return;
      shown = true;
      root.querySelector('#ankiBack').hidden = false;
      root.querySelector('#ankiShowRow').hidden = true;
      root.querySelector('#ankiGrades').hidden = false;
    }
    function rate(r) {
      if (!cur || !shown) return;
      undo.push(progress, [cur.id], { kind: 'answer' });
      SRS.record(progress, decl.id, cur.id, r, Date.now());
      saveProgress();
      next();
    }
    function doSuspend() {
      if (!cur) return;
      undo.push(progress, [cur.id], { kind: 'suspend' });
      SRS.suspend(progress, cur.id, Date.now());
      saveProgress();
      next();
    }
    function doUndo() {
      var snap = undo.undo(progress);
      if (!snap) return;
      saveProgress();
      forced = snap.ids[0];
      next();
    }

    function finished(q) {
      var later = q.nextLearnDue;
      root.innerHTML = '<div class="anki-study" id="ankiStudy">' + warnHtml() +
        '<div class="anki-done"><h1>Xong phần hôm nay</h1>' +
        '<p class="sub">' + esc(decl.label) + ' · ' + cards.length + ' thẻ theo bộ lọc.</p>' +
        (later ? '<p>Còn ' + q.laterLearn.length + ' thẻ đang học, đến hạn sau ' + esc(SRS.formatInterval(later - Date.now())) + '.</p>' : '') +
        (q.counts.reviewDue > q.counts.review || q.counts.freshAll > q.counts.fresh
          ? '<p class="note">Đã đạt giới hạn mỗi ngày (chỉnh ở Cài đặt).</p>' : '') +
        '<div class="toolbar toolbar-center">' +
          (later ? '<button class="btn primary" id="ankiAgain">Kiểm tra lại</button>' : '') +
          '<button class="btn" id="ankiUndo"' + (undo.size() ? '' : ' disabled') + '>Hoàn tác</button>' +
          '<a class="btn" href="#/anki">Tất cả deck</a></div></div></div>';
      var again = root.querySelector('#ankiAgain');
      if (again) again.addEventListener('click', next);
      root.querySelector('#ankiUndo').addEventListener('click', doUndo);
    }

    // Bàn phím: một listener; tự gỡ khi màn ôn không còn trong trang.
    activeKey = function (e) {
      if (!document.getElementById('ankiStudy')) { document.removeEventListener('keydown', activeKey); activeKey = null; return; }
      if (e.isComposing || e.keyCode === 229 || e.ctrlKey || e.metaKey || e.altKey) return;
      var tag = e.target && e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      var k = e.key;
      if (k === ' ' || k === 'Enter') { if (cur && !shown) { e.preventDefault(); reveal(); } else if (cur) e.preventDefault(); return; }
      if (/^[1-4]$/.test(k)) { if (shown) { e.preventDefault(); rate(+k); } return; }
      if (k === 'z' || k === 'Z') { e.preventDefault(); doUndo(); return; }
      if (k === 'b' || k === 'B') { e.preventDefault(); doSuspend(); }
    };
    document.addEventListener('keydown', activeKey);
    next();
  }

  /* --------------------------------------------------------------- cài đặt */
  function renderSettings(root) {
    undo = null;
    var used = usage();
    var h = head('Ôn Anki · Cài đặt', '<a class="anki-link" href="#/anki">← Tất cả deck</a>') +
      '<div class="anki-panel"><h2>Giới hạn mỗi ngày</h2><div class="anki-form">' +
        field('deckNew', 'Thẻ mới mỗi deck') + field('deckRev', 'Thẻ ôn mỗi deck') +
        field('totalNew', 'Tổng thẻ mới cả ngày') + field('totalRev', 'Tổng thẻ ôn cả ngày') +
      '</div><div class="toolbar"><button class="btn primary" id="ankiSaveSet">Lưu</button>' +
        '<span class="note" id="ankiSaved" hidden>Đã lưu.</span></div>' +
      '<p class="note">Ngày mới bắt đầu lúc 5:00 sáng theo giờ máy.</p></div>' +
      '<div class="anki-panel"><h2>Bộ nhớ</h2><p id="ankiUsage">Dung lượng đã dùng: ' + used.toLocaleString('vi-VN') +
        ' / ' + QUOTA.toLocaleString('vi-VN') + ' ký tự (' + (Math.round(used / QUOTA * 1000) / 10).toLocaleString('vi-VN') + '%)</p></div>' +
      '<div class="anki-panel"><h2>Sao lưu</h2>' +
        '<p class="note">Chỉ sao lưu tiến độ Ôn Anki (cùng cài đặt và bộ lọc), không gồm điểm bài kiểm tra và từ cần lưu ý của flashcard.</p>' +
        '<div class="toolbar"><button class="btn" id="ankiExport">Xuất sao lưu</button>' +
        '<label class="btn" for="ankiFile">Nhập sao lưu</label>' +
        '<input type="file" id="ankiFile" accept=".json,application/json" class="anki-file"></div>' +
        '<div id="ankiImport" class="anki-import" hidden></div></div>';
    root.innerHTML = h;
    function field(k, label) {
      return '<label class="anki-field"><span>' + esc(label) + '</span>' +
        '<input type="number" min="0" max="9999" step="1" id="set-' + k + '" value="' + esc(limits()[k]) + '"></label>';
    }
    root.querySelector('#ankiSaveSet').addEventListener('click', function () {
      ['deckNew', 'deckRev', 'totalNew', 'totalRev'].forEach(function (k) {
        settings[k] = num(root.querySelector('#set-' + k).value, DEFAULTS[k]);
      });
      if (saveSettings()) root.querySelector('#ankiSaved').hidden = false;
    });
    root.querySelector('#ankiExport').addEventListener('click', exportFile);
    root.querySelector('#ankiFile').addEventListener('change', function (e) {
      var file = e.target.files && e.target.files[0];
      if (!file) return;
      var rd = new FileReader();
      rd.onload = function () { showImport(root, SRS.parseBackup(String(rd.result || ''))); e.target.value = ''; };
      rd.onerror = function () { showImport(root, { ok: false, error: 'Không đọc được file' }); };
      rd.readAsText(file);
    });
  }

  function exportFile() {
    var now = new Date();
    var data = SRS.exportData(progress, settings, filters, now.getTime());
    var name = 'jpd-anki-' + now.getFullYear() + pad(now.getMonth() + 1) + pad(now.getDate()) + '.json';
    var blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }

  function showImport(root, r) {
    var box = root.querySelector('#ankiImport');
    if (!box) return;
    box.hidden = false;
    if (!r.ok) {
      pendingImport = null;
      box.innerHTML = '<p class="anki-error">Không nhập được: ' + esc(r.error) + '. Dữ liệu hiện tại không đổi.</p>';
      return;
    }
    pendingImport = r;
    box.innerHTML = '<p>File có <b>' + r.cardCount + '</b> thẻ đã học. Máy này đang có ' +
      Object.keys(progress.cards || {}).length + ' thẻ.</p>' +
      '<div class="toolbar"><button class="btn primary" data-import="merge">Gộp</button>' +
      '<button class="btn" data-import="replace">Ghi đè</button><button class="btn" data-import="cancel">Hủy</button></div>' +
      '<p class="note">Gộp: mỗi thẻ giữ bản có nhiều lượt trả lời hơn (bằng nhau thì bản mới hơn), giữ cài đặt hiện tại. ' +
      'Ghi đè: thay toàn bộ tiến độ, cài đặt và bộ lọc Ôn Anki bằng nội dung file.</p>';
    on(box, '[data-import]', 'click', function (b) {
      var mode = b.getAttribute('data-import');
      if (mode === 'cancel' || !pendingImport) { box.hidden = true; pendingImport = null; return; }
      var next = SRS.applyBackup({ progress: progress, settings: settings, filters: filters }, pendingImport.data, mode);
      var old = { p: progress, s: settings, f: filters };
      progress = next.progress; if (!progress.cards) progress.cards = {};
      settings = merge(DEFAULTS, next.settings || {});
      filters = next.filters && next.filters.decks ? next.filters : { v: 1, decks: {} };
      if (!(saveProgress() && saveSettings() && saveFilters())) {
        progress = old.p; settings = old.s; filters = old.f;
        saveProgress(); saveSettings(); saveFilters();
        box.innerHTML = '<p class="anki-error">' + esc(WARN) + '</p>';
        return;
      }
      pendingImport = null;
      renderSettings(root);
      var b2 = root.querySelector('#ankiImport');
      b2.hidden = false;
      b2.innerHTML = '<p>Đã ' + (mode === 'merge' ? 'gộp' : 'ghi đè') + '. Hiện có ' + Object.keys(progress.cards).length + ' thẻ đã học.</p>';
    });
  }
})();
