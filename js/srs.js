/* Thuật toán ôn lặp ngắt quãng kiểu SM-2 của Anki (thuần thuật toán, không DOM).
   Chạy được trong trình duyệt (window.SRS) và trong Node (module.exports).
   Mọi hàm nhận thời điểm `now` (ms) để test bằng đồng hồ giả. Không fuzz.

   Trạng thái một thẻ (chỉ lưu thẻ đã từng trả lời):
     s   'learn' | 'review' | 'relearn'      (thẻ chưa có bản ghi = mới)
     st  bước hiện tại trong LEARN_STEPS / RELEARN_STEPS
     e   ease (hệ số dễ)                     iv  khoảng ôn (ngày)
     due thời điểm đến hạn (ms) khi đang học; dd = ngày đến hạn (dayIndex) khi ôn
     r   số lần trả lời                       l   số lần quên (lapse)
     f   lần trả lời đầu (ms)                 t   lần trả lời cuối (ms)
     h   tối đa 10 đánh giá gần nhất (1..4)   (đủ để nâng cấp FSRS sau) */
(function (root) {
  'use strict';

  var MIN = 60 * 1000, DAY = 24 * 60 * MIN;
  var C = {
    LEARN_STEPS: [1, 10],      // phút
    RELEARN_STEPS: [10],       // phút
    GRADUATE: 1,               // ngày
    EASY_INTERVAL: 4,          // ngày
    EASE_START: 2.5,
    EASE_AGAIN: -0.20, EASE_HARD: -0.15, EASE_EASY: 0.15, EASE_MIN: 1.3,
    HARD_MULT: 1.2,
    EASY_BONUS: 1.3,
    MAX_INTERVAL: 3650,        // ngày
    LEARN_AHEAD: 20,           // phút
    SIB_GAP: 2,                // ngày: học thẻ ngày N thì anh em sớm nhất là ngày N + 2
    DAY_START_HOUR: 5,         // ngày mới bắt đầu lúc 5:00 sáng giờ máy
    SOLID_IV: 21,              // thẻ ôn có khoảng ôn >= 21 ngày được tính là "Vững"
    HISTORY: 10
  };
  var AGAIN = 1, HARD = 2, GOOD = 3, EASY = 4;

  /* Ngày theo giờ máy của (now - 5 giờ): 4:59 vẫn là hôm trước, 5:00 là hôm nay. */
  function dayIndex(now) {
    var d = new Date(now - C.DAY_START_HOUR * 60 * MIN);
    return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY);
  }

  function clampEase(e) { return Math.max(C.EASE_MIN, Math.round(e * 100) / 100); }
  function capIv(iv) { return Math.min(C.MAX_INTERVAL, Math.max(1, iv)); }
  function copy(o) { var c = {}; for (var k in o) c[k] = o[k]; return c; }

  function isLearning(c) { return !!c && (c.s === 'learn' || c.s === 'relearn'); }
  function isReview(c) { return !!c && c.s === 'review'; }

  /* Ba khoảng ôn của thẻ review: hard < good < easy (trừ khi chạm trần). */
  function reviewIntervals(c) {
    var iv = c.iv || 1, e = c.e || C.EASE_START;
    var hard = capIv(Math.max(iv + 1, Math.round(iv * C.HARD_MULT)));
    var good = capIv(Math.max(Math.round(iv * e), hard + 1));
    var easy = capIv(Math.max(Math.round(iv * e * C.EASY_BONUS), good + 1));
    return { hard: hard, good: good, easy: easy };
  }

  function toReview(n, iv, now) {
    n.s = 'review'; n.st = 0; n.iv = capIv(iv); n.dd = dayIndex(now) + n.iv; delete n.due;
    return n;
  }
  /* Ôn sớm (chưa tới hạn): chỉ cộng phần giãn thêm theo tỉ lệ thời gian đã chờ, để lịch không bị
     thổi phồng. Đúng hạn hoặc quá hạn: giữ nguyên khoảng tính được. Không bao giờ ngắn hơn khoảng cũ. */
  function scaleEarly(c, full, now) {
    var old = c.iv || 1;
    if (c.dd === undefined || dayIndex(now) >= c.dd) return full;
    var waited = Math.max(0, old - (c.dd - dayIndex(now)));
    return Math.max(old, Math.round(old + (full - old) * waited / old));
  }
  function toStep(n, steps, i, now) {
    n.st = i; n.due = now + steps[i] * MIN; delete n.dd;
    return n;
  }

  /* Trả lời một thẻ. card = bản ghi cũ hoặc null (thẻ mới). Trả về bản ghi mới
     (không sửa bản cũ). */
  function answer(card, rating, now) {
    if ([AGAIN, HARD, GOOD, EASY].indexOf(rating) < 0) throw new Error('rating 1..4');
    var n = card ? copy(card) : { s: 'learn', st: 0, e: C.EASE_START, iv: 0, r: 0, l: 0, f: now };
    if (!n.e) n.e = C.EASE_START;
    n.h = (card && card.h ? card.h.slice() : []).concat([rating]).slice(-C.HISTORY);
    n.r = (n.r || 0) + 1; n.t = now; if (!n.f) n.f = now;

    if (n.s === 'learn' || n.s === 'relearn') {
      var steps = n.s === 'learn' ? C.LEARN_STEPS : C.RELEARN_STEPS;
      var st = Math.min(n.st || 0, steps.length - 1);
      if (rating === AGAIN) return toStep(n, steps, 0, now);
      if (rating === HARD) return toStep(n, steps, st, now);
      if (rating === GOOD) {
        if (st + 1 < steps.length) return toStep(n, steps, st + 1, now);
        return toReview(n, n.s === 'learn' ? C.GRADUATE : 1, now);
      }
      // EASY: tốt nghiệp ngay. Đang học lại (relearn) thì 1 ngày + 1 (hơn Good).
      return toReview(n, n.s === 'learn' ? C.EASY_INTERVAL : 2, now);
    }

    // review
    var iv = reviewIntervals(n);
    for (var k in iv) iv[k] = scaleEarly(n, iv[k], now);
    if (rating === AGAIN) {
      n.l = (n.l || 0) + 1;
      n.e = clampEase(n.e + C.EASE_AGAIN);
      n.s = 'relearn';
      return toStep(n, C.RELEARN_STEPS, 0, now);
    }
    if (rating === HARD) { n.e = clampEase(n.e + C.EASE_HARD); return toReview(n, iv.hard, now); }
    if (rating === GOOD) return toReview(n, iv.good, now);
    n.e = clampEase(n.e + C.EASE_EASY);
    return toReview(n, iv.easy, now);
  }

  /* Khoảng ôn kế tiếp cho 4 nút: {1: ms, 2: ms, 3: ms, 4: ms} (ms tính từ now). */
  function preview(card, now) {
    var out = {};
    [AGAIN, HARD, GOOD, EASY].forEach(function (r) {
      var n = answer(card, r, now);
      out[r] = n.s === 'review' ? n.iv * DAY : n.due - now;
    });
    return out;
  }

  function fmt1(x) { var s = (Math.round(x * 10) / 10).toFixed(1); return s.replace(/\.0$/, '').replace('.', ','); }
  /* "1 phút", "10 phút", "1 ngày", "4 ngày", "1,5 tháng", "1,2 năm" */
  function formatInterval(ms) {
    var m = Math.round(ms / MIN);
    if (m < 60) return Math.max(1, m) + ' phút';
    if (m < 24 * 60) return fmt1(m / 60) + ' giờ';
    var d = Math.round(ms / DAY);
    if (d < 30) return d + ' ngày';
    if (d < 365) return fmt1(d / 30) + ' tháng';
    return fmt1(d / 365) + ' năm';
  }

  /* -------------------------------------------------------- bộ đếm ngày */
  /* progress.days = {d: dayIndex, n: mới đã học, rv: ôn đã làm, decks: {id: {n, rv}}} */
  function dayCounters(progress, now) {
    var d = dayIndex(now);
    if (!progress.days || progress.days.d !== d) progress.days = { d: d, n: 0, rv: 0, decks: {} };
    return progress.days;
  }
  function deckCounter(days, deckId) {
    if (!days.decks[deckId]) days.decks[deckId] = { n: 0, rv: 0 };
    return days.decks[deckId];
  }

  /* Học thêm: cộng n thẻ vào giới hạn của hôm nay (kind 'new' | 'review'). Hết ngày tự về 0. */
  function extend(progress, kind, n, now) {
    var days = dayCounters(progress, now);
    if (kind === 'new') days.bn = (days.bn || 0) + n; else days.br = (days.br || 0) + n;
    return days;
  }

  /* Ghi một lượt trả lời vào progress (sửa progress). Trả về bản ghi mới. */
  function record(progress, deckId, cardId, rating, now) {
    progress.cards = progress.cards || {};
    var old = progress.cards[cardId] || null;
    var days = dayCounters(progress, now), dc = deckCounter(days, deckId);
    if (!old) { days.n++; dc.n++; }
    else if (old.s === 'review') { days.rv++; dc.rv++; }
    var n = answer(old, rating, now);
    progress.cards[cardId] = n;
    return n;
  }

  /* ------------------------------------------------------------ hàng đợi */
  /* cards: [{id, sib}] theo thứ tự deck (thứ tự thẻ mới).
     limits: {deckNew, deckRev, totalNew, totalRev}.
     Trả về {learn, ahead, review, fresh, laterLearn, nextLearnDue, counts}.
     learn = thẻ đang học đã đến hạn; ahead = đến hạn trong LEARN_AHEAD phút tới
     (như Anki: chỉ học sớm khi không còn thẻ nào khác, để bước 10 phút có ý nghĩa). */
  function buildQueue(cards, progress, limits, deckId, now) {
    var today = dayIndex(now), pc = progress.cards || {}, susp = progress.susp || {};
    var days = progress.days && progress.days.d === today ? progress.days : { n: 0, rv: 0, decks: {} };
    var dc = days.decks[deckId] || { n: 0, rv: 0 };

    // anh em vừa trả lời trong SIB_GAP ngày, hoặc đang học dở (nhóm theo grp, không có thì sib)
    var recent = {};
    cards.forEach(function (c) {
      var p = pc[c.id];
      if (!p) return;
      if ((p.t && today - dayIndex(p.t) < C.SIB_GAP) || (isLearning(p) && !susp[c.id])) {
        var g = c.grp || c.sib;
        (recent[g] = recent[g] || {})[c.id] = 1;
      }
    });
    function buried(c) {
      var m = recent[c.grp || c.sib];
      if (!m) return false;
      for (var id in m) if (id !== c.id) return true;
      return false;
    }

    var learn = [], ahead = [], laterLearn = [], review = [], fresh = [], early = [], buriedN = 0, suspN = 0;
    cards.forEach(function (c) {
      if (susp[c.id]) { suspN++; return; }
      var p = pc[c.id];
      if (isLearning(p)) {                      // thẻ đang học dở vẫn tiếp tục trong ngày
        if (p.due <= now) learn.push(c);
        else if (p.due <= now + C.LEARN_AHEAD * MIN) ahead.push(c);
        else laterLearn.push(c);
        return;
      }
      if (buried(c)) { buriedN++; return; }
      if (isReview(p)) {
        if (p.dd <= today) review.push(c);
        // ôn sớm: còn "đang học" (khoảng ôn ngắn) và đã chờ ít nhất 1 ngày (cùng ngày thì không giãn được)
        else if ((p.iv || 0) < C.SOLID_IV && today - (p.dd - p.iv) >= 1) early.push(c);
        return;
      }
      if (!p) fresh.push(c);
    });
    learn.sort(function (a, b) { return pc[a.id].due - pc[b.id].due || cmp(a.id, b.id); });
    ahead.sort(function (a, b) { return pc[a.id].due - pc[b.id].due || cmp(a.id, b.id); });
    laterLearn.sort(function (a, b) { return pc[a.id].due - pc[b.id].due; });
    review.sort(function (a, b) { return pc[a.id].dd - pc[b.id].dd || cmp(a.id, b.id); });

    early.sort(function (a, b) { return pc[a.id].dd - pc[b.id].dd || cmp(a.id, b.id); });

    // days.bn / days.br: số thẻ "học thêm" người dùng xin thêm trong ngày (nút Học thêm)
    var bn = days.bn || 0, br = days.br || 0;
    var newLeft = Math.max(0, Math.min(limits.deckNew + bn - dc.n, limits.totalNew + bn - days.n));
    var revLeft = Math.max(0, Math.min(limits.deckRev + br - dc.rv, limits.totalRev + br - days.rv));
    var reviewDue = review.length, freshAll = fresh.length;
    review = review.slice(0, revLeft);
    fresh = fresh.slice(0, newLeft);
    return {
      learn: learn, ahead: ahead, review: review, fresh: fresh, early: early, laterLearn: laterLearn,
      nextLearnDue: laterLearn.length ? pc[laterLearn[0].id].due : null,
      counts: {
        learn: learn.length + ahead.length + laterLearn.length, review: review.length, fresh: fresh.length,
        reviewDue: reviewDue, freshAll: freshAll, buried: buriedN, suspended: suspN
      }
    };
  }
  function cmp(a, b) { return a < b ? -1 : a > b ? 1 : 0; }

  /* Thứ tự giữa thẻ ôn và thẻ mới (giống Anki "New/review order"):
       'mix'    xen kẽ: thẻ mới rải đều giữa các thẻ ôn (mặc định của app)
       'after'  ôn xong mới học thẻ mới
       'before' học thẻ mới trước rồi mới ôn */
  var ORDERS = ['mix', 'after', 'before'];
  function normOrder(x, d) { return ORDERS.indexOf(x) >= 0 ? x : (d || 'mix'); }

  /* Thẻ kế tiếp: đang học đến hạn luôn đứng đầu; rồi ôn/mới theo opts.order;
     cuối cùng học sớm (≤ LEARN_AHEAD). null nếu hết.
     opts = {order, sinceNew}: sinceNew = số thẻ ôn đã làm kể từ thẻ mới gần nhất.
     Kiểu 'mix': sau floor(R/N) thẻ ôn thì ra 1 thẻ mới (R = ôn còn lại, N = mới còn lại, tính lại
     mỗi lượt), ví dụ 100 ôn + 20 mới → cứ khoảng 4–5 thẻ ôn chen 1 thẻ mới, rải đều tới hết.
     Không truyền opts = 'after' (hành vi cũ). */
  function nextCard(q, opts) {
    if (q.learn[0]) return q.learn[0];
    var order = normOrder(opts && opts.order, 'after');
    var R = q.review.length, N = q.fresh.length;
    if (R && N) {
      var newFirst = order === 'before' ||
        (order === 'mix' && ((opts && opts.sinceNew) || 0) >= Math.floor(R / N));
      return newFirst ? q.fresh[0] : q.review[0];
    }
    return q.review[0] || q.fresh[0] || q.ahead[0] || null;
  }

  /* Loại thẻ theo bản ghi: 'new' | 'learn' | 'review' (relearn tính là 'learn'). */
  function kindOf(c) { return !c ? 'new' : isLearning(c) ? 'learn' : 'review'; }

  /* Cập nhật bộ đếm sinceNew sau một lượt trả lời; prev = bản ghi thẻ TRƯỚC khi trả lời.
     Thẻ mới → 0; thẻ ôn → +1; thẻ đang học → giữ nguyên. */
  function nextSinceNew(sinceNew, prev) {
    return !prev ? 0 : prev.s === 'review' ? (sinceNew || 0) + 1 : (sinceNew || 0);
  }


  /* ------------------------------------------------------------ thống kê */
  /* 3 nhóm, không chồng nhau: fresh (chưa học) · learning (đang học/học lại, hoặc ôn
     nhưng khoảng ôn < SOLID_IV) · solid ("Vững": ôn, khoảng ôn >= SOLID_IV).
     Thẻ đã bỏ không tính vào 3 nhóm (đếm riêng ở total.susp).
     Trả về {total, lessons: {<id bài>: {fresh,learning,solid}}, forecast: [7 số]}.
     Thẻ nhiều bài tính vào bài đầu tiên. forecast[i] = số thẻ ôn đến hạn sau i ngày
     (i = 0 gồm cả thẻ quá hạn; chưa tính thẻ mới và thẻ đang học). */
  function bucketOf(p) {
    return !p ? 'fresh' : (p.s === 'review' && (p.iv || 0) >= C.SOLID_IV) ? 'solid' : 'learning';
  }
  function stats(cards, progress, now) {
    var pc = progress.cards || {}, susp = progress.susp || {}, today = dayIndex(now);
    var total = { fresh: 0, learning: 0, solid: 0, susp: 0 }, lessons = {}, forecast = [0, 0, 0, 0, 0, 0, 0];
    cards.forEach(function (c) {
      if (susp[c.id]) { total.susp++; return; }
      var p = pc[c.id], b = bucketOf(p);
      total[b]++;
      var L = (c.lessons || [])[0];
      if (L) { var l = lessons[L] || (lessons[L] = { fresh: 0, learning: 0, solid: 0 }); l[b]++; }
      if (isReview(p)) { var d = Math.max(0, p.dd - today); if (d < forecast.length) forecast[d]++; }
    });
    return { total: total, lessons: lessons, forecast: forecast };
  }

  /* --------------------------------------------------- bỏ thẻ / hoàn tác */
  function suspend(progress, id, now) { (progress.susp = progress.susp || {})[id] = now; }
  function unsuspend(progress, id) { if (progress.susp) delete progress.susp[id]; }

  function clone(x) { return x === undefined ? undefined : JSON.parse(JSON.stringify(x)); }
  /* Ngăn xếp hoàn tác (tối đa `limit` bước): trước mỗi lượt trả lời / bỏ thẻ gọi
     push(progress, [id…], info); undo(progress) khôi phục bản ghi thẻ, cờ bỏ thẻ
     và bộ đếm ngày (danh sách chôn suy ra từ bản ghi nên cũng được khôi phục). */
  function makeUndo(limit) {
    var stack = [];
    return {
      push: function (progress, ids, info) {
        var snap = { ids: ids.slice(), cards: {}, susp: {}, days: clone(progress.days), info: info || null };
        ids.forEach(function (id) {
          snap.cards[id] = clone((progress.cards || {})[id]);
          snap.susp[id] = (progress.susp || {})[id];
        });
        stack.push(snap);
        if (stack.length > (limit || 20)) stack.shift();
      },
      undo: function (progress) {
        var snap = stack.pop();
        if (!snap) return null;
        progress.cards = progress.cards || {};
        snap.ids.forEach(function (id) {
          if (snap.cards[id] === undefined) delete progress.cards[id]; else progress.cards[id] = snap.cards[id];
          if (snap.susp[id] === undefined) { if (progress.susp) delete progress.susp[id]; }
          else (progress.susp = progress.susp || {})[id] = snap.susp[id];
        });
        if (snap.days === undefined) delete progress.days; else progress.days = snap.days;
        return snap;
      },
      size: function () { return stack.length; }
    };
  }

  /* ------------------------------------------------------------- sao lưu */
  var CARD_FIELDS = ['s', 'st', 'e', 'iv', 'due', 'dd', 'r', 'l', 'f', 't', 'h'];
  var STATES = { learn: 1, review: 1, relearn: 1 };
  function emptyProgress() { return { v: 1, cards: {}, susp: {} }; }

  function exportData(progress, settings, filters, now) {
    return { app: 'jpd-srs', version: 1, exportedAt: new Date(now).toISOString(),
             progress: clone(progress) || emptyProgress(), settings: clone(settings) || {}, filters: clone(filters) || {} };
  }

  /* Kiểm tra file sao lưu. Trường lạ bị bỏ qua. Trả về {ok, error} hoặc
     {ok:true, data:{progress, settings, filters}, cardCount}. */
  function parseBackup(text) {
    var o;
    try { o = typeof text === 'string' ? JSON.parse(text) : text; } catch (e) { return { ok: false, error: 'Không đọc được JSON' }; }
    if (!o || typeof o !== 'object' || Array.isArray(o)) return { ok: false, error: 'File không phải bản sao lưu' };
    if (o.app !== 'jpd-srs') return { ok: false, error: 'File không phải bản sao lưu Ôn Anki (app ≠ jpd-srs)' };
    if (typeof o.version !== 'number' || o.version < 1) return { ok: false, error: 'Thiếu số phiên bản' };
    if (o.version > 1) return { ok: false, error: 'File từ phiên bản mới hơn (' + o.version + '), chưa đọc được' };
    var p = o.progress;
    if (!p || typeof p !== 'object' || !p.cards || typeof p.cards !== 'object' || Array.isArray(p.cards)) {
      return { ok: false, error: 'Thiếu phần tiến độ (progress.cards)' };
    }
    var cards = {}, n = 0;
    for (var id in p.cards) {
      var c = p.cards[id];
      if (!c || typeof c !== 'object' || !STATES[c.s] || typeof c.r !== 'number') {
        return { ok: false, error: 'Thẻ không hợp lệ: ' + id };
      }
      var k = {};
      CARD_FIELDS.forEach(function (f) { if (c[f] !== undefined) k[f] = c[f]; });
      if (k.h && !Array.isArray(k.h)) delete k.h;
      cards[id] = k; n++;
    }
    var susp = {};
    if (p.susp && typeof p.susp === 'object') for (var s in p.susp) if (typeof p.susp[s] === 'number') susp[s] = p.susp[s];
    var days = p.days && typeof p.days === 'object' && typeof p.days.d === 'number' ? clone(p.days) : undefined;
    var prog = { v: 1, cards: cards, susp: susp };
    if (days) prog.days = days;
    return { ok: true, cardCount: n, data: {
      progress: prog,
      settings: o.settings && typeof o.settings === 'object' ? clone(o.settings) : {},
      filters: o.filters && typeof o.filters === 'object' ? clone(o.filters) : {}
    } };
  }

  /* mode 'merge': mỗi thẻ giữ bản có nhiều reps hơn, bằng nhau thì bản trả lời
     mới hơn; giữ cài đặt/bộ lọc hiện tại. mode 'replace': ghi đè toàn bộ. */
  function applyBackup(cur, data, mode) {
    if (mode === 'replace') return { progress: clone(data.progress), settings: clone(data.settings), filters: clone(data.filters) };
    var p = clone(cur.progress) || emptyProgress();
    p.cards = p.cards || {}; p.susp = p.susp || {};
    var inc = data.progress;
    for (var id in inc.cards) {
      var a = p.cards[id], b = inc.cards[id];
      if (!a || (b.r || 0) > (a.r || 0) || ((b.r || 0) === (a.r || 0) && (b.t || 0) > (a.t || 0))) p.cards[id] = clone(b);
    }
    for (var s in inc.susp) if (!p.susp[s]) p.susp[s] = inc.susp[s];
    return { progress: p, settings: clone(cur.settings) || {}, filters: clone(cur.filters) || {} };
  }

  var SRS = {
    C: C, MIN: MIN, DAY: DAY, AGAIN: AGAIN, HARD: HARD, GOOD: GOOD, EASY: EASY,
    dayIndex: dayIndex, answer: answer, preview: preview, formatInterval: formatInterval,
    reviewIntervals: reviewIntervals, record: record, extend: extend, dayCounters: dayCounters,
    buildQueue: buildQueue, stats: stats, nextCard: nextCard, isLearning: isLearning, isReview: isReview,
    ORDERS: ORDERS, normOrder: normOrder, kindOf: kindOf, nextSinceNew: nextSinceNew,
    suspend: suspend, unsuspend: unsuspend, makeUndo: makeUndo,
    emptyProgress: emptyProgress, exportData: exportData, parseBackup: parseBackup, applyBackup: applyBackup
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = SRS;
  else root.SRS = SRS;
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));
