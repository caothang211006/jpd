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
run('js/srs.js');
run('js/decks.js');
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
var tomorrow = T0 + DAY;
q = S.buildQueue(pair, pb, LIM, 'd', tomorrow);
t('hôm sau chiều kia lại là thẻ mới', q.fresh.some(function (x) { return x.id === 'V|a|a|vi2jp'; }));
// thẻ ôn: anh em trả lời hôm nay → thẻ ôn đến hạn của chiều kia bị hoãn
var pr = { cards: { 'V|a|a|jp2vi': { s: 'review', e: 2.5, iv: 3, dd: today, r: 3, t: T0 - 3 * DAY },
                    'V|a|a|vi2jp': { s: 'review', e: 2.5, iv: 3, dd: today, r: 3, t: T0 - 3 * DAY } } };
S.record(pr, 'd', 'V|a|a|jp2vi', S.GOOD, T0);
q = S.buildQueue(pair, pr, LIM, 'd', T0 + MIN);
t('thẻ ôn chiều kia hoãn sang mai', q.review.length === 0 && q.counts.buried === 1, q.counts);
t('… và mai đến hạn', S.buildQueue(pair, pr, LIM, 'd', T0 + DAY).review.some(function (x) { return x.id === 'V|a|a|vi2jp'; }));
// quên ở chiều này: chiều này vẫn học lại trong ngày
var pf = { cards: { 'V|a|a|jp2vi': { s: 'review', e: 2.5, iv: 3, dd: today, r: 3, t: T0 - 3 * DAY } } };
S.record(pf, 'd', 'V|a|a|jp2vi', S.AGAIN, T0);
q = S.buildQueue(pair, pf, LIM, 'd', T0 + 10 * MIN);
t('thẻ vừa quên vẫn học lại trong ngày', q.learn.length === 1 && q.learn[0].id === 'V|a|a|jp2vi');
t('… chiều kia (thẻ mới) bị chôn', q.fresh.every(function (x) { return x.id !== 'V|a|a|vi2jp'; }));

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
var withEx = YK.cards.filter(function (c) { return c.ex; })[0];
var f1 = withEx && D.faces(withEx);
t('ví dụ chỉ ở mặt sau, vi2jp không có ví dụ', withEx && f1 && (withEx.dir === 'jp2vi' ? f1.back.indexOf(withEx.ex) >= 0 && f1.front.indexOf(withEx.ex) < 0 : true));
var vi2 = YK.cards.filter(function (c) { return c.ex && c.dir === 'vi2jp'; })[0];
t('vi2jp: mặt trước không có câu ví dụ', vi2 && D.faces(vi2).front.indexOf(vi2.ex) < 0);
var verb = RK.cards.filter(function (c) { return c.vt && c.dir === 'jp2vi'; })[0], verbV = RK.cards.filter(function (c) { return c.vt && c.dir === 'vi2jp'; })[0];
t('nhãn nhóm động từ ở phía nghĩa', D.faces(verb).back.indexOf('Động từ nhóm') >= 0 && D.faces(verb).front.indexOf('Động từ nhóm') < 0 &&
  D.faces(verbV).front.indexOf('Động từ nhóm') >= 0);
var kw = RK.cards.filter(function (c) { return c.k && c.k !== c.w && c.dir === 'vi2jp'; })[0];
t('từ có kanji hiện bằng kanji, cách đọc riêng', D.faces(kw).back.indexOf('anki-word jp">' + win.esc(kw.w)) >= 0 && D.faces(kw).back.indexOf('anki-reading') >= 0);
var ok = rj['H|日|k2m'] && D.faces(rj['H|日|k2m']).back;
t('kanji đơn: ON/KUN + Hán Việt + nghĩa', ok && ok.indexOf('ON') >= 0 && ok.indexOf('KUN') >= 0 && ok.indexOf('Âm Hán Việt') >= 0);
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
t('số thẻ trong khoảng ±3% kỳ vọng', near(RK.cards.length, 1774) && near(RJ.cards.length, 1208) && near(YK.cards.length, 1696) && near(YJ.cards.length, 1035),
  [RK.cards.length, RJ.cards.length, YK.cards.length, YJ.cards.length]);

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

  G('bộ lọc');
  var f = D.filterCards(D.get('shokyu-kotoba'), RK.cards, { lessons: ['shokyu-1'] });
  t('lọc theo bài', f.length > 0 && f.every(function (c) { return c.lessons.indexOf('shokyu-1') >= 0; }));
  var fk = D.filterCards(D.get('shokyu-kotoba'), RK.cards, { kata: true });
  t('Chỉ katakana dùng isKatakanaWord', fk.length > 0 && fk.every(function (c) { return win.isKatakanaWord({ w: c.w }); }));
  t('deck kanji bỏ qua kata', D.filterCards(D.get('shokyu-kanji'), RJ.cards, { kata: true }).length === RJ.cards.length);

  console.log('srs-test: ' + pass + '/' + (pass + fail) + ' đạt' + (fail ? ' · ' + fail + ' SAI' : ''));
  process.exit(fail ? 1 : 0);
}
