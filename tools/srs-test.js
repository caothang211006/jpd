/* Test cho Ôn Anki: js/srs.js (lịch ôn, ngày mới 5:00, chôn thẻ anh em, giới hạn,
   bỏ thẻ + hoàn tác, sao lưu) và js/decks.js (normKey, senses, bất biến, trạng thái deck).
   Đồng hồ giả, không cần thư viện.

     node tools/srs-test.js */
'use strict';
var fs = require('fs'), path = require('path'), vm = require('vm');
var ROOT = path.join(__dirname, '..');

// util.js + decks.js + senses chạy trong một "window" giả
var lessons = {}, books = [];
var win = { console: console };
win.window = win;
win.esc = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;'); };
win.JPD = { book: function (b) { books.push(b); }, lesson: function (l) { lessons[l.id] = l; } };
vm.createContext(win);
function run(file) { vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), win, { filename: file }); }
run('data/manifest.js');
books.forEach(function (b) { b.lessons.forEach(function (l) { if (l.file) run(l.file); }); });
run('js/util.js');
run('data/anki-senses.js');
run('js/csv.js');
run('js/srs.js');
run('js/decks.js');
run('js/anki.js');
var S = win.SRS, D = win.JPDDecks;

var pass = 0, fail = 0, group = '';
function t(name, cond, extra) {
  if (cond) pass++;
  else { fail++; console.log('  SAI: [' + group + '] ' + name + (extra !== undefined ? ' → ' + JSON.stringify(extra) : '')); }
}
function eq(name, a, b) { t(name, JSON.stringify(a) === JSON.stringify(b), { got: a, want: b }); }
function G(name) { group = name; }

var MIN = S.MIN, DAY = S.DAY;
function at(y, mo, d, h, mi) { return new Date(y, mo - 1, d, h || 0, mi || 0, 0, 0).getTime(); }
var T0 = at(2026, 3, 10, 9, 0);            // 9:00 sáng giờ máy
var today = S.dayIndex(T0);

/* ------------------------------------------------------------ thống kê */
G('stats: Mới / Đang học / Vững + lịch 7 ngày');
(function () {
  function rv(iv, dd) { return { s: 'review', st: 0, e: 2.5, iv: iv, dd: dd, r: 3, l: 0 }; }
  var cs = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'].map(function (id, k) { return { id: id, sib: id, lessons: k < 4 ? ['L1'] : ['L2', 'L1'] }; });
  var pr = { cards: {
    b: { s: 'learn', st: 0, e: 2.5, iv: 0, due: T0, r: 1, l: 0 },        // đang học
    c: rv(21, today + 2),                                                   // vững, sau 2 ngày
    d: rv(20, today),                                                       // đang học (iv < 21), hôm nay
    e: rv(30, today - 3),                                                   // vững, quá hạn -> hôm nay
    f: rv(40, today + 1),                                                   // bị bỏ
    g: rv(5, today + 7),                                                    // ngoài 7 ngày
    h: rv(9, today + 6),                                                    // ngày thứ 7
    i: { s: 'relearn', st: 0, e: 2, iv: 50, due: T0, r: 9, l: 2 } },        // học lại, không phải vững dù iv lớn
    susp: { f: 1 } };
  var st = S.stats(cs, pr, T0);
  eq('tổng 3 nhóm + bỏ', st.total, { fresh: 1, learning: 5, solid: 2, susp: 1 });
  eq('lịch 7 ngày (quá hạn dồn vào hôm nay, bỏ thẻ đã bỏ/ngoài 7 ngày)', st.forecast, [2, 0, 1, 0, 0, 0, 1]);
  eq('theo bài: thẻ nhiều bài tính vào bài đầu', st.lessons, { L1: { fresh: 1, learning: 2, solid: 1 }, L2: { fresh: 0, learning: 3, solid: 1 } });
  t('trước 5:00 vẫn là hôm trước', S.stats([cs[3]], { cards: { d: rv(20, today) } }, at(2026, 3, 11, 4, 59)).forecast[0] === 1 &&
    S.stats([cs[3]], { cards: { d: rv(20, today + 1) } }, at(2026, 3, 11, 4, 59)).forecast[1] === 1);
  eq('rỗng', S.stats([], { cards: {} }, T0).total, { fresh: 0, learning: 0, solid: 0, susp: 0 });
})();

/* ------------------------------------------------------------ lịch ôn */
G('thẻ mới');
var c = S.answer(null, S.AGAIN, T0); eq('Again → bước 1, 1 phút', [c.s, c.st, c.due - T0], ['learn', 0, MIN]);
c = S.answer(null, S.HARD, T0); eq('Hard → lặp bước 1 (1 phút)', [c.s, c.st, c.due - T0], ['learn', 0, MIN]);
c = S.answer(null, S.GOOD, T0); eq('Good → bước 2 (10 phút)', [c.s, c.st, c.due - T0], ['learn', 1, 10 * MIN]);
c = S.answer(null, S.EASY, T0); eq('Easy → tốt nghiệp 4 ngày', [c.s, c.iv, c.dd - today, c.e], ['review', 4, 4, 2.5]);
eq('reps/lịch sử', [c.r, c.h, c.f, c.t], [1, [4], T0, T0]);

G('đang học');
var l1 = S.answer(null, S.GOOD, T0);                 // bước 2
c = S.answer(l1, S.HARD, T0 + 10 * MIN); eq('Hard lặp bước 2 (10 phút)', [c.st, c.due - (T0 + 10 * MIN)], [1, 10 * MIN]);
c = S.answer(l1, S.AGAIN, T0 + 10 * MIN); eq('Again về bước 1', [c.st, c.due - (T0 + 10 * MIN)], [0, MIN]);
c = S.answer(l1, S.GOOD, T0 + 10 * MIN); eq('Good hết bước → tốt nghiệp 1 ngày', [c.s, c.iv, c.dd - today], ['review', 1, 1]);
c = S.answer(l1, S.EASY, T0 + 10 * MIN); eq('Easy → 4 ngày', [c.s, c.iv], ['review', 4]);

G('thẻ ôn');
var rv = { s: 'review', st: 0, e: 2.5, iv: 1, dd: today, r: 3, l: 0, f: T0 - 5 * DAY, t: T0 - DAY, h: [3, 3, 3] };
eq('iv1 e2.5: hard/good/easy', S.reviewIntervals(rv), { hard: 2, good: 3, easy: 4 });
c = S.answer(rv, S.HARD, T0); eq('Hard: iv 2, ease -0.15', [c.iv, c.e, c.dd - today], [2, 2.35, 2]);
c = S.answer(rv, S.GOOD, T0); eq('Good: iv 3, ease giữ', [c.iv, c.e], [3, 2.5]);
c = S.answer(rv, S.EASY, T0); eq('Easy: iv 4, ease +0.15', [c.iv, c.e], [4, 2.65]);
var rv10 = { s: 'review', e: 2.5, iv: 10, dd: today, r: 5, l: 0 };
eq('iv10 e2.5: 12/25/33', S.reviewIntervals(rv10), { hard: 12, good: 25, easy: 33 });
var lapse = S.answer(rv10, S.AGAIN, T0);
eq('Again: quên → relearn 10 phút, lapse+1, ease-0.2', [lapse.s, lapse.l, lapse.e, lapse.due - T0], ['relearn', 1, 2.3, 10 * MIN]);
c = S.answer(lapse, S.HARD, T0 + 10 * MIN); eq('relearn Hard: 10 phút', [c.s, c.due - (T0 + 10 * MIN)], ['relearn', 10 * MIN]);
c = S.answer(lapse, S.AGAIN, T0 + 10 * MIN); eq('relearn Again: 10 phút', [c.s, c.due - (T0 + 10 * MIN)], ['relearn', 10 * MIN]);
c = S.answer(lapse, S.GOOD, T0 + 10 * MIN); eq('relearn Good → review 1 ngày', [c.s, c.iv, c.dd - today, c.e], ['review', 1, 1, 2.3]);
c = S.answer(lapse, S.EASY, T0 + 10 * MIN); eq('relearn Easy → review 2 ngày', [c.s, c.iv], ['review', 2]);

G('ease, thứ tự, trần');
var x = { s: 'review', e: 1.4, iv: 5, dd: today, r: 9, l: 0 };
for (var i = 0; i < 6; i++) { x = S.answer(x, S.AGAIN, T0); x = S.answer(x, S.GOOD, T0); x.dd = today; }
t('ease không dưới 1.3 sau nhiều lần quên', x.e === 1.3, x.e);
x = { s: 'review', e: 1.3, iv: 4, dd: today, r: 1 };
c = S.answer(x, S.HARD, T0); t('Hard ở ease 1.3 vẫn 1.3', c.e === 1.3, c.e);
var okOrder = true;
[1, 2, 3, 7, 15, 40, 100, 400].forEach(function (iv) {
  [1.3, 1.7, 2.5, 3.1].forEach(function (e) {
    var r = S.reviewIntervals({ iv: iv, e: e });
    if (!(r.hard < r.good && r.good < r.easy)) okOrder = false;
  });
});
t('hard < good < easy (iv 1..400, ease 1.3..3.1)', okOrder);
var big = S.reviewIntervals({ iv: 3000, e: 2.5 });
eq('trần MAX_INTERVAL 3650', [big.good, big.easy], [3650, 3650]);
c = S.answer({ s: 'review', e: 2.5, iv: 3000, dd: today, r: 1 }, S.EASY, T0); t('Easy không vượt 3650', c.iv === 3650, c.iv);

G('nhãn nút');
eq('thẻ mới', [1, 2, 3, 4].map(function (r) { return S.formatInterval(S.preview(null, T0)[r]); }), ['1 phút', '1 phút', '10 phút', '4 ngày']);
eq('thẻ ôn iv10', [1, 2, 3, 4].map(function (r) { return S.formatInterval(S.preview(rv10, T0)[r]); }), ['10 phút', '12 ngày', '25 ngày', '1,1 tháng']);
eq('1,5 tháng / 1,2 năm / 1 ngày', [S.formatInterval(45 * DAY), S.formatInterval(438 * DAY), S.formatInterval(DAY)], ['1,5 tháng', '1,2 năm', '1 ngày']);

/* -------------------------------------------------------- ngày mới 5:00 */
G('ngày mới 5:00');
t('4:59 và 5:00 khác ngày', S.dayIndex(at(2026, 3, 10, 4, 59)) === S.dayIndex(at(2026, 3, 10, 5, 0)) - 1);
t('23:59 và 0:30 hôm sau cùng ngày', S.dayIndex(at(2026, 3, 10, 23, 59)) === S.dayIndex(at(2026, 3, 11, 0, 30)));
t('0:30 và 4:59 cùng ngày', S.dayIndex(at(2026, 3, 11, 0, 30)) === S.dayIndex(at(2026, 3, 11, 4, 59)));
t('5:00 hôm sau là ngày mới', S.dayIndex(at(2026, 3, 11, 5, 0)) === S.dayIndex(at(2026, 3, 10, 5, 0)) + 1);
t('qua cuối năm', S.dayIndex(at(2027, 1, 1, 5, 0)) === S.dayIndex(at(2026, 12, 31, 5, 0)) + 1);
var due1 = S.answer(l1, S.GOOD, at(2026, 3, 10, 23, 0));  // tốt nghiệp lúc 23:00 → hạn ngày kế
var p0 = { cards: { A: due1 } };
var LIM = { deckNew: 20, deckRev: 200, totalNew: 50, totalRev: 500 };
t('tốt nghiệp 23:00: 4:59 sáng hôm sau chưa đến hạn', S.buildQueue([{ id: 'A', sib: 'a' }], p0, LIM, 'd', at(2026, 3, 11, 4, 59)).review.length === 0);
t('… 5:00 thì đến hạn', S.buildQueue([{ id: 'A', sib: 'a' }], p0, LIM, 'd', at(2026, 3, 11, 5, 0)).review.length === 1);
var cnt = { cards: {} };
S.record(cnt, 'd', 'X', S.GOOD, at(2026, 3, 10, 23, 0));
var dA = cnt.days.d;
S.record(cnt, 'd', 'Y', S.GOOD, at(2026, 3, 11, 4, 0));
t('bộ đếm: 23:00 và 4:00 hôm sau chung một ngày', cnt.days.d === dA && cnt.days.n === 2, cnt.days);
S.record(cnt, 'd', 'Z', S.GOOD, at(2026, 3, 11, 5, 0));
t('bộ đếm: 5:00 đặt lại', cnt.days.d === dA + 1 && cnt.days.n === 1, cnt.days);

/* --------------------------------------------------------- chôn anh em */
G('chôn thẻ anh em');
var pair = [{ id: 'V|a|a|jp2vi', sib: 'V|a|a' }, { id: 'V|a|a|vi2jp', sib: 'V|a|a' }, { id: 'V|b|b|jp2vi', sib: 'V|b|b' }];
var pb = { cards: {} };
S.record(pb, 'd', pair[0].id, S.GOOD, T0);                   // jp2vi đang học (10 phút)
var q = S.buildQueue(pair, pb, LIM, 'd', T0 + MIN);
t('thẻ đang học dở vẫn trong ngày (học sớm ≤ 20 phút khi hết thẻ khác)', q.ahead.length === 1 && q.ahead[0].id === pair[0].id);
t('… nhưng thẻ mới khác được ưu tiên trước học sớm', S.nextCard(q).id === 'V|b|b|jp2vi');
t('… hết thẻ khác thì học sớm', S.nextCard(S.buildQueue(pair.slice(0, 2), pb, LIM, 'd', T0 + MIN)).id === pair[0].id);
t('… đến hạn thật thì đứng đầu', S.nextCard(S.buildQueue(pair, pb, LIM, 'd', T0 + 10 * MIN)).id === pair[0].id);
t('chiều kia bị chôn hôm nay', q.fresh.map(function (x) { return x.id; }).join() === 'V|b|b|jp2vi' && q.counts.buried === 1, q.counts);
S.record(pb, 'd', pair[0].id, S.GOOD, T0 + 10 * MIN);        // tốt nghiệp ngay hôm nay
t('hôm sau chiều kia vẫn bị hoãn', S.buildQueue(pair, pb, LIM, 'd', T0 + DAY).fresh.every(function (x) { return x.id !== 'V|a|a|vi2jp'; }));
t('cách 2 ngày chiều kia mới là thẻ mới', S.buildQueue(pair, pb, LIM, 'd', T0 + 2 * DAY).fresh.some(function (x) { return x.id === 'V|a|a|vi2jp'; }));
var dare = D.buildCards({ id: 'x', kind: 'kanji' }, [
  { type: 'H', c: '誰', m: 'ai', hv: 'THÙY', kun: 'だれ' }, { type: 'C', w: '誰', k: 'だれ', m: 'ai' }], []).cards;
var pd = { cards: {} };
S.record(pd, 'd', 'H|誰|m2k', S.EASY, T0);
var qd = S.buildQueue(dare, pd, LIM, 'd', T0 + DAY);
t('chữ đơn và từ cùng mặt chữ là anh em', qd.fresh.length === 0 && qd.counts.buried === 2, qd.counts);
// thẻ ôn: anh em trả lời hôm nay → thẻ ôn đến hạn của chiều kia bị hoãn
var pr = { cards: { 'V|a|a|jp2vi': { s: 'review', e: 2.5, iv: 3, dd: today, r: 3, t: T0 - 3 * DAY },
                    'V|a|a|vi2jp': { s: 'review', e: 2.5, iv: 3, dd: today, r: 3, t: T0 - 3 * DAY } } };
S.record(pr, 'd', 'V|a|a|jp2vi', S.GOOD, T0);
q = S.buildQueue(pair, pr, LIM, 'd', T0 + MIN);
t('thẻ ôn chiều kia hoãn sang mai', q.review.length === 0 && q.counts.buried === 1, q.counts);
t('… 2 ngày sau mới đến hạn', S.buildQueue(pair, pr, LIM, 'd', T0 + 2 * DAY).review.some(function (x) { return x.id === 'V|a|a|vi2jp'; }));
// quên ở chiều này: chiều này vẫn học lại trong ngày
var pf = { cards: { 'V|a|a|jp2vi': { s: 'review', e: 2.5, iv: 3, dd: today, r: 3, t: T0 - 3 * DAY } } };
S.record(pf, 'd', 'V|a|a|jp2vi', S.AGAIN, T0);
q = S.buildQueue(pair, pf, LIM, 'd', T0 + 10 * MIN);
t('thẻ vừa quên vẫn học lại trong ngày', q.learn.length === 1 && q.learn[0].id === 'V|a|a|jp2vi');
t('… chiều kia (thẻ mới) bị chôn', q.fresh.every(function (x) { return x.id !== 'V|a|a|vi2jp'; }));

G('dán bảng thêm nhiều từ');
var tb = D.parseTable('| Kotoba | Nghĩa | Kanji |\n|---|---|---|\n| だれ | ai | 誰 |\n| おかげ | nhờ | - |', 'kotoba');
t('bảng Markdown có tiêu đề', tb.length === 2 && tb[0].k === 'だれ' && tb[0].w === '誰' && tb[1].w === '', tb);
var tb2 = D.parseTable('誰\tだれ\tai\tTHÙY', 'kanji');
t('dòng Tab không tiêu đề', tb2.length === 1 && tb2[0].w === '誰' && tb2[0].k === 'だれ' && tb2[0].hv === 'THÙY', tb2);
var tb3 = D.parseTable('Kotoba (kana)\tNghĩa\tKanji\tÂm Hán Việt\tNhóm động từ\tVí dụ\tDịch ví dụ\nおかげ\tnhờ\t\t\t\tおかげさまで元気です。\tNhờ trời tôi khỏe.', 'kotoba');
t('cột ví dụ', tb3[0].ex === 'おかげさまで元気です。' && tb3[0].exVi === 'Nhờ trời tôi khỏe.' && tb3[0].m === 'nhờ', tb3);

G('thứ tự hàng đợi');
var ord = [{ id: 'n1', sib: 'n1' }, { id: 'r2', sib: 'r2' }, { id: 'r1', sib: 'r1' }, { id: 'l1', sib: 'l1' }, { id: 'n2', sib: 'n2' }];
var po = { cards: {
  r1: { s: 'review', e: 2.5, iv: 2, dd: today - 1, r: 2, t: T0 - 5 * DAY },
  r2: { s: 'review', e: 2.5, iv: 2, dd: today, r: 2, t: T0 - 5 * DAY },
  l1: { s: 'learn', st: 1, e: 2.5, iv: 0, due: T0 + 15 * MIN, r: 1, t: T0 - 5 * DAY } } };
q = S.buildQueue(ord, po, LIM, 'd', T0 + 15 * MIN);
eq('đang học → ôn (theo hạn) → mới (theo deck)', [q.learn, q.review, q.fresh].map(function (a) { return a.map(function (x) { return x.id; }); }),
   [['l1'], ['r1', 'r2'], ['n1', 'n2']]);
t('nextCard = thẻ đang học đến hạn', S.nextCard(q).id === 'l1');
q = S.buildQueue(ord, po, LIM, 'd', T0);
t('học chưa đến hạn (trong 20 phút) xếp sau ôn và mới', q.learn.length === 0 && q.ahead.length === 1 && S.nextCard(q).id === 'r1');
po.cards.l1.due = T0 + 25 * MIN;
q = S.buildQueue(ord, po, LIM, 'd', T0);
t('thẻ học chưa tới hạn (quá 20 phút) không vào hàng', q.learn.length === 0 && q.ahead.length === 0 && q.laterLearn.length === 1 && q.nextLearnDue === T0 + 25 * MIN);

/* ------------------------------------------- thứ tự thẻ mới / thẻ ôn */
G('thứ tự mới / ôn (nextCard)');
(function () {
  function sim(order, nR, nN, steps) {
    var cs = mkCards('r', nR).concat(mkCards('n', nN)), pg = { cards: {} };
    for (var i = 0; i < nR; i++) pg.cards['r' + i] = { s: 'review', e: 2.5, iv: 3, dd: today, r: 3, t: T0 - 3 * DAY };
    var out = [], since = 0;
    for (var k = 0; k < steps; k++) {
      var qq = S.buildQueue(cs, pg, { deckNew: 999, deckRev: 999, totalNew: 999, totalRev: 999 }, 'd', T0);
      var c = S.nextCard(qq, { order: order, sinceNew: since });
      if (!c) break;
      var prev = pg.cards[c.id] || null;
      out.push(S.kindOf(prev)[0]);
      S.record(pg, 'd', c.id, S.GOOD, T0);
      since = S.nextSinceNew(since, prev);
    }
    return out.join('');
  }
  eq('mix 100 ôn + 20 mới: cứ ~4-5 thẻ ôn chen 1 thẻ mới', sim('mix', 100, 20, 12), 'rrrrnrrrrnrr');
  var all = sim('mix', 100, 20, 120);
  t('mix: đủ 100 ôn + 20 mới, không bỏ sót', all.length === 120 && (all.match(/r/g) || []).length === 100 && (all.match(/n/g) || []).length === 20, all.length);
  t('mix: thẻ mới rải đều tới cuối (không dồn cuối)', all.lastIndexOf('n') >= 100 && all.indexOf('n') <= 6);
  eq('after: ôn hết rồi mới học mới', sim('after', 3, 2, 5), 'rrrnn');
  eq('before: học mới trước rồi ôn', sim('before', 3, 2, 5), 'nnrrr');
  eq('mix ít ôn nhiều mới (3 ôn, 6 mới): xen sát nhau', sim('mix', 3, 6, 9), 'nnnrnrnrn');
  eq('mix chỉ có thẻ ôn', sim('mix', 4, 0, 4), 'rrrr');
  eq('mix chỉ có thẻ mới', sim('mix', 0, 4, 4), 'nnnn');
  var qd = S.buildQueue(ord, po, LIM, 'd', T0 + 30 * MIN);   // l1 (hẹn T0+25') đã đến hạn
  t('thẻ đang học đến hạn luôn đứng đầu, mọi kiểu', ['mix', 'after', 'before'].every(function (o) { return S.nextCard(qd, { order: o, sinceNew: 99 }).id === 'l1'; }));
  t('không truyền opts = kiểu cũ (ôn trước mới)', S.nextCard(S.buildQueue(ord, po, LIM, 'd', T0)).id === 'r1');
  eq('normOrder', [S.normOrder('mix'), S.normOrder('xyz'), S.normOrder(undefined, 'before'), S.normOrder('after')], ['mix', 'mix', 'before', 'after']);
  eq('kindOf', [S.kindOf(null), S.kindOf({ s: 'learn' }), S.kindOf({ s: 'relearn' }), S.kindOf({ s: 'review' })], ['new', 'learn', 'learn', 'review']);
  eq('nextSinceNew', [S.nextSinceNew(3, null), S.nextSinceNew(3, { s: 'review' }), S.nextSinceNew(3, { s: 'learn' })], [0, 4, 3]);
})();

G('cài đặt riêng từng deck');
(function () {
  var AS = win.AnkiSettings;
  t('AnkiSettings có sẵn', !!AS);
  if (!AS) return;
  AS.load({ deckNew: 20, deckRev: 200, totalNew: 50, totalRev: 500, order: 'mix',
            decks: { a: { deckNew: 5, order: 'after' }, b: { deckRev: 0 } } });
  eq('deck a: ghi đè thẻ mới, còn lại theo chung', AS.limits('a'), { deckNew: 5, deckRev: 200, totalNew: 50, totalRev: 500 });
  eq('deck b: 0 là giá trị hợp lệ (không bị coi là trống)', AS.limits('b'), { deckNew: 20, deckRev: 0, totalNew: 50, totalRev: 500 });
  eq('deck c chưa đặt: theo chung', AS.limits('c'), { deckNew: 20, deckRev: 200, totalNew: 50, totalRev: 500 });
  eq('không truyền deckId: cài đặt chung', AS.limits(), AS.limits('c'));
  eq('order: riêng > chung', [AS.orderFor('a'), AS.orderFor('b'), AS.orderFor('c')], ['after', 'mix', 'mix']);
  AS.load({ order: 'bậy', decks: 'hỏng' });
  eq('order sai → mix, decks sai → {}', [AS.orderFor('x'), AS.limits('x').deckNew], ['mix', 20]);
  AS.load({ deckNew: 20 });                       // file/khóa cũ chưa có order, decks
  eq('cài đặt cũ (chưa có order/decks) vẫn chạy, mặc định mix', [AS.orderFor('x'), AS.limits('x').deckRev], ['mix', 200]);
  var capped = S.buildQueue(mkCards('c', 30), { cards: {} }, AS.load({ decks: { z: { deckNew: 3 } } }) && AS.limits('z'), 'z', T0);
  t('giới hạn riêng của deck áp vào hàng đợi (3 thẻ mới)', capped.fresh.length === 3 && capped.counts.freshAll === 30);
})();

/* ------------------------------------------------------------ giới hạn */
G('giới hạn mỗi ngày');
function mkCards(prefix, n) { var a = []; for (var i = 0; i < n; i++) a.push({ id: prefix + i, sib: prefix + i }); return a; }
var pl = { cards: {} }, d1 = mkCards('A', 40), d2 = mkCards('B', 40), d3 = mkCards('C', 40);
t('mỗi deck 20 mới', S.buildQueue(d1, pl, LIM, 'd1', T0).fresh.length === 20);
for (var k = 0; k < 20; k++) S.record(pl, 'd1', 'A' + k, S.EASY, T0);
t('deck 1 hết lượt mới', S.buildQueue(d1, pl, LIM, 'd1', T0).fresh.length === 0);
for (k = 0; k < 20; k++) S.record(pl, 'd2', 'B' + k, S.EASY, T0);
var q3 = S.buildQueue(d3, pl, LIM, 'd3', T0);
t('tổng 50: deck 3 chỉ còn 10 mới', q3.fresh.length === 10, q3.fresh.length);
t('giới hạn ôn mỗi deck', S.buildQueue(mkCards('R', 300), { cards: (function () {
  var o = {}; for (var i = 0; i < 300; i++) o['R' + i] = { s: 'review', e: 2.5, iv: 1, dd: today, r: 1, t: T0 - 2 * DAY }; return o; })() },
  LIM, 'r', T0).review.length === 200);
var shared = [{ id: 'V|学校|がっこう|jp2vi', sib: 'V|学校|がっこう' }];
var ps = { cards: {} };
S.record(ps, 'shokyu-kotoba', shared[0].id, S.EASY, T0);
t('đã học ở deck này không còn mới ở deck kia', S.buildQueue(shared, ps, LIM, 'shochukyu-kotoba', T0).fresh.length === 0);
t('… và lượt mới tính cho deck đã học', ps.days.decks['shokyu-kotoba'].n === 1 && !ps.days.decks['shochukyu-kotoba']);
var revCount = { cards: { R: { s: 'review', e: 2.5, iv: 1, dd: today, r: 1, t: T0 - 2 * DAY } } };
S.record(revCount, 'd', 'R', S.GOOD, T0);
t('trả lời thẻ ôn tăng bộ đếm ôn, không tăng mới', revCount.days.rv === 1 && revCount.days.n === 0);
S.record(revCount, 'd', 'L', S.GOOD, T0); S.record(revCount, 'd', 'L', S.GOOD, T0 + 10 * MIN);
t('thẻ đang học không tính thêm lượt mới', revCount.days.n === 1, revCount.days);

/* ------------------------------------------------------ bỏ thẻ / hoàn tác */
G('bỏ thẻ + hoàn tác');
var pu = { cards: {} }, U = S.makeUndo(20), cu = mkCards('U', 3);
U.push(pu, ['U0']); S.record(pu, 'd', 'U0', S.GOOD, T0);
U.push(pu, ['U1']); S.suspend(pu, 'U1', T0);
q = S.buildQueue(cu, pu, LIM, 'd', T0 + MIN);
t('thẻ đã bỏ không vào hàng nào', q.fresh.map(function (x) { return x.id; }).join() === 'U2' && q.counts.suspended === 1);
U.undo(pu);
t('hoàn tác bỏ thẻ', !pu.susp.U1);
U.undo(pu);
t('hoàn tác trả lời: xóa bản ghi + bộ đếm về 0', !pu.cards.U0 && !pu.days, pu);
var pu2 = { cards: {} }, U2 = S.makeUndo(20);
S.record(pu2, 'd', 'U0', S.GOOD, T0);
U2.push(pu2, ['U0']); S.record(pu2, 'd', 'U0', S.GOOD, T0 + 10 * MIN);
U2.push(pu2, ['U1']); S.record(pu2, 'd', 'U1', S.GOOD, T0 + 11 * MIN);
U2.undo(pu2);
t('hoàn tác khôi phục bộ đếm ngày', pu2.days.n === 1 && pu2.days.decks.d.n === 1 && !pu2.cards.U1, pu2.days);
U2.undo(pu2);
t('hoàn tác khôi phục trạng thái học trước', pu2.cards.U0.s === 'learn' && pu2.cards.U0.st === 1);
var U3 = S.makeUndo(20), pu3 = { cards: {} };
for (k = 0; k < 25; k++) { U3.push(pu3, ['Q' + k]); S.record(pu3, 'd', 'Q' + k, S.GOOD, T0); }
t('tối đa 20 bước', U3.size() === 20);
var p5 = { cards: {} }, U5 = S.makeUndo(20);
S.record(p5, 'd', pair[0].id, S.GOOD, T0); S.record(p5, 'd', pair[0].id, S.GOOD, T0 + 10 * MIN);   // jp2vi tốt nghiệp
U5.push(p5, [pair[0].id]);
var before = JSON.stringify(p5);
S.record(p5, 'd', pair[0].id, S.AGAIN, T0 + 11 * MIN);
U5.undo(p5);
t('hoàn tác khôi phục đúng bản cũ (cả danh sách chôn suy ra)', JSON.stringify(p5) === before);
t('… vi2jp vẫn bị chôn sau hoàn tác', S.buildQueue(pair, p5, LIM, 'd', T0 + 12 * MIN).counts.buried === 1);

/* ------------------------------------------------------------- sao lưu */
G('sao lưu');
var prog = { v: 1, cards: { 'V|a|a|jp2vi': { s: 'review', st: 0, e: 2.5, iv: 4, dd: today + 4, r: 2, l: 0, f: T0, t: T0, h: [3, 3] },
                            'V|b|b|jp2vi': { s: 'learn', st: 1, e: 2.5, iv: 0, due: T0 + 600000, r: 1, l: 0, f: T0, t: T0, h: [3] } },
             susp: { 'H|日|k2m': T0 }, days: { d: today, n: 2, rv: 0, decks: { d: { n: 2, rv: 0 } } } };
var settings = { deckNew: 10, deckRev: 100, totalNew: 30, totalRev: 300 }, filters = { decks: { 'shokyu-kotoba': { lessons: ['shokyu-1'], kata: true } } };
var exp = S.exportData(prog, settings, filters, T0);
var txt = JSON.stringify(exp);
var pz = S.parseBackup(txt);
t('xuất → nhập: hợp lệ, đếm 2 thẻ', pz.ok && pz.cardCount === 2, pz);
var rep = S.applyBackup({ progress: S.emptyProgress(), settings: {}, filters: {} }, pz.data, 'replace');
eq('ghi đè: giữ nguyên dữ liệu', [rep.progress.cards, rep.progress.susp, rep.settings, rep.filters], [prog.cards, prog.susp, settings, filters]);
var cur = { progress: { v: 1, cards: { 'V|a|a|jp2vi': { s: 'review', e: 2.5, iv: 10, dd: today + 10, r: 5, t: T0 - DAY },
                                        'V|b|b|jp2vi': { s: 'review', e: 2.5, iv: 1, dd: today, r: 1, t: T0 - DAY },
                                        'V|c|c|jp2vi': { s: 'review', e: 2.5, iv: 1, dd: today, r: 9, t: T0 } }, susp: {} },
            settings: { deckNew: 20 }, filters: {} };
var mg = S.applyBackup(cur, pz.data, 'merge');
t('gộp: giữ bản nhiều reps hơn (hiện tại 5 > 2)', mg.progress.cards['V|a|a|jp2vi'].r === 5);
t('gộp: reps bằng nhau → bản mới hơn (file)', mg.progress.cards['V|b|b|jp2vi'].s === 'learn');
t('gộp: giữ thẻ chỉ có ở máy', mg.progress.cards['V|c|c|jp2vi'].r === 9);
t('gộp: thêm thẻ đã bỏ từ file, giữ cài đặt hiện tại', mg.progress.susp['H|日|k2m'] === T0 && mg.settings.deckNew === 20);
t('gộp không sửa dữ liệu hiện tại tại chỗ', cur.progress.cards['V|b|b|jp2vi'].s === 'review');
var weird = JSON.parse(txt); weird.extra = { a: 1 }; weird.progress.cards['V|a|a|jp2vi'].future = 'x'; weird.progress.newField = 1;
var pw = S.parseBackup(JSON.stringify(weird));
t('trường lạ bị bỏ qua, không lỗi', pw.ok && pw.data.progress.cards['V|a|a|jp2vi'].future === undefined && pw.cardCount === 2);
[['không phải JSON', '{abc'], ['sai app', JSON.stringify({ app: 'x', version: 1, progress: { cards: {} } })],
 ['thiếu progress', JSON.stringify({ app: 'jpd-srs', version: 1 })],
 ['phiên bản lớn hơn', JSON.stringify({ app: 'jpd-srs', version: 2, progress: { cards: {} } })],
 ['thẻ hỏng', JSON.stringify({ app: 'jpd-srs', version: 1, progress: { cards: { a: { s: 'zz', r: 1 } } } })],
 ['mảng', '[1,2]']].forEach(function (b) {
  var r = S.parseBackup(b[1]);
  t('file sai bị từ chối: ' + b[0], !r.ok && !!r.error, r);
});

/* --------------------------------------------------------------- normKey */
G('normKey + ID');
var N = D.normKey;
eq('（お）名前 = 名前', N('（お）名前'), N('名前'));
eq('アドバイス = アドバイス（する）', N('アドバイス（する）'), N('アドバイス'));
eq('［する］ ở cuối bị bỏ', N('案内［する］'), '案内');
t('本 ≠ ～本', N('本') !== N('～本'));
eq('～ 〜 ~ cùng một dạng', [N('～本'), N('〜本'), N('~本')], ['~本', '~本', '~本']);
t('お願いします ≠ お願い（する）', N('お願いします') !== N('お願い（する）'));
eq('［ある］ giữ', N('あります［ある］'), 'あります[ある]');
eq('bỏ （例：…）', N('～場（例：サッカー場）'), '~場');
eq('bỏ khoảng trắng, NFKC', N('ｱﾄﾞ バイス'), 'アドバイス');
eq('（ご）（どうぞ） ở đầu', [N('（ご）家族'), N('（どうぞ）よろしくお願いします')], ['家族', 'よろしくお願いします']);

function deckOf(id) { var r; D.load(D.get(id), { books: books, senses: win.ANKI_SENSES, loadLessons: function (ids, cb) { cb(ids.map(function (x) { return lessons[x]; }).filter(Boolean)); } }, function (x) { r = x; }); return r; }
var RK = deckOf('shokyu-kotoba'), YK = deckOf('shochukyu-kotoba'), RJ = deckOf('shokyu-kanji'), YJ = deckOf('shochukyu-kanji');
function ids(res) { var o = {}; res.cards.forEach(function (c) { o[c.id] = c; }); return o; }
var rk = ids(RK), yk = ids(YK), rj = ids(RJ), yj = ids(YJ);
var both = Object.keys(rk).filter(function (k) { return yk[k]; });
t('学校/がっこう: cùng ID ở 2 deck Kotoba (nếu có ở cả hai sách)',
  !!rk['V|学校|がっこう|jp2vi'] && (both.length > 0), both.slice(0, 3));
t('ID theo mẫu V|nw|nr|dir', !!rk['V|名前|なまえ|jp2vi'] && !!rk['V|名前|なまえ|vi2jp']);
var hira = RK.cards.filter(function (c) { return !c.k && /^[ぁ-ゖー]+$/.test(c.w); })[0];
t('từ chỉ hiragana: cách đọc = w', hira && hira.id === 'V|' + N(hira.w) + '|' + N(hira.w) + '|' + hira.dir, hira && hira.id);
var kata = RK.cards.filter(function (c) { return !c.k && /^[ァ-ヺー]+$/.test(c.w); })[0];
t('từ katakana: cách đọc = w', kata && kata.id.split('|')[1] === kata.id.split('|')[2]);
var nanis = Object.keys(rk).filter(function (k) { return /^V\|何\|/.test(k) && /jp2vi$/.test(k); });
t('cùng từ khác cách đọc → khác ID (何)', nanis.length >= 2, nanis);
var vc = Object.keys(rk).filter(function (k) { return k.charAt(0) === 'V' && rj['C' + k.slice(1)]; });
t('Kotoba và Kanji cùng từ khác ID (V| vs C|, VD ' + (vc[0] || '-') + ')', vc.length > 0 && !rj[vc[0]] && !rk['C' + vc[0].slice(1)]);
t('kanji đơn 1 chiều H|chữ|k2m', !!rj['H|日|k2m'] && !rj['H|日|jp2vi']);
/* ---------------------------------------------- mặt thẻ (Phần A, Prompt 2) */
G('mặt thẻ');
function html(c, side) { return win.AnkiFace.render(D.buildFace(c), side); }
var LBL_HV = '<div class="kv-label">Âm Hán Việt</div>', LBL_M = '<div class="kv-label">Nghĩa tiếng Việt</div>';
function faceInfo(c) {
  var f = D.buildFace(c), side = f.front.indexOf('vi') >= 0 ? 'front' : 'back';
  return { f: f, vi: html(c, side), front: html(c, 'front'), back: html(c, 'back') };
}
// (a) Kotoba (cả 2 chiều) + mặt trước vi2jp của từ ghép: có hv → đủ 2 nhãn; không hv → không nhãn
[['Sách đỏ Kotoba', RK], ['Sách vàng Kotoba', YK]].forEach(function (x) {
  var withHv = 0, noHv = 0, bad = [];
  x[1].cards.forEach(function (c) {
    if (c.type === 'H' || (c.type === 'C' && c.dir !== 'vi2jp')) return;
    var fi = faceInfo(c), both = fi.vi.indexOf(LBL_HV) >= 0 && fi.vi.indexOf(LBL_M) >= 0, none = fi.vi.indexOf('kv-label') < 0;
    if (c.hv) { withHv++; if (!both || fi.vi.indexOf('<div class="mean-big hanviet">' + win.esc(c.hv) + '</div>') < 0) bad.push(c.id); }
    else { noHv++; if (!none) bad.push(c.id); }
  });
  console.log('  ' + x[0] + ': thẻ có hv ' + withHv + ', không hv ' + noHv);
  t(x[0] + ': khối Việt đúng nhãn theo hv (' + withHv + ' có / ' + noHv + ' không)', !bad.length, bad.slice(0, 5));
});
// (b) kanji đơn (Prompt 3): trước chỉ chữ; sau "HÁN VIỆT: nghĩa" / "On: … / Kun: …" / ≤ MAX_COMPOUNDS từ ghép
function hvMeanHtml(c) {
  if (!c.hv && !c.m) return '';
  return '<div class="anki-hvmean">' + (c.hv ? '<span class="hanviet">' + win.esc(c.hv) + '</span>' + (c.m ? ' — ' : '') : '') + win.esc(c.m) + '</div>';
}
function onkunHtml(c) {
  var ok = [c.on ? 'On: ' + win.esc(c.on) : '', c.kun ? 'Kun: ' + win.esc(c.kun) : '',
            !c.on && !c.kun && c.raw ? 'Đọc (chưa tách): ' + win.esc(c.raw) : ''].filter(Boolean).join(' / ');
  return ok ? '<div class="anki-onkun jp">' + ok + '</div>' : '';
}
// Lần 4: thẻ A (H|chữ|k2m) chữ → On/Kun + "HÁN VIỆT — nghĩa"; thẻ B (H|chữ|m2k) ngược lại; không hiện từ ghép
function checkKanjiDeck(name, res, count) {
  var hs = res.cards.filter(function (c) { return c.type === 'H'; }), withHv = 0, bad = [], nA = 0, nB = 0, ids0 = {};
  res.cards.forEach(function (c) { ids0[c.id] = 1; });
  hs.forEach(function (c) {
    var fr = html(c, 'front'), bk = html(c, 'back'), info = onkunHtml(c) + hvMeanHtml(c), solo = '<div class="big jp kanji-solo">' + win.esc(c.w) + '</div>';
    if (c.dir === 'k2m') {
      nA++; if (c.hv) withHv++;
      if (fr !== solo) bad.push(c.id + ' A mặt trước');
      if (bk !== info) bad.push(c.id + ' A mặt sau');
      if ((c.hv || c.m) && !ids0['H|' + D.normKey(c.w) + '|m2k'] && !ids0[c.sib + '|m2k']) bad.push(c.id + ' thiếu thẻ B');
    } else if (c.dir === 'm2k') {
      nB++;
      if (fr !== info || !fr) bad.push(c.id + ' B mặt trước');
      if (bk !== solo) bad.push(c.id + ' B mặt sau');
    } else bad.push(c.id + ' chiều lạ');
    if (/anki-comps/.test(fr + bk)) bad.push(c.id + ' còn từ ghép');
    if (/—\s*<\/div>|<div class=\"anki-hvmean\">\s*—|<\/span>\s*—\s*<\/div>/.test(fr + bk)) bad.push(c.id + ' dấu — lẻ');
  });
  if (count) console.log('  ' + name + ': ' + nA + ' thẻ A, ' + nB + ' thẻ B; Hán Việt ở thẻ A ' + withHv + '/' + nA);
  t(name + ': thẻ kanji A/B đúng bố cục (Lần 4)', !bad.length, bad.slice(0, 5));
  return { withHv: withHv, total: nA };
}
checkKanjiDeck('Sách đỏ Kanji', RJ, true);
checkKanjiDeck('Sách vàng Kanji', YJ, true);
t('MAX_COMPOUNDS = 4', D.MAX_COMPOUNDS === 4);
// từ ghép: mặt sau = cách đọc; nghĩa; Hán Việt tách theo chữ (không khớp → cả từ)
eq('tách Hán Việt: 大学生', D.splitHanViet('大学生', 'ĐẠI HỌC SINH'), [{ c: '大', hv: 'ĐẠI' }, { c: '学', hv: 'HỌC' }, { c: '生', hv: 'SINH' }]);
eq('tách Hán Việt: bỏ kana (気分が悪い)', D.splitHanViet('気分が悪い', 'KHÍ PHÂN ÁC').map(function (p) { return p.c; }).join(''), '気分悪');
t('không khớp số âm → không tách', D.splitHanViet('映画', 'ÁNH HỌA/ HOẠCH') === null && D.splitHanViet('延々', 'DUYÊN') === null && D.splitHanViet('学校', '') === null);
t('chữ ngoài BMP đếm 1 (𠮟る)', D.splitHanViet('𠮟る', 'SẤT').length === 1);
var splitStat = { ok: 0, no: 0, ex: [] };
function checkCompounds(name, res) {
  var bad = [];
  res.cards.forEach(function (c) {
    if (c.type !== 'C') return;
    if (c.dir !== 'jp2vi') { bad.push(c.id + ' deck kanji còn chiều ' + c.dir); return; }
    var bk = html(c, 'back'), fr = html(c, 'front');
    if (c.hv) { if (D.splitHanViet(c.w, c.hv)) splitStat.ok++; else { splitStat.no++; if (splitStat.ex.length < 8) splitStat.ex.push(c.w + ' "' + c.hv + '"'); } }
    if (fr !== '<div class="big jp">' + win.esc(c.w) + '</div>') bad.push(c.id + ' mặt trước');
    var want = (c.k ? '<div class="kana jp">' + win.esc(c.k) + '</div>' : '') + (hvMeanHtml(c) || '<div class="anki-note">Sách không in nghĩa cho từ này.</div>');
    if (bk.indexOf(want) !== 0) bad.push(c.id + ' cách đọc + HÁN VIỆT — nghĩa');
    if (/—\s*<\/div>|<div class=\"anki-hvmean\">\s*—|<\/span>\s*—\s*<\/div>/.test(bk)) bad.push(c.id + ' dấu — lẻ');
  });
  t(name + ': thẻ từ ghép đúng bố cục (Lần 4)', !bad.length, bad.slice(0, 5));
}
checkCompounds('Sách đỏ Kanji', RJ); checkCompounds('Sách vàng Kanji', YJ);
console.log('  Từ ghép (jp2vi, sách) có hv: tách được ' + splitStat.ok + ', không tách được ' + splitStat.no + (splitStat.ex.length ? ' — VD: ' + splitStat.ex.join(' · ') : ''));
// (c) Kotoba jp2vi mặt trước: cách đọc + từ kanji; chỉ kana thì 1 dòng
var badC = [];
RK.cards.concat(YK.cards).forEach(function (c) {
  if (c.dir !== 'jp2vi') return;
  var fr = html(c, 'front'), hasK = c.k && c.k !== c.w;
  var want = '<div class="big jp">' + win.esc(c.k || c.w) + '</div>' + (hasK ? '<div class="kana jp">' + win.esc(c.w) + '</div>' : '');
  if (fr.indexOf(want) !== 0 || (!hasK && fr.indexOf('class="kana') >= 0)) badC.push(c.id);
});
t('Kotoba jp2vi: mặt trước = cách đọc + từ kanji (chỉ kana: 1 dòng)', !badC.length, badC.slice(0, 5));
// (d) vi2jp: mặt trước không có cách đọc, không ví dụ  (e) từ ghép jp2vi trước không có cách đọc
var badD = [], badE = [];
[RK, YK, RJ, YJ].forEach(function (res) {
  res.cards.forEach(function (c) {
    var fr = html(c, 'front');
    if (c.dir === 'vi2jp') {
      if (/class="(big|kana|card-ex|card-ex-vi)[ "]/.test(fr) || (c.ex && fr.indexOf(win.esc(c.ex)) >= 0)) badD.push(c.id);
    }
    if (c.type === 'C' && c.dir === 'jp2vi' && (fr !== '<div class="big jp">' + win.esc(c.w) + '</div>')) badE.push(c.id);
  });
});
t('vi2jp (Kotoba): mặt trước không cách đọc, không ví dụ', !badD.length, badD.slice(0, 5));
t('từ ghép jp2vi: mặt trước chỉ từ ghép, không cách đọc', !badE.length, badE.slice(0, 5));
var exC = YK.cards.filter(function (c) { return c.ex && c.dir === 'jp2vi'; });
t('Kotoba có ví dụ: ' + exC.length + ' thẻ jp2vi, ví dụ và bản dịch ở mặt sau', exC.length > 0 && exC.every(function (c) {
  return html(c, 'front').indexOf('card-ex') < 0 && html(c, 'back').indexOf('<div class="anki-ex"><div class="card-ex">' + win.esc(c.ex) + '</div>') >= 0 &&
         (!c.exVi || html(c, 'back').indexOf('<div class="card-ex-vi">' + win.esc(c.exVi) + '</div>') >= 0);
}));
var exV = YK.cards.filter(function (c) { return c.ex && c.dir === 'vi2jp'; });
t('vi2jp có ví dụ: ví dụ + bản dịch ở mặt sau', exV.length > 0 && exV.every(function (c) {
  var bk = html(c, 'back'); return bk.indexOf('card-ex"') >= 0 && (!c.exVi || bk.indexOf('card-ex-vi') >= 0);
}));
// (f) động từ
var verbs = RK.cards.concat(YK.cards).filter(function (c) { return c.vt; });
t('động từ: "Động từ nhóm" ở khối Việt, cả 2 chiều (' + verbs.length + ' thẻ)', verbs.length > 0 && verbs.every(function (c) {
  var fi = faceInfo(c); return fi.vi.indexOf('Động từ nhóm ' + c.vt) >= 0;
}));
var tagC = RJ.cards.filter(function (c) { return c.type === 'C'; });
t('từ ghép: tag ở mặt sau ("từ ghép của …"/読める)', tagC.every(function (c) { return html(c, 'back').indexOf('<div class="card-tag">') >= 0; }) &&
  YJ.cards.some(function (c) { return c.tag === '読める'; }));
// (g) ID trước = sau (file ID xuất trước khi sửa, đưa qua biến môi trường ANKI_IDS_BEFORE)
if (process.env.ANKI_IDS_BEFORE) {
  // Lần 4: deck kanji đổi bộ thẻ (thêm thẻ B, bỏ từ ghép vi2jp) → so riêng ở nhóm "Lần 4"; ở đây so deck kotoba
  var beforeIds = fs.readFileSync(process.env.ANKI_IDS_BEFORE, 'utf8').trim().split(/\r?\n/).filter(function (l) { return !/^[^\t]*kanji\t/.test(l); }), nowIds = [], beforeDecks = {};
  beforeIds.forEach(function (l) { beforeDecks[l.split('\t')[0]] = 1; });
  [['shokyu-kotoba', RK], ['shochukyu-kotoba', YK]].forEach(function (x) {
    x[1].cards.forEach(function (c) { nowIds.push(x[0] + '\t' + c.id); });
  });
  realCsv().forEach(function (x) { if (beforeDecks[x.id]) x.res.cards.forEach(function (c) { nowIds.push(x.id + '\t' + c.id); }); });
  t('ID deck kotoba (sách + CSV) trước = sau (' + beforeIds.length + ')', beforeIds.join('\n') === nowIds.join('\n'));
} else console.log('  (g) ID trước/sau: bỏ qua (không có ANKI_IDS_BEFORE)');
t('hiển thị w gốc của mục đầu ((お)釣り sense 2)', !!rk['V|釣り|つり#2|jp2vi'] && rk['V|釣り|つり#2|jp2vi'].w === '（お）釣り');

/* --------------------------------------------------------------- senses */
G('senses');
var decl = { id: 'test', kind: 'kotoba', sensesScope: 'tst' };
var items = [
  { type: 'V', w: 'かける', k: '', m: 'Treo', lesson: 'L1' },
  { type: 'V', w: 'かける', k: '', m: 'Ngồi', lesson: 'L2' },
  { type: 'V', w: 'かける', k: '', m: 'Treo', lesson: 'L3' },
  { type: 'V', w: '取る', k: 'とる', m: 'Lấy', lesson: 'L1' },
  { type: 'V', w: '取る', k: 'とる', m: 'Xin (nghỉ)', lesson: 'L2' },
  { type: 'V', w: '月', k: 'つき', m: 'Tháng', lesson: 'L1' },
  { type: 'V', w: '月', k: 'つき', m: 'Mặt trăng', lesson: 'L2' },
  { type: 'V', w: '本', k: 'ほん', m: 'Sách', lesson: 'L1' },
  { type: 'V', w: '本', k: 'ほん', m: 'Sách', lesson: 'L2' }
];
var sens = [
  { scope: 'tst', type: 'V', w: 'かける', r: 'かける', mode: 'split', senses: [{ lessons: ['L1'] }, { from: ['Ngồi'] }] },
  { scope: 'tst', type: 'V', w: '取る', r: 'とる', mode: 'merge', m: 'Lấy; xin (nghỉ)' },
  { scope: 'khac', type: 'V', w: '月', r: 'つき', mode: 'split', senses: [{}, {}] }
];
var b = D.buildCards(decl, items, sens), bi = {};
b.cards.forEach(function (c) { bi[c.id] = c; });
t('split: sense 1 giữ ID gốc, sense 2 thêm #2', !!bi['V|かける|かける|jp2vi'] && !!bi['V|かける|かける#2|vi2jp']);
t('split: gán theo bài và theo nghĩa gốc', bi['V|かける|かける|jp2vi'].m === 'Treo' && bi['V|かける|かける#2|jp2vi'].m === 'Ngồi' &&
  bi['V|かける|かける|jp2vi'].lessons.join() === 'L1,L3');
t('merge: một thẻ, nghĩa gộp', bi['V|取る|とる|jp2vi'].m === 'Lấy; xin (nghỉ)' && !bi['V|取る|とる#2|jp2vi']);
t('không có trong file (khác scope) → mặc định gộp " / " + cảnh báo',
  bi['V|月|つき|jp2vi'].m === 'Tháng / Mặt trăng' && b.report.warnings.some(function (w) { return w.indexOf('月') >= 0; }));
t('nghĩa giống hệt → gộp có báo cáo', b.report.merged.some(function (m) { return m.key === 'V|本|ほん' && m.lesson === 'L2'; }));
var notesN = {}; b.cards.forEach(function (c) { notesN[c.sib] = 1; });
t('bất biến (test): nguồn = thẻ gốc + đã gộp', items.length === Object.keys(notesN).length + b.report.merged.length,
  [items.length, Object.keys(notesN).length, b.report.merged.length]);

G('bất biến 4 deck thật');
[RK, YK, RJ, YJ].forEach(function (res, i) {
  var n = {}; res.cards.forEach(function (c) { n[c.sib] = 1; });
  t(['đỏ kotoba', 'vàng kotoba', 'đỏ kanji', 'vàng kanji'][i] + ': nguồn = thẻ gốc + đã gộp',
    res.report.sources === Object.keys(n).length + res.report.merged.length);
  var seen = {}, dupId = false; res.cards.forEach(function (c) { if (seen[c.id]) dupId = true; seen[c.id] = 1; });
  t(['đỏ kotoba', 'vàng kotoba', 'đỏ kanji', 'vàng kanji'][i] + ': không trùng ID', !dupId);
});
t('không còn xung đột nghĩa mặc định (mọi chỗ có trong anki-senses.js)',
  [RK, YK, RJ, YJ].every(function (r) { return !r.report.warnings.length; }), [RK, YK, RJ, YJ].map(function (r) { return r.report.warnings; }));
t('mục 見て、わかる không thành thẻ', !yj['C|精算機|せいさんき|jp2vi'] && YJ.report.skippedSeeOnly.length > 0);
function near(n, want) { return Math.abs(n - want) / want <= 0.03; }
// Lần 4: kanji = thẻ A + B mỗi chữ + 1 thẻ mỗi từ ghép (bỏ chiều vi2jp); Lần 4 A2 bỏ 8 chữ 見て、わかる ở sách vàng
t('số thẻ trong khoảng ±3% kỳ vọng', near(RK.cards.length, 1786) && near(RJ.cards.length, 1207) && near(YK.cards.length, 1706) && near(YJ.cards.length, 767),
  [RK.cards.length, RJ.cards.length, YK.cards.length, YJ.cards.length]);

/* ----------------------------------------------- deck CSV N5–N1 (Prompt 2) */
G('deck CSV');
function csvLoad(id, text, opts) {
  opts = opts || {};
  var r;
  D.load(D.get(id), { senses: [], protocol: opts.protocol || 'http:', fetchText: function (url, cb) {
    if (opts.urls) opts.urls.push(url);
    if (opts.err) cb(new Error('net')); else cb(null, opts.status || 200, text);
  } }, function (x) { r = x; });
  return r;
}
/* 5 file data/jlpt/nX-kanji.csv thật (và nX-kotoba.csv nếu có) */
function realCsv() {
  var out = [];
  D.CSV_FILES.forEach(function (f) {
    var file = path.join(ROOT, f);
    if (!fs.existsSync(file)) return;
    var id = path.basename(f, '.csv');
    out.push({ id: id, res: csvLoad(id, fs.readFileSync(file, 'utf8')) });
  });
  return out;
}
realCsv().forEach(function (x) {
  var r = x.res, h = r.cards.filter(function (c) { return c.type === 'H' && c.dir === 'k2m'; }).length;
  console.log('  ' + x.id + '.csv: ' + r.status + ', ' + r.cards.length + ' thẻ (' + h + ' kanji đơn), ' + (r.warnings || []).length + ' cảnh báo');
  t(x.id + '.csv nạp được', r.status === 'ok' && r.cards.length > 0, [r.status, r.message]);
  if (/kanji/.test(x.id) && r.status === 'ok') {
    checkKanjiDeck(x.id, r, true);
    checkCompounds(x.id, r);
  }
});
console.log('  Từ ghép (jp2vi, sách + CSV) có hv: tách được ' + splitStat.ok + ', không tách được ' + splitStat.no);

eq('17 deck đăng ký (6 sách + 10 N5–N1 + Somatome)', D.list().map(function (d) { return d.id; }).filter(function (id) { return !/^f-/.test(id); }).length, 17);
t('chỉ tải file trong danh sách, không có _mau', D.CSV_FILES.length === 11 && D.CSV_FILES.every(function (f) {
  return /^data\/jlpt\/(n[1-5]-(kotoba|kanji)|somatome-n3-kanji)\.csv$/.test(f); }));
var KCSV = 'word,reading,meaning,hanviet,vt,note\n' +
  '学校,がっこう,Trường học,HỌC HIỆU,,\n' +          // 2
  'ありがとう,,Cảm ơn,,,\n' +                         // 3
  'テレビ,,Ti vi,,,\n' +                              // 4
  '食べる,たべる,Ăn,THỰC,II,\n' +                     // 5
  ',,thiếu word,,,\n' +                              // 6
  '学校,がっこう,Trường học,HỌC HIỆU,,\n' +          // 7 trùng cùng nghĩa
  '食べる,たべる,Dùng bữa,THỰC,II,\n' +               // 8 trùng khác nghĩa
  'すし,すし,Sushi,,,\n' +                            // 9
  'みる,みる?,Xem,,X,ghi chú\n' +                     // 10 reading khác + vt sai
  '水,みず,Nước,,,\n';                                 // 11 kanji thiếu hanviet (nhẹ)
var urls = [];
var N5 = csvLoad('n5-kotoba', KCSV, { urls: urls });
t('tải đúng file n5-kotoba.csv', urls.join() === 'data/jlpt/n5-kotoba.csv' && N5.status === 'ok', [urls, N5.status, N5.message]);
var n5 = ids(N5);
t('N5 Kotoba dùng chung ID với Sách đỏ Kotoba (学校)', !!n5['V|学校|がっこう|jp2vi'] && !!rk['V|学校|がっこう|jp2vi']);
t('… không dùng chung với Kanji: thẻ Kotoba chỉ có ID V|', Object.keys(n5).every(function (k) { return k.charAt(0) === 'V'; }));
var wl = {}; N5.warnings.forEach(function (w) { (wl[w.line] = wl[w.line] || []).push(w.text); });
t('trùng cùng nghĩa: "trùng dòng 2, đã gộp"', (wl[7] || []).some(function (x) { return x === 'trùng dòng 2, đã gộp'; }), wl[7]);
t('trùng khác nghĩa: gộp " / " + cảnh báo', n5['V|食べる|たべる|jp2vi'].m === 'Ăn / Dùng bữa' && (wl[8] || []).some(function (x) { return /nghĩa khác/.test(x); }));
t('thiếu word: bỏ dòng có báo cáo', (wl[6] || []).some(function (x) { return /thiếu word/.test(x); }));
t('reading khác word chỉ kana + vt sai', (wl[10] || []).length === 2, wl[10]);
t('từ có kanji thiếu hanviet: cảnh báo nhẹ', N5.warnings.some(function (w) { return w.line === 11 && w.level === 'info'; }));
var lines = {}; N5.cards.forEach(function (c) { lines[c.line] = 1; }); N5.warnings.forEach(function (w) { if (w.line) lines[w.line] = 1; });
t('bất biến: mỗi dòng CSV thành thẻ hoặc có dòng báo cáo', [2, 3, 4, 5, 6, 7, 8, 9, 10, 11].every(function (l) { return lines[l]; }));
t('thẻ mới theo thứ tự dòng', N5.cards[0].id === 'V|学校|がっこう|jp2vi' && N5.cards[2].id === 'V|ありがとう|ありがとう|jp2vi');
var hvCard = n5['V|学校|がっこう|vi2jp'], noHv = n5['V|ありがとう|ありがとう|jp2vi'];
t('thẻ CSV có hanviet: đủ 2 nhãn', html(hvCard, 'front').indexOf(LBL_HV) >= 0 && html(hvCard, 'front').indexOf(LBL_M) >= 0);
t('thẻ CSV không hanviet: không nhãn', html(noHv, 'back').indexOf('kv-label') < 0);
t('động từ CSV có "Động từ nhóm II"', html(n5['V|食べる|たべる|jp2vi'], 'back').indexOf('Động từ nhóm II') >= 0);
t('note hiện ở mặt sau', html(n5['V|みる|みる?|jp2vi'], 'back').indexOf('ghi chú') >= 0 && html(n5['V|みる|みる?|jp2vi'], 'front').indexOf('ghi chú') < 0);
t('kata lọc được trên deck CSV', D.filterCards(D.get('n5-kotoba'), N5.cards, { kata: true }).every(function (c) { return c.w === 'テレビ'; }));
var KJ = csvLoad('n5-kanji', 'char,on,kun,hanviet,meaning,compounds\n日,ニチ,ひ,NHẬT,ngày,日本|にほん|Nhật Bản|NHẬT BẢN // sai\n日,ジツ,か,NHẬT,mặt trời,\n𠮟,シツ,しか・る,SẤT,mắng,\n大小,,,,to nhỏ,\n');
var kj = ids(KJ);
t('kanji CSV: chữ trùng nghĩa khác gộp " / "', kj['H|日|k2m'] && kj['H|日|k2m'].m === 'ngày / mặt trời', kj['H|日|k2m']);
t('kanji CSV: compounds sai cú pháp + char ≠ 1 chữ được cảnh báo, 𠮟 không', KJ.warnings.some(function (w) { return /compounds sai/.test(w.text); }) &&
  KJ.warnings.some(function (w) { return w.line === 5 && /1 chữ/.test(w.text); }) && !KJ.warnings.some(function (w) { return w.line === 4 && /1 chữ/.test(w.text); }));
t('kanji CSV: mặt trước chỉ chữ', html(kj['H|日|k2m'], 'front') === '<div class="big jp kanji-solo">日</div>');
t('N5 Kanji không dùng chung ID Kotoba', !!kj['C|日本|にほん|jp2vi'] && !n5['C|日本|にほん|jp2vi']);
eq('file: → needs-http, không fetch', (function () { var u = []; var r = csvLoad('n4-kotoba', '', { protocol: 'file:', urls: u }); return [r.status, D.statusText(r), u.length]; })(),
   ['needs-http', 'Cần mở qua GitHub Pages để dùng deck N5-N1', 0]);
eq('404 → empty', [csvLoad('n4-kotoba', 'x', { status: 404 }).status, D.statusText(csvLoad('n4-kotoba', 'x', { status: 404 }))], ['empty', 'chưa có dữ liệu']);
eq('lỗi mạng → offline', D.statusText(csvLoad('n4-kotoba', '', { err: true })), 'Không tải được (đang offline)');
var badF = csvLoad('n4-kotoba', 'tu,nghia\nx,y\n');
t('thiếu cột → error "Lỗi định dạng" kèm lý do', badF.status === 'error' && /^Lỗi định dạng: thiếu cột bắt buộc: word, meaning/.test(D.statusText(badF)), D.statusText(badF));
eq('chỉ có tiêu đề → empty', csvLoad('n4-kotoba', 'word,meaning\r\n\r\n').status, 'empty');
t('deck CSV lỗi vẫn tóm tắt được', D.summarize(D.get('n4-kotoba'), badF, { cards: {} }, LIM, {}, T0, S).text.indexOf('Lỗi định dạng') === 0);
var pN = { cards: {} };
S.record(pN, 'shokyu-kotoba', 'V|学校|がっこう|jp2vi', S.EASY, T0);
t('đã học ở Sách đỏ → không còn mới ở N5', !S.buildQueue(N5.cards, pN, LIM, 'n5-kotoba', T0).fresh.some(function (c) { return c.id === 'V|学校|がっこう|jp2vi'; }));
t('giới hạn 20 mới áp dụng cho deck CSV', S.buildQueue(mkCards('Z', 60), { cards: {} }, LIM, 'n5-kotoba', T0).fresh.length === 20);

/* ------------------------------------------- Prompt 4: sách xanh, Somatome, Của tôi */
G('sách xanh');
var BK = deckOf('chukyu-kotoba'), BJ = deckOf('chukyu-kanji');
var chukyu = books.filter(function (b) { return b.id === 'chukyu'; })[0];
var bWords = 0; chukyu.lessons.forEach(function (l) { bWords += (lessons[l.id].vocab || []).length; });
t('sách xanh: 20 bài, mỗi bài có file', chukyu.lessons.length === 20 && chukyu.lessons.every(function (l) { return !!lessons[l.id]; }));
t('sách xanh: số từ manifest = số từ trong file', chukyu.lessons.every(function (l) { return l.words === lessons[l.id].vocab.length; }));
// Lần 4: nghĩa/Hán Việt sách xanh do AI điền (aiCheck: true) — quy tắc "không bịa" bỏ qua RIÊNG cho sách xanh
var bV = []; chukyu.lessons.forEach(function (l) { bV = bV.concat(lessons[l.id].vocab); });
t('sách xanh Lần 4: mọi từ có nghĩa m và aiCheck: true', bV.every(function (v) { return !!v.m && v.aiCheck === true; }), bV.filter(function (v) { return !v.m || !v.aiCheck; }).slice(0, 3).map(function (v) { return v.w; }));
t('sách xanh Lần 4: hv viết HOA, chỉ ở từ có chữ Hán', bV.every(function (v) { return !v.hv || (v.hv === v.hv.toUpperCase() && /[一-龯々]/.test(v.w)); }));
t('sách xanh Lần 4: vt chỉ I/II/III; kCheck/vtCheck là true khi có', bV.every(function (v) { return (!v.vt || /^(I|II|III)$/.test(v.vt)) && (v.kCheck === undefined || v.kCheck === true) && (v.vtCheck === undefined || v.vtCheck === true); }));
t('sách xanh Lần 4: từ có chữ Hán đều có k (thiếu thì kCheck)', bV.every(function (v) { return !/[一-龯々]/.test(v.w.replace(/（[^）]*）/g, '')) || !!v.k; }), bV.filter(function (v) { return /[一-龯々]/.test(v.w.replace(/（[^）]*）/g, '')) && !v.k; }).slice(0, 3).map(function (v) { return v.w; }));
(function () {
  var bad = [];
  chukyu.lessons.forEach(function (l) {
    var L = lessons[l.id];
    L.kanji.forEach(function (k) {
      if (!/^[A-ZĐÀ-Ỹ ]+ — .+/.test(k.m || '') || !k.aiCheck) bad.push('K ' + k.c);
      (k.w || []).forEach(function (c) { if (!c.vi || !c.aiCheck) bad.push('C ' + c.jp); });
    });
    (L.yomeru || []).forEach(function (y) { if (!y.vi || !y.aiCheck) bad.push('Y ' + y.jp); });
  });
  t('sách xanh Lần 4: kanji m "HÁN VIỆT — nghĩa"; từ ghép, 読める có vi; đều aiCheck', !bad.length, bad.slice(0, 5));
})();
console.log('  sách xanh: ' + bWords + ' từ → Kotoba ' + BK.status + ' ' + BK.cards.length + ' thẻ · Kanji ' + BJ.status + ' ' + BJ.cards.length + ' thẻ');
t('sách xanh Kotoba: có nghĩa → 2 chiều (1710 jp2vi + 1710 vi2jp)', BK.status === 'ok' && BK.cards.filter(function (c) { return c.dir === 'jp2vi'; }).length === 1710 && BK.cards.filter(function (c) { return c.dir === 'vi2jp'; }).length === 1710);
// kanji sách xanh: 漢字たまご 中級 (699 chữ; 第10課② không có trong bản scan)
var bKanji = 0, bYom = 0; chukyu.lessons.forEach(function (l) { bKanji += (lessons[l.id].kanji || []).length; bYom += (lessons[l.id].yomeru || []).length; });
var bjH = BJ.cards.filter(function (c) { return c.type === 'H' && c.dir === 'k2m'; }), bjC = BJ.cards.filter(function (c) { return c.type === 'C'; });
console.log('  sách xanh Kanji: ' + bKanji + ' chữ, ' + bYom + ' 読める → ' + BJ.cards.length + ' thẻ (' + bjH.length + ' kanji đơn, ' + bjC.length + ' từ ghép/読める jp2vi)');
t('sách xanh Kanji: 699 chữ, số kanji manifest khớp file', bKanji === 699 && chukyu.lessons.every(function (l) { return l.kanji === lessons[l.id].kanji.length; }));
t('sách xanh Kanji: nạp được, 1 thẻ H mỗi chữ khác nhau', BJ.status === 'ok' && bjH.length > 0 && bjH.length <= 699, [BJ.status, bjH.length]);
t('sách xanh Kanji: On chỉ katakana, Kun không có katakana', bjH.every(function (c) { return (!c.on || /^[ァ-ヺー、]+$/.test(c.on)) && !/[ァ-ヺ]/.test(c.kun || ''); }));
t('sách xanh Kanji: từ ghép chỉ 1 chiều; thiếu nghĩa thì không sinh thẻ (oneWayIfNoMeaning)', bjC.every(function (c) { return c.dir === 'jp2vi' && (c.m || c.hv); }));
checkKanjiDeck('Sách xanh Kanji', BJ, true);
var shuB = ids(BJ)['H|守|k2m'];
t('sách xanh 守: On katakana "ス、シュ", Kun "まも・る、もり", thẻ A không còn từ ghép', !!shuB && shuB.on === 'ス、シュ' && shuB.kun === 'まも・る、もり' &&
  html(shuB, 'back').indexOf('On: ス、シュ / Kun: まも・る、もり') >= 0 && html(shuB, 'back').indexOf('anki-comps') < 0, shuB && html(shuB, 'back'));
var bk = ids(BK), sharedRY = Object.keys(bk).filter(function (k) { return rk[k] || yk[k]; });
console.log('  sách xanh Kotoba dùng chung ID với sách đỏ/vàng: ' + sharedRY.length + ' (VD ' + sharedRY.slice(0, 3).join(', ') + ')');
t('sách xanh: ID theo mẫu V|nw|nr|jp2vi / vi2jp', BK.cards.every(function (c) { return /^V\|[^|]+\|[^|]*\|(jp2vi|vi2jp)$/.test(c.id); }));
(function () { var seen = {}, dup = []; BK.cards.forEach(function (c) { if (seen[c.id]) dup.push(c.id); seen[c.id] = 1; }); t('sách xanh: không trùng ID trong deck', !dup.length, dup); })();
t('sách xanh Lần 4: mặt sau có nghĩa, không còn "Sách không in nghĩa"', BK.cards.every(function (c) { var b = html(c, c.dir === 'vi2jp' ? 'front' : 'back'); return b.indexOf('<div class="mean-big"></div>') < 0 && b.indexOf('Sách không in nghĩa') < 0; }),
  BK.cards.filter(function (c) { return html(c, 'back').indexOf('Sách không in nghĩa') >= 0; }).slice(0, 3).map(function (c) { return c.id; }));
t('sách xanh Kanji Lần 4: không thẻ nào ghi "Sách không in nghĩa"', BJ.cards.every(function (c) { return html(c, 'front').indexOf('Sách không in nghĩa') < 0 && html(c, 'back').indexOf('Sách không in nghĩa') < 0; }));
t('Sách đỏ/vàng Kotoba vẫn 2 chiều', RK.cards.some(function (c) { return c.dir === 'vi2jp'; }) && YK.cards.some(function (c) { return c.dir === 'vi2jp'; }));

G('Somatome');
var SOMA = realCsv().filter(function (x) { return x.id === 'somatome-n3-kanji'; })[0];
t('somatome-n3-kanji.csv nạp được', SOMA && SOMA.res.status === 'ok');
if (SOMA) {
  var so = ids(SOMA.res), sh = SOMA.res.cards.filter(function (c) { return c.type === 'H' && c.dir === 'k2m'; });
  var N3 = realCsv().filter(function (x) { return x.id === 'n3-kanji'; })[0], n3 = N3 ? ids(N3.res) : {};
  var withN3 = Object.keys(so).filter(function (k) { return n3[k]; }), withBook = Object.keys(so).filter(function (k) { return rj[k] || yj[k]; });
  console.log('  Somatome: ' + SOMA.res.cards.length + ' thẻ (' + sh.length + ' kanji đơn) · chung ID với n3-kanji ' + withN3.length + ' · với kanji sách đỏ/vàng ' + withBook.length);
  t('Somatome: 342 kanji đơn', sh.length === 342, sh.length);
  t('Somatome: cột On chỉ katakana/ー/、', sh.every(function (c) { return !c.on || /^[ァ-ヺー、]+$/.test(c.on); }), sh.filter(function (c) { return c.on && !/^[ァ-ヺー、]+$/.test(c.on); }).map(function (c) { return c.w + ' ' + c.on; }).slice(0, 5));
  t('Somatome: không cảnh báo "thiếu meaning" (nghĩa có thể trống)', !SOMA.res.warnings.some(function (w) { return /thiếu meaning/.test(w.text); }));
  t('Somatome: cách đọc chưa tách hiện ở dòng On/Kun, ghi chú DOCX dài đã bỏ', sh.every(function (c) { return !/Cách đọc trong DOCX/.test(c.note || ''); }) && sh.filter(function (c) { return c.raw; }).length > 300, sh.filter(function (c) { return c.raw; }).length);
  var ryu = so['H|留|k2m'], rb = ryu && html(ryu, 'back');
  t('Somatome 留 thẻ A: cách đọc (chưa tách) rồi Hán Việt (không nghĩa, không "—" lẻ)', rb === '<div class="anki-onkun jp">Đọc (chưa tách): りゅう／る／と・まる</div><div class="anki-hvmean"><span class="hanviet">LƯU</span></div>', rb);
  var ryuB2 = so['H|留|m2k'];
  t('Somatome 留 thẻ B: mặt trước = On/Kun + LƯU, mặt sau = 留', !!ryuB2 && html(ryuB2, 'back') === '<div class="big jp kanji-solo">留</div>' && html(ryuB2, 'front') === rb);
  t('Somatome: ID kanji đơn H|chữ|k2m như deck khác', !!so['H|留|k2m'] && (!n3['H|留|k2m'] || withN3.indexOf('H|留|k2m') >= 0));
}

G('deck Của tôi');
var M = D.my, MAU = fs.readFileSync(path.join(ROOT, 'data/jlpt/_mau-kanji.csv'), 'utf8');
var def1 = { id: 'my-abc123', name: 'Kanji của tôi', kind: 'kanji', csv: MAU, createdAt: T0 };
var p1 = M.parse(M.decl(def1), 'kanji', MAU);
t('CSV mẫu kanji dựng được (dùng JPDDecks.buildFromRows)', p1.ok && p1.cards.length === 18, [p1.ok, p1.error, p1.cards && p1.cards.length]);
var R1; D.load(M.decl(def1), {}, function (x) { R1 = x; });
t('deck Của tôi tải được, nhóm "Của tôi"', R1.status === 'ok' && M.decl(def1).group === 'Của tôi' && R1.cards.length === p1.cards.length);
var r1 = ids(R1);
t('deck Của tôi dùng chung ID với deck CSV cùng chữ (H|日|k2m)', !!r1['H|日|k2m'] && !!kj['H|日|k2m']);
var R2; D.load(M.decl({ id: 'my-abc123', name: 'Đổi tên', kind: 'kanji', csv: MAU + '\n' }), {}, function (x) { R2 = x; });
eq('đổi tên / thay CSV cùng nội dung: ID thẻ giữ nguyên', R2.cards.map(function (c) { return c.id; }), R1.cards.map(function (c) { return c.id; }));
var MAU2 = MAU.replace(/\s*$/, '\n') + '水,スイ,みず,THỦY,nước,水曜日|すいようび|Thứ tư|\n';
var R3; D.load(M.decl({ id: 'my-abc123', name: 'x', kind: 'kanji', csv: MAU2 }), {}, function (x) { R3 = x; });
var r3 = ids(R3);
t('thay CSV có thêm dòng: ID cũ còn nguyên, có thẻ mới', R1.cards.every(function (c) { return r3[c.id]; }) && !!r3['H|水|k2m']);
var pg = { cards: {} }; S.record(pg, 'my-abc123', R1.cards[0].id, S.GOOD, T0);
t('tiến độ theo ID: deck sau khi thay CSV vẫn thấy thẻ đã học', !!pg.cards[R3.cards.filter(function (c) { return c.id === R1.cards[0].id; })[0].id]);
[['trống', ''], ['chỉ tiêu đề', 'char,meaning\n'], ['thiếu cột', 'tu,nghia\nx,y\n']].forEach(function (b) {
  var r = M.parse(M.decl(def1), 'kanji', b[1]); t('lỗi tiếng Việt: ' + b[0], !r.ok && /[ơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹđ]/i.test(r.error), r.error);
});
t('BOM được bỏ', M.parse(M.decl(def1), 'kanji', '﻿' + MAU).ok);
t('id mới dạng my-<base36>', /^my-[0-9a-z]+$/.test(M.newId(T0, {})) && M.newId(T0, { ['my-' + T0.toString(36)]: 1 }) !== 'my-' + T0.toString(36));
var big = new Array(Math.ceil(1.6 * 1024 * 1024 / 10) + 1).join('日,ニチ,,a\n');
t('giới hạn 1,5 MB / deck', !!M.checkLimits([], big) && !M.checkLimits([], MAU));
var mid = new Array(Math.ceil(1.4 * 1024 * 1024 / 10) + 1).join('日,ニチ,,a\n');
t('giới hạn 4 MB tổng', !!M.checkLimits([1, 2, 3].map(function (i) { return { id: 'my-aaaa' + i, csv: mid }; })) && !M.checkLimits([{ id: 'my-aaaa1', csv: mid }]));
// sao lưu: xuất có mydecks → nhập lại; file cũ không mydecks vẫn nhập được; hỏng → từ chối trước khi ghi
var ex = S.exportData({ v: 1, cards: pg.cards, susp: {} }, { deckNew: 20 }, { v: 1, decks: {} }, T0);
ex.mydecks = { version: 1, decks: [def1] };
var P = win.AnkiBackup.parse(JSON.stringify(ex));
t('sao lưu mới: nhập lại đủ tiến độ + deck', P.ok && P.cardCount === 1 && P.mydecks.length === 1 && P.mydecks[0].csv === MAU, P.error);
var old = S.exportData({ v: 1, cards: pg.cards, susp: {} }, {}, { v: 1, decks: {} }, T0);
var PO = win.AnkiBackup.parse(JSON.stringify(old));
t('sao lưu cũ (không có mydecks) vẫn nhập được', PO.ok && PO.mydecks.length === 0 && PO.cardCount === 1);
t('srs.js đọc được file mới (trường mydecks bị bỏ qua)', S.parseBackup(JSON.stringify(ex)).ok);
[['mydecks không phải object', 5], ['thiếu decks', { version: 1 }], ['version lớn hơn', { version: 2, decks: [] }],
 ['id sai', { version: 1, decks: [{ id: 'abc', name: 'x', kind: 'kanji', csv: 'a' }] }],
 ['kind sai', { version: 1, decks: [{ id: 'my-abcd', name: 'x', kind: 'zz', csv: 'a' }] }],
 ['tên quá 40', { version: 1, decks: [{ id: 'my-abcd', name: new Array(42).join('x'), kind: 'kanji', csv: 'a' }] }]].forEach(function (b) {
  var e2 = JSON.parse(JSON.stringify(ex)); e2.mydecks = b[1];
  var r = win.AnkiBackup.parse(JSON.stringify(e2)); t('sao lưu hỏng bị từ chối: ' + b[0], !r.ok, r);
});
var cur2 = [def1, { id: 'my-zzzz', name: 'Khác', kind: 'kotoba', csv: 'word,meaning\na,b\n', createdAt: T0 }];
var inc = [{ id: 'my-abc123', name: 'Khác nội dung', kind: 'kanji', csv: MAU2, createdAt: T0 }, { id: 'my-new1', name: 'Mới', kind: 'kanji', csv: MAU, createdAt: T0 }];
eq('trùng id khác nội dung: đếm xung đột', M.conflicts(cur2, inc), 1);
var kb = M.merge(cur2, inc, 'keep-both', T0);
t('giữ cả hai: deck cũ còn, deck nhập đổi id', kb.length === 4 && kb[0].csv === MAU && kb.filter(function (d) { return d.name === 'Khác nội dung'; })[0].id !== 'my-abc123');
var ow = M.merge(cur2, inc, 'overwrite', T0);
t('ghi đè: thay deck trùng, không xóa deck nào', ow.length === 3 && ow[0].csv === MAU2 && ow.some(function (d) { return d.id === 'my-zzzz'; }));
t('gộp không sửa danh sách hiện tại tại chỗ', cur2[0].csv === MAU && cur2.length === 2);

/* ---------------------------------------------- Lần 4 (B): thẻ A/B, từ ghép, danh sách */
G('Lần 4 thẻ kanji + danh sách');
var allKanji = [['shokyu-kanji', RJ], ['shochukyu-kanji', YJ], ['chukyu-kanji', BJ]].concat(realCsv().filter(function (x) { return /kanji/.test(x.id); }).map(function (x) { return [x.id, x.res]; }));
if (process.env.ANKI_IDS_BEFORE) {
  var oldA = fs.readFileSync(process.env.ANKI_IDS_BEFORE, 'utf8').trim().split(/\r?\n/).filter(function (l) { return /\tH\|.*\|k2m$/.test(l); });
  var nowSet = {}; allKanji.forEach(function (x) { x[1].cards.forEach(function (c) { nowSet[x[0] + '\t' + c.id] = 1; }); });
  var SEE8 = /^shochukyu-kanji\tH\|[価税込必着費在勤]\|k2m$/;
  var lostA = oldA.filter(function (l) { return !nowSet[l] && !SEE8.test(l); });
  t('ID thẻ A cũ (' + oldA.length + ') còn nguyên (trừ 8 chữ 見て、わかる chuyển sang yomeru)', !lostA.length, lostA.slice(0, 5));
}
var dupB = [], emptyF = [];
allKanji.forEach(function (x) {
  var seen = {};
  x[1].cards.forEach(function (c) {
    if (seen[c.id]) dupB.push(x[0] + ' ' + c.id); seen[c.id] = 1;
    var fr = html(c, 'front').replace(/<[^>]*>/g, '').trim(), bk = html(c, 'back').replace(/<[^>]*>/g, '').trim();
    if (!fr || !bk) emptyF.push(x[0] + ' ' + c.id);
  });
  t(x[0] + ': chỉ có thẻ A (k2m), B (m2k), từ ghép (C jp2vi)', x[1].cards.every(function (c) {
    return (c.type === 'H' && (c.dir === 'k2m' || c.dir === 'm2k')) || (c.type === 'C' && c.dir === 'jp2vi'); }));
});
t('ID thẻ B / từ ghép không trùng trong deck', !dupB.length, dupB.slice(0, 5));
t('không thẻ nào có mặt trống (mọi deck kanji)', !emptyF.length, emptyF.slice(0, 5));
var emptyK = [];
[RK, YK, BK].forEach(function (r) { r.cards.forEach(function (c) { if (!html(c, 'front').replace(/<[^>]*>/g, '').trim() || !html(c, 'back').replace(/<[^>]*>/g, '').trim()) emptyK.push(c.id); }); });
t('không thẻ nào có mặt trống (deck kotoba sách)', !emptyK.length, emptyK.slice(0, 5));
t('thẻ B có cùng anh em (sib) với thẻ A', RJ.cards.filter(function (c) { return c.dir === 'm2k'; }).every(function (c) { return c.sib === c.id.replace(/\|m2k$/, ''); }));
// lọc danh sách theo tiến độ mẫu
var pL = { cards: {}, susp: {} }, LC = RJ.cards.slice(0, 6), tNow = T0;
pL.cards[LC[0].id] = { s: 'learn', st: 0, due: tNow - MIN, r: 1, t: tNow - 2 * MIN };        // đang học, đến hạn
pL.cards[LC[1].id] = { s: 'learn', st: 1, due: tNow + 10 * MIN, r: 1, t: tNow };           // đang học, chưa đến hạn
pL.cards[LC[2].id] = { s: 'review', iv: 3, e: 2.5, dd: today - 1, r: 3, t: tNow - 3 * DAY }; // ôn, đến hạn
pL.cards[LC[3].id] = { s: 'review', iv: 9, e: 2.5, dd: today + 5, r: 4, t: tNow - DAY };   // ôn, chưa đến hạn
pL.susp[LC[4].id] = tNow;                                                                   // đã bỏ
function lf(o) { return D.listFilter(LC, o, pL, tNow, S).map(function (c) { return LC.indexOf(c); }); }
eq('lọc Mới', lf({ status: 'new' }), [5]);
eq('lọc Đang học', lf({ status: 'learn' }), [0, 1]);
eq('lọc Ôn', lf({ status: 'review' }), [2, 3]);
eq('lọc Đến hạn', lf({ status: 'due' }), [0, 2]);
eq('lọc Đã bỏ', lf({ status: 'susp' }), [4]);
eq('lọc Tất cả', lf({ status: 'all' }).length, 6);
var a1 = RJ.cards.filter(function (c) { return c.id === 'H|日|k2m'; })[0];
t('lọc loại + tìm: "日" ra thẻ A/B/từ ghép có 日', D.listFilter(RJ.cards, { q: '日', kind: 'A' }, { cards: {} }, tNow, S).some(function (c) { return c.id === 'H|日|k2m'; }) &&
  D.listFilter(RJ.cards, { q: '日', kind: 'C' }, { cards: {} }, tNow, S).every(function (c) { return c.type === 'C'; }));
t('tìm không phân biệt hoa/thường và theo Hán Việt', D.listFilter(RJ.cards, { q: (a1.hv || 'nhật').toLowerCase(), kind: 'A' }, { cards: {} }, tNow, S).indexOf(a1) >= 0 &&
  D.listFilter(RJ.cards, { q: 'NHAT', kind: 'A' }, { cards: {} }, tNow, S).indexOf(a1) >= 0);
eq('cardStatus ngày đến hạn = dd', D.cardStatus(LC[3], pL, tNow, S).dueDay, today + 5);
var kotobaKinds = {}; RK.cards.forEach(function (c) { kotobaKinds[D.cardKind(c)] = 1; });
eq('deck kotoba: loại thẻ jp2vi / vi2jp', Object.keys(kotobaKinds).sort(), ['jp2vi', 'vi2jp']);

/* ------------------------------------------------------- trạng thái deck */
G('deck khác trạng thái ok');
var fake = [
  { id: 'f-empty', label: 'Trống', group: 'g', kind: 'kotoba', source: function (env, done) { done({ cards: [], warnings: [], status: 'empty' }); } },
  { id: 'f-off', label: 'Offline', group: 'g', kind: 'kotoba', source: function (env, done) { setTimeout(function () { done({ status: 'offline' }); }, 0); } },
  { id: 'f-http', label: 'HTTP', group: 'g', kind: 'kotoba', source: function (env, done) { done({ status: 'needs-http' }); } },
  { id: 'f-err', label: 'Lỗi', group: 'g', kind: 'kotoba', source: function (env, done) { done({ status: 'error', message: 'CSV hỏng dòng 3' }); } },
  { id: 'f-throw', label: 'Ném lỗi', group: 'g', kind: 'kotoba', source: function () { throw new Error('nổ'); } },
  { id: 'f-weird', label: 'Lạ', group: 'g', kind: 'kotoba', source: function (env, done) { done({ status: 'zzz', cards: [{ id: 'x' }] }); } }
];
var rows = [], pending = fake.length;
fake.forEach(function (decl, i) {
  D.load(decl, {}, function (res) {
    rows[i] = D.summarize(decl, res, { cards: {} }, LIM, {}, T0, S);
    if (--pending === 0) finishStatus();
  });
});
function finishStatus() {
  eq('trạng thái', rows.map(function (r) { return r.status; }), ['empty', 'offline', 'needs-http', 'error', 'error', 'error']);
  eq('chữ hiển thị', rows.slice(0, 4).map(function (r) { return r.text; }),
     ['chưa có dữ liệu', 'Không tải được (đang offline)', 'Cần mở qua GitHub Pages để dùng deck này', 'Lỗi: CSV hỏng dòng 3']);
  t('ném lỗi → Lỗi kèm lý do', rows[4].text === 'Lỗi: nổ', rows[4].text);
  t('deck khác ok có 0 thẻ', rows.every(function (r) { return r.total === 0 && r.fresh === 0; }));
  t('deck ok vẫn tóm tắt được cạnh deck lỗi', D.summarize(D.get('shokyu-kotoba'), RK, { cards: {} }, LIM, {}, T0, S).fresh === 20);
  var reg0 = D.list().length;
  D.register(fake[0]);
  t('đăng ký deck mới chỉ là khai báo thêm', D.list().length === reg0 + 1 && D.get('f-empty') === fake[0]);

  G('từ thêm vào deck có sẵn');
  var xk = D.buildExtras(D.get('shokyu-kotoba'), [{ w: '試験', k: 'しけん', m: 'kỳ thi', hv: 'THÍ NGHIỆM', vt: '' }], []);
  eq('deck kotoba: 2 thẻ 2 chiều, đánh dấu extra', xk.map(function (c) { return [c.dir, !!c.extra, c.id.charAt(0), c.note]; }),
     [['jp2vi', true, 'V', ''], ['vi2jp', true, 'V', '']]);
  var xj = D.buildExtras(D.get('somatome-n3-kanji'), [{ w: '試験', k: 'しけん', m: 'kỳ thi', hv: 'THÍ NGHIỆM', vt: '' }], []);
  eq('deck kanji: 1 thẻ từ ghép', xj.map(function (c) { return [c.dir, c.id.charAt(0), c.tag]; }), [['jp2vi', 'C', 'từ thêm']]);
  t('cùng từ → cùng ID với thẻ cùng loại ở deck khác (dùng chung tiến độ)', xk[0].id === 'V|試験|しけん|jp2vi', xk[0].id);
  var X = win.AnkiExtras;
  eq('cleanExtra: cắt khoảng trắng, HV viết hoa, vt sai bị bỏ', X.clean({ w: ' 試験 ', k: 'しけん', m: 'x', hv: 'thí', vt: 'IV' }), { w: '試験', k: 'しけん', m: 'x', hv: 'THÍ', vt: '' });
  t('cleanExtra: thiếu từ hoặc nghĩa → null', X.clean({ w: 'a' }) === null && X.clean({ m: 'b' }) === null && X.clean(null) === null);
  var bk = win.AnkiBackup.parse(JSON.stringify({ app: 'jpd-srs', version: 1, progress: { cards: {} },
    extras: { version: 1, decks: { 'shokyu-kotoba': [{ w: 'a', m: 'b' }, { w: '' }, 5] } } }));
  eq('sao lưu: đọc từ thêm, bỏ mục hỏng', [bk.ok, bk.extras], [true, { 'shokyu-kotoba': [{ w: 'a', k: '', m: 'b', hv: '', vt: '' }] }]);
  t('sao lưu cũ không có extras vẫn nhập được', win.AnkiBackup.parse(JSON.stringify({ app: 'jpd-srs', version: 1, progress: { cards: {} } })).ok === true);
  t('sao lưu: extras sai cấu trúc bị từ chối', win.AnkiBackup.parse(JSON.stringify({ app: 'jpd-srs', version: 1, progress: { cards: {} }, extras: { decks: [] } })).ok === false);

  G('bộ lọc');
  var f = D.filterCards(D.get('shokyu-kotoba'), RK.cards, { lessons: ['shokyu-1'] });
  t('lọc theo bài', f.length > 0 && f.every(function (c) { return c.lessons.indexOf('shokyu-1') >= 0; }));
  var fk = D.filterCards(D.get('shokyu-kotoba'), RK.cards, { kata: true });
  t('Chỉ katakana dùng isKatakanaWord', fk.length > 0 && fk.every(function (c) { return win.isKatakanaWord({ w: c.w }); }));
  t('deck kanji bỏ qua kata', D.filterCards(D.get('shokyu-kanji'), RJ.cards, { kata: true }).length === RJ.cards.length);

  console.log('srs-test: ' + pass + '/' + (pass + fail) + ' đạt' + (fail ? ' · ' + fail + ' SAI' : ''));
  process.exit(fail ? 1 : 0);
}
