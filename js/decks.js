/* Deck cho chế độ Ôn Anki: khai báo deck, normKey, senses, dựng thẻ.
   Chạy được trong trình duyệt (window.JPDDecks) và trong Node (module.exports).

   Thêm deck mới = gọi JPDDecks.register({...}) với:
     id, label, group, kind: 'kotoba' | 'kanji',
     filters: { lessons: <book id> | null, kata: true|false },
     sensesScope: phạm vi tra data/anki-senses.js (VD 'shokyu', 'n5'),
     source(env, done): gọi done({cards, warnings, status, message, report})
       status: 'ok' | 'empty' | 'error' | 'offline' | 'needs-http'
       (có thể bất đồng bộ). Deck đọc nguồn mới (CSV, "Của tôi") chỉ cần chuẩn
       hóa mỗi mục thành {type, w, k, m, hv, vt, lesson} rồi gọi
       JPDDecks.buildCards(decl, items, senses) — không viết lại phần dựng thẻ.

   ID thẻ (tiến độ dùng chung theo ID giữa các deck cùng loại):
     từ vựng   V|<nw>|<nr>|jp2vi   V|<nw>|<nr>|vi2jp
     từ ghép   C|<nw>|<nr>|jp2vi   C|<nw>|<nr>|vi2jp   (kanji[].w, yomeru 読める)
     kanji đơn H|<chữ>|k2m
   nw = normKey(w), nr = normKey(k || w); sense thứ 2, 3… thêm #2, #3 sau nr.
   Khóa anh em (sib) = ID bỏ phần chiều. */
(function (root) {
  'use strict';

  /* ------------------------------------------------------------ normKey */
  /* NFKC đổi （）［］～ thành ( ) [ ] ~ nên các regex dưới viết theo dạng sau
     chuẩn hóa. Giữ dấu ～ trong khóa (本 ≠ ～本); không bỏ します, [ある]. */
  function normKey(s) {
    s = String(s == null ? '' : s).normalize('NFKC');
    s = s.replace(/\s+/g, '');
    s = s.replace(/\(例:[^)]*\)/g, '');
    s = s.replace(/[~～〜]/g, '~');
    s = s.replace(/^(\((お|ご|どうぞ)\))+/, '');
    s = s.replace(/(\(する\)|\[する\])$/, '');
    return s;
  }

  /* Nghĩa dạng "Lạc (道に迷う。— Lạc đường.)" → ví dụ chỉ ở mặt sau
     (cùng biểu thức với flash.js EXAMPLE_IN_MEANING). */
  var EXAMPLE_IN_MEANING = /^(.*?)\s*\(([^()]*[぀-ヿ㐀-鿿][^()]*?)\s*—\s*([^()]*)\)\s*$/;
  function splitExample(m) {
    m = String(m || '').trim();
    var mm = m.match(EXAMPLE_IN_MEANING);
    return mm ? { m: mm[1].trim(), ex: mm[2].trim(), exVi: mm[3].trim() } : { m: m, ex: '', exVi: '' };
  }

  /* ------------------------------------------------------------- escape */
  function escLocal(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function esc(s) { return (root.esc || escLocal)(s); }
  function vtMeaning(card, m) {
    if (root.vtMeaning) return root.vtMeaning(card, m);
    var text = esc(m);
    return card.vt ? '<span class="vt">Động từ nhóm ' + esc(card.vt) + '</span> · ' + text : text;
  }
  function isKata(card) {
    var f = root.isKatakanaWord;
    return f ? f({ w: card.w }) : false;
  }

  /* --------------------------------------------------------------- senses */
  function senseIndex(senses, scope) {
    var idx = {};
    (senses || []).forEach(function (s) {
      if (s.scope !== scope) return;
      idx[s.type + '|' + normKey(s.w) + '|' + normKey(s.r || s.w)] = s;
    });
    return idx;
  }

  /* ---------------------------------------------------------- dựng thẻ */
  /* items: mục nguồn đã chuẩn hóa, theo thứ tự deck:
       {type:'V'|'C', w, k, m, hv, vt, lesson}      (m có thể chứa câu ví dụ)
       {type:'H', c, on, kun, hv, m, lesson}
     Trả về {cards, notes, report}. Mỗi mục nguồn hoặc thành một thẻ gốc (note),
     hoặc được gộp vào note khác và có một dòng trong report.merged. */
  function buildCards(decl, items, senses) {
    var report = { merged: [], senses: [], warnings: [], sources: items.length };
    var sIdx = senseIndex(senses, decl.sensesScope);
    var groups = {}, order = [];

    items.forEach(function (it, i) {
      var key;
      if (it.type === 'H') key = 'H|' + it.c;
      else key = it.type + '|' + normKey(it.w) + '|' + normKey(it.k || it.w);
      if (!groups[key]) { groups[key] = []; order.push(key); }
      groups[key].push({ it: it, i: i, sp: it.type === 'H' ? { m: it.m } : splitExample(it.m) });
    });

    var notes = [];
    order.forEach(function (key) {
      var g = groups[key], first = g[0];
      if (first.it.type === 'H') {
        notes.push(noteFrom(key, g.slice(0, 1), {}));
        g.slice(1).forEach(function (x) {
          report.merged.push(mergeLine(decl, key, x, 'trùng chữ kanji trong deck, giữ mục đầu (' + lessonOf(first) + ')'));
        });
        return;
      }
      var distinct = uniq(g.map(function (x) { return x.sp.m; }));
      if (distinct.length === 1) {
        notes.push(noteFrom(key, g, {}));
        g.slice(1).forEach(function (x) { report.merged.push(mergeLine(decl, key, x, 'trùng khóa, nghĩa giống hệt')); });
        return;
      }
      var s = sIdx[key];
      if (s && s.mode === 'split') {
        var buckets = s.senses.map(function () { return []; });
        g.forEach(function (x) {
          var k = pickSense(s.senses, x);
          if (k < 0) {
            k = 0;
            report.warnings.push(decl.id + ': ' + key + ' — mục bài ' + lessonOf(x) + ' "' + x.sp.m + '" không khớp sense nào, gán sense 1');
          }
          buckets[k].push(x);
        });
        buckets.forEach(function (b, k) {
          if (!b.length) { report.warnings.push(decl.id + ': ' + key + ' — sense ' + (k + 1) + ' không có mục nguồn nào'); return; }
          var nkey = k === 0 ? key : key + '#' + (k + 1);
          notes.push(noteFrom(nkey, b, { m: s.senses[k].m }));
          b.slice(1).forEach(function (x) { report.merged.push(mergeLine(decl, nkey, x, 'cùng sense ' + (k + 1) + ' (tách theo anki-senses.js)')); });
        });
        report.senses.push(senseLine(decl, key, g, 'tách', s.why || ''));
        return;
      }
      var merged = s && s.mode === 'merge' ? s.m : distinct.join(' / ');
      notes.push(noteFrom(key, g, { m: merged }));
      g.slice(1).forEach(function (x) {
        report.merged.push(mergeLine(decl, key, x, s ? 'gộp nghĩa theo anki-senses.js' : 'nghĩa khác, mặc định gộp bằng " / "'));
      });
      if (s) report.senses.push(senseLine(decl, key, g, 'gộp → ' + merged, s.why || ''));
      else {
        report.senses.push(senseLine(decl, key, g, 'MẶC ĐỊNH gộp → ' + merged, 'chưa có trong data/anki-senses.js'));
        report.warnings.push(decl.id + ': ' + key + ' có nhiều nghĩa nhưng chưa có trong anki-senses.js, đã gộp bằng " / "');
      }
    });

    var cards = [];
    notes.forEach(function (n) {
      if (n.type === 'H') cards.push(cardOf(n, 'k2m'));
      else { cards.push(cardOf(n, 'jp2vi')); cards.push(cardOf(n, 'vi2jp')); }
    });
    return { cards: cards, notes: notes, report: report };
  }

  function pickSense(list, x) {
    for (var k = 0; k < list.length; k++) {
      var s = list[k];
      if (s.lessons && s.lessons.indexOf(x.it.lesson) >= 0) return k;
      if (s.from && (s.from.indexOf(x.sp.m) >= 0 || s.from.indexOf(String(x.it.m || '').trim()) >= 0)) return k;
    }
    return -1;
  }

  function noteFrom(key, g, over) {
    var a = g[0].it, sp = g[0].sp, n;
    var lessons = uniq(g.map(function (x) { return x.it.lesson; }));
    if (a.type === 'H') {
      var parts = String(a.m || '').split(/\s*[—–]\s*/);
      n = { key: key, type: 'H', w: a.c, on: a.on || '', kun: a.kun || '',
            hv: a.hv || parts[0] || '', m: a.hv ? (a.m || '') : parts.slice(1).join(' — '), lessons: lessons };
    } else {
      var spl = over.m !== undefined && over.m !== null ? splitExample(over.m) : sp;
      var ex = spl.ex || firstOf(g, function (x) { return x.sp.ex ? x.sp : null; });
      n = { key: key, type: a.type, w: a.w, k: a.k || '', r: a.k || a.w, m: spl.m,
            ex: ex ? (ex.ex || '') : '', exVi: ex ? (ex.exVi || '') : '',
            hv: a.hv || firstOf(g, function (x) { return x.it.hv || null; }) || '',
            vt: a.vt || firstOf(g, function (x) { return x.it.vt || null; }) || '',
            lessons: lessons };
    }
    return n;
  }
  function cardOf(n, dir) {
    var c = {};
    for (var k in n) c[k] = n[k];
    c.id = n.key + '|' + dir; c.sib = n.key; c.dir = dir;
    return c;
  }
  function firstOf(a, fn) { for (var i = 0; i < a.length; i++) { var v = fn(a[i]); if (v) return v; } return null; }
  function uniq(a) { var s = {}, o = []; a.forEach(function (x) { if (!s[x]) { s[x] = 1; o.push(x); } }); return o; }
  function lessonOf(x) { return x.it.lesson || '?'; }
  function mergeLine(decl, key, x, why) {
    return { deck: decl.id, key: key, lesson: lessonOf(x), w: x.it.w || x.it.c, m: x.sp.m || '', why: why };
  }
  function senseLine(decl, key, g, decision, why) {
    return { deck: decl.id, key: key, w: g[0].it.w,
             meanings: g.map(function (x) { return lessonOf(x) + ': ' + x.sp.m; }), decision: decision, why: why };
  }

  /* --------------------------------------------------- nguồn: sách đỏ/vàng */
  function itemsFromLessons(kind, lessons, skipped) {
    var items = [];
    lessons.forEach(function (L) {
      if (kind === 'kotoba') {
        (L.vocab || []).forEach(function (v) {
          items.push({ type: 'V', w: v.w, k: v.k || '', m: v.m, hv: v.hv || '', vt: v.vt || '', lesson: L.id });
        });
        return;
      }
      (L.kanji || []).forEach(function (k) {
        var parts = String(k.m || '').split(/\s*[—–]\s*/);
        items.push({ type: 'H', c: k.c, on: k.on || '', kun: k.kun || '', hv: parts[0] || '',
                     m: parts.slice(1).join(' — '), lesson: L.id });
        (k.w || []).forEach(function (x) {
          items.push({ type: 'C', w: x.jp, k: x.k || '', m: x.vi, hv: x.hv || '', lesson: L.id });
        });
      });
      // chỉ mục 読める thành thẻ (giống flash.js buildKanjiDeck)
      (L.yomeru || []).forEach(function (x) {
        if (x.src === '見て、わかる') { if (skipped) skipped.push(L.id + ': ' + x.jp); return; }
        items.push({ type: 'C', w: x.jp, k: x.k || '', m: x.vi, hv: x.hv || '', lesson: L.id });
      });
    });
    return items;
  }

  function bookSource(bookId, kind) {
    return function (env, done) {
      var decl = this;
      var book = (env.books || []).filter(function (b) { return b.id === bookId; })[0];
      if (!book) { done({ cards: [], warnings: [], status: 'error', message: 'Không có sách ' + bookId + ' trong manifest' }); return; }
      var ids = book.lessons.filter(function (l) { return l.file; }).map(function (l) { return l.id; });
      if (!ids.length) { done({ cards: [], warnings: [], status: 'empty' }); return; }
      env.loadLessons(ids, function (lessons) {
        var skipped = [];
        var items = itemsFromLessons(kind, lessons, skipped);
        var res = buildCards(decl, items, env.senses);
        res.report.skippedSeeOnly = skipped;
        var warnings = res.report.warnings.slice();
        if (lessons.length < ids.length) warnings.push('Tải được ' + lessons.length + '/' + ids.length + ' bài');
        done({ cards: res.cards, warnings: warnings, report: res.report,
               status: res.cards.length ? 'ok' : 'empty' });
      });
    };
  }

  /* -------------------------------------------------------------- registry */
  var registry = [];
  function register(decl) {
    if (!decl || !decl.id || typeof decl.source !== 'function') throw new Error('deck cần id + source');
    for (var i = 0; i < registry.length; i++) if (registry[i].id === decl.id) { registry[i] = decl; return decl; }
    registry.push(decl);
    return decl;
  }
  function get(id) { for (var i = 0; i < registry.length; i++) if (registry[i].id === id) return registry[i]; return null; }

  /* Chạy source của một deck; lỗi ném ra trong source thành status 'error'. */
  function load(decl, env, done) {
    var called = false;
    function finish(r) {
      if (called) return; called = true;
      r = r || {};
      var st = ['ok', 'empty', 'error', 'offline', 'needs-http'].indexOf(r.status) >= 0 ? r.status : 'error';
      done({ cards: st === 'ok' ? (r.cards || []) : [], warnings: r.warnings || [], status: st,
             message: r.message || (st === 'error' && !r.status ? 'source trả về trạng thái lạ' : ''), report: r.report || null });
    }
    try { decl.source.call(decl, env, finish); }
    catch (e) { finish({ status: 'error', message: String(e && e.message || e) }); }
  }

  var STATUS_TEXT = {
    ok: '', empty: 'chưa có dữ liệu', offline: 'Không tải được (đang offline)',
    'needs-http': 'Cần mở qua GitHub Pages để dùng deck này', error: 'Lỗi'
  };
  function statusText(res) {
    if (res.status === 'error') return 'Lỗi: ' + (res.message || 'không rõ lý do');
    return STATUS_TEXT[res.status] || '';
  }

  /* Lọc thẻ theo bộ lọc deck: {lessons: [id…] (rỗng = tất cả), kata: bool} */
  function filterCards(decl, cards, f) {
    f = f || {};
    var pick = {}, any = false;
    (f.lessons || []).forEach(function (id) { pick[id] = 1; any = true; });
    return cards.filter(function (c) {
      if (any && !c.lessons.some(function (id) { return pick[id]; })) return false;
      if (f.kata && decl.kind === 'kotoba' && decl.filters && decl.filters.kata && !isKata(c)) return false;
      return true;
    });
  }

  /* Một dòng cho danh sách deck (#/anki). Không bao giờ ném lỗi. */
  function summarize(decl, res, progress, limits, filter, now, SRS) {
    var row = { id: decl.id, label: decl.label, group: decl.group, status: res ? res.status : 'error',
                text: '', total: 0, fresh: 0, learn: 0, review: 0, suspended: 0 };
    try {
      if (!res || res.status !== 'ok') { row.text = statusText(res || { status: 'error', message: 'chưa tải' }); return row; }
      var cards = filterCards(decl, res.cards, filter);
      var q = SRS.buildQueue(cards, progress, limits, decl.id, now);
      row.total = cards.length; row.fresh = q.counts.fresh; row.learn = q.counts.learn;
      row.review = q.counts.review; row.suspended = q.counts.suspended;
    } catch (e) {
      row.status = 'error'; row.text = 'Lỗi: ' + (e && e.message || e);
    }
    return row;
  }

  /* ------------------------------------------------------------ mặt thẻ */
  function block(cls, html) { return '<div class="' + cls + '">' + html + '</div>'; }
  function labelled(label, html) { return '<div class="anki-label">' + esc(label) + '</div>' + html; }
  function wordBlock(c) {
    return block('anki-word jp', esc(c.w)) + (c.r && c.r !== c.w ? block('anki-reading jp', esc(c.r)) : '');
  }
  function hvBlock(c) { return c.hv ? labelled('Âm Hán Việt', block('anki-hv', esc(c.hv))) : ''; }
  function meanBlock(c) { return block('anki-mean', vtMeaning(c, c.m)); }

  /* {front, back} (HTML đã escape) */
  function faces(c) {
    if (c.type === 'H') {
      return {
        front: block('anki-kanji jp', esc(c.w)),
        back: block('anki-kanji anki-kanji-sm jp', esc(c.w)) +
              (c.on ? block('anki-onkun jp', '<span class="anki-tag">ON</span> ' + esc(c.on)) : '') +
              (c.kun ? block('anki-onkun jp', '<span class="anki-tag">KUN</span> ' + esc(c.kun)) : '') +
              hvBlock(c) + (c.m ? labelled('Nghĩa', block('anki-mean', esc(c.m))) : '')
      };
    }
    var ex = c.ex ? block('anki-ex jp', esc(c.ex)) + (c.exVi ? block('anki-ex-vi', esc(c.exVi)) : '') : '';
    if (c.dir === 'vi2jp') {
      return {
        front: block('anki-mean anki-mean-front', vtMeaning(c, c.m)),
        back: wordBlock(c) + hvBlock(c)
      };
    }
    return {
      front: block('anki-word jp', esc(c.w)),
      back: (c.r && c.r !== c.w ? block('anki-reading jp', esc(c.r)) : '') + meanBlock(c) + hvBlock(c) + ex
    };
  }

  /* ------------------------------------------------- 4 deck sách đỏ/vàng */
  [['shokyu', 'Sách đỏ', 'Sách đỏ 初級'], ['shochukyu', 'Sách vàng', 'Sách vàng 初中級']].forEach(function (b) {
    register({ id: b[0] + '-kotoba', label: b[1] + ' · Kotoba', group: b[2], kind: 'kotoba',
               filters: { lessons: b[0], kata: true }, sensesScope: b[0], source: bookSource(b[0], 'kotoba') });
    register({ id: b[0] + '-kanji', label: b[1] + ' · Kanji', group: b[2], kind: 'kanji',
               filters: { lessons: b[0], kata: false }, sensesScope: b[0], source: bookSource(b[0], 'kanji') });
  });

  var API = {
    normKey: normKey, splitExample: splitExample, buildCards: buildCards, itemsFromLessons: itemsFromLessons,
    bookSource: bookSource, register: register, get: get, list: function () { return registry.slice(); },
    load: load, statusText: statusText, filterCards: filterCards, summarize: summarize, faces: faces
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.JPDDecks = API;
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));
