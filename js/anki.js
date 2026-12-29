/* Giao diện Ôn Anki (ôn lặp ngắt quãng 2 chiều).
     #/anki                 danh sách deck
     #/anki/<deck>          bộ lọc, bắt đầu ôn, thẻ đã bỏ
     #/anki/<deck>/study    màn ôn (hết thẻ thì hiện màn kết thúc)
     #/anki/settings        giới hạn mỗi ngày, dung lượng, sao lưu
     #/anki/<deck>/list     danh sách thẻ (chỉ xem: tìm, lọc trạng thái/loại)
     #/anki/create          tạo deck "Của tôi" từ CSV; #/anki/<my-id>/edit thay CSV
   Thuật toán: js/srs.js · deck + mặt thẻ: js/decks.js · senses: data/anki-senses.js.
   Lưu trữ (không đụng khóa cũ): jpd.srs.v1 (tiến độ), jpd.srs.settings.v1,
   jpd.srs.filters.v1, jpd.srs.mydecks.v1 (deck "Của tôi": text CSV gốc),
   jpd.srs.extras.v1 (từ tự thêm vào deck có sẵn).
   Ghi sau mỗi lần trả lời; lỗi quota thì hiện cảnh báo. */
(function () {
  'use strict';
  window.Views = window.Views || {};

  var KEY_P = 'jpd.srs.v1', KEY_S = 'jpd.srs.settings.v1', KEY_F = 'jpd.srs.filters.v1', KEY_MY = 'jpd.srs.mydecks.v1', KEY_X = 'jpd.srs.extras.v1';
  /* Nhóm có lưới riêng: JLPT 2 cột (trái Kotoba, phải Kanji, hàng N5 → N1). */
  var GROUP_CLASS = { 'JLPT N5–N1': 'anki-decks anki-grid2' };
  var QUOTA = 5000000;
  var DEFAULTS = { deckNew: 20, deckRev: 200, totalNew: 50, totalRev: 500, order: 'mix' };
  var ORDER_LABEL = { mix: 'Xen kẽ thẻ mới và thẻ ôn', after: 'Ôn xong mới học thẻ mới', before: 'Học thẻ mới trước, rồi ôn' };
  var COUNT_TIP = {
    'anki-n-new': 'Thẻ chưa học lần nào.',
    'anki-n-learn': 'Thẻ đã trả lời nhưng chưa thuộc (đang ở bước 1 → 10 phút, hoặc vừa bấm Quên). Gồm cả thẻ chưa đến hạn nên có thể chưa hiện ngay.',
    'anki-n-due': 'Thẻ đã thuộc và hôm nay đến hạn ôn lại.'
  };

  var progress = readJSON(KEY_P) || SRS.emptyProgress();
  if (!progress.cards) progress.cards = {};
  var settings = normSettings(merge(DEFAULTS, readJSON(KEY_S) || {}));
  var filters = readJSON(KEY_F) || { v: 1, decks: {} };
  if (!filters.decks) filters.decks = {};
  var storageFull = false;

  /* Từ tự thêm vào deck có sẵn: {version:1, decks:{<deckId>:[{w,k,m,hv,vt}]}}. Thẻ dựng lại mỗi lần tải deck
     (JPDDecks.buildExtras) và đứng ĐẦU hàng thẻ mới; ID theo nội dung nên đổi/xóa từ không mất tiến độ. */
  var EXTRA_MAX = 500, KANJI_RE = /[㐀-鿿]/, xMsg = '', pasteLeft = '', pasteErr = null, tableMsg = '';
  var KEY_LAST_EXPORT = 'jpd.anki.lastExport';
  function cleanExtra(x) {
    if (!x || typeof x !== 'object') return null;
    function t(v, n) { return typeof v === 'string' ? v.trim().slice(0, n) : ''; }
    var o = { w: t(x.w, 100), k: t(x.k, 100), m: t(x.m, 300), hv: t(x.hv, 100).toUpperCase(), vt: /^(I|II|III)$/.test(x.vt) ? x.vt : '' };
    return o.w && o.m ? o : null;
  }
  function extraKey(x) { return JPDDecks.normKey(x.w) + '|' + JPDDecks.normKey(x.k || x.w); }
  function loadExtras() {
    var o = readJSON(KEY_X), out = { version: 1, decks: {} };
    if (o && o.decks && typeof o.decks === 'object' && !Array.isArray(o.decks)) {
      Object.keys(o.decks).forEach(function (id) {
        if (Array.isArray(o.decks[id])) out.decks[id] = o.decks[id].map(cleanExtra).filter(Boolean);
      });
    }
    return out;
  }
  var extras = loadExtras();
  function saveExtras() { return writeJSON(KEY_X, extras); }
  function mergeExtras(inc) {
    Object.keys(inc || {}).forEach(function (id) {
      var cur = extras.decks[id] || (extras.decks[id] = []), seen = {};
      cur.forEach(function (x) { seen[extraKey(x)] = 1; });
      inc[id].forEach(function (x) { if (!seen[extraKey(x)] && cur.length < EXTRA_MAX) { seen[extraKey(x)] = 1; cur.push(x); } });
    });
  }
  /* Ghép từ thêm vào deck (deck "Của tôi" không dùng: sửa thẳng CSV). res.base giữ thẻ gốc của deck. */
  function applyExtras(id) {
    var res = results[id], decl = JPDDecks.get(id);
    if (!res || res.status !== 'ok' || !decl || decl.my) return;
    if (!res.base) res.base = res.cards;
    var list = extras.decks[id] || [], have = {};
    res.base.forEach(function (c) { have[c.id] = 1; });
    var ex = list.length ? JPDDecks.buildExtras(decl, list, window.ANKI_SENSES || []) : [];
    res.cards = ex.filter(function (c) { return !have[c.id]; }).concat(res.base);
  }
  function setResult(id, res) { results[id] = res; applyExtras(id); }

  /* deck "Của tôi": đọc khóa riêng, sai cấu trúc thì coi như rỗng (không ghi đè) */
  function loadMy() {
    var o = readJSON(KEY_MY);
    if (!o) return { version: 1, decks: [] };
    var v = JPDDecks.my.validate(o);
    return v.ok ? { version: 1, decks: v.decks } : { version: 1, decks: [], broken: true };
  }
  var mydecks = loadMy();
  mydecks.decks.forEach(function (d) { JPDDecks.register(JPDDecks.my.decl(d)); });
  function saveMy(list) {
    if (mydecks.broken) return 'Dữ liệu deck "Của tôi" trong trình duyệt bị hỏng, không ghi để tránh mất thêm.';
    var lim = JPDDecks.my.checkLimits(list);
    if (lim) return lim;
    try { localStorage.setItem(KEY_MY, JSON.stringify({ version: 1, decks: list })); }
    catch (e) {
      return /quota/i.test(String(e && (e.name || e.message))) || (e && e.code === 22)
        ? 'Bộ nhớ trình duyệt đầy, chưa lưu được deck. Hãy xuất sao lưu và xóa bớt dữ liệu.' : 'Không ghi được vào bộ nhớ trình duyệt.';
    }
    mydecks = { version: 1, decks: list };
    return '';
  }
  function myDef(id) { for (var i = 0; i < mydecks.decks.length; i++) if (mydecks.decks[i].id === id) return mydecks.decks[i]; return null; }
  function copyDecks() { return mydecks.decks.map(function (d) { var c = {}; for (var k in d) c[k] = d[k]; return c; }); }
  /* đăng ký lại deck "Của tôi" sau khi tạo / đổi tên / thay CSV / xóa / nhập */
  function syncMyDecks() {
    JPDDecks.list().forEach(function (d) { if (d.my) { JPDDecks.unregister(d.id); delete results[d.id]; } });
    mydecks.decks.forEach(function (d) {
      var decl = JPDDecks.my.decl(d);
      JPDDecks.register(decl);
      JPDDecks.load(decl, deckEnv(), function (res) { results[d.id] = res; });
    });
  }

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
  /* Chuẩn hóa cài đặt đọc từ localStorage / file sao lưu: order hợp lệ, decks là object. */
  function normSettings(s) {
    s.order = SRS.normOrder(s.order, 'mix');
    if (!s.decks || typeof s.decks !== 'object' || Array.isArray(s.decks)) s.decks = {};
    return s;
  }
  /* Giới hạn mỗi ngày. Có deckId thì deckNew/deckRev lấy từ cài đặt riêng của deck (nếu có),
     không thì theo cài đặt chung. totalNew/totalRev luôn là chung. */
  function limits(deckId) {
    var o = (deckId && settings.decks && settings.decks[deckId]) || {};
    return { deckNew: num(o.deckNew != null ? o.deckNew : settings.deckNew, 20),
             deckRev: num(o.deckRev != null ? o.deckRev : settings.deckRev, 200),
             totalNew: num(settings.totalNew, 50), totalRev: num(settings.totalRev, 500) };
  }
  function orderFor(deckId) {
    var o = (settings.decks && settings.decks[deckId]) || {};
    return SRS.normOrder(o.order, SRS.normOrder(settings.order, 'mix'));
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
        setResult(d.id, res);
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
      setResult(id, res); lazyRunning = null;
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
      case 'exVi': return '<div class="card-ex-vi">' + esc(f.exVi) + '</div>';
      case 'tag': return '<div class="card-tag">' + esc(f.tag) + '</div>';
      case 'note': return '<div class="anki-note">' + esc(f.note) + '</div>';
      case 'noMean': return '<div class="anki-note">Sách không in nghĩa cho từ này.</div>';
      // kanji đơn (Prompt 3): "HÁN VIỆT: nghĩa" · "On: … / Kun: …" · từ ghép "学生(がくせい)" mỗi từ một dòng
      case 'hvMean':
        return '<div class="anki-hvmean">' + (f.hv ? '<span class="hanviet">' + esc(f.hv) + '</span>' + (f.meaning ? ' — ' : '') : '') +
               esc(f.meaning) + '</div>';
      case 'onkunLine':
        return '<div class="anki-onkun jp">' + [f.on ? 'On: ' + esc(f.on) : '', f.kun ? 'Kun: ' + esc(f.kun) : '',
                 !f.on && !f.kun && f.raw ? 'Đọc (chưa tách): ' + esc(f.raw) : ''].filter(Boolean).join(' / ') + '</div>';
      case 'compsLine':                  // Prompt 4 (E): mỗi từ ghép một dòng
        return '<ul class="anki-comps jp">' + f.comps.map(function (c) {
          return '<li>' + esc(c.w) + (c.k ? '(' + esc(c.k) + ')' : '') + '</li>';
        }).join('') + '</ul>';
      // từ ghép: nghĩa trơn + dòng Hán Việt tách theo chữ "大 (ĐẠI) + 学 (HỌC)"
      case 'mean': return '<div class="mean-big">' + esc(f.meaning) + '</div>';
      case 'hvLine':
        return '<div class="anki-hvsplit">' + (f.hvParts ? f.hvParts.map(function (p) {
          return '<span class="jp">' + esc(p.c) + '</span> (' + esc(p.hv) + ')';
        }).join(' + ') : esc(f.hv)) + '</div>';
    }
    return '';
  }
  function renderFace(f, side) {
    var html = '', ex = '';
    function flush() { if (ex) { html += '<div class="anki-ex">' + ex + '</div>'; ex = ''; } }
    f[side].forEach(function (p) {          // câu ví dụ + bản dịch gộp thành một khối
      if (p === 'exJp' || p === 'exVi') { ex += renderPart(f, p); return; }
      flush(); html += renderPart(f, p);
    });
    flush();
    return html;
  }
  window.AnkiFace = { render: renderFace };
  window.AnkiSettings = { limits: limits, orderFor: orderFor,                          // cho tools/srs-test.js
    load: function (s) { settings = normSettings(merge(DEFAULTS, s || {})); return settings; } };
  window.AnkiExtras = { clean: cleanExtra };
  window.AnkiBackup = { parse: function (t) { return parseFullBackup(t); } };   // cho tools/srs-test.js

  /* -------------------------------------------------------- nhiều tab */
  /* Mỗi tab giữ dữ liệu trong bộ nhớ và ghi lại cả khóa, nên khi tab khác vừa lưu
     thì phải nạp lại ngay, không thì lần lưu sau sẽ ghi đè mất tiến độ của tab kia.
     Sự kiện 'storage' chỉ bắn ở các tab KHÔNG ghi. key = null là xóa sạch. */
  if (window.addEventListener) window.addEventListener('storage', function (e) {   // test Node không có
    var k = e.key;
    if (k !== null && [KEY_P, KEY_S, KEY_F, KEY_MY, KEY_X].indexOf(k) < 0) return;
    if (k === null || k === KEY_P) progress = readJSON(KEY_P) || SRS.emptyProgress();
    if (k === null || k === KEY_S) settings = normSettings(merge(DEFAULTS, readJSON(KEY_S) || {}));
    if (k === null || k === KEY_F) filters = readJSON(KEY_F) || { v: 1, decks: {} };
    if (k === null || k === KEY_X) { extras = loadExtras(); Object.keys(results).forEach(applyExtras); }
    if (k === null || k === KEY_MY) { mydecks = loadMy(); syncMyDecks(); }
    undo = null;                        // hoàn tác bản chụp cũ sẽ xóa mất việc tab kia vừa làm
    // vẽ lại trang Ôn Anki đang mở, trừ khi đang gõ dở trong ô nhập
    var typing = Array.prototype.some.call(document.querySelectorAll('textarea, input[type="text"]'),
      function (el) { return el.value !== el.defaultValue; });
    if (/^#\/anki/.test(location.hash) && !typing) window.dispatchEvent(new Event('hashchange'));
  });

  /* ------------------------------------------------------------ router */
  window.Views.anki = function (root, parts) {
    var token = ++seq;
    if (activeKey) { document.removeEventListener('keydown', activeKey); activeKey = null; }
    if (parts[0] === 'settings') { renderSettings(root); return; }
    if (parts[0] === 'create') { renderCreate(root, null); return; }
    if (parts[1] === 'edit' && myDef(parts[0])) { renderCreate(root, myDef(parts[0])); return; }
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
      else if (parts[1] === 'list') renderCardList(root, decl);
      else renderDeck(root, decl);
    });
  };

  function head(title, sub) {
    return '<h1>' + esc(title) + '</h1>' + (sub ? '<p class="sub">' + sub + '</p>' : '') + warnHtml();
  }

  /* ------------------------------------------------------ danh sách deck */
  function renderList(root) {
    undo = null;
    var now = Date.now(), groups = [], byGroup = {}, MY = JPDDecks.my.GROUP;
    JPDDecks.list().forEach(function (d) {
      if (!byGroup[d.group]) { byGroup[d.group] = []; groups.push(d.group); }
      byGroup[d.group].push(d);
    });
    // "Của tôi" luôn có (kể cả chưa có deck), đứng ngay sau nhóm JLPT
    groups = groups.filter(function (g) { return g !== MY; });
    var at = groups.indexOf('JLPT N5–N1');
    groups.splice(at >= 0 ? at + 1 : groups.length, 0, MY);
    byGroup[MY] = byGroup[MY] || [];
    var h = head('Ôn Anki', 'Ôn lặp ngắt quãng hai chiều (Nhật → Việt, Việt → Nhật). Tiến độ dùng chung giữa các deck cùng loại.') +
      '<div class="toolbar"><a class="btn" href="#/anki/settings">Cài đặt và sao lưu</a><span class="note">' + esc(lastExportText()) + '</span></div>';
    groups.forEach(function (g) {
      h += '<h2 class="anki-group">' + esc(g) + '</h2>';
      if (g === MY) {
        h += '<div class="toolbar"><a class="btn btn-sm primary" href="#/anki/create">Tạo deck</a>' +
          '<span class="note">Nhập CSV của bạn (định dạng như deck N5–N1). Deck lưu trong trình duyệt này.</span></div>';
        if (mydecks.broken) h += '<p class="anki-error">Dữ liệu deck "Của tôi" trong trình duyệt bị hỏng; app không ghi đè. Hãy nhập lại từ bản sao lưu.</p>';
        if (!byGroup[g].length) { h += '<p class="note">Chưa có deck nào.</p>'; return; }
      }
      h += '<div class="' + (GROUP_CLASS[g] || 'anki-decks') + '">';
      byGroup[g].forEach(function (d) {
        var row = results[d.id] ? JPDDecks.summarize(d, results[d.id], progress, limits(d.id), deckFilter(d.id), now, SRS)
                                : { status: 'loading', text: 'Đang tải…' };
        h += '<div class="anki-deck" data-status="' + esc(row.status) + '">' +
          '<div class="anki-deck-head"><a class="anki-deck-name" href="#/anki/' + esc(d.id) + (row.status === 'ok' ? '/study' : '') + '">' + esc(d.label) + '</a></div>';
        if (row.status !== 'ok') {
          h += '<div class="anki-deck-status">' + esc(row.text) + '</div>';
        } else {
          h += '<div class="anki-counts">' +
              count('anki-n-new', row.fresh, 'mới') + count('anki-n-learn', row.learn, 'đang học') +
              count('anki-n-due', row.review, 'đến hạn') + '</div>' +
            '<div class="anki-deck-meta">' + row.total + ' thẻ' + (row.suspended ? ' · ' + row.suspended + ' đã bỏ' : '') +
              (results[d.id].warnings && results[d.id].warnings.length ? ' · ' + results[d.id].warnings.length + ' cảnh báo' : '') +
              (filterActive(d) ? ' · đang lọc' : '') + '</div>';
        }
        h += '</div>';
      });
      h += '</div>';
    });
    root.innerHTML = h;
  }
  function count(cls, n, label, isCur) {
    return '<span class="anki-count ' + cls + (isCur ? ' is-cur' : '') + '" title="' + esc(COUNT_TIP[cls] || '') + '"><b>' + n + '</b> ' + label + '</span>';
  }
  /* ------------------------------------------- tiến độ (Mới / Đang học / Vững) */
  var SEG = [['solid', 'Vững'], ['learning', 'Đang học'], ['fresh', 'Mới']];
  var SEG_TIP = 'Vững = đã ôn thành công và khoảng ôn từ ' + SRS.C.SOLID_IV + ' ngày. Đang học = đang học, học lại, hoặc khoảng ôn còn ngắn. Mới = chưa học. Thẻ đã bỏ không tính.';
  var WEEKDAY = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  function segBar(t, small) {
    var n = t.fresh + t.learning + t.solid;
    return '<span class="seg' + (small ? ' seg-sm' : '') + '" aria-hidden="true">' + (n ? SEG.map(function (s) {
      return t[s[0]] ? '<i class="seg-' + s[0] + '" style="width:' + (t[s[0]] * 100 / n) + '%"></i>' : '';
    }).join('') : '') + '</span>';
  }
  function progressPanel(st) {
    var t = st.total, n = t.fresh + t.learning + t.solid, pct = n ? Math.round(t.solid * 100 / n) : 0;
    return '<div class="anki-panel"><h2>Tiến độ</h2>' + segBar(t) +
      '<div class="anki-counts" title="' + esc(SEG_TIP) + '">' + SEG.map(function (s) {
        return '<span class="anki-count anki-seg-' + s[0] + '"><b>' + t[s[0]] + '</b> ' + s[1] + '</span>';
      }).join('') + '<span class="anki-count"><b>' + pct + '%</b> vững</span></div>' +
      '<div class="anki-deck-meta">Toàn deck, không theo bộ lọc' + (t.susp ? ' · ' + t.susp + ' thẻ đã bỏ không tính' : '') + '</div></div>';
  }
  function forecastPanel(st, now) {
    var f = st.forecast, max = Math.max.apply(null, f.concat([1]));
    return '<div class="anki-panel"><h2>Lịch ôn 7 ngày tới</h2><div class="anki-fc">' + f.map(function (n, i) {
      var label = i === 0 ? 'Nay' : i === 1 ? 'Mai' : WEEKDAY[new Date(now - SRS.C.DAY_START_HOUR * SRS.MIN * 60 + i * SRS.DAY).getDay()];
      return '<div class="anki-fc-col"><b>' + n + '</b><span class="anki-fc-bar"><i style="height:' + (n * 100 / max) + '%"></i></span><span>' + label + '</span></div>';
    }).join('') + '</div><div class="anki-deck-meta">Theo bộ lọc hiện tại. Chỉ gồm thẻ ôn đã lên lịch (chưa tính thẻ mới, thẻ đang học, giới hạn ôn mỗi ngày); "Nay" gồm cả thẻ quá hạn.</div></div>';
  }
  /* ------------------------------------------------ thêm từ vào deck có sẵn */
  function extraPanel(decl) {
    var kanji = decl.kind === 'kanji', list = extras.decks[decl.id] || [], msg = xMsg, left = pasteLeft, perr = pasteErr, tmsg = tableMsg; tableMsg = ''; xMsg = ''; pasteLeft = ''; pasteErr = null;
    function field(id, label, cls) {
      return '<label class="anki-field"><span>' + label + '</span><input type="text" id="' + id + '" autocomplete="off"' + (cls ? ' class="' + cls + '"' : '') + '></label>';
    }
    return '<div class="anki-panel"><h2>Thêm từ vào deck này</h2><div class="anki-form">' +
      (kanji ? field('xw', 'Kanji', 'jp') + field('xk', 'Cách đọc', 'jp') + field('xm', 'Nghĩa tiếng Việt')
             : field('xk', 'Kotoba (kana)', 'jp') + field('xm', 'Nghĩa tiếng Việt') + field('xw', 'Kanji của kotoba (nếu có)', 'jp')) +
      field('xhv', 'Âm Hán Việt (nếu có)') +
      (kanji ? '' : '<label class="anki-field"><span>Nhóm động từ</span><select id="xvt"><option value="">Không phải động từ</option>' +
        '<option value="I">I</option><option value="II">II</option><option value="III">III</option></select></label>') +
      '</div><div class="toolbar"><button class="btn primary" id="ankiXAdd">Thêm</button>' +
      '<span class="note" id="ankiXMsg" role="status">' + esc(msg) + '</span></div>' +
      '<p class="note">' + (kanji
        ? 'Một chữ đơn: thêm 2 thẻ (chữ → nghĩa, nghĩa → chữ).<br>' +
          'Cách đọc của chữ đơn: On viết katakana, Kun viết hiragana, ngăn bằng dấu 、<br>' +
          'Từ ghép: thêm 1 thẻ (Nhật → Việt).'
        : 'Mỗi từ thêm thành 2 thẻ (Nhật → Việt, Việt → Nhật).') +
      '<br>Thẻ vừa thêm hiện ở đầu hàng thẻ mới.<br>Lưu trong trình duyệt này và có trong file sao lưu.</p>' +
      '<label class="anki-field anki-field-wide"><span>Thêm nhiều từ: dán bảng vào đây</span><textarea id="xpaste" class="anki-textarea" rows="6">' +
      esc(left) + '</textarea></label><p class="note">Thứ tự cột: ' +
      (kanji ? 'Kanji | Cách đọc | Nghĩa | Âm Hán Việt' : 'Kotoba (kana) | Nghĩa | Kanji | Âm Hán Việt | Nhóm động từ | Ví dụ | Dịch ví dụ') +
      '. Cột cuối không có thì bỏ, ô trống giữa bảng ghi dấu -.</p>' +
      '<div class="toolbar"><button class="btn" id="ankiXPaste">Thêm cả bảng</button>' +
      '<button class="btn" id="ankiXGuide">Sao chép hướng dẫn cho AI</button>' +
      '<span class="note" id="ankiXCopied" role="status">' + esc(tmsg) + '</span></div>' +
      (perr ? pasteErrorBox(kanji, perr) : '') +
      addedList(decl, list) + '</div>';
  }
  /* Khung báo lỗi khi thêm cả bảng: gộp các dòng cùng lỗi, kèm cách sửa và một dòng mẫu. */
  function pasteErrorBox(kanji, e) {
    var groups = [], by = {};
    e.errors.forEach(function (x) {
      if (!by[x.msg]) groups.push(by[x.msg] = { msg: x.msg, lines: [] });
      by[x.msg].lines.push(x.line);
    });
    return '<div class="anki-paste-error" role="alert"><p class="anki-error">Đã thêm ' + e.ok + '/' + e.total + ' từ, còn ' +
      e.errors.length + ' dòng lỗi</p><ul>' + groups.map(function (g) {
        return '<li>Dòng ' + g.lines.join(', ') + ': ' + esc(g.msg) + '</li>';
      }).join('') + '</ul>' +
      (e.wrongDeck ? '<p><b>Cột đầu toàn kana, có vẻ đây là bảng Kotoba.</b> Hãy dán ở deck Kotoba, hoặc đổi sang đúng cột của Kanji.</p>' : '') +
      '<p>Mỗi dòng viết theo mẫu:</p><pre class="jp">' +
      (kanji ? '学生 | がくせい | học sinh | HỌC SINH' : 'がくせい | học sinh | 学生 | HỌC SINH') +
      '</pre><p>Các dòng lỗi vẫn nằm trong ô dán. Sửa xong bấm "Thêm cả bảng" lần nữa.</p></div>';
  }
  /* Hướng dẫn để dán cho AI: tên cột phải khớp JPDDecks.parseTable. */
  function aiGuide(kanji) {
    return ['Hãy lập bảng từ tiếng Nhật để tôi dán vào app học của tôi.',
      'Trả lời bằng một bảng Markdown đặt trong khối mã, mỗi từ một dòng, đúng thứ tự cột sau:',
      kanji ? '| Kanji | Cách đọc | Nghĩa | Âm Hán Việt |'
            : '| Kotoba (kana) | Nghĩa | Kanji | Âm Hán Việt | Nhóm động từ | Ví dụ | Dịch ví dụ |',
      'Quy tắc:',
      '- Nghĩa viết bằng tiếng Việt. Ô trống ghi dấu -. Không dùng ký tự | bên trong ô.',
      kanji ? '- Cột Kanji phải có chữ kanji. Cột Cách đọc chỉ viết kana.\n' +
              '- Một chữ đơn: âm On viết katakana, âm Kun viết hiragana, ngăn nhau bằng dấu 、\n' +
              '- Từ ghép: viết cách đọc bằng hiragana.'
            : '- Cột Kotoba chỉ viết kana, kanji để ở cột Kanji.\n' +
              '- Nhóm động từ chỉ ghi I, II hoặc III; không phải động từ thì ghi -.\n' +
              '- Âm Hán Việt chỉ ghi cho từ có kanji. Ví dụ ngắn, kèm bản dịch.',
      '', 'Danh sách từ của tôi:', ''].join('\n');
  }
  function copyText(text, done) {
    function old() {
      var t = document.createElement('textarea'), ok = false;
      t.value = text; document.body.appendChild(t); t.select();
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      t.remove(); done(ok);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { done(true); }, old);
    else old();
  }
  /* Danh sách từ đã thêm: ẩn mặc định, bấm nút mới hiện; giữ trạng thái mở khi vẽ lại (xóa từ). */
  var xOpen = {};                   // deck id -> đang mở
  var EX_RE = /^([\s\S]*?)\s*\(([^()]*[\u3040-\u30ff\u3400-\u9fff][^()]*) — ([^()]*)\)$/;   // "nghĩa (ví dụ — dịch)"
  function addedList(decl, list) {
    if (!list.length) return '';
    var kanji = decl.kind === 'kanji', open = !!xOpen[decl.id];
    var hasHv = list.some(function (x) { return x.hv; }), hasVt = list.some(function (x) { return x.vt; });
    var rows = list.map(function (x, i) {
      var ex = EX_RE.exec(x.m);
      return '<tr><td>' + (i + 1) + '</td><td class="jp anki-xword">' + esc(x.w) + '</td><td class="jp">' + esc(x.k) + '</td>' +
        '<td>' + esc(ex ? ex[1] : x.m) + (ex ? '<div class="anki-xex"><span class="jp">' + esc(ex[2]) + '</span><br>' + esc(ex[3]) + '</div>' : '') + '</td>' +
        (hasHv ? '<td>' + esc(x.hv) + '</td>' : '') + (hasVt ? '<td>' + esc(x.vt) + '</td>' : '') +
        '<td><button class="btn btn-sm" data-xdel="' + i + '">Xóa</button></td></tr>';
    }).join('');
    return '<div class="toolbar"><button class="btn" id="ankiXToggle" aria-expanded="' + open + '" aria-controls="ankiXList">' +
      (open ? 'Ẩn' : 'Xem') + ' từ đã thêm (' + list.length + ')</button></div>' +
      '<div class="anki-tablewrap anki-xlist" id="ankiXList"' + (open ? '' : ' hidden') + '><table class="anki-table"><thead><tr><th>#</th>' +
      '<th>' + (kanji ? 'Kanji' : 'Từ') + '</th><th>Cách đọc</th><th>Nghĩa</th>' + (hasHv ? '<th>Hán Việt</th>' : '') +
      (hasVt ? '<th>Nhóm</th>' : '') + '<th></th></tr></thead><tbody>' + rows + '</tbody></table></div>';
  }
  function bindExtra(root, decl) {
    var btn = root.querySelector('#ankiXAdd');
    if (!btn) return;
    function val(id) { var el = root.querySelector('#' + id); return el ? el.value : ''; }
    function say(t, bad) {
      var el = root.querySelector('#ankiXMsg');
      if (el) { el.textContent = t; el.className = bad ? 'anki-error' : 'note'; }
    }
    /* Kiểm tra và lưu một từ. in = {w, k, m, hv, vt} đúng như các ô nhập.
       Trả về {x, other} khi thêm được, {error} khi không. */
    function addOne(raw) {
      var kanji = decl.kind === 'kanji', w = raw.w.trim(), k = raw.k.trim();
      if (kanji && !KANJI_RE.test(w)) return { error: 'Ô Kanji phải có chữ kanji.' };
      if (KANJI_RE.test(w) && !k) return { error: 'Từ có kanji cần có cách đọc.' };
      if (KANJI_RE.test(k)) return { error: kanji ? 'Ô Cách đọc chỉ nhập kana.' : 'Ô Kotoba chỉ nhập kana, kanji nhập ở ô Kanji.' };
      if (!w && !k) return { error: 'Chưa nhập kotoba.' };
      if (raw.m.trim().length > 300) return { error: 'Nghĩa và ví dụ dài quá 300 ký tự.' };
      // từ thuần kana: cách đọc chính là từ
      var x = cleanExtra({ w: w || k, k: w ? k : '', m: raw.m, hv: raw.hv, vt: raw.vt });
      if (!x) return { error: 'Chưa nhập nghĩa.' };
      var list = extras.decks[decl.id] || (extras.decks[decl.id] = []);
      if (list.length >= EXTRA_MAX) return { error: 'Đã đủ ' + EXTRA_MAX + ' từ thêm cho deck này.' };
      if (list.some(function (y) { return extraKey(y) === extraKey(x) || (kanji && Array.from(x.w).length === 1 && y.w === x.w); })) return { error: 'Từ này đã thêm rồi.', dup: true };
      var cand = JPDDecks.buildExtras(decl, [x], window.ANKI_SENSES || []);
      if (!cand.length) return { error: 'Không tạo được thẻ từ dữ liệu này.' };
      var res = results[decl.id], id0 = cand[0].id;
      if ((res.base || res.cards).some(function (c) { return c.id === id0; })) return { error: 'Từ này đã có sẵn trong deck.', dup: true };
      var other = '';
      JPDDecks.list().forEach(function (d) {
        if (!other && d.id !== decl.id && results[d.id] && results[d.id].status === 'ok' &&
            (results[d.id].base || results[d.id].cards).some(function (c) { return c.id === id0; })) other = d.label;
      });
      list.push(x);
      if (!saveExtras()) { list.pop(); return { error: 'Bộ nhớ trình duyệt đầy, chưa lưu được.' }; }
      return { x: x, other: other };
    }
    function add() {
      var r = addOne({ w: val('xw'), k: val('xk'), m: val('xm'), hv: val('xhv'), vt: val('xvt') });
      if (r.error) { say(r.error, !r.dup); return; }
      applyExtras(decl.id);
      xMsg = 'Đã thêm ' + r.x.w + (r.other ? '. Từ này cũng có ở ' + r.other + ', tiến độ dùng chung.' : '.');
      pasteLeft = val('xpaste');
      renderDeck(root, decl);
      var f = root.querySelector(decl.kind === 'kanji' ? '#xw' : '#xk'); if (f) f.focus();
    }
    /* Thêm cả bảng: dòng lỗi được giữ lại trong ô để sửa rồi bấm lại. */
    function addTable() {
      var text = val('xpaste'), lines = text.split(/\r?\n/), rows = JPDDecks.parseTable(text, decl.kind);
      if (!rows.length) { say('Chưa có dòng dữ liệu nào. Dán bảng vào ô bên dưới rồi bấm lại.', true); return; }
      var ok = 0, errors = [], bad = [], dups = [];
      rows.forEach(function (row) {
        if (row.ex) row.m += ' (' + row.ex.replace(/[()（）]/g, ' ') + ' — ' + (row.exVi || '').replace(/[()（）]/g, ' ') + ')';
        var r = addOne(row);
        if (r.dup) dups.push(row.w || row.k);
        else if (r.error) { errors.push({ line: row.line, msg: r.error }); bad.push(lines[row.line - 1]); }
        else ok++;
      });
      applyExtras(decl.id);
      var skipped = dups.length ? ' Bỏ qua ' + dups.length + ' từ đã có: ' + dups.join('、') + '.' : '';
      if (errors.length) {
        tableMsg = skipped.trim();
        pasteErr = { ok: ok, total: rows.length - dups.length, errors: errors,
          wrongDeck: decl.kind === 'kanji' && rows.every(function (row) { return !KANJI_RE.test(row.w); }) };
      } else tableMsg = 'Đã thêm ' + ok + ' từ.' + skipped;
      // giữ dòng tiêu đề (nếu có) để các dòng lỗi vẫn được đọc đúng cột
      var head = rows[0].line > 1 ? lines.slice(0, rows[0].line - 1) : [];
      pasteLeft = bad.length ? head.concat(bad).join('\n') : '';
      renderDeck(root, decl);
      var box = root.querySelector('.anki-paste-error');
      if (box) box.scrollIntoView({ block: 'nearest' });
    }
    on(root, '#ankiXPaste', 'click', addTable);
    on(root, '#ankiXGuide', 'click', function () {
      copyText(aiGuide(decl.kind === 'kanji'), function (ok) {
        var el = root.querySelector('#ankiXCopied');
        if (el) el.textContent = ok ? 'Đã chép. Dán cho AI rồi ghi danh sách từ ở cuối.' : 'Trình duyệt không cho chép.';
      });
    });
    btn.addEventListener('click', add);
    each(root, '.anki-panel input[type="text"]', function (el) {
      el.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); add(); } });
    });
    var tg = root.querySelector('#ankiXToggle');
    if (tg) tg.addEventListener('click', function () {
      var open = !xOpen[decl.id];
      xOpen[decl.id] = open;
      tg.setAttribute('aria-expanded', open ? 'true' : 'false');
      tg.textContent = (open ? 'Ẩn' : 'Xem') + ' từ đã thêm (' + (extras.decks[decl.id] || []).length + ')';
      root.querySelector('#ankiXList').hidden = !open;
    });
    on(root, '[data-xdel]', 'click', function (b) {
      var list = extras.decks[decl.id] || [];
      list.splice(parseInt(b.getAttribute('data-xdel'), 10), 1);
      if (!list.length) delete extras.decks[decl.id];
      saveExtras(); applyExtras(decl.id); renderDeck(root, decl);
    });
  }
  function filterActive(d) { var f = deckFilter(d.id); return (f.lessons && f.lessons.length) || (f.kata && d.kind === 'kotoba'); }

  /* ------------------------------------------------------------ trang deck */
  function renderDeck(root, decl) {
    undo = null;
    var res = results[decl.id];
    var h = head(decl.label, '<a class="anki-link" href="#/anki">← Tất cả deck</a>');
    if (!res || res.status !== 'ok') {
      root.innerHTML = h + '<div class="empty">' + esc(JPDDecks.statusText(res || { status: 'error' })) + '</div>' + myPanel(decl);
      bindMyPanel(root, decl);
      return;
    }
    var f = deckFilter(decl.id), book = decl.filters && decl.filters.lessons &&
      JPD.books.filter(function (b) { return b.id === decl.filters.lessons; })[0];
    var cards = deckCards(decl);
    var q = SRS.buildQueue(cards, progress, limits(decl.id), decl.id, Date.now());
    h += '<div class="anki-panel"><div class="anki-counts">' +
      count('anki-n-new', q.counts.fresh, 'mới') + count('anki-n-learn', q.counts.learn, 'đang học') +
      count('anki-n-due', q.counts.review, 'đến hạn') + '</div>' +
      '<div class="anki-deck-meta">' + cards.length + ' thẻ theo bộ lọc · ' + res.cards.length + ' thẻ trong deck</div>' +
      '<div class="toolbar"><button class="btn primary" id="ankiStart">Bắt đầu ôn</button>' +
      '<a class="btn" href="#/anki/' + esc(decl.id) + '/list">Xem danh sách</a></div></div>';

    var now = Date.now(), stAll = SRS.stats(res.cards, progress, now);
    if (!decl.my) h += extraPanel(decl);
    h += progressPanel(stAll) + forecastPanel(SRS.stats(cards, progress, now), now);
    h += deckSettingsPanel(decl);
    h += '<div class="anki-panel"><h2>Bộ lọc</h2>';
    if (book) {
      h += '<div class="anki-label">Bài (không chọn = tất cả)</div><div class="anki-chips">' +
        book.lessons.filter(function (l) { return l.file; }).map(function (l) {
          return '<button class="btn btn-sm anki-lchip" data-lesson="' + esc(l.id) + '" aria-pressed="' +
            ((f.lessons || []).indexOf(l.id) >= 0) + '">Bài ' + esc(l.n) +
            segBar(stAll.lessons[l.id] || { fresh: 0, learning: 0, solid: 0 }, true) + '</button>';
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
      h += '<div class="toolbar"><button class="btn btn-sm" id="ankiUnsuspAll">Khôi phục tất cả</button></div>' +
        '<div class="anki-tablewrap"><table class="anki-table anki-susp"><thead><tr><th>Từ</th><th>Cách đọc</th><th>Hán Việt</th><th>Nghĩa</th><th>Loại thẻ</th><th></th></tr></thead><tbody>' +
        susp.map(function (c) {
          // thẻ kanji đơn: cách đọc là On/Kun
          var read = c.type === 'H' ? [c.on, c.kun].filter(Boolean).join(' ・ ') || c.raw : c.k || c.w;
          return '<tr><td class="jp">' + esc(c.w) + '</td><td class="jp">' + esc(read || '—') +
            '</td><td>' + esc(c.hv || '—') + '</td><td>' + esc(c.m || '—') + '</td><td>' + dirLabel(c) + '</td>' +
            '<td><button class="btn btn-sm" data-unsusp="' + esc(c.id) + '">Khôi phục</button></td></tr>';
        }).join('') + '</tbody></table></div>';
    } else h += '<p class="note">Chưa bỏ thẻ nào.</p>';
    h += '</div>';
    h += warningsPanel(res.warnings || [], decl.id);
    h += myPanel(decl);
    root.innerHTML = h;
    bindMyPanel(root, decl);
    var wt = root.querySelector('#ankiWarnToggle');
    if (wt) wt.addEventListener('click', function () {
      var open = wt.getAttribute('aria-expanded') !== 'true';
      wt.setAttribute('aria-expanded', open ? 'true' : 'false');
      root.querySelector('#ankiWarnList').hidden = !open;
      warnOpen[decl.id] = open;
    });

    bindDeckSettings(root, decl);
    bindExtra(root, decl);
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
  /* ------------------------------------------ cài đặt riêng từng deck */
  /* settings.decks[id] = {deckNew?, deckRev?, order?}; thiếu trường nào thì theo cài đặt chung. */
  function deckSettingsPanel(decl) {
    var o = (settings.decks && settings.decks[decl.id]) || {}, g = limits();
    function num2(k, label, glob) {
      return '<label class="anki-field"><span>' + esc(label) + '</span><input type="number" min="0" max="9999" step="1" id="dset-' + k +
        '" value="' + (o[k] != null ? esc(o[k]) : '') + '" placeholder="Chung: ' + glob + '"></label>';
    }
    var opts = '<option value="">Theo cài đặt chung (' + esc(ORDER_LABEL[SRS.normOrder(settings.order, 'mix')]) + ')</option>' +
      SRS.ORDERS.map(function (k) {
        return '<option value="' + k + '"' + (o.order === k ? ' selected' : '') + '>' + esc(ORDER_LABEL[k]) + '</option>';
      }).join('');
    return '<div class="anki-panel"><h2>Cài đặt deck này</h2><div class="anki-form">' +
      num2('deckNew', 'Thẻ mới mỗi ngày', g.deckNew) + num2('deckRev', 'Thẻ ôn mỗi ngày', g.deckRev) +
      '<label class="anki-field"><span>Thứ tự thẻ mới và thẻ ôn</span><select id="dset-order">' + opts + '</select></label>' +
      '</div><div class="toolbar"><button class="btn primary" id="ankiSaveDeckSet">Lưu</button>' +
      '<button class="btn" id="ankiResetDeckSet">Dùng cài đặt chung</button>' +
      '<span class="note" id="ankiDeckSaved" hidden>Đã lưu.</span></div>' +
      '<p class="note">Để trống = theo cài đặt chung. Giới hạn "tổng thẻ cả ngày" vẫn tính chung cho mọi deck.</p></div>';
  }
  function bindDeckSettings(root, decl) {
    var save = root.querySelector('#ankiSaveDeckSet');
    if (!save) return;
    function done() { var n = root.querySelector('#ankiDeckSaved'); if (n) n.hidden = false; }
    save.addEventListener('click', function () {
      var o = {};
      ['deckNew', 'deckRev'].forEach(function (k) {
        var v = parseInt(root.querySelector('#dset-' + k).value, 10);
        if (isFinite(v) && v >= 0) o[k] = Math.min(v, 9999);
      });
      var od = root.querySelector('#dset-order').value;
      if (SRS.ORDERS.indexOf(od) >= 0) o.order = od;
      if (!settings.decks) settings.decks = {};
      if (Object.keys(o).length) settings.decks[decl.id] = o; else delete settings.decks[decl.id];
      if (saveSettings()) { renderDeck(root, decl); done(); }
    });
    root.querySelector('#ankiResetDeckSet').addEventListener('click', function () {
      if (settings.decks) delete settings.decks[decl.id];
      if (saveSettings()) { renderDeck(root, decl); done(); }
    });
  }

  /* ------------------------------------------- danh sách thẻ (Lần 4, B5) */
  /* #/anki/<deck>/list: chỉ xem. Tìm (chữ, cách đọc, nghĩa, Hán Việt), lọc
     trạng thái và loại thẻ, bấm dòng để xem đủ hai mặt; vẽ theo đợt LIST_STEP dòng. */
  var LIST_STEP = 150;
  var listState = {};               // deck id -> {q, status, kind} trong phiên
  var STATUS_LABEL = { 'new': 'Mới', learn: 'Đang học', review: 'Ôn', susp: 'Đã bỏ' };
  function sideText(f, side) {
    return f[side].map(function (part) {
      switch (part) {
        case 'kanji': case 'word': return f.word;
        case 'reading': return f.reading;
        case 'jp': return f.hasKanji ? f.reading + ' ' + f.word : (f.reading || f.word);
        case 'onkunLine': return [f.on ? 'On: ' + f.on : '', f.kun ? 'Kun: ' + f.kun : '', !f.on && !f.kun && f.raw ? 'Đọc (chưa tách): ' + f.raw : ''].filter(Boolean).join(' / ');
        case 'hvMean': return [f.hv, f.meaning].filter(Boolean).join(' — ');
        case 'vi': return [f.hv, f.meaning].filter(Boolean).join(' — ');
        case 'mean': return f.meaning;
        case 'noMean': return '(chưa có nghĩa)';
      }
      return '';
    }).filter(Boolean).join(' · ');
  }
  function fmtDay(day) {
    var d = new Date(day * 86400000);
    return pad(d.getUTCDate()) + '/' + pad(d.getUTCMonth() + 1) + '/' + d.getUTCFullYear();
  }
  function renderCardList(root, decl) {
    undo = null;
    var res = results[decl.id];
    var h = head(decl.label + ' · Danh sách thẻ', '<a class="anki-link" href="#/anki/' + esc(decl.id) + '">← ' + esc(decl.label) + '</a>');
    if (!res || res.status !== 'ok') { root.innerHTML = h + '<div class="empty">' + esc(JPDDecks.statusText(res || { status: 'error' })) + '</div>'; return; }
    var st = listState[decl.id] || (listState[decl.id] = { q: '', status: 'all', kind: 'all' });
    var kinds = decl.kind === 'kanji'
      ? [['all', 'Tất cả'], ['A', 'Kanji A'], ['B', 'Kanji B'], ['C', 'Từ ghép']]
      : [['all', 'Tất cả'], ['jp2vi', 'Nhật → Việt'], ['vi2jp', 'Việt → Nhật']];
    var statuses = [['all', 'Tất cả'], ['new', 'Mới'], ['learn', 'Đang học'], ['review', 'Ôn'], ['due', 'Đến hạn'], ['susp', 'Đã bỏ']];
    function sel(id, label, list, cur) {
      return '<label class="anki-field"><span>' + label + '</span><select id="' + id + '">' + list.map(function (x) {
        return '<option value="' + x[0] + '"' + (x[0] === cur ? ' selected' : '') + '>' + esc(x[1]) + '</option>';
      }).join('') + '</select></label>';
    }
    h += '<div class="anki-panel anki-listbar"><div class="anki-form">' +
        '<label class="anki-field anki-field-wide"><span>Tìm (chữ, cách đọc, nghĩa, Hán Việt)</span>' +
        '<input type="search" id="lstQ" value="' + esc(st.q) + '" autocomplete="off"></label>' +
        sel('lstStatus', 'Trạng thái', statuses, st.status) + sel('lstKind', 'Loại thẻ', kinds, st.kind) +
      '</div><p class="note" id="lstCount" aria-live="polite"></p></div>' +
      '<div class="anki-tablewrap"><table class="anki-table anki-cards"><thead><tr><th>Mặt trước</th><th>Mặt sau</th><th>Trạng thái</th><th>Đến hạn</th></tr></thead>' +
      '<tbody id="lstBody"></tbody></table></div>' +
      '<div class="toolbar"><button class="btn" id="lstMore" hidden>Hiện thêm</button></div>';
    root.innerHTML = h;
    var body = root.querySelector('#lstBody'), more = root.querySelector('#lstMore'), countEl = root.querySelector('#lstCount');
    var list = [], shown = 0, now = Date.now(), observer = null;
    function rowHtml(c, i) {
      var f = JPDDecks.buildFace(c), s = JPDDecks.cardStatus(c, progress, now, SRS);
      var label = STATUS_LABEL[s.key] + (s.due ? ' · đến hạn' : '');
      var due = s.key === 'new' || s.key === 'susp' || s.dueDay == null ? '—' : fmtDay(s.dueDay);
      return '<tr class="anki-row" data-i="' + i + '" tabindex="0" aria-expanded="false"><td class="jp">' + esc(sideText(f, 'front')) +
        '</td><td class="jp">' + esc(sideText(f, 'back')) + '</td><td>' + esc(label) + '</td><td>' + esc(due) + '</td></tr>';
    }
    function more1() {
      var end = Math.min(list.length, shown + LIST_STEP), h2 = '';
      for (var i = shown; i < end; i++) h2 += rowHtml(list[i], i);
      body.insertAdjacentHTML('beforeend', h2);
      shown = end;
      more.hidden = shown >= list.length;
    }
    function apply() {
      now = Date.now();
      list = JPDDecks.listFilter(res.cards, st, progress, now, SRS);
      body.innerHTML = ''; shown = 0;
      countEl.textContent = list.length.toLocaleString('vi-VN') + ' / ' + res.cards.length.toLocaleString('vi-VN') + ' thẻ';
      if (!list.length) body.innerHTML = '<tr><td colspan="4" class="note">Không có thẻ nào khớp bộ lọc.</td></tr>';
      else more1();
    }
    function toggle(tr) {
      var open = tr.getAttribute('aria-expanded') === 'true', next = tr.nextElementSibling;
      if (open) { if (next && next.classList.contains('anki-rowdetail')) next.remove(); tr.setAttribute('aria-expanded', 'false'); return; }
      var c = list[+tr.getAttribute('data-i')], f = JPDDecks.buildFace(c);
      tr.insertAdjacentHTML('afterend', '<tr class="anki-rowdetail"><td colspan="4"><div class="anki-detail">' +
        '<div><div class="anki-label">Mặt trước · ' + esc(dirLabel(c)) + '</div><div class="anki-face">' + renderFace(f, 'front') + '</div></div>' +
        '<div><div class="anki-label">Mặt sau</div><div class="anki-face">' + renderFace(f, 'back') + '</div></div>' +
        '<div class="anki-label">' + esc(lessonText(c)) + '</div></div></td></tr>');
      tr.setAttribute('aria-expanded', 'true');
    }
    body.addEventListener('click', function (e) { var tr = e.target.closest('.anki-row'); if (tr) toggle(tr); });
    body.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      var tr = e.target.closest('.anki-row'); if (tr) { e.preventDefault(); toggle(tr); }
    });
    var timer = null;
    root.querySelector('#lstQ').addEventListener('input', function (e) {
      st.q = e.target.value; clearTimeout(timer); timer = setTimeout(apply, 150);
    });
    root.querySelector('#lstStatus').addEventListener('change', function (e) { st.status = e.target.value; apply(); });
    root.querySelector('#lstKind').addEventListener('change', function (e) { st.kind = e.target.value; apply(); });
    more.addEventListener('click', more1);
    if (window.IntersectionObserver) {
      observer = new IntersectionObserver(function (en) { if (en[0].isIntersecting && !more.hidden) more1(); }, { rootMargin: '400px' });
      observer.observe(more);
    }
    apply();
  }

  /* ----------------------------------------------- deck "Của tôi": quản lý */
  function myPanel(decl) {
    if (!decl.my) return '';
    return '<div class="anki-panel anki-my"><h2>Quản lý deck</h2>' +
      '<div class="anki-form"><label class="anki-field"><span>Tên deck (tối đa ' + JPDDecks.my.NAME_MAX + ' ký tự)</span>' +
      '<input type="text" id="myName" maxlength="' + JPDDecks.my.NAME_MAX + '" value="' + esc(decl.label) + '"></label></div>' +
      '<div class="toolbar"><button class="btn" id="myRename">Đổi tên</button>' +
      '<a class="btn" href="#/anki/' + esc(decl.id) + '/edit">Thay CSV</a>' +
      '<button class="btn" id="myDel" aria-expanded="false" aria-controls="myDelBox">Xóa deck</button></div>' +
      '<p class="anki-error" id="myMsg" hidden></p>' +
      '<div class="anki-confirm" id="myDelBox" hidden><p>Xóa deck "' + esc(decl.label) + '"? Tiến độ các thẻ KHÔNG bị xóa ' +
      '(tiến độ lưu theo ID thẻ, dùng chung); tạo lại deck cùng nội dung thì tiến độ quay lại.</p>' +
      '<div class="toolbar"><button class="btn primary" id="myDelYes">Xóa deck</button><button class="btn" id="myDelNo">Hủy</button></div></div></div>';
  }
  function bindMyPanel(root, decl) {
    if (!decl.my) return;
    var msg = root.querySelector('#myMsg'), box = root.querySelector('#myDelBox'), del = root.querySelector('#myDel');
    function fail(t) { msg.textContent = t; msg.hidden = false; }
    root.querySelector('#myRename').addEventListener('click', function () {
      var name = root.querySelector('#myName').value.trim();
      if (!name) { fail('Tên deck không được để trống.'); return; }
      if (name.length > JPDDecks.my.NAME_MAX) { fail('Tên deck tối đa ' + JPDDecks.my.NAME_MAX + ' ký tự.'); return; }
      var list = copyDecks();
      list.forEach(function (d) { if (d.id === decl.id) d.name = name; });
      var err = saveMy(list);
      if (err) { fail(err); return; }
      syncMyDecks();
      renderDeck(root, JPDDecks.get(decl.id));
    });
    del.addEventListener('click', function () {
      var open = del.getAttribute('aria-expanded') !== 'true';
      del.setAttribute('aria-expanded', open ? 'true' : 'false');
      box.hidden = !open;
    });
    root.querySelector('#myDelNo').addEventListener('click', function () { del.setAttribute('aria-expanded', 'false'); box.hidden = true; });
    root.querySelector('#myDelYes').addEventListener('click', function () {
      var err = saveMy(copyDecks().filter(function (d) { return d.id !== decl.id; }));
      if (err) { fail(err); return; }
      if (filters.decks[decl.id]) { delete filters.decks[decl.id]; saveFilters(); }
      syncMyDecks();
      go('#/anki');
    });
  }

  /* Tạo deck mới (def = null) hoặc thay CSV của deck có sẵn (def; giữ id nên giữ tiến độ). */
  function renderCreate(root, def) {
    undo = null;
    var kind = def ? def.kind : 'kotoba', parsed = null;
    var back = '#/anki' + (def ? '/' + def.id : '');
    root.innerHTML = head(def ? 'Thay CSV · ' + def.name : 'Tạo deck', '<a class="anki-link" href="' + esc(back) + '">← Quay lại</a>') +
      '<div class="anki-panel"><div class="anki-form">' +
        '<label class="anki-field"><span>Tên deck (tối đa ' + JPDDecks.my.NAME_MAX + ' ký tự)</span>' +
        '<input type="text" id="myNewName" maxlength="' + JPDDecks.my.NAME_MAX + '" value="' + esc(def ? def.name : '') + '"' +
        (def ? ' disabled' : '') + '></label></div>' +
        '<div class="anki-label">Loại deck</div><div class="anki-chips">' +
          '<button class="btn btn-sm" data-kind="kotoba" aria-pressed="' + (kind === 'kotoba') + '"' + (def ? ' disabled' : '') + '>Kotoba</button>' +
          '<button class="btn btn-sm" data-kind="kanji" aria-pressed="' + (kind === 'kanji') + '"' + (def ? ' disabled' : '') + '>Kanji</button></div>' +
        '<p class="note">Kotoba: word,reading,meaning,hanviet,vt,note. Kanji: char,on,kun,hanviet,meaning,compounds. ' +
          'File UTF-8 có dòng tiêu đề (xem tools/CSV-FORMAT.md).</p>' +
        '<div class="toolbar"><label class="btn" for="myFile">Chọn file .csv</label>' +
          '<input type="file" id="myFile" accept=".csv,text/csv" class="anki-file"><span class="note" id="myFileName"></span></div>' +
        '<label class="anki-field anki-field-wide"><span>Hoặc dán nội dung CSV</span>' +
          '<textarea id="myText" rows="6" class="anki-textarea jp" spellcheck="false"></textarea></label>' +
        '<div class="toolbar"><button class="btn" id="myPreview">Xem trước</button>' +
          '<button class="btn primary" id="mySave" disabled>Lưu deck</button></div>' +
        '<p class="anki-error" id="myErr" hidden></p><div id="myPrev"></div></div>';
    var err = root.querySelector('#myErr'), prev = root.querySelector('#myPrev'), save = root.querySelector('#mySave');
    var text = root.querySelector('#myText');
    function reset() { err.hidden = true; save.disabled = true; parsed = null; prev.innerHTML = ''; }
    function fail(t) { reset(); err.textContent = t; err.hidden = false; }
    on(root, '[data-kind]', 'click', function (b) {
      kind = b.getAttribute('data-kind');
      each(root, '[data-kind]', function (x) { setPressed(x, x === b); });
      reset();
    });
    text.addEventListener('input', reset);
    root.querySelector('#myFile').addEventListener('change', function (e) {
      var file = e.target.files && e.target.files[0];
      if (!file) return;
      if (file.size > JPDDecks.my.LIMIT_DECK) { fail('File lớn hơn 1,5 MB, vượt giới hạn một deck.'); e.target.value = ''; return; }
      var rd = new FileReader();
      rd.onload = function () {
        text.value = String(rd.result || '').replace(/^﻿/, '');
        root.querySelector('#myFileName').textContent = file.name;
        e.target.value = '';
        preview();
      };
      rd.onerror = function () { fail('Không đọc được file.'); };
      rd.readAsText(file, 'utf-8');
    });
    root.querySelector('#myPreview').addEventListener('click', preview);
    function preview() {
      reset();
      var csv = text.value.replace(/^﻿/, '');
      var lim = JPDDecks.my.checkLimits([], csv);
      if (lim) { fail(lim); return; }
      var r = JPDDecks.my.parse(JPDDecks.my.decl({ id: def ? def.id : 'my-preview', name: 'x', kind: kind, csv: '' }), kind, csv);
      if (!r.ok) { fail(r.error); return; }
      parsed = { csv: csv, r: r };
      var cols = JPDDecks.CSV_COLS[kind].known.filter(function (c) { return r.header.indexOf(c) >= 0; });
      prev.innerHTML = '<div class="anki-preview"><p><b>' + r.rows.length + '</b> dòng, <b>' + r.cards.length + '</b> thẻ, ' +
        r.warnings.length + ' cảnh báo.</p>' + warningsPanel(r.warnings, '__create') +
        '<div class="anki-label">5 dòng đầu</div><div class="anki-tablewrap"><table class="anki-table"><thead><tr><th>dòng</th>' +
        cols.map(function (c) { return '<th>' + esc(c) + '</th>'; }).join('') + '</tr></thead><tbody>' +
        r.rows.slice(0, 5).map(function (row) {
          return '<tr><td>' + esc(row._line || '') + '</td>' + cols.map(function (c) { return '<td class="jp">' + esc(row[c] || '') + '</td>'; }).join('') + '</tr>';
        }).join('') + '</tbody></table></div></div>';
      var wt = prev.querySelector('#ankiWarnToggle');
      if (wt) wt.addEventListener('click', function () {
        var open = wt.getAttribute('aria-expanded') !== 'true';
        wt.setAttribute('aria-expanded', open ? 'true' : 'false');
        prev.querySelector('#ankiWarnList').hidden = !open;
      });
      save.disabled = false;
    }
    save.addEventListener('click', function () {
      if (!parsed) return;
      var name = def ? def.name : root.querySelector('#myNewName').value.trim();
      if (!name) { err.textContent = 'Hãy đặt tên deck.'; err.hidden = false; return; }
      if (name.length > JPDDecks.my.NAME_MAX) { err.textContent = 'Tên deck tối đa ' + JPDDecks.my.NAME_MAX + ' ký tự.'; err.hidden = false; return; }
      var list = copyDecks(), id;
      if (def) {
        id = def.id;
        list.forEach(function (d) { if (d.id === id) d.csv = parsed.csv; });
      } else {
        var taken = {};
        JPDDecks.list().forEach(function (d) { taken[d.id] = 1; });
        id = JPDDecks.my.newId(Date.now(), taken);
        list.push({ id: id, name: name, kind: kind, csv: parsed.csv, createdAt: Date.now() });
      }
      var e2 = saveMy(list);
      if (e2) { err.textContent = e2; err.hidden = false; return; }
      syncMyDecks();
      go('#/anki/' + id);
    });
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
  function dirLabel(c) {
    if (c.type === 'H') return c.dir === 'm2k' ? 'Kanji B · nghĩa → chữ' : 'Kanji A · chữ → nghĩa';
    if (c.type === 'C') return c.dir === 'jp2vi' ? 'Từ ghép' : 'Từ ghép · Việt → Nhật';
    return c.dir === 'jp2vi' ? 'Nhật → Việt' : c.dir === 'vi2jp' ? 'Việt → Nhật' : 'Kanji';
  }

  /* -------------------------------------------------------------- màn ôn */
  function renderStudy(root, decl) {
    var res = results[decl.id];
    if (!res || res.status !== 'ok') { renderDeck(root, decl); return; }
    if (!undo || undoDeck !== decl.id) { undo = SRS.makeUndo(20); undoDeck = decl.id; }
    var cards = deckCards(decl), byId = {};
    cards.forEach(function (c) { byId[c.id] = c; });
    var cur = null, shown = false, forced = null, sinceNew = 0, earlyIds = [];   // earlyIds: đợt ôn sớm đang chọn

    function next() {
      var now = Date.now();
      var q = SRS.buildQueue(cards, progress, limits(decl.id), decl.id, now);
      cur = null;
      if (forced && byId[forced] && !(progress.susp && progress.susp[forced])) cur = byId[forced];
      forced = null;
      if (!cur) cur = SRS.nextCard(q, { order: orderFor(decl.id), sinceNew: sinceNew });
      // hết thẻ thường thì tới đợt ôn sớm (thẻ trả lời xong tự rời q.early)
      if (!cur) cur = q.early.filter(function (c) { return earlyIds.indexOf(c.id) >= 0; })[0] || null;
      shown = false;
      if (!cur) { finished(q); return; }
      draw(q);
    }

    function draw(q) {
      var face = JPDDecks.buildFace(cur), now = Date.now(), kind = SRS.kindOf(progress.cards[cur.id]);
      var pv = SRS.preview(progress.cards[cur.id] || null, now);
      root.innerHTML = '<div class="anki-study" id="ankiStudy">' + warnHtml() +
        '<div class="anki-top"><a href="#/anki/' + esc(decl.id) + '">' + esc(decl.label) + '</a>' +
          '<span class="anki-counts">' + count('anki-n-new', q.counts.fresh, 'mới', kind === 'new') +
          count('anki-n-learn', q.counts.learn, 'đang học', kind === 'learn') + count('anki-n-due', q.counts.review, 'ôn', kind === 'review') + '</span></div>' +
        '<div class="anki-card">' +
          '<div class="anki-dir">' + dirLabel(cur) + (lessonText(cur) ? ' · ' + esc(lessonText(cur)) : '') +
            (q.early.indexOf(cur) >= 0 ? ' · Ôn sớm' : '') + '</div>' +
          '<div class="anki-front anki-face">' + renderFace(face, 'front') + '</div>' +
          '<div class="anki-back anki-face" id="ankiBack"' + (shown ? '' : ' hidden') + '>' + renderFace(face, 'back') + '</div>' +
        '</div>' +
        '<div class="anki-actions" id="ankiShowRow"' + (shown ? ' hidden' : '') + '>' +
          '<button class="btn primary anki-show" id="ankiShow">Hiện đáp án</button></div>' +
        '<div class="anki-grades" id="ankiGrades"' + (shown ? '' : ' hidden') + '>' +
          grade(1, 'Again', 'Quên', pv[1]) + grade(2, 'Hard', 'Khó', pv[2]) + grade(3, 'Good', 'Được', pv[3]) + grade(4, 'Easy', 'Dễ', pv[4]) +
        '</div>' +
        // chỉ còn thẻ đang học: cho thêm thẻ mới ngay tại đây, khỏi phải xem mãi một thẻ
        (kind === 'learn' && !q.review.length && !q.fresh.length && q.counts.freshAll
          ? '<div class="toolbar toolbar-center"><button class="btn" id="ankiAddNew">Thêm 10 thẻ mới</button></div>' : '') +
        '<div class="toolbar toolbar-center">' +
          '<button class="btn btn-sm" id="ankiUndo"' + (undo.size() ? '' : ' disabled') + '>Hoàn tác</button>' +
          '<button class="btn btn-sm" id="ankiSusp">Bỏ thẻ</button></div>' +
        '<p class="anki-keys">Space/Enter: hiện đáp án · 1–4: chấm điểm<br>Z: hoàn tác · B: bỏ thẻ</p>' +
      '</div>';
      var add = root.querySelector('#ankiAddNew');
      if (add) add.addEventListener('click', function () {
        SRS.extend(progress, 'new', 10, Date.now()); saveProgress();
        // nhảy luôn sang thẻ mới; thẻ đang kẹt sẽ quay lại khi đến hạn
        var f = SRS.buildQueue(cards, progress, limits(decl.id), decl.id, Date.now()).fresh[0];
        if (f) forced = f.id;
        next();
      });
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
      undo.push(progress, [cur.id], { kind: 'answer', sinceNew: sinceNew });
      var prev = progress.cards[cur.id] || null;
      SRS.record(progress, decl.id, cur.id, r, Date.now());
      sinceNew = SRS.nextSinceNew(sinceNew, prev);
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
      if (snap.info && typeof snap.info.sinceNew === 'number') sinceNew = snap.info.sinceNew;
      forced = snap.ids[0];
      next();
    }

    function finished(q) {
      var later = q.nextLearnDue;
      root.innerHTML = '<div class="anki-study" id="ankiStudy">' + warnHtml() +
        '<div class="anki-done"><h1>' + (!cards.length ? 'Không có thẻ nào theo bộ lọc' : later ? 'Tạm xong, còn thẻ đang học' : 'Bạn đã hoàn thành hôm nay') + '</h1>' +
        '<p class="sub">' + esc(decl.label) + ' · ' + cards.length + ' thẻ theo bộ lọc.</p>' +
        (later ? '<p>Còn ' + q.laterLearn.length + ' thẻ đang học, đến hạn sau ' + esc(SRS.formatInterval(later - Date.now())) + '.</p>' : '') +
        (q.counts.reviewDue > q.counts.review || q.counts.freshAll > q.counts.fresh
          ? '<p class="note">Đã đạt giới hạn mỗi ngày (chỉnh ở Cài đặt, nhớ chỉnh cả "mỗi deck" lẫn "cả ngày"),<br>hoặc bấm Học thêm bên dưới.</p>' : '') +
        (q.counts.buried ? '<p class="note">' + q.counts.buried + ' thẻ bị hoãn vì thẻ "anh em" (cùng mặt chữ) mới học trong 2 ngày gần đây hoặc đang học dở.</p>' : '') +
        '<div class="toolbar toolbar-center">' +
          (q.counts.freshAll > q.counts.fresh ? '<button class="btn" id="ankiMoreNew">Học thêm 10 thẻ mới</button>' : '') +
          (q.counts.reviewDue > q.counts.review ? '<button class="btn" id="ankiMoreRev">Ôn thêm 50 thẻ</button>' : '') +
          (q.early.length ? '<button class="btn" id="ankiEarly">Ôn sớm ' + Math.min(10, q.early.length) + ' thẻ đang học</button>' : '') +
        '</div>' +
        '<div class="toolbar toolbar-center">' +
          (later ? '<button class="btn primary" id="ankiAgain">Kiểm tra lại</button>' : '') +
          '<a class="btn' + (later ? '' : ' primary') + '" href="#/anki/' + esc(decl.id) + '">Xem tiến độ</a>' +
          '<a class="btn" href="#/anki/' + esc(decl.id) + '/list">Xem danh sách</a>' +
          '<a class="btn" href="#/anki">Tất cả deck</a></div>' +
        // chỉ hiện khi còn thao tác để hoàn tác
        (undo.size() ? '<div class="toolbar toolbar-center"><button class="btn btn-sm" id="ankiUndo">Hoàn tác</button></div>' : '') + '</div></div>';
      function more(id, kind, n) {
        var b = root.querySelector(id);
        if (b) b.addEventListener('click', function () { SRS.extend(progress, kind, n, Date.now()); saveProgress(); next(); });
      }
      more('#ankiMoreNew', 'new', 10);
      more('#ankiMoreRev', 'review', 50);
      var early = root.querySelector('#ankiEarly');
      if (early) early.addEventListener('click', function () {
        earlyIds = q.early.slice(0, 10).map(function (c) { return c.id; });
        next();
      });
      var again = root.querySelector('#ankiAgain');
      if (again) again.addEventListener('click', next);
      var back = root.querySelector('#ankiUndo');
      if (back) back.addEventListener('click', doUndo);
    }

    // Bàn phím: một listener; tự gỡ khi màn ôn không còn trong trang.
    activeKey = function (e) {
      if (!document.getElementById('ankiStudy')) { document.removeEventListener('keydown', activeKey); activeKey = null; return; }
      if (e.isComposing || e.keyCode === 229 || e.ctrlKey || e.metaKey || e.altKey) return;
      var tag = e.target && e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      var k = e.key;
      // đè giữ phím: bỏ các lần lặp để không chấm/bỏ liền nhiều thẻ
      if (e.repeat && /^([ 1-4zZbB]|Enter)$/.test(k)) { e.preventDefault(); return; }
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
        '<label class="anki-field"><span>Thứ tự thẻ mới và thẻ ôn</span><select id="set-order">' +
          SRS.ORDERS.map(function (k) { return '<option value="' + k + '"' + (settings.order === k ? ' selected' : '') + '>' + esc(ORDER_LABEL[k]) + '</option>'; }).join('') +
        '</select></label>' +
      '</div><div class="toolbar"><button class="btn primary" id="ankiSaveSet">Lưu</button>' +
        '<span class="note" id="ankiSaved" hidden>Đã lưu.</span></div>' +
      '<p class="note">Ngày mới bắt đầu lúc 5:00 sáng theo giờ máy. Muốn đặt riêng cho một deck: mở deck đó (mục "Cài đặt deck này").</p></div>' +
      '<div class="anki-panel"><h2>Bộ nhớ</h2><p id="ankiUsage">Dung lượng đã dùng: ' + used.toLocaleString('vi-VN') +
        ' / ' + QUOTA.toLocaleString('vi-VN') + ' ký tự (' + (Math.round(used / QUOTA * 1000) / 10).toLocaleString('vi-VN') + '%)</p></div>' +
      '<div class="anki-panel"><h2>Sao lưu</h2>' +
        '<p class="note">Chỉ sao lưu tiến độ Ôn Anki (cùng cài đặt và bộ lọc), không gồm điểm bài kiểm tra và từ cần lưu ý của flashcard.</p>' +
        '<p class="note" id="ankiLast">' + esc(lastExportText()) + '</p>' +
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
      settings.order = SRS.normOrder(root.querySelector('#set-order').value, 'mix');
      if (saveSettings()) root.querySelector('#ankiSaved').hidden = false;
    });
    root.querySelector('#ankiExport').addEventListener('click', exportFile);
    root.querySelector('#ankiFile').addEventListener('change', function (e) {
      var file = e.target.files && e.target.files[0];
      if (!file) return;
      var rd = new FileReader();
      rd.onload = function () { showImport(root, parseFullBackup(String(rd.result || ''))); e.target.value = ''; };
      rd.onerror = function () { showImport(root, { ok: false, error: 'Không đọc được file' }); };
      rd.readAsText(file);
    });
  }

  function exportFile() {
    var now = new Date();
    var data = SRS.exportData(progress, settings, filters, now.getTime());
    data.extras = extras;
    data.mydecks = { version: 1, decks: mydecks.decks };      // Prompt 4: kèm deck Của tôi (trường thêm, version vẫn 1)
    var name = 'jpd-anki-' + now.getFullYear() + pad(now.getMonth() + 1) + pad(now.getDate()) + '.json';
    var blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    try { localStorage.setItem(KEY_LAST_EXPORT, String(now.getTime())); } catch (e) { /* bộ nhớ đầy: bỏ qua */ }
    var el = document.getElementById('ankiLast');
    if (el) el.textContent = lastExportText();
  }
  function lastExportText() {
    var t = 0;
    try { t = Number(localStorage.getItem(KEY_LAST_EXPORT)) || 0; } catch (e) { t = 0; }
    if (!t) return 'Chưa ghi nhận lần xuất sao lưu nào.';
    var d = new Date(t);
    return 'Sao lưu lần cuối: ' + pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }

  /* Kiểm tra cả phần mydecks (nếu có) trước khi ghi gì; file cũ không có mydecks vẫn nhập được. */
  function parseFullBackup(text) {
    var r = SRS.parseBackup(text);
    if (!r.ok) return r;
    var o = JSON.parse(text);
    r.extras = {};
    if (o.extras !== undefined) {
      var xd = o.extras && o.extras.decks;
      if (!xd || typeof xd !== 'object' || Array.isArray(xd)) return { ok: false, error: 'phần từ thêm không hợp lệ' };
      Object.keys(xd).forEach(function (id) {
        var l = Array.isArray(xd[id]) ? xd[id].map(cleanExtra).filter(Boolean) : [];
        if (l.length) r.extras[id] = l;
      });
    }
    r.mydecks = [];
    if (o.mydecks !== undefined) {
      var v = JPDDecks.my.validate(o.mydecks);
      if (!v.ok) return { ok: false, error: 'phần deck "Của tôi" không hợp lệ (' + v.error + ')' };
      r.mydecks = v.decks;
    }
    return r;
  }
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
    var conflicts = JPDDecks.my.conflicts(mydecks.decks, r.mydecks || []), myMode = 'keep-both';
    var xn = Object.keys(r.extras || {}).reduce(function (a, id) { return a + r.extras[id].length; }, 0);
    box.innerHTML = '<p>File có <b>' + r.cardCount + '</b> thẻ đã học, <b>' + xn + '</b> từ thêm và <b>' + (r.mydecks || []).length + '</b> deck "Của tôi". Máy này đang có ' +
      Object.keys(progress.cards || {}).length + ' thẻ, ' + mydecks.decks.length + ' deck "Của tôi".</p>' +
      (conflicts ? '<p>' + conflicts + ' deck trùng id nhưng khác nội dung:</p><div class="anki-chips">' +
        '<button class="btn btn-sm" data-mymode="keep-both" aria-pressed="true">Giữ cả hai (đổi id deck nhập)</button>' +
        '<button class="btn btn-sm" data-mymode="overwrite" aria-pressed="false">Ghi đè deck trùng</button></div>' : '') +
      '<div class="toolbar"><button class="btn primary" data-import="merge">Gộp</button>' +
      '<button class="btn" data-import="replace">Ghi đè</button><button class="btn" data-import="cancel">Hủy</button></div>' +
      '<p class="note">Gộp: mỗi thẻ giữ bản có nhiều lượt trả lời hơn (bằng nhau thì bản mới hơn), giữ cài đặt hiện tại. ' +
      'Ghi đè: thay toàn bộ tiến độ, cài đặt và bộ lọc Ôn Anki bằng nội dung file. Deck "Của tôi" và từ thêm hiện có không bị xóa (từ thêm trong file được gộp vào).</p>';
    on(box, '[data-mymode]', 'click', function (b) {
      myMode = b.getAttribute('data-mymode');
      each(box, '[data-mymode]', function (x) { setPressed(x, x === b); });
    });
    on(box, '[data-import]', 'click', function (b) {
      var mode = b.getAttribute('data-import');
      if (mode === 'cancel' || !pendingImport) { box.hidden = true; pendingImport = null; return; }
      var newMy = JPDDecks.my.merge(mydecks.decks, pendingImport.mydecks || [], myMode, Date.now());
      var limErr = JPDDecks.my.checkLimits(newMy);
      if (limErr) { box.innerHTML = '<p class="anki-error">Không nhập được: ' + esc(limErr) + ' Dữ liệu hiện tại không đổi.</p>'; pendingImport = null; return; }
      var next = SRS.applyBackup({ progress: progress, settings: settings, filters: filters }, pendingImport.data, mode);
      var old = { p: progress, s: settings, f: filters }, oldMy = mydecks.decks;
      progress = next.progress; if (!progress.cards) progress.cards = {};
      settings = normSettings(merge(DEFAULTS, next.settings || {}));
      filters = next.filters && next.filters.decks ? next.filters : { v: 1, decks: {} };
      var myErr = (pendingImport.mydecks || []).length ? saveMy(newMy) : '';
      if (myErr || !(saveProgress() && saveSettings() && saveFilters())) {
        progress = old.p; settings = old.s; filters = old.f;
        saveProgress(); saveSettings(); saveFilters();
        if (!myErr && (pendingImport.mydecks || []).length) saveMy(oldMy);
        box.innerHTML = '<p class="anki-error">' + esc(myErr || WARN) + '</p>';
        return;
      }
      mergeExtras(pendingImport.extras); saveExtras();
      Object.keys(extras.decks).forEach(applyExtras);
      pendingImport = null;
      syncMyDecks();
      renderSettings(root);
      var b2 = root.querySelector('#ankiImport');
      b2.hidden = false;
      b2.innerHTML = '<p>Đã ' + (mode === 'merge' ? 'gộp' : 'ghi đè') + '. Hiện có ' + Object.keys(progress.cards).length + ' thẻ đã học.</p>';
    });
  }
})();
