/* Báo cáo deck Ôn Anki: số thẻ từng deck, các lần gộp/tách, quyết định senses,
   cặp thẻ vi2jp trùng mặt trước, mục 見て、わかる bị bỏ. Ghi tools/anki-report.txt.
   Kiểm tra bất biến: số mục nguồn = số thẻ gốc + số mục đã gộp (có ghi báo cáo).

     node tools/anki-report.js

   Không cần thư viện. Thoát mã 1 nếu bất biến sai. */
'use strict';
var fs = require('fs'), path = require('path'), vm = require('vm');

var ROOT = path.join(__dirname, '..');
var lessons = {}, books = [];
var sandbox = { console: console };
sandbox.window = sandbox;
sandbox.JPD = { book: function (b) { books.push(b); }, lesson: function (l) { lessons[l.id] = l; } };
sandbox.esc = function (s) { return String(s == null ? '' : s); };
vm.createContext(sandbox);
function run(file) { vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), sandbox, { filename: file }); }

run('data/manifest.js');
books.forEach(function (b) { b.lessons.forEach(function (l) { if (l.file) run(l.file); }); });
run('js/util.js');
run('data/anki-senses.js');
run('js/decks.js');

var D = sandbox.JPDDecks;
var env = {
  books: books, senses: sandbox.ANKI_SENSES,
  loadLessons: function (ids, cb) { cb(ids.map(function (id) { return lessons[id]; }).filter(Boolean)); }
};

var out = [], bad = 0, summary = [];
function w(s) { out.push(s == null ? '' : s); }

w('Báo cáo deck Ôn Anki — tạo bởi tools/anki-report.js');
w('');
// deck tải theo yêu cầu (CSV N5–N1) cần http: kiểm bằng tools/csv-test.js, không nằm trong báo cáo này
D.list().filter(function (d) { return !d.lazy; }).forEach(function (decl) {
  D.load(decl, env, function (res) {
    var r = res.report || { merged: [], senses: [], warnings: [], sources: 0 };
    var notes = {};
    res.cards.forEach(function (c) { notes[c.sib] = 1; });
    var nNotes = Object.keys(notes).length;
    var ok = r.sources === nNotes + r.merged.length;
    if (!ok) bad++;
    var dirs = {};
    res.cards.forEach(function (c) { dirs[c.dir] = (dirs[c.dir] || 0) + 1; });

    summary.push(decl.label + ': ' + res.cards.length + ' thẻ');
    w('==================================================================');
    w(decl.label + ' (' + decl.id + ') — trạng thái ' + res.status);
    w('  Thẻ: ' + res.cards.length + '  (' + Object.keys(dirs).map(function (k) { return k + ' ' + dirs[k]; }).join(', ') + ')');
    if (decl.kind === 'kanji') {
      var h = res.cards.filter(function (c) { return c.type === 'H'; }).length;
      w('  Kanji đơn: ' + h + ' · từ ghép/読める (thẻ gốc): ' + (nNotes - h));
    }
    w('  Bất biến: mục nguồn ' + r.sources + ' = thẻ gốc ' + nNotes + ' + mục đã gộp ' + r.merged.length +
      ' → ' + (ok ? 'ĐÚNG' : 'SAI'));
    if (r.skippedSeeOnly && r.skippedSeeOnly.length) {
      w('  Bỏ mục 見て、わかる (không thành thẻ): ' + r.skippedSeeOnly.length);
      w('    ' + r.skippedSeeOnly.join(' · '));
    }

    // vi2jp trùng mặt trước (chỉ báo)
    var front = {};
    res.cards.forEach(function (c) {
      if (c.dir !== 'vi2jp') return;
      var f = (c.vt || '') + '|' + c.m;
      (front[f] = front[f] || []).push(c.w);
    });
    var dupFront = Object.keys(front).filter(function (f) { return front[f].length > 1; });
    var pairs = dupFront.reduce(function (s, f) { var n = front[f].length; return s + n * (n - 1) / 2; }, 0);
    w('  Cặp thẻ vi2jp trùng mặt trước (chỉ báo, không xử lý): ' + pairs);
    dupFront.forEach(function (f) { w('    "' + f.split('|')[1] + '" — ' + front[f].join(', ')); });

    w('');
    w('  Gộp (' + r.merged.length + '):');
    r.merged.forEach(function (m) { w('    ' + m.key + ' ← ' + m.lesson + ' "' + m.w + '" (' + m.m + ') — ' + m.why); });
    w('');
    w('  Senses (' + r.senses.length + '):');
    r.senses.forEach(function (s) {
      w('    ' + s.w + ' [' + s.key + ']');
      s.meanings.forEach(function (m) { w('      - ' + m); });
      w('      → ' + s.decision + (s.why ? ' · ' + s.why : ''));
    });
    if (r.warnings.length) {
      w('');
      w('  Cảnh báo (' + r.warnings.length + '):');
      r.warnings.forEach(function (x) { w('    ' + x); });
    }
    w('');
  });
});

w('Tóm tắt: ' + summary.join(' · '));
fs.writeFileSync(path.join(__dirname, 'anki-report.txt'), out.join('\n') + '\n', 'utf8');
console.log(summary.join('\n'));
console.log(bad ? 'BẤT BIẾN SAI ở ' + bad + ' deck' : 'Bất biến: đúng ở mọi deck');
console.log('Đã ghi tools/anki-report.txt');
process.exit(bad ? 1 : 0);
