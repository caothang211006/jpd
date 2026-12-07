/* Máy chủ tĩnh cho thư mục project (Node, không thư viện). Dùng để thử deck
   N5–N1 (cần http) và giả lập GitHub Pages.

     node tools/serve.js [--port 8080] [--base /jpd/] [--map <url>=<file>]... [--log <file>]

   --port  cổng (mặc định 8080; 0 = cổng trống bất kỳ, in ra khi chạy)
   --base  tiền tố đường dẫn, VD /jpd/ → http://localhost:8080/jpd/index.html
   --map   phục vụ nội dung <file> tại <url> (url tính sau base), có thể lặp lại.
           VD --map /data/jlpt/n5-kotoba.csv=data/jlpt/_mau-kotoba.csv
   --log   ghi mỗi request một dòng: giờ, mã trạng thái, đường dẫn
   Không cho truy cập ngoài thư mục project (trừ file được --map chỉ định). */
'use strict';
var http = require('http'), fs = require('fs'), path = require('path');

var ROOT = path.resolve(__dirname, '..');
var opt = { port: 8080, base: '/', map: {}, log: null };
var argv = process.argv.slice(2);
for (var i = 0; i < argv.length; i++) {
  var a = argv[i], v = argv[i + 1];
  if (a === '--port') { opt.port = parseInt(v, 10) || 0; i++; }
  else if (a === '--base') { opt.base = '/' + String(v || '').replace(/^\/+|\/+$/g, '') + '/'; if (opt.base === '//') opt.base = '/'; i++; }
  else if (a === '--map') {
    var eq = String(v || '').indexOf('=');
    if (eq > 0) opt.map['/' + v.slice(0, eq).replace(/^\/+/, '')] = path.resolve(v.slice(eq + 1));
    i++;
  }
  else if (a === '--log') { opt.log = path.resolve(v); i++; }
  else { console.error('Tham số lạ: ' + a); process.exit(2); }
}

var MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8'
};

function log(code, p) {
  if (!opt.log) return;
  try { fs.appendFileSync(opt.log, new Date().toISOString() + ' ' + code + ' ' + p + '\n'); } catch (e) {}
}
function send(res, code, body, type, p) {
  res.writeHead(code, { 'Content-Type': type || 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(body);
  log(code, p);
}

var server = http.createServer(function (req, res) {
  var raw = req.url;
  var p;
  try { p = decodeURIComponent(new URL(raw, 'http://localhost').pathname || '/'); } catch (e) { send(res, 400, 'Bad request', null, raw); return; }
  if (req.method !== 'GET' && req.method !== 'HEAD') { send(res, 405, 'Method not allowed', null, raw); return; }
  if (opt.base !== '/' && p + '/' === opt.base) { res.writeHead(301, { Location: opt.base }); res.end(); log(301, raw); return; }
  if (p.indexOf(opt.base) !== 0) { send(res, 404, 'Not found', null, raw); return; }
  var rel = '/' + p.slice(opt.base.length);
  if (rel === '/') rel = '/index.html';

  var file;
  if (opt.map[rel]) file = opt.map[rel];
  else {
    file = path.resolve(ROOT, '.' + rel);
    if (file !== ROOT && file.indexOf(ROOT + path.sep) !== 0) { send(res, 403, 'Forbidden', null, raw); return; }
  }
  fs.stat(file, function (err, st) {
    if (err || !st.isFile()) { send(res, 404, 'Not found', null, raw); return; }
    fs.readFile(file, function (e2, buf) {
      if (e2) { send(res, 500, 'Read error', null, raw); return; }
      send(res, 200, req.method === 'HEAD' ? '' : buf, MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', raw);
    });
  });
});

server.listen(opt.port, '127.0.0.1', function () {
  console.log('JPD: http://localhost:' + server.address().port + opt.base + 'index.html');
});
