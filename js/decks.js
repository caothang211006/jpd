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

  var MAX_COMPOUNDS = 4;      // số từ ghép tối đa ở mặt sau thẻ kanji đơn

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

  /* ------------------------------------------------------------- lọc */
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
      groups[key].push({ it: it, i: i, first: groups[key].length ? groups[key][0].it : null,
                         sp: it.type === 'H' ? { m: it.m } : splitExample(it.m) });
    });

    var notes = [];
    order.forEach(function (key) {
      var g = groups[key], first = g[0];
      if (first.it.type === 'H') {
        var hm = uniq(g.map(function (x) { return x.sp.m; }));
        if (decl.joinChars && hm.length > 1) {
          notes.push(noteFrom(key, g, { m: hm.join(' / ') }));
          g.slice(1).forEach(function (x) { report.merged.push(mergeLine(decl, key, x, 'trùng chữ kanji, nghĩa khác, đã gộp bằng " / "')); });
        } else {
          notes.push(noteFrom(key, g.slice(0, 1), {}));
          g.slice(1).forEach(function (x) {
            report.merged.push(mergeLine(decl, key, x, hm.length > 1 || !decl.joinChars
              ? 'trùng chữ kanji trong deck, giữ mục đầu (' + lessonOf(first) + ')' : 'trùng khóa, nghĩa giống hệt'));
          });
        }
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
      n = { key: key, type: 'H', w: a.c, on: a.on || '', kun: a.kun || '',
            hv: a.hv || '', m: over.m !== undefined && over.m !== null ? over.m : (a.m || ''), lessons: lessons,
            comps: mergeComps(g),
            line: a.line, note: a.note || '' };
    } else {
      var spl = over.m !== undefined && over.m !== null ? splitExample(over.m) : sp;
      var ex = spl.ex ? spl : firstOf(g, function (x) { return x.sp.ex ? x.sp : null; });
      n = { key: key, type: a.type, w: a.w, k: a.k || '', r: a.k || a.w, m: spl.m,
            ex: ex ? (ex.ex || '') : '', exVi: ex ? (ex.exVi || '') : '',
            hv: a.hv || firstOf(g, function (x) { return x.it.hv || null; }) || '',
            vt: a.vt || firstOf(g, function (x) { return x.it.vt || null; }) || '',
            tag: a.tag || '', note: a.note || '', line: a.line, lessons: lessons };
    }
    return n;
  }
  function mergeComps(g) {
    var seen = {}, out = [];
    g.forEach(function (x) {
      (x.it.comps || []).forEach(function (c) { var k = c.w + '|' + c.k; if (!seen[k]) { seen[k] = 1; out.push(c); } });
    });
    return out;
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
    return { deck: decl.id, key: key, lesson: lessonOf(x), w: x.it.w || x.it.c, m: x.sp.m || '', why: why,
             line: x.it.line, firstLine: x.first && x.first.line };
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
        var sp = splitKanjiMeaning(k.m);
        items.push({ type: 'H', c: k.c, on: k.on || '', kun: k.kun || '', hv: sp.hv, m: sp.m, lesson: L.id, noDash: sp.noDash,
                     comps: (k.w || []).map(function (x) { return { w: x.jp, k: x.k || '' }; }) });
        (k.w || []).forEach(function (x) {
          items.push({ type: 'C', w: x.jp, k: x.k || '', m: x.vi, hv: x.hv || '', lesson: L.id, tag: 'từ ghép của ' + k.c });
        });
      });
      // chỉ mục 読める thành thẻ (giống flash.js buildKanjiDeck)
      (L.yomeru || []).forEach(function (x) {
        if (x.src === '見て、わかる') { if (skipped) skipped.push(L.id + ': ' + x.jp); return; }
        items.push({ type: 'C', w: x.jp, k: x.k || '', m: x.vi, hv: x.hv || '', lesson: L.id, tag: x.src || '読める' });
      });
    });
    return items;
  }

  /* k.m = "HÁN VIỆT — nghĩa" (tách như flash.js). Không có dấu — thì hv rỗng,
     cả chuỗi là nghĩa (noDash). */
  function splitKanjiMeaning(m) {
    var parts = String(m || '').split(/\s*[—–]\s*/);
    if (parts.length < 2) return { hv: '', m: String(m || '').trim(), noDash: true };
    return { hv: parts[0], m: parts.slice(1).join(' — '), noDash: false };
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
    if (res.status === 'error') {
      var m = res.message || 'không rõ lý do';
      return /^Lỗi/.test(m) ? m : 'Lỗi: ' + m;
    }
    if (res.status !== 'ok' && res.message) return res.message;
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
  /* Mô hình mặt thẻ (thuần, test được trong Node), theo flash.js:
     front/back = dãy phần, anki.js render từng phần:
       'jp'      khối Nhật của Kotoba: .big = cách đọc (k, hoặc w nếu chỉ kana),
                 .kana = từ ghi bằng kanji (khi có kanji)
       'word'    từ ghép bằng kanji (.big)      'reading' cách đọc (.kana)
       'kanji'   chữ kanji đơn (.big.kanji-solo)  'onkun' "ON ・ KUN" (.onkun)
       'vi'      khối Việt: [Âm Hán Việt + hv + Nghĩa tiếng Việt] + nghĩa (vtMeaning);
                 không có hv thì chỉ nghĩa, không nhãn
       'exJp' câu ví dụ (.card-ex) · 'exVi' "VD: …" (.card-ex-vi) · 'tag' (.card-tag) · 'note' */
  function buildFace(c) {
    var f = { deckType: c.type === 'H' ? 'kanji' : c.type === 'C' ? 'compound' : 'kotoba',
              dir: c.dir, word: c.w, reading: c.type === 'H' ? '' : (c.k || ''), hv: c.hv || '', meaning: c.m || '',
              vt: c.vt || '', exJp: c.ex || '', exVi: c.exVi || '', tag: c.tag || '', note: c.note || '',
              onkun: c.type === 'H' ? [c.on, c.kun].filter(Boolean).join(' ・ ') : '', front: [], back: [] };
    f.hasKanji = !!(c.k && c.k !== c.w);
    function opt(list, part, cond) { if (cond) list.push(part); }
    if (c.type === 'H') {
      // mặt sau: "HÁN VIỆT: nghĩa" / "On: … / Kun: …" / tối đa MAX_COMPOUNDS từ ghép "学生(がくせい)"
      f.on = c.on || ''; f.kun = c.kun || '';
      f.comps = (c.comps || []).slice(0, MAX_COMPOUNDS);
      f.front = ['kanji'];
      f.back = ['hvMean']; opt(f.back, 'onkunLine', f.on || f.kun); opt(f.back, 'compsLine', f.comps.length);
    } else if (c.type === 'C') {
      f.hvParts = splitHanViet(c.w, c.hv);           // null = không tách được → hiện cả từ
      if (c.dir === 'vi2jp') { f.front = ['vi']; f.back = ['word']; opt(f.back, 'reading', f.reading); opt(f.back, 'hvLine', f.hv); }
      else { f.front = ['word']; opt(f.back, 'reading', f.reading); f.back.push('mean'); opt(f.back, 'hvLine', f.hv); }
      opt(f.back, 'tag', f.tag);
    } else if (c.dir === 'vi2jp') {
      f.front = ['vi'];
      f.back = ['jp']; opt(f.back, 'exJp', f.exJp); opt(f.back, 'exVi', f.exVi);
    } else {
      f.front = ['jp']; opt(f.front, 'exJp', f.exJp);
      f.back = ['vi']; opt(f.back, 'exVi', f.exVi);
    }
    opt(f.back, 'note', f.note);
    return f;
  }

  /* Tách Hán Việt của từ ghép theo chữ: đếm chữ kanji (theo code point, bỏ kana)
     và số âm (tách theo khoảng trắng); bằng nhau thì ghép đôi theo thứ tự
     → [{c:'大', hv:'ĐẠI'}, …]. Không khớp hoặc không có hv → null. */
  var KANJI_CP = /^(?:[\u3400-\u9fff\uf900-\ufaff\u3005\u3006]|[\ud840-\ud87f][\udc00-\udfff])$/;
  function splitHanViet(word, hv) {
    hv = String(hv || '').trim();
    if (!hv) return null;
    var ks = Array.from(String(word || '')).filter(function (ch) { return KANJI_CP.test(ch); });
    var syl = hv.split(/\s+/);
    if (!ks.length || ks.length !== syl.length) return null;
    return ks.map(function (ch, i) { return { c: ch, hv: syl[i] }; });
  }

  /* ------------------------------------------------- deck từ CSV (N5–N1) */
  /* Cột của từng loại (tên đã chuẩn hóa: chữ thường, bỏ khoảng trắng). */
  var CSV_COLS = {
    kotoba: { required: ['word', 'meaning'], known: ['word', 'reading', 'meaning', 'hanviet', 'vt', 'note'] },
    kanji: { required: ['char', 'meaning'], known: ['char', 'on', 'kun', 'hanviet', 'meaning', 'compounds', 'note'] }
  };
  var KANJI_RE = /[㐀-鿿豈-﫿々〆]|[\ud840-\ud87f][\udc00-\udfff]/;
  var KANA_ONLY = /^[ぁ-ゖァ-ヺー・～〜~\s]+$/;

  /* Hàm dùng chung (deck CSV, sau này deck "Của tôi"): nhận mảng hàng đã đọc
     [{_line, word, reading, …}] → {cards, warnings, report}. Mỗi hàng hoặc thành
     thẻ, hoặc có dòng trong warnings (bỏ qua / đã gộp). Không ném lỗi. */
  function buildFromRows(decl, kind, rows, senses) {
    var warnings = [], items = [], skipped = 0;
    function warn(line, text, level) { warnings.push({ line: line, text: text, level: level || 'warn' }); }
    rows.forEach(function (r) {
      var line = r._line;
      if (kind === 'kotoba') {
        var w = r.word || '', k = r.reading || '', m = r.meaning || '', vt = r.vt || '';
        if (!w) { warn(line, 'thiếu word, bỏ qua dòng'); skipped++; return; }
        if (!m) warn(line, 'thiếu meaning');
        if (k && KANA_ONLY.test(w) && normKey(k) !== normKey(w)) warn(line, 'reading "' + k + '" khác word chỉ gồm kana "' + w + '" (có thể thiếu kanji)');
        if (KANJI_RE.test(w) && !r.hanviet) warn(line, 'từ có kanji nhưng chưa có hanviet (nhẹ, có từ không có Hán Việt)', 'info');
        if (vt && !/^(I|II|III)$/.test(vt)) { warn(line, 'vt "' + vt + '" không phải I/II/III, bỏ qua vt'); vt = ''; }
        items.push({ type: 'V', w: w, k: k, m: m, hv: r.hanviet || '', vt: vt, note: r.note || '', lesson: decl.id, line: line });
        return;
      }
      var c = r.char || '';
      if (!c) { warn(line, 'thiếu char, bỏ qua dòng'); skipped++; return; }
      if (Array.from(c).length !== 1) warn(line, 'char "' + c + '" không phải đúng 1 chữ');
      if (!r.meaning) warn(line, 'thiếu meaning');
      items.push({ type: 'H', c: c, on: r.on || '', kun: r.kun || '', hv: r.hanviet || '', m: r.meaning || '',
                   note: r.note || '', lesson: decl.id, line: line, comps: [] });
      var hItem = items[items.length - 1];
      String(r.compounds || '').split('//').forEach(function (one) {
        one = one.trim();
        if (!one) return;
        var p = one.split('|').map(function (x) { return x.trim(); });
        if (p.length < 3 || p.length > 4 || !p[0] || !p[2]) { warn(line, 'compounds sai cú pháp: "' + one + '" (cần word|reading|meaning|hanviet)'); return; }
        items.push({ type: 'C', w: p[0], k: p[1], m: p[2], hv: p[3] || '', tag: 'từ ghép của ' + c, lesson: decl.id, line: line });
        hItem.comps.push({ w: p[0], k: p[1] });
      });
    });
    var res = buildCards(decl, items, senses);
    res.report.merged.forEach(function (x) {
      var what = x.key.charAt(0) === 'C' ? ' (từ ghép ' + x.w + ')' : '';
      if (/giống hệt/.test(x.why)) warn(x.line, 'trùng dòng ' + x.firstLine + what + ', đã gộp', 'info');
      else if (/" \/ "/.test(x.why)) warn(x.line, 'trùng dòng ' + x.firstLine + what + ' nhưng nghĩa khác, đã gộp bằng " / "');
      else warn(x.line, 'trùng dòng ' + x.firstLine + what + ': ' + x.why, 'info');
    });
    res.report.warnings.forEach(function (t) { if (!/chưa có trong anki-senses/.test(t)) warn(null, t); });
    warnings.sort(function (a, b) { return (a.line || 0) - (b.line || 0); });
    res.report.rows = rows.length; res.report.skipped = skipped;
    return { cards: res.cards, warnings: warnings, report: res.report };
  }

  var JLPT_LEVELS = ['n5', 'n4', 'n3', 'n2', 'n1'];
  /* Chỉ những file này được tải (tên ghép từ hằng số, không lấy từ URL/người dùng). */
  var CSV_FILES = [];
  JLPT_LEVELS.forEach(function (lv) { CSV_FILES.push('data/jlpt/' + lv + '-kotoba.csv', 'data/jlpt/' + lv + '-kanji.csv'); });

  /* env.protocol ('file:' thì không fetch), env.fetchText(url, cb(err, status, text)). */
  function csvSource(file, kind) {
    return function (env, done) {
      var decl = this;
      if (CSV_FILES.indexOf(file) < 0) { done({ status: 'error', message: 'file không nằm trong danh sách: ' + file }); return; }
      if (env.protocol === 'file:') { done({ status: 'needs-http', message: 'Cần mở qua GitHub Pages để dùng deck N5-N1' }); return; }
      if (!env.fetchText) { done({ status: 'error', message: 'không có hàm tải file' }); return; }
      env.fetchText(file, function (err, status, text) {
        if (err) { done({ status: 'offline', message: 'Không tải được (đang offline)' }); return; }
        if (status === 404) { done({ status: 'empty', message: 'chưa có dữ liệu' }); return; }
        if (status < 200 || status >= 300) { done({ status: 'error', message: 'không tải được ' + file + ' (HTTP ' + status + ')' }); return; }
        var t0 = Date.now();
        var CSV = root.JPDCSV || (typeof require === 'function' ? require('./csv.js') : null);
        var parsed = CSV.rows(text, CSV_COLS[kind].required, CSV_COLS[kind].known);
        if (!parsed.ok) { done({ status: 'error', message: 'Lỗi định dạng: ' + parsed.error }); return; }
        if (!parsed.rows.length) { done({ status: 'empty', message: 'chưa có dữ liệu' }); return; }
        var res = buildFromRows(decl, kind, parsed.rows, env.senses);
        if (parsed.unclosedQuote) res.warnings.push({ line: null, text: 'thiếu dấu " đóng ở cuối file', level: 'warn' });
        if (!res.cards.length) { done({ status: 'error', message: 'Lỗi định dạng: không có dòng hợp lệ', warnings: res.warnings }); return; }
        res.report.ms = Date.now() - t0;
        done({ status: 'ok', cards: res.cards, warnings: res.warnings, report: res.report });
      });
    };
  }

  /* ------------------------------------------------- 4 deck sách đỏ/vàng */
  [['shokyu', 'Sách đỏ', 'Sách đỏ 初級'], ['shochukyu', 'Sách vàng', 'Sách vàng 初中級']].forEach(function (b) {
    register({ id: b[0] + '-kotoba', label: b[1] + ' · Kotoba', group: b[2], kind: 'kotoba',
               filters: { lessons: b[0], kata: true }, sensesScope: b[0], source: bookSource(b[0], 'kotoba') });
    register({ id: b[0] + '-kanji', label: b[1] + ' · Kanji', group: b[2], kind: 'kanji',
               filters: { lessons: b[0], kata: false }, sensesScope: b[0], source: bookSource(b[0], 'kanji') });
  });

  /* ------------------------------------------------- 10 deck N5–N1 (CSV) */
  JLPT_LEVELS.forEach(function (lv) {
    var L = lv.toUpperCase();
    register({ id: lv + '-kotoba', label: L + ' · Kotoba', group: 'JLPT N5–N1', kind: 'kotoba', lazy: true, joinChars: true,
               filters: { lessons: null, kata: true }, sensesScope: lv, source: csvSource('data/jlpt/' + lv + '-kotoba.csv', 'kotoba') });
    register({ id: lv + '-kanji', label: L + ' · Kanji', group: 'JLPT N5–N1', kind: 'kanji', lazy: true, joinChars: true,
               filters: { lessons: null, kata: false }, sensesScope: lv, source: csvSource('data/jlpt/' + lv + '-kanji.csv', 'kanji') });
  });

  var API = {
    normKey: normKey, splitExample: splitExample, buildCards: buildCards, itemsFromLessons: itemsFromLessons,
    bookSource: bookSource, register: register, get: get, list: function () { return registry.slice(); },
    load: load, statusText: statusText, filterCards: filterCards, summarize: summarize, buildFace: buildFace, splitHanViet: splitHanViet, MAX_COMPOUNDS: MAX_COMPOUNDS, splitKanjiMeaning: splitKanjiMeaning,
    buildFromRows: buildFromRows, csvSource: csvSource, CSV_COLS: CSV_COLS, CSV_FILES: CSV_FILES
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.JPDDecks = API;
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));
