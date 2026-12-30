/* Test js/store.js: hai tab cùng ghi "đã thuộc" / điểm thì không mất của nhau.
   Mỗi tab là một ngữ cảnh riêng, dùng chung localStorage giả; tab này ghi thì
   tab kia nhận sự kiện 'storage' như trình duyệt.

     node tools/store-test.js */
'use strict';
var fs = require('fs'), path = require('path'), vm = require('vm');
var CODE = fs.readFileSync(path.join(__dirname, '..', 'js/store.js'), 'utf8');

var disk = {}, tabs = [];
function openTab() {
  var tab = { listeners: [] };
  var win = {
    addEventListener: function (type, fn) { if (type === 'storage') tab.listeners.push(fn); },
    localStorage: {
      getItem: function (k) { return k in disk ? disk[k] : null; },
      setItem: function (k, v) { disk[k] = String(v); notify(tab, k); }
    }
  };
  win.window = win;
  vm.createContext(win);
  vm.runInContext(CODE, win, { filename: 'js/store.js' });
  tab.Store = win.Store;
  tabs.push(tab);
  return tab;
}
function notify(from, key) {
  tabs.forEach(function (t) { if (t !== from) t.listeners.forEach(function (fn) { fn({ key: key }); }); });
}

var pass = 0, fail = 0;
function t(name, cond) { if (cond) pass++; else { fail++; console.log('  SAI: ' + name); } }

var a = openTab(), b = openTab();
a.Store.toggleKnown('l1', 'từ A|');
b.Store.toggleKnown('l1', 'từ B|');
t('tab B thấy từ tab A vừa đánh dấu', b.Store.isKnown('l1', 'từ A|'));
t('tab A thấy từ tab B vừa đánh dấu', a.Store.isKnown('l1', 'từ B|'));
b.Store.addScore('l1:exam', 8, 10);
a.Store.toggleWatch('l2', 'từ C|');
var c = openTab();   // tải lại trang
t('tải lại vẫn còn đủ 2 từ', c.Store.knownCount('l1') === 2);
t('tải lại vẫn còn điểm', c.Store.bestScore('l1:exam') === 0.8);
t('tải lại vẫn còn từ lưu ý', c.Store.isWatch('l2', 'từ C|'));
disk = {}; notify(null, null);
t('xóa sạch ở tab khác thì tab này cũng trống', a.Store.knownCount('l1') === 0);

console.log('store-test: ' + pass + '/' + (pass + fail) + ' đạt');
process.exit(fail ? 1 : 0);
