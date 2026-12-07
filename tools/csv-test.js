/* Test bộ đọc CSV (js/csv.js) và dựng deck từ CSV (JPDDecks.buildFromRows),
   cả file mẫu data/jlpt/_mau-*.csv và một file giả 12.000 dòng (đo thời gian).

     node tools/csv-test.js */
'use strict';
var fs = require('fs'), path = require('path'), vm = require('vm');
var ROOT = path.join(__dirname, '..');
var win = { console: console };
win.window = win;
win.esc = function (s) { return String(s == null ? '' : s); };
vm.createContext(win);
function run(file) { vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), win, { filename: file }); }
['js/util.js', 'js/csv.js', 'js/srs.js', 'js/decks.js'].forEach(run);
var CSV = win.JPDCSV, D = win.JPDDecks;

var pass = 0, fail = 0;
function t(name, cond, extra) {
  if (cond) pass++;
  else { fail++; console.log('  SAI: ' + name + (extra !== undefined ? ' → ' + JSON.stringify(extra) : '')); }
}
function eq(name, a, b) { t(name, JSON.stringify(a) === JSON.stringify(b), { got: a, want: b }); }
var K = D.CSV_COLS.kotoba, J = D.CSV_COLS.kanji;

// cơ bản + BOM + CRLF
var r = CSV.rows('﻿word,reading,meaning\r\n学校,がっこう,Trường học\r\n', K.required, K.known);
t('BOM + CRLF: đọc được', r.ok && r.rows.length === 1 && r.rows[0].word === '学校' && r.rows[0].meaning === 'Trường học', r);
eq('số dòng vật lý', r.rows[0]._line, 2);
// 3 dấu phân cách
[[',', 'phẩy'], [';', 'chấm phẩy'], ['\t', 'tab']].forEach(function (d) {
  var x = CSV.rows(['word', 'reading', 'meaning'].join(d[0]) + '\n' + ['本', 'ほん', 'Sách, vở'.replace(',', d[0] === ',' ? ',' : ',')].join(d[0]) + '\n', K.required, K.known);
  t('dấu ' + d[1] + ': nhận đúng', x.ok && x.delimiter === d[0] && x.rows[0].reading === 'ほん', x);
});
var semi = CSV.rows('word;reading;meaning\n本;ほん;Sách, vở\n', K.required, K.known);
t('chấm phẩy: dấu phẩy trong trường không tách', semi.rows[0].meaning === 'Sách, vở');
// ngoặc kép
var q = CSV.rows('word,reading,meaning,note\n"本",ほん,"Sách, vở","dòng 1\r\ndòng 2 ""trích"""\n食べる,たべる,Ăn,\n', K.required, K.known);
t('ngoặc kép: dấu phẩy, xuống dòng, "" trong trường', q.ok && q.rows[0].meaning === 'Sách, vở' && q.rows[0].note === 'dòng 1\ndòng 2 "trích"', q.rows[0]);
eq('dòng sau trường nhiều dòng tính đúng số dòng', q.rows[1]._line, 4);
// dòng trống, cột thừa, tiêu đề hoa thường + khoảng trắng
var b = CSV.rows(' Word , READING ,Meaning,Thừa\n\n本,ほん,Sách,x\n,,,\n\n犬,いぬ,Chó,y\n\n\n', K.required, K.known);
t('dòng trống bị bỏ, cột thừa bị bỏ, tiêu đề không phân biệt hoa thường/khoảng trắng',
  b.ok && b.rows.length === 2 && b.rows[1].word === '犬' && b.rows[0]['thừa'] === undefined && b.rows[1]._line === 6, b.rows);
// thiếu cột bắt buộc
var m = CSV.rows('word,reading\n本,ほん\n', K.required, K.known);
t('thiếu cột bắt buộc → lỗi, không crash', !m.ok && /meaning/.test(m.error), m);
t('file rỗng → lỗi định dạng', !CSV.rows('', K.required).ok && !CSV.rows('﻿', K.required).ok);
// 𠮟 (ngoài BMP)
var s = CSV.rows('char,on,kun,hanviet,meaning,compounds\n𠮟,シツ,しか・る,SẤT,mắng,𠮟る|しかる|mắng|\n', J.required, J.known);
t('𠮟: đọc đúng, đúng 1 chữ theo code point', s.ok && s.rows[0].char === '𠮟' && Array.from(s.rows[0].char).length === 1 && s.rows[0].char.length === 2);
var sk = D.buildFromRows({ id: 'n1-kanji', joinChars: true, sensesScope: 'n1' }, 'kanji', s.rows, []);
t('𠮟: không bị cảnh báo "không phải 1 chữ"', !sk.warnings.some(function (w) { return /1 chữ/.test(w.text); }), sk.warnings);
t('𠮟: thẻ H + từ ghép', sk.cards.some(function (c) { return c.id === 'H|𠮟|k2m'; }) && sk.cards.some(function (c) { return c.id === 'C|𠮟る|しかる|jp2vi'; }));
t('dấu " không đóng: báo', CSV.rows('word,meaning\n"abc,x\n', K.required).unclosedQuote === true);

// file mẫu
['kotoba', 'kanji'].forEach(function (kind) {
  var file = path.join(ROOT, 'data', 'jlpt', '_mau-' + kind + '.csv');
  var x = CSV.rows(fs.readFileSync(file, 'utf8'), D.CSV_COLS[kind].required, D.CSV_COLS[kind].known);
  t('_mau-' + kind + '.csv đọc được', x.ok, x.error);
  if (!x.ok) return;
  var res = D.buildFromRows({ id: 'mau-' + kind, joinChars: true, sensesScope: 'mau' }, kind, x.rows, []);
  var lines = {}; res.cards.forEach(function (c) { if (c.line) lines[c.line] = 1; });
  res.warnings.forEach(function (w) { if (w.line) lines[w.line] = 1; });
  t('_mau-' + kind + ': mỗi dòng thành thẻ hoặc có báo cáo', x.rows.every(function (r) { return lines[r._line]; }));
  console.log('  _mau-' + kind + '.csv: ' + x.rows.length + ' dòng → ' + res.cards.length + ' thẻ, ' + res.warnings.length + ' cảnh báo' +
    (res.warnings.length ? ': ' + res.warnings.map(function (w) { return 'dòng ' + w.line + ' ' + w.text; }).join(' | ') : ''));
});

// hiệu năng: 12.000 dòng
var big = ['word,reading,meaning,hanviet,vt,note'];
for (var i = 0; i < 12000; i++) {
  big.push('語' + i + ',ご' + i + ',"Nghĩa số ' + i + ', thử (例文' + i + '。— câu ' + i + ')",NGỮ,' + (i % 3 === 0 ? 'II' : '') + ',');
}
var text = big.join('\r\n');
var t0 = Date.now();
var pr = CSV.rows(text, K.required, K.known);
var t1 = Date.now();
var bd = D.buildFromRows({ id: 'n1-kotoba', joinChars: true, sensesScope: 'n1' }, 'kotoba', pr.rows, []);
var t2 = Date.now();
console.log('  12.000 dòng: đọc ' + (t1 - t0) + ' ms, dựng deck ' + (t2 - t1) + ' ms (' + bd.cards.length + ' thẻ)');
t('12.000 dòng xong dưới 1,5 giây', t2 - t0 <= 1500, t2 - t0);
t('12.000 dòng → 24.000 thẻ', bd.cards.length === 24000);

console.log('csv-test: ' + pass + '/' + (pass + fail) + ' đạt' + (fail ? ' · ' + fail + ' SAI' : ''));
process.exit(fail ? 1 : 0);
