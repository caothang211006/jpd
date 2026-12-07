/* Bộ đọc CSV thuần (không thư viện), chạy được trong trình duyệt (window.JPDCSV)
   và trong Node (module.exports). Dùng cho deck N5–N1 (data/jlpt/*.csv) và sau
   này deck "Của tôi".

   - UTF-8, bỏ BOM; dòng kết thúc CRLF, LF hoặc CR.
   - Dấu phân cách tự nhận từ dòng tiêu đề: một trong , ; tab (nhiều nhất).
   - Trường trong ngoặc kép có thể chứa dấu phân cách, xuống dòng; "" = một dấu ".
   - Dòng trống (mọi trường rỗng) bị bỏ qua.
   - Tiêu đề: không phân biệt hoa thường, bỏ khoảng trắng; cột thừa bị bỏ.

   parse(text) → {delimiter, header:[…], records:[{fields:[…], line}]}  (line = số dòng
                 vật lý bắt đầu bản ghi, tính cả dòng tiêu đề là dòng 1)
   rows(text, required, known) → {ok:true, rows:[{_line, <cột>: giá trị}], header, delimiter}
                 hoặc {ok:false, error} khi thiếu cột bắt buộc / không có tiêu đề. */
(function (root) {
  'use strict';

  function detectDelimiter(text) {
    var counts = { ',': 0, ';': 0, '\t': 0 }, q = false;
    for (var i = 0; i < text.length; i++) {
      var ch = text.charAt(i);
      if (ch === '"') q = !q;
      else if (!q && (ch === '\n' || ch === '\r')) break;
      else if (!q && counts.hasOwnProperty(ch)) counts[ch]++;
    }
    var best = ',', n = 0;
    [',', ';', '\t'].forEach(function (d) { if (counts[d] > n) { n = counts[d]; best = d; } });
    return best;
  }

  function parse(text) {
    text = String(text == null ? '' : text);
    if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
    var d = detectDelimiter(text);
    var records = [], fields = [], field = '', q = false, line = 1, start = 1, i = 0, n = text.length, quotedField = false;
    function endField() { fields.push(field); field = ''; quotedField = false; }
    function endRecord() {
      endField();
      var blank = fields.every(function (f) { return f.trim() === ''; });
      if (!blank) records.push({ fields: fields, line: start });
      fields = [];
    }
    while (i < n) {
      var ch = text.charAt(i);
      if (q) {
        if (ch === '"') {
          if (text.charAt(i + 1) === '"') { field += '"'; i += 2; continue; }
          q = false; i++; continue;
        }
        if (ch === '\r' || ch === '\n') {
          // xuống dòng trong ngoặc kép: giữ một \n
          field += '\n'; line++;
          if (ch === '\r' && text.charAt(i + 1) === '\n') i++;
          i++; continue;
        }
        field += ch; i++; continue;
      }
      if (ch === '"' && field.trim() === '' && !quotedField) { q = true; quotedField = true; field = ''; i++; continue; }
      if (ch === d) { endField(); i++; continue; }
      if (ch === '\r' || ch === '\n') {
        endRecord();
        if (ch === '\r' && text.charAt(i + 1) === '\n') i++;
        i++; line++; start = line; continue;
      }
      field += ch; i++;
    }
    if (field !== '' || fields.length) endRecord();
    var header = records.length ? records.shift().fields : [];
    return { delimiter: d, header: header, records: records, unclosedQuote: q };
  }

  function normHeader(h) { return String(h || '').replace(/\s+/g, '').toLowerCase(); }

  function rows(text, required, known) {
    var p = parse(text);
    if (!p.header.length) return { ok: false, error: 'file trống hoặc không có dòng tiêu đề' };
    var head = p.header.map(normHeader), idx = {};
    head.forEach(function (h, i) { if (h && idx[h] === undefined) idx[h] = i; });
    var missing = (required || []).filter(function (c) { return idx[c] === undefined; });
    if (missing.length) {
      return { ok: false, error: 'thiếu cột bắt buộc: ' + missing.join(', ') + ' (tiêu đề đọc được: ' + head.join(', ') + ')' };
    }
    var cols = (known || required || []).filter(function (c) { return idx[c] !== undefined; });
    var out = p.records.map(function (r) {
      var o = { _line: r.line };
      cols.forEach(function (c) { o[c] = String(r.fields[idx[c]] == null ? '' : r.fields[idx[c]]).trim(); });
      return o;
    });
    return { ok: true, rows: out, header: head, delimiter: p.delimiter, unclosedQuote: p.unclosedQuote };
  }

  var API = { parse: parse, rows: rows, detectDelimiter: detectDelimiter, normHeader: normHeader };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.JPDCSV = API;
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));
