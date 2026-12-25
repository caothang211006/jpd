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
     kanji đơn H|<chữ>|k2m (thẻ A)   H|<chữ>|m2k (thẻ B, Lần 4)
   Deck kanji (Lần 4): mỗi chữ 2 thẻ A (chữ → đọc + HÁN VIỆT — nghĩa) và B
   (đọc + HÁN VIỆT — nghĩa → chữ, chỉ khi có hv hoặc nghĩa); từ ghép chỉ còn
   1 thẻ C|…|jp2vi (từ → đọc + HÁN VIỆT — nghĩa), không còn C|…|vi2jp.
   Deck kotoba giữ nguyên 2 chiều.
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
      if (n.type === 'H') {
        cards.push(cardOf(n, 'k2m'));
        if (n.hv || n.m) cards.push(cardOf(n, 'm2k'));   // thẻ B cần có gợi ý nghĩa/Hán Việt
      } else if (n.type === 'C') {
        // từ ghép trong deck kanji: một thẻ từ → nghĩa; thiếu nghĩa thì bỏ nếu deck đánh dấu
        if (!(decl.oneWayIfNoMeaning && !n.m)) cards.push(cardOf(n, 'jp2vi'));
      } else {
        cards.push(cardOf(n, 'jp2vi'));
        // deck có mục không có nghĩa (VD sách xanh: sách không in nghĩa) → bỏ chiều Việt → Nhật
        if (!(decl.oneWayIfNoMeaning && !n.m)) cards.push(cardOf(n, 'vi2jp'));
      }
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
      n = { key: key, type: 'H', w: a.c, on: a.on || '', kun: a.kun || '', raw: a.raw || '',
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
    c.grp = normKey(n.w);   // cùng mặt chữ (chữ đơn 誰 và từ 誰) là anh em khi xếp lịch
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
       'exJp' câu ví dụ (.card-ex) · 'exVi' bản dịch (.card-ex-vi; cả hai ở mặt sau, gộp trong .anki-ex) · 'tag' (.card-tag) · 'note' */
  function buildFace(c) {
    var f = { deckType: c.type === 'H' ? 'kanji' : c.type === 'C' ? 'compound' : 'kotoba',
              dir: c.dir, word: c.w, reading: c.type === 'H' ? '' : (c.k || ''), hv: c.hv || '', meaning: c.m || '',
              vt: c.vt || '', exJp: c.ex || '', exVi: c.exVi || '', tag: c.tag || '', note: c.note || '',
              onkun: c.type === 'H' ? [c.on, c.kun].filter(Boolean).join(' ・ ') : '', front: [], back: [] };
    f.hasKanji = !!(c.k && c.k !== c.w);
    function opt(list, part, cond) { if (cond) list.push(part); }
    if (c.type === 'H') {
      // Lần 4: thẻ A (k2m) chữ → "On / Kun" + "HÁN VIỆT — nghĩa"; thẻ B (m2k) ngược lại.
      // Không hiện từ ghép (từ ghép là thẻ riêng). Dòng trống thì bỏ, không để "—" lẻ.
      f.on = c.on || ''; f.kun = c.kun || ''; f.raw = c.raw || '';
      f.comps = (c.comps || []).slice(0, MAX_COMPOUNDS);   // giữ cho nơi khác dùng, không vẽ
      var info = [];
      opt(info, 'onkunLine', f.on || f.kun || f.raw); opt(info, 'hvMean', f.hv || f.meaning);
      if (c.dir === 'm2k') { f.front = info; f.back = ['kanji']; }
      else { f.front = ['kanji']; f.back = info; }
    } else if (c.type === 'C') {
      f.hvParts = splitHanViet(c.w, c.hv);
      // Lần 4: từ ghép → cách đọc + "HÁN VIỆT — nghĩa" (thẻ vi2jp cũ chỉ còn ở dữ liệu cũ)
      if (c.dir === 'vi2jp') { f.front = ['vi']; f.back = ['word']; opt(f.back, 'reading', f.reading); }
      else { f.front = ['word']; opt(f.back, 'reading', f.reading); f.back.push(f.meaning || f.hv ? 'hvMean' : 'noMean'); }
      opt(f.back, 'tag', f.tag);
    } else if (c.dir === 'vi2jp') {
      // từ katakana: ẩn "(từ gốc)" ở mặt hỏi Việt → Nhật để không lộ đáp án
      if (/[ァ-ヺ]/.test(c.w)) f.meaning = f.meaning.replace(/\s*\((?!toa xanh\))(?:tiếng [^:()]+: [^()]+|[a-zé][a-zé .'-]*|(?:America|Australia|Brazil|Canada|Christmas|Europe|France|Germany|Golden Week|India|Italy|Thailand|U-turn))\)/g, '');
      f.front = ['vi'];
      f.back = ['jp']; opt(f.back, 'exJp', f.exJp); opt(f.back, 'exVi', f.exVi);
    } else {
      f.front = ['jp'];
      // sách xanh (Prompt 4): nguồn không có nghĩa → không vẽ dòng nghĩa rỗng
      f.back = [f.meaning || f.hv ? 'vi' : 'noMean']; opt(f.back, 'exJp', f.exJp); opt(f.back, 'exVi', f.exVi);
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
        if (!m && !decl.meaningOptional) warn(line, 'thiếu meaning');
        if (k && KANA_ONLY.test(w) && normKey(k) !== normKey(w)) warn(line, 'reading "' + k + '" khác word chỉ gồm kana "' + w + '" (có thể thiếu kanji)');
        if (KANJI_RE.test(w) && !r.hanviet) warn(line, 'từ có kanji nhưng chưa có hanviet (nhẹ, có từ không có Hán Việt)', 'info');
        if (vt && !/^(I|II|III)$/.test(vt)) { warn(line, 'vt "' + vt + '" không phải I/II/III, bỏ qua vt'); vt = ''; }
        items.push({ type: 'V', w: w, k: k, m: m, hv: r.hanviet || '', vt: vt, note: r.note || '', lesson: decl.id, line: line });
        return;
      }
      var c = r.char || '';
      if (!c) { warn(line, 'thiếu char, bỏ qua dòng'); skipped++; return; }
      if (Array.from(c).length !== 1) warn(line, 'char "' + c + '" không phải đúng 1 chữ');
      if (!r.meaning && !decl.meaningOptional) warn(line, 'thiếu meaning');
      // Cột on/kun trống mà ghi chú là "Cách đọc trong DOCX (chưa tách On/Kun): …" (Somatome): đưa cách đọc
      // ra dòng On/Kun (hiện "Đọc (chưa tách): …"), bỏ ghi chú dài. Khi đã điền on/kun thì không dùng.
      var raw = '', note = r.note || '', mr = !r.on && !r.kun && /^Cách đọc trong DOCX \(chưa tách On\/Kun\):\s*(.*)$/.exec(note);
      if (mr) { raw = mr[1].trim(); note = ''; }
      items.push({ type: 'H', c: c, on: r.on || '', kun: r.kun || '', raw: raw, hv: r.hanviet || '', m: r.meaning || '',
                   note: note, lesson: decl.id, line: line, comps: [] });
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

  /* Từ người dùng tự thêm vào deck có sẵn (lưu ở localStorage, xem js/anki.js).
     list: [{w, k, m, hv, vt}]. Deck kotoba → thẻ V (2 chiều); deck kanji → thẻ C (từ ghép, 1 chiều).
     Mọi thẻ có extra:true. ID theo nội dung nên dùng chung tiến độ với cùng từ ở deck khác. */
  function buildExtras(decl, list, senses) {
    var type = decl.kind === 'kanji' ? 'C' : 'V';
    var items = list.map(function (x, i) {
      // deck kanji, nhập đúng 1 chữ → thẻ kanji A/B; katakana = On, còn lại = Kun
      if (decl.kind === 'kanji' && Array.from(x.w).length === 1) {
        var parts = (x.k || '').split(/[、,・\/\s]+/).filter(Boolean), kata = /^[ァ-ヶー.\-]+$/;
        var on = parts.filter(function (p) { return kata.test(p); });
        var kun = parts.filter(function (p) { return !kata.test(p); });
        return { type: 'H', c: x.w, on: on.join('、'), kun: kun.join('、'), hv: x.hv || '', m: x.m || '', lesson: decl.id, line: i + 1 };
      }
      return { type: type, w: x.w, k: x.k || '', m: x.m || '', hv: x.hv || '', vt: x.vt || '',
               tag: type === 'C' ? 'từ thêm' : '', lesson: decl.id, line: i + 1 };
    });
    var cards = buildCards(decl, items, senses).cards;
    cards.forEach(function (c) { c.extra = true; });
    return cards;
  }

  /* Bảng dán vào ô "Thêm nhiều từ": mỗi dòng một từ, cột ngăn bằng Tab (chép từ bảng
     đã hiển thị) hoặc | (bảng Markdown). Có dòng tiêu đề thì đọc theo tên cột, không thì
     theo thứ tự các ô nhập. → [{line, w, k, m, hv, vt, ex, exVi}] (w/k như ô Kanji/Cách đọc). */
  var PASTE_COLS = { kotoba: ['k', 'm', 'w', 'hv', 'vt', 'ex', 'exVi'], kanji: ['w', 'k', 'm', 'hv'] };
  var PASTE_HEAD = [['exVi', /dịch/], ['ex', /ví dụ/], ['hv', /hán/], ['vt', /nhóm/], ['m', /nghĩa/],
                    ['k', /kotoba \(kana\)|kana|cách đọc/], ['w', /kanji/], ['k', /kotoba|^từ/]];
  function parseTable(text, kind) {
    var rows = [], cols = null, first = true;
    String(text || '').split(/\r?\n/).forEach(function (raw, i) {
      if (!raw.trim()) return;
      var cells;
      if (raw.indexOf('\t') >= 0) cells = raw.split('\t');
      else cells = raw.trim().replace(/^\|/, '').replace(/\|$/, '').split('|');
      cells = cells.map(function (c) { c = c.trim(); return /^[-—–]$/.test(c) ? '' : c; });
      if (cells.every(function (c) { return /^:?-*:?$/.test(c); })) return;   // dòng |---|---|
      if (first) {
        first = false;
        var head = cells.map(function (c) {
          var t = c.normalize('NFC').toLowerCase();
          for (var j = 0; j < PASTE_HEAD.length; j++) if (PASTE_HEAD[j][1].test(t)) return PASTE_HEAD[j][0];
          return '';
        });
        if (head.indexOf('m') >= 0 && (head.indexOf('k') >= 0 || head.indexOf('w') >= 0)) { cols = head; return; }
      }
      var o = { line: i + 1, w: '', k: '', m: '', hv: '', vt: '', ex: '', exVi: '' };
      (cols || PASTE_COLS[kind]).forEach(function (name, j) { if (name && cells[j]) o[name] = cells[j]; });
      rows.push(o);
    });
    return rows;
  }

  var JLPT_LEVELS = ['n5', 'n4', 'n3', 'n2', 'n1'];
  /* Chỉ những file này được tải (tên ghép từ hằng số, không lấy từ URL/người dùng). */
  var CSV_FILES = [];
  JLPT_LEVELS.forEach(function (lv) { CSV_FILES.push('data/jlpt/' + lv + '-kotoba.csv', 'data/jlpt/' + lv + '-kanji.csv'); });
  CSV_FILES.push('data/jlpt/somatome-n3-kanji.csv');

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

  /* ------------------------------------------- deck sách đỏ / vàng / xanh */
  [['shokyu', 'Sách đỏ', 'Sách đỏ 初級'], ['shochukyu', 'Sách vàng', 'Sách vàng 初中級'], ['chukyu', 'Sách xanh', 'Sách xanh 中級']].forEach(function (b) {
    register({ id: b[0] + '-kotoba', label: b[1] + ' · Kotoba', group: b[2], kind: 'kotoba', oneWayIfNoMeaning: b[0] === 'chukyu',
               filters: { lessons: b[0], kata: true }, sensesScope: b[0], source: bookSource(b[0], 'kotoba') });
    register({ id: b[0] + '-kanji', label: b[1] + ' · Kanji', group: b[2], kind: 'kanji', oneWayIfNoMeaning: b[0] === 'chukyu',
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

  /* ---------------------------------------- Somatome N3 - Kanji (Prompt 4) */
  register({ id: 'somatome-n3-kanji', label: 'Somatome N3 - Kanji', group: 'Somatome', kind: 'kanji', lazy: true,
             joinChars: true, meaningOptional: true, filters: { lessons: null, kata: false }, sensesScope: 'somatome-n3',
             source: csvSource('data/jlpt/somatome-n3-kanji.csv', 'kanji') });

  /* --------------------------------------------- deck "Của tôi" (Prompt 4) */
  /* Người dùng nhập CSV; anki.js lưu text gốc ở jpd.srs.mydecks.v1 =
     {version:1, decks:[{id, name, kind, csv, createdAt}]} và dựng lại thẻ mỗi lần
     tải trang (ID theo nội dung → thay CSV hay đổi tên vẫn giữ tiến độ). */
  var MY_GROUP = 'Của tôi', MY_NAME_MAX = 40;
  var MY_LIMIT_DECK = 1.5 * 1024 * 1024, MY_LIMIT_TOTAL = 4 * 1024 * 1024;   // byte UTF-8
  function utf8Size(str) {
    var n = 0; str = String(str || '');
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      if (c < 0x80) n += 1; else if (c < 0x800) n += 2;
      else if (c >= 0xd800 && c <= 0xdbff) { n += 4; i++; } else n += 3;
    }
    return n;
  }
  function getCSV() { return root.JPDCSV || (typeof require === 'function' ? require('./csv.js') : null); }
  /* Phân tích CSV của deck "Của tôi" → {ok, error} hoặc {ok, rows, cards, warnings, report} */
  function parseMyCsv(decl, kind, text) {
    if (kind !== 'kotoba' && kind !== 'kanji') return { ok: false, error: 'Loại deck phải là Kotoba hoặc Kanji.' };
    text = String(text || '');
    if (!text.replace(/^\uFEFF/, '').trim()) return { ok: false, error: 'Chưa có nội dung CSV.' };
    var p = getCSV().rows(text, CSV_COLS[kind].required, CSV_COLS[kind].known);
    if (!p.ok) return { ok: false, error: 'Lỗi định dạng: ' + p.error.replace('file trống hoặc không có dòng tiêu đề', 'không có dòng tiêu đề') + '. Xem tools/CSV-FORMAT.md.' };
    if (!p.rows.length) return { ok: false, error: 'Lỗi định dạng: chỉ có dòng tiêu đề, chưa có dòng dữ liệu nào.' };
    var r = buildFromRows(decl, kind, p.rows, []);
    if (!r.cards.length) return { ok: false, error: 'Lỗi định dạng: không có dòng nào tạo được thẻ.', warnings: r.warnings };
    if (p.unclosedQuote) r.warnings.push({ line: null, text: 'thiếu dấu " đóng ở cuối file', level: 'warn' });
    return { ok: true, rows: p.rows, header: p.header, cards: r.cards, warnings: r.warnings, report: r.report };
  }
  function myDecl(def) {
    return { id: def.id, label: def.name, group: MY_GROUP, kind: def.kind, my: true, joinChars: true,
             filters: { lessons: null, kata: def.kind === 'kotoba' }, sensesScope: def.id,
             source: function (env, done) {
               var r = parseMyCsv(this, def.kind, def.csv);
               if (!r.ok) { done({ status: 'error', message: r.error, warnings: r.warnings || [] }); return; }
               done({ status: 'ok', cards: r.cards, warnings: r.warnings, report: r.report });
             } };
  }
  var MY_ID = /^my-[0-9a-z]{4,20}$/;
  function newMyId(now, taken) {
    var id = 'my-' + Number(now).toString(36), k = 0;
    while (taken[id]) { k++; id = 'my-' + Number(now).toString(36) + k.toString(36); }
    return id;
  }
  /* Kiểm tra cấu trúc {version, decks:[…]} (cả trong file sao lưu). */
  function validateMyDecks(o) {
    if (!o || typeof o !== 'object' || Array.isArray(o)) return { ok: false, error: 'mydecks không phải object' };
    if (typeof o.version !== 'number' || o.version < 1) return { ok: false, error: 'mydecks thiếu số phiên bản' };
    if (o.version > 1) return { ok: false, error: 'mydecks từ phiên bản mới hơn (' + o.version + ')' };
    if (!Array.isArray(o.decks)) return { ok: false, error: 'mydecks.decks không phải mảng' };
    var seen = {}, out = [];
    for (var i = 0; i < o.decks.length; i++) {
      var d = o.decks[i];
      if (!d || typeof d !== 'object') return { ok: false, error: 'deck thứ ' + (i + 1) + ' không hợp lệ' };
      if (typeof d.id !== 'string' || !MY_ID.test(d.id)) return { ok: false, error: 'id deck không hợp lệ: ' + d.id };
      if (seen[d.id]) return { ok: false, error: 'trùng id deck trong file: ' + d.id };
      if (typeof d.name !== 'string' || !d.name.trim() || d.name.length > MY_NAME_MAX) return { ok: false, error: 'tên deck không hợp lệ: ' + d.id };
      if (d.kind !== 'kotoba' && d.kind !== 'kanji') return { ok: false, error: 'loại deck không hợp lệ: ' + d.id };
      if (typeof d.csv !== 'string') return { ok: false, error: 'thiếu CSV của deck ' + d.id };
      if (utf8Size(d.csv) > MY_LIMIT_DECK) return { ok: false, error: 'deck ' + d.id + ' vượt 1,5 MB' };
      seen[d.id] = 1;
      out.push({ id: d.id, name: d.name, kind: d.kind, csv: d.csv, createdAt: typeof d.createdAt === 'number' ? d.createdAt : 0 });
    }
    var lim = checkMyLimits(out);
    if (lim) return { ok: false, error: lim };
    return { ok: true, decks: out };
  }
  function checkMyLimits(decks, one) {
    if (one !== undefined && utf8Size(one) > MY_LIMIT_DECK) return 'CSV vượt giới hạn 1,5 MB cho một deck.';
    var total = decks.reduce(function (s, d) { return s + utf8Size(d.csv); }, 0);
    if (total > MY_LIMIT_TOTAL) return 'Tổng dung lượng deck "Của tôi" vượt giới hạn 4 MB.';
    return '';
  }
  /* Gộp deck từ sao lưu: không xóa deck hiện có. Trùng id (khác nội dung):
     'overwrite' = thay bằng bản trong file; 'keep-both' = giữ cả hai, deck nhập đổi id. */
  function mergeMyDecks(cur, inc, mode, now) {
    var out = cur.map(function (d) { var c = {}; for (var k in d) c[k] = d[k]; return c; }), idx = {}, taken = {};
    out.forEach(function (d, i) { idx[d.id] = i; taken[d.id] = 1; });
    var n = 0;
    inc.forEach(function (d) {
      var c = {}; for (var k in d) c[k] = d[k];
      if (idx[c.id] === undefined) { idx[c.id] = out.length; taken[c.id] = 1; out.push(c); return; }
      var old = out[idx[c.id]];
      if (old.csv === c.csv && old.name === c.name && old.kind === c.kind) return;
      if (mode === 'overwrite') { out[idx[c.id]] = c; return; }
      c.id = newMyId(now + (++n), taken); taken[c.id] = 1; out.push(c);
    });
    return out;
  }
  function myConflicts(cur, inc) {
    var m = {}; cur.forEach(function (d) { m[d.id] = d; });
    return inc.filter(function (d) { var o = m[d.id]; return o && !(o.csv === d.csv && o.name === d.name && o.kind === d.kind); }).length;
  }
  function unregister(id) {
    for (var i = 0; i < registry.length; i++) if (registry[i].id === id) { registry.splice(i, 1); return true; }
    return false;
  }


  /* ---------------------------------------- trang danh sách thẻ (Lần 4) */
  /* Trạng thái một thẻ theo tiến độ: new | learn | review | susp; due = đến hạn
     (đang học: due <= now; ôn: dd <= hôm nay). dueDay = dayIndex ngày đến hạn. */
  function cardStatus(card, progress, now, S) {
    var p = (progress.cards || {})[card.id], susp = progress.susp && progress.susp[card.id];
    var st = { key: 'new', due: false, dueDay: null, dueAt: null };
    if (p && (p.s === 'learn' || p.s === 'relearn')) { st.key = 'learn'; st.dueAt = p.due; st.due = p.due <= now; st.dueDay = S.dayIndex(p.due); }
    else if (p && p.s === 'review') { st.key = 'review'; st.dueDay = p.dd; st.due = p.dd <= S.dayIndex(now); }
    if (susp) { st.key = 'susp'; st.due = false; }
    return st;
  }
  /* Loại thẻ cho bộ lọc: A (kanji chữ → nghĩa), B (nghĩa → chữ), C (từ ghép), jp2vi, vi2jp (kotoba). */
  function cardKind(card) {
    if (card.type === 'H') return card.dir === 'm2k' ? 'B' : 'A';
    if (card.type === 'C') return 'C';
    return card.dir;
  }
  function foldText(s) {
    return String(s == null ? '' : s).normalize('NFKC').toLowerCase();
  }
  function foldNoMark(s) {
    return foldText(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
  }
  function cardSearchText(card) {
    var t = [card.w, card.c, card.k, card.on, card.kun, card.raw, card.m, card.hv].filter(Boolean).join(' ');
    return { raw: foldText(t), plain: foldNoMark(t) };
  }
  /* opts: {q, status: all|new|learn|review|due|susp, kind: all|A|B|C|jp2vi|vi2jp}. Chỉ đọc tiến độ. */
  function listFilter(cards, opts, progress, now, S) {
    opts = opts || {};
    var q = String(opts.q || '').trim(), qr = foldText(q), qp = foldNoMark(q);
    var status = opts.status || 'all', kind = opts.kind || 'all';
    return cards.filter(function (c) {
      if (kind !== 'all' && cardKind(c) !== kind) return false;
      if (status !== 'all') {
        var st = cardStatus(c, progress, now, S);
        if (status === 'due' ? !st.due : st.key !== status) return false;
      }
      if (q) {
        var t = c._search || (c._search = cardSearchText(c));
        if (t.raw.indexOf(qr) < 0 && t.plain.indexOf(qp) < 0) return false;
      }
      return true;
    });
  }

  var API = {
    normKey: normKey, splitExample: splitExample, buildCards: buildCards, itemsFromLessons: itemsFromLessons,
    bookSource: bookSource, register: register, get: get, list: function () { return registry.slice(); },
    load: load, statusText: statusText, filterCards: filterCards, summarize: summarize, buildFace: buildFace, splitHanViet: splitHanViet, MAX_COMPOUNDS: MAX_COMPOUNDS, splitKanjiMeaning: splitKanjiMeaning,
    buildFromRows: buildFromRows, buildExtras: buildExtras, parseTable: parseTable, csvSource: csvSource, CSV_COLS: CSV_COLS, CSV_FILES: CSV_FILES,
    cardStatus: cardStatus, cardKind: cardKind, listFilter: listFilter,
    unregister: unregister, my: { GROUP: MY_GROUP, NAME_MAX: MY_NAME_MAX, LIMIT_DECK: MY_LIMIT_DECK, LIMIT_TOTAL: MY_LIMIT_TOTAL,
      utf8Size: utf8Size, parse: parseMyCsv, decl: myDecl, newId: newMyId, validate: validateMyDecks,
      checkLimits: checkMyLimits, merge: mergeMyDecks, conflicts: myConflicts }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.JPDDecks = API;
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));
