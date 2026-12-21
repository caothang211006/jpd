# NOTES — bối cảnh & quy tắc làm việc (đọc file này đầu mỗi session)

## Bối cảnh
- Repo: https://github.com/caothang211006/jpd (nhánh main). Thư mục làm việc trên máy: `C:\Users\Dell\Downloads\jpd-main\jpd-git`.
- Claude chỉ sửa file trong `jpd-git`. Claude KHÔNG push được; người dùng tự chạy: `git add .` → `git commit -m "..."` → `git push`. Git chạy qua Claude trong thư mục này bị lỗi khóa file: Claude KHÔNG chạy bất kỳ lệnh git nào (kể cả `git status`), vì nó để lại `.git/index.lock` mà Claude không xóa được.
- Người dùng gửi ảnh vocab / kanji / ngữ pháp của từng unit; Claude nhập vào data đúng cấu trúc dưới đây.
- Claude không xem/nghe được video YouTube và không lấy được phụ đề. Nguồn ngữ pháp từ playlist "Dekiru N4" (HÀO TT, PLGHw6vGdBH8OfSg64YkFYdvzbBxNaEf3C): người dùng dán transcript hoặc ghi lại mẫu ngữ pháp.

## File
- `data/shochukyu/lNN.js` (sơ-trung cấp), `data/shokyu/lNN.js` (sơ cấp), `data/manifest.js` (số `words` / `grammar` / `kanji` mỗi bài, phải cập nhật khi thêm nội dung).
- Code (thứ tự nạp trong index.html): `js/util.js` (hàm dùng chung: shuffle, each/on, setPressed, Pref, wordKey, isKatakanaWord, vtMeaning) → `js/store.js` → `js/data.js` → `js/vocab.js`, `js/flash.js`, `js/grammar.js`, `js/kanji.js`, `js/quiz.js`, `js/study.js`, `js/search.js`, `js/browse.js`, `js/csv.js`, `js/srs.js`, `js/decks.js`, `data/anki-senses.js`, `js/anki.js` → `js/app.js` (router; esc, furi, bookShort, bookLabel, lessonShort, go, loadLessons) → `data/manifest.js`. CSS: `css/style.css`.
- Không viết style="" trong JS (trừ độ rộng thanh tiến độ tính lúc chạy); ẩn/hiện bằng thuộc tính hidden. Công tắc dùng aria-pressed (setPressed), khối mở/đóng dùng aria-expanded.
- tools/order-check.js nạp js/util.js + js/quiz.js; đổi code xáo đề thì chạy lại, mã băm phải giữ nguyên.
- Mã băm order-check hiện tại: `5b08293f2eab76a602d26e4fad6884b5d2ac3d559226d1feee1ed8d97a531192` (Lần 4: xóa 5 câu trCheck ở 5 đề ngữ pháp l09, mỗi đề còn 29 câu; 129 đề khác giữ nguyên thứ tự). Mã cũ `85c8ccbf…71ef`.

## Cấu trúc data
- vocab: `{g, w, k, hv, m, vt}` — `vt` = nhóm động từ `'I' | 'II' | 'III'` (kể cả danh từ + する; cụm cố định như 失礼します không gắn; danh sách + quy tắc: tools/verb-check.md; từ chưa chắc thêm `vtCheck: true`; sách đỏ xác định bằng cách so dạng ～ます với thể từ điển trong ［］, sách vàng ～iる/～eる đối chiếu với dạng chia có trong data). Mặt nghĩa hiện "Động từ nhóm II · …" (window.vtMeaning).  `hv` = Âm Hán Việt VIẾT HOA cho từ có kanji (hiện trên flashcard mặt sau và danh sách từ vựng); từ không có kanji thì không có `hv` (nhóm, từ, cách đọc, nghĩa). Không có trường ví dụ riêng; câu ví dụ gộp vào `m`.
- grammar: `{pat, desc, ex:[{jp, ro, vi}]}`.
  - `desc`: dòng thường = đoạn văn; dòng bắt đầu bằng `•` = danh sách; ` → ` được tô màu.
  - `ex.jp` có furigana trong （）, `ro` = romaji, `vi` = nghĩa.
  - Mục cuối `pat: 'Tóm tắt'` (ex: []) hiện màu vàng. Mẫu trình bày: shochukyu bài 01.
- kanji: `{c, m, on, kun, w:[{jp, k, hv, vi}]}`. Từ ghép có `hv` = Âm Hán Việt viết HOA (VD 試験 → `hv:'THÍ NGHIỆM'`, `vi:'kỳ thi'`); flashcard từ ghép hiện 2 phần có nhãn: Âm Hán Việt + Nghĩa tiếng Việt. Chữ đa âm chọn âm đúng theo từ (銀行 NGÂN HÀNG, 社長 XÃ TRƯỞNG, 計画 KẾ HOẠCH). `m` dạng `HÁN VIỆT — nghĩa tiếng Việt` (flashcard tách 2 phần). Mỗi chữ kèm từ ghép; từ ghép trùng ở nhiều chữ chỉ hiện một thẻ.
- Đề kiểm tra: 2 mảng riêng `examVocab` (ことばテスト) và `examGrammar` (文法テスト). Mỗi mảng có thể là 1 đề (mảng câu) hoặc nhiều đề (mảng các mảng); sách vàng bài 3–15 có 5 đề × 30 câu mỗi loại. Route `quiz/tuvung/<số đề>`, `quiz/nguphap/<số đề>`. Mảng `exam` cũ (shokyu 12-15) vẫn chạy, hiện thành "Đề luyện tập tổng hợp".
  - Mỗi câu: `{sec, t:'mcq', q, opt, ans}` | `{sec, t:'fill', q, acc:[...]}` | `{sec, t:'reading', passage, qs:[...]}`.
  - Trường thêm (tùy chọn): `pic` (emoji/mô tả thay cho hình), `box` (mảng từ trong khung), `hint` (dạng cần chia, VD `'て形'`).
  - `acc` so khớp bỏ khoảng trắng, dấu 。, và đồng nhất chữ full-width/half-width; nên ghi cả bản kanji lẫn hiragana nếu chấp nhận cả hai.
  - Route: `#/l/<id>/quiz` (chọn bài) · `quiz/tuvung` · `quiz/nguphap` · `quiz/de` (đề cũ) · `quiz/vocab` (luyện nhanh).

## Quy tắc sửa data
- Nhập theo ảnh người dùng gửi, KHÔNG so sánh hay báo khác biệt với dữ liệu cũ.
- Không chép nguyên bản dịch; dịch lại đúng ngữ cảnh.
- Động từ する: giữ する gắn với từ và cách đọc, không đưa vào nghĩa tiếng Việt. VD `w:'案内（する）', k:'あんない（する）'`.
- Phân biệt danh từ và động từ gần nghĩa (専門 ≠ 専攻する).
- Katakana: xác định từ gốc (thường tiếng Anh), viết nghĩa tiếng Việt theo từ gốc.
- Không bịa nội dung thi thật. Bài 12-15: `exam: []`; vocab/grammar bài 12-15 chờ tài liệu giáo viên.
- NGOẠI LỆ (Lần 4, chỉ sách xanh `data/chukyu/`): quy tắc "không bịa" được bỏ qua cho nghĩa tiếng Việt, Hán Việt, nhóm động từ (vocab `m`/`hv`/`vt`, kanji `m`, từ ghép và 読める `vi`/`hv`) vì sách không in. Mọi mục AI điền có `aiCheck: true`; cách đọc AI thêm có `kCheck: true`; nhóm động từ chưa chắc có `vtCheck: true`. Không áp dụng cho sách đỏ/vàng, ngữ pháp hay đề. Chi tiết: tools/blue-check.md.

## Quy tắc code
- Routes: `#/` · `#/l/<id>/<tab>` · `#/all/<tab>` (browse.js: 2 khối sách mở/đóng, Từ vựng/Ngữ pháp/Kanji mở nội dung bài tại chỗ, tải lười; `#/all/vocab` và `#/all/kanji` có ô tìm trong tất cả các bài — search.js: chuẩn hóa NFKC, bỏ dấu tiếng Việt, katakana = hiragana, khớp một phần, khớp nguyên trường lên trước rồi theo thứ tự bài; từ khóa chỉ giữ trong bộ nhớ trang, không localStorage, không đổi URL; Esc/Xóa để thoát; "Chỉ katakana" lọc cả kết quả; chữ 見て、わかる ở bài vàng 2–4 (SEE_ONLY) không hiện như kanji) · `#/mix/<type>/<de>/<per>/<ids>` (đề gộp) · `#/study` (ôn từ vựng/kanji nhiều bài). Tab trên topbar sáng theo trang (study → Flashcard, mix → Kiểm tra).
- Đề kiểm tra: thứ tự CỐ ĐỊNH đã xáo, giống nhau trên mọi máy (seededRandom = băm chuỗi + mulberry32, Fisher-Yates; KHÔNG Math.random/Date/sort ngẫu nhiên; kiểm tra bằng `node tools/order-check.js`, mã băm phải giữ nguyên nếu data đề không đổi). Không có nút "Xáo lại". Seed = storeId; đề gộp theo storeId gộp, không trùng thứ tự gốc / thứ tự mẫu ngữ pháp; câu cùng passage đi cùng nhóm (_group). Mỗi câu mang `_lesson` để explain() lấy đúng bài gốc.
- Đề gộp lưu điểm ở `mix:<type>:<de>:<per>:<ids>` — không đụng điểm từng bài.
- Câu đề có `tr` (dịch câu đã điền đáp án) và `trCheck: true` nếu bản dịch cần người xem lại (danh sách: tools/tr-check.md). explain() điền đáp án vào chỗ ＿ đầu tiên và bỏ chỉ dẫn cuối câu ［…］/（gợi ý: …）. Câu không tự điền được (2 chỗ trống, đáp án có ～) ghi sẵn câu đầy đủ ở trường `full` (có furigana). Chỉ dẫn trong câu đề viết bằng ［］, không lồng （（））.
- Sửa data: ghi từng thay đổi vào tools/data-fixes.md.
- Đề ôn tổng hợp: `REVIEW_SETS` (js/quiz.js) trỏ tới file data ngoài manifest (data/shochukyu/review-1-8.js, key `examReview`, 5 đề, cùng nội dung với bản in de-on/de-on-tong-hop-1-8.docx), nạp bằng `JPD.loadFile`. Route `#/review/<id>/<số đề>`, danh sách ở đầu #/all/quiz. Điểm lưu `review-1-8:exam-review:<n>`. Câu tự gõ dùng `acc` + `inputHint` (hiện dưới ô), chấm bằng matchesFill có sẵn. `unit`/`kind` chỉ hiện ở màn xem lại. tools/order-check.js KHÔNG duyệt các đề này (hash cũ giữ nguyên).
- Màn làm đề: dòng đầu khung câu hỏi chỉ "Câu X/Y · Đúng Z"; tên phần (sec đầy đủ trong data) hiện ở Bảng câu hỏi. Ô từ (box) chỉ hiện ở câu tự điền (phần Ⅲ ngữ pháp); câu trắc nghiệm có box (phần Ⅱ từ vựng) không hiện ô vì đáp án đã ở dưới.
- Flashcard: khi bật "Chỉ học từ cần lưu ý" có nút "Bỏ đánh dấu tất cả" (#fwatchclear) — chỉ bỏ cờ watch của các từ có cờ trong bộ thẻ hiện tại. "Hiện tiếng Việt" tắt thì thẻ kanji/từ ghép ẩn cả nghĩa lẫn âm Hán Việt.
- Kết quả đề có nút "Làm lại câu sai": phiên đó không lưu điểm (đề lẻ, đề gộp, luyện từ nhanh).
- "Chỉ katakana": bỏ （例：…） và hậu tố （する）/［する］/します, phần còn lại chỉ gồm katakana, ー, ・, ～, chữ Latin (ICカード, Tシャツ) và có ít nhất 1 chữ katakana; có kanji/hiragana/chữ số thì không tính (window.isKatakanaWord, js/vocab.js). trang từ vựng + #/all/vocab dùng khóa `jpd.vocab.kataOnly`, flashcard từ vựng dùng `jpd.flash.kataOnly` (window.Pref, ngoài jpd.progress.v1).
- manifest: `tests` (số đề) và `testTypes` ('tuvung nguphap' / 'de') — cập nhật khi thêm đề.
- Đề ngữ pháp: mỗi câu có `g` (chỉ số mẫu trong `grammar`, -1 = kiến thức chung) và `why` (giải thích). Sau khi trả lời hiện mẫu ngữ pháp + giải thích; đề từ vựng hiện từ vựng tương ứng. Câu trong từng phần và đáp án đã được xáo một lần theo seed (js/quiz.js orderExam), lần nào làm cũng cùng thứ tự. Đề phải có cả trường hợp thường lẫn đặc biệt (する/来る, 行く→行って, いい→よく, ナA/N だ→な/の, nhóm I trông như nhóm II…).
- `yomeru: [{jp,k,hv,vi,src}]` = từ mục 読める／見て、わかる trang kanji sách vàng; `src` phân biệt 2 mục. Cả hai hiện ở tab Kanji; CHỈ `src:'読める'` vào flashcard kanji.
- Trang chủ/ôn tập: thanh tab dẫn tới `#/all/<tab>` (chọn bài) và `#/all/<tab>/all` (dữ liệu tất cả các bài). Trang ôn nhiều bài có ô "Ôn từ đầu đến bài…".
- Flashcard từ vựng: nghĩa dạng "Nghĩa (câu JP。— dịch)" → câu JP lên mặt trước, dịch ở mặt sau. Tắt "Hiện kanji" thì ẩn cả âm Hán Việt.
- Phím tắt: #view dùng chung cho mọi trang → handler keydown phải tự gỡ khi phần tử của nó không còn (flash: #fknown, đề: #qnext). Click do bàn phím (e.detail === 0) trên nút Trước/Sau bị bỏ qua. Đề: Enter = kiểm tra/sang câu, 1–9 = chọn đáp án; bỏ qua khi đang gõ IME.
- Thẻ flashcard gộp nhiều bài ghi rõ sách: "Sách đỏ 初級 · Bài N" / "Sách vàng 初中級 · Bài N".
- Furigana: viết 漢字（かな） trong data; `window.furi()` (js/app.js) đổi thành <ruby> hiện trên đầu chữ. Dùng ở ngữ pháp và đề kiểm tra. Đề ngữ pháp + phần Ⅱ đề từ vựng đã gắn furigana tự động (sudachipy); KHÔNG gắn cho phần Ⅲ Cách đọc (sẽ lộ đáp án).
- Đề kiểm tra: chọn/điền xong là chấm ngay, hiện đáp án đúng, khóa câu đó; nút Tiếp chỉ bật sau khi trả lời.
- Flashcard từ vựng: mặt trước kana, mặt sau kanji + nghĩa. Thẻ kanji: mặt trước chỉ chữ; mặt sau = ON/KUN + Âm Hán Việt + Nghĩa tiếng Việt (2 phần tách riêng, có nhãn). Thẻ từ ghép giữ nguyên.
- Trạng thái "đã thuộc" ghi về đúng bài gốc của thẻ (store).
- Mỗi phiên flashcard chỉ một listener bàn phím (`activeKeyHandler`).
- Tab kanji và tab vocab dùng cùng cơ chế đánh dấu thuộc (cùng bucket với flashcard).
- Trang kiểm tra ưu tiên chế độ thi thật; quiz từ vựng cũ ở `#/l/<id>/quiz/vocab`.
- Khi lật flashcard về mặt trước, mặt sau chỉ đổi nội dung sau ~480ms (tránh lộ nghĩa thẻ kế).

## Ôn Anki (#/anki)
- Thứ tự thẻ mới/ôn + cài đặt riêng từng deck: `SRS.nextCard(q, {order, sinceNew})` (order: `mix` xen kẽ mặc định · `after` ôn xong mới học mới · `before`; thẻ đang học đến hạn luôn đứng đầu; không truyền opts = `after`). `settings.order` (chung) và `settings.decks[<id>] = {deckNew?, deckRev?, order?}` (riêng, thiếu trường nào theo chung; `totalNew/totalRev` luôn chung); UI ở #/anki/settings và panel "Cài đặt deck này" trong #/anki/<deck>. Sao lưu mang theo vì nằm trong `settings`. Test: nhóm 'thứ tự mới / ôn' và 'cài đặt riêng từng deck' trong tools/srs-test.js.
- File: `js/srs.js` (thuật toán SM-2 kiểu Anki, hằng số ở đầu file, không fuzz; hàng đợi, giới hạn, chôn anh em, bỏ thẻ, hoàn tác, sao lưu — thuần, chạy được trong Node), `js/decks.js` (khai báo deck, normKey, senses, dựng thẻ, mặt thẻ), `data/anki-senses.js` (window.ANKI_SENSES: từ nhiều nghĩa → merge/split), `js/anki.js` (giao diện). Test: `node tools/srs-test.js`; báo cáo deck: `node tools/anki-report.js` → tools/anki-report.txt.
- Route: `#/anki` (danh sách deck) · `#/anki/<deck>` (bộ lọc, thẻ đã bỏ) · `#/anki/<deck>/study` · `#/anki/settings`. Đăng ký route trong js/app.js (`renderAnki`), tab topbar `data-nav="anki"`.
- Lưu trữ: `jpd.srs.v1` (tiến độ: cards, susp, days), `jpd.srs.settings.v1`, `jpd.srs.filters.v1`. Không đụng các khóa cũ. Tiến độ dùng chung theo ID thẻ giữa các deck cùng loại.
- ID: `V|nw|nr|jp2vi|vi2jp` (từ vựng), `C|…` (từ ghép kanji, yomeru 読める), `H|chữ|k2m` (kanji đơn). nw/nr = normKey(w), normKey(k || w). Sense thứ 2, 3 thêm `#2`, `#3` sau nr. Đổi normKey hoặc định dạng ID = mất liên kết tiến độ cũ: không đổi tùy tiện.

- Mặt thẻ (Prompt 2): `JPDDecks.buildFace(card)` trả mô hình thuần {deckType, word, reading, hv, meaning, vt, exJp, exVi, tag, onkun, front, back}; js/anki.js (`renderFace`, `window.AnkiFace`) render bằng ĐÚNG lớp của flashcard gốc (.big, .kana, .kv-label, .mean-big.hanviet, .onkun, .card-ex, .card-ex-vi, .card-tag) trong `.anki-face` (CSS dùng chung selector với `.card-face`). Khối Việt: có hv → nhãn "Âm Hán Việt" + hv + nhãn "Nghĩa tiếng Việt" + nghĩa (vtMeaning); không hv → chỉ nghĩa. Kotoba jp2vi: trước = cách đọc + từ kanji (+ ví dụ JP), sau = khối Việt (+ "VD:"). vi2jp: trước = chỉ khối Việt. Thẻ kanji (Prompt 3): kanji đơn trước chỉ chữ; sau = "HÁN VIỆT: nghĩa" (.anki-hvmean, không có hv thì chỉ nghĩa) / "On: … / Kun: …" (.anki-onkun) / tối đa `MAX_COMPOUNDS` = 4 (đầu js/decks.js) từ ghép "学生(がくせい), …" (.anki-comps; lấy từ kanji[].w hoặc cột compounds). Từ ghép jp2vi: trước chỉ từ; sau = cách đọc, nghĩa, dòng Hán Việt tách theo chữ "大 (ĐẠI) + 学 (HỌC)" (`JPDDecks.splitHanViet`: số chữ kanji theo code point = số âm tách theo khoảng trắng thì ghép đôi, không thì hiện cả hv; không có hv thì không có dòng) + tag. Từ ghép vi2jp: trước = khối Việt (như cũ), sau = từ + cách đọc + dòng Hán Việt + tag. Từ ghép đã là thẻ riêng (C|…, 2 chiều) từ Prompt 1; ID không đổi.
- Deck N5–N1 (Prompt 2): 10 deck `n5-kotoba` … `n1-kanji` đọc `data/jlpt/<id>.csv` (chỉ 10 tên này, ghép từ hằng số `CSV_FILES`; file `_mau-*.csv` không bao giờ được tải). Định dạng + prompt mẫu: tools/CSV-FORMAT.md. Đọc CSV: js/csv.js (`JPDCSV.rows`). Kiểm tra + dựng thẻ từ hàng đã đọc: `JPDDecks.buildFromRows(decl, kind, rows, senses)` → {cards, warnings:[{line, text, level}], report} (dùng lại cho deck "Của tôi"). Deck `lazy: true`: anki.js tải theo yêu cầu, tuần tự từng file (mở deck thì deck đó lên đầu hàng; #/anki tải nền), cache trong bộ nhớ trang. Trạng thái: file: → needs-http (không fetch), 404 → empty, lỗi mạng → offline, sai định dạng → error. Trang deck có nút "n cảnh báo dữ liệu" (aria-expanded, tối đa 200 dòng).
- 5 file `data/jlpt/n[1-5]-kanji.csv` tạo từ PDF DORA (KANJI_Nx + TỪ VỰNG ĐI KÈM KANJI Nx); báo cáo nghi ngờ, KUN bị cắt, Hán Việt từ ghép: `tools/csv-report-nx.txt`. Âm ON trong PDF in bằng hiragana, giữ nguyên.
- Thử deck CSV: `node tools/serve.js --port 8080 [--base /jpd/] [--map /data/jlpt/n5-kotoba.csv=data/jlpt/_mau-kotoba.csv] [--log req.txt]`. Test: `node tools/csv-test.js`.

- Prompt 4:
  - #/anki: nhóm theo thứ tự đăng ký, "Của tôi" luôn đứng sau "JLPT N5–N1" (kể cả chưa có deck). Nhóm JLPT dùng lưới riêng `.anki-grid2` (`repeat(2, minmax(0, 1fr))`, dưới 640px 1 cột; trái Kotoba, phải Kanji, hàng N5 → N1 theo thứ tự đăng ký). `GROUP_CLASS` ở đầu js/anki.js.
  - Deck "Của tôi": `#/anki/create`, `#/anki/<my-id>/edit` (thay CSV). Khóa `jpd.srs.mydecks.v1` = `{version:1, decks:[{id, name, kind, csv, createdAt}]}` (lưu text CSV gốc, dựng lại thẻ mỗi lần tải; ID thẻ theo nội dung nên đổi tên/thay CSV giữ tiến độ, xóa deck không xóa tiến độ). id `my-<base36 thời gian>`. Giới hạn 1,5 MB/deck, 4 MB tổng (`JPDDecks.my`: parse, decl, validate, checkLimits, merge, conflicts). Khóa hỏng → không ghi đè, báo trên #/anki.
  - Sao lưu: thêm trường `mydecks` ({version:1, decks}) vào file version 1 (srs.js bỏ qua trường lạ, nên file mới vẫn đọc được ở bản cũ; file cũ không có mydecks vẫn nhập). Nhập: kiểm tra cả mydecks trước khi ghi (`window.AnkiBackup.parse`); trùng id khác nội dung → chọn "Giữ cả hai" (đổi id deck nhập, mặc định) hoặc "Ghi đè deck trùng"; không bao giờ xóa deck đang có.
  - Sách xanh 中級: `data/chukyu/l01–l20.js` (danh sách ことば + kanji/読める từ 漢字たまご 中級, 699 chữ; không nghĩa/Hán Việt/ngữ pháp — sách không in), deck `chukyu-kotoba` (thẻ không nghĩa chỉ 1 chiều Nhật → Việt: `oneWayIfNoMeaning`; mặt sau ghi "Sách không in nghĩa cho từ này."), `chukyu-kanji` (699 kanji đơn + từ ghép/読める, từ ghép 1 chiều). Chi tiết + NGHI NGỜ: tools/blue-check.md.
  - Somatome: `data/jlpt/somatome-n3-kanji.csv` (từ file xlsx, nghĩa trống) → deck `somatome-n3-kanji` nhóm "Somatome" (`meaningOptional`: không cảnh báo thiếu nghĩa; dòng Hán Việt/nghĩa trống thì bỏ). Báo cáo: tools/csv-report-somatome-n3.txt.
  - Từ ghép kanji đơn: `<ul class="anki-comps">`, mỗi từ một `<li>` "留学(りゅうがく)".
  - Nhật ký sự cố/quyết định: tools/run-log.md.

- Lần 4 (B) — thẻ kanji: mỗi chữ 2 thẻ. Thẻ A `H|chữ|k2m` (GIỮ ID + tiến độ): trước chữ; sau "On / Kun" + "HÁN VIỆT — nghĩa". Thẻ B `H|chữ|m2k` (ID MỚI, chung anh em `sib` với A nên không ra cùng ngày): trước "On / Kun" + "HÁN VIỆT — nghĩa"; sau chữ; chỉ sinh khi chữ có hv hoặc nghĩa. Không hiện từ ghép trên thẻ chữ. Từ ghép (w[], yomeru 読める, cột compounds CSV): một thẻ `C|từ|đọc|jp2vi` (GIỮ ID cũ): trước từ; sau cách đọc + "HÁN VIỆT — nghĩa" (thiếu nghĩa + `oneWayIfNoMeaning` thì không sinh). **Đổi ID**: chiều Việt → Nhật của từ ghép (`C|…|vi2jp`) không còn sinh ở deck kanji; thay bằng thẻ B theo chữ (không dùng lại được ID vì khác đơn vị: từ ghép ≠ chữ). Tiến độ cũ của `C|…|vi2jp` vẫn nằm trong `jpd.srs.v1` (không xóa), chỉ không còn thẻ dùng. Deck kotoba không đổi.
- Lần 4 (B) — danh sách thẻ `#/anki/<deck>/list` (nút "Xem danh sách" ở danh sách deck và trang deck): tìm (chữ, cách đọc, nghĩa, Hán Việt; không phân biệt hoa/thường, gõ không dấu vẫn khớp), lọc trạng thái (Tất cả, Mới, Đang học, Ôn, Đến hạn, Đã bỏ) và loại thẻ (kanji: Kanji A, Kanji B, Từ ghép; kotoba: Nhật → Việt, Việt → Nhật). Chỉ xem. Vẽ 150 dòng/đợt. Logic lọc thuần ở `JPDDecks.listFilter / cardStatus / cardKind` (test trong srs-test).

### Cách thêm deck
1. Khai báo: `JPDDecks.register({id, label, group, kind: 'kotoba'|'kanji', filters: {lessons: <book id>|null, kata: bool}, sensesScope, source})` (trong decks.js hoặc file nạp sau decks.js, trước anki.js). Không sửa lõi.
2. `source(env, done)` (có thể bất đồng bộ) gọi `done({cards, warnings, status, message, report})`, status `'ok' | 'empty' | 'error' | 'offline' | 'needs-http'`. env = `{books, loadLessons, senses}`. Lỗi ném ra trong source được JPDDecks.load đổi thành 'error'; danh sách deck vẫn hiện bình thường.
3. Dựng thẻ: chuẩn hóa mỗi mục nguồn thành `{type:'V'|'C', w, k, m, hv, vt, lesson, tag?, note?, line?}` hoặc `{type:'H', c, on, kun, hv, m, lesson}` rồi gọi hàm chung `JPDDecks.buildCards(decl, items, senses)` (ID, gộp/tách senses, 2 chiều, báo cáo). Nguồn dạng bảng (CSV, "Của tôi"): gọi `JPDDecks.buildFromRows`. Mặt thẻ: `JPDDecks.buildFace(card)` + anki.js render. Deck cần tải file riêng: khai báo `lazy: true`, `joinChars: true` (kanji trùng nghĩa khác thì gộp " / ").
4. Từ nhiều nghĩa của deck mới: thêm vào data/anki-senses.js với `scope` = sensesScope của deck.

- Thống kê tiến độ (trang deck `#/anki/<deck>`): `SRS.stats(cards, progress, now)` (thuần, test trong tools/srs-test.js nhóm 'stats') → {total, lessons, forecast}. 3 nhóm không chồng nhau: Mới (chưa có bản ghi) · Đang học (learn/relearn, hoặc review có `iv` < `C.SOLID_IV` = 21) · Vững (review, `iv` >= 21); thẻ đã bỏ đếm riêng (`total.susp`). Thanh theo bài nằm trong chip lọc "Bài N" (thẻ nhiều bài tính vào bài đầu tiên); deck không có bài (JLPT, Somatome) không có chip nên không có thanh này. Lịch 7 ngày: `forecast[i]` = thẻ review đến hạn sau i ngày, i = 0 gồm cả quá hạn, chưa tính thẻ mới/thẻ đang học/giới hạn ôn; nhãn thứ trong tuần tính theo ngày bắt đầu lúc 5:00. Đổi ngưỡng Vững chỉ cần sửa `C.SOLID_IV`; đổi tên nhãn ở `SEG` (js/anki.js). Chưa có lịch sử theo ngày (chuỗi ngày/biểu đồ): `progress.days` chỉ giữ ngày hôm nay.
- Từ thêm vào deck có sẵn (panel "Thêm từ vào deck này" ở trang deck sách/JLPT/Somatome, không có ở deck "Của tôi"): khóa `jpd.srs.extras.v1` = `{version:1, decks:{<deckId>:[{w,k,m,hv,vt}]}}`, tối đa 500 từ/deck (`EXTRA_MAX`). `JPDDecks.buildExtras(decl, list, senses)` dựng thẻ: deck kotoba → thẻ V 2 chiều (ghi chú "Từ thêm"), deck kanji → một chữ đơn: thẻ H A/B (katakana = On, còn lại = Kun); nhiều chữ: thẻ C từ ghép 1 chiều (tag "từ thêm"), mọi thẻ có `extra:true`. js/anki.js `applyExtras(id)` ghép vào `res.cards` = thẻ thêm + `res.base` (thẻ gốc), nên thẻ thêm đứng ĐẦU hàng thẻ mới; thẻ thêm trùng ID với thẻ có sẵn thì bỏ. ID theo nội dung nên xóa/đổi từ không mất tiến độ, và từ trùng với deck khác dùng chung tiến độ (form báo "cũng có ở …"). Từ có kanji bắt buộc có cách đọc. Ô nhập deck kanji: Kanji (bắt buộc có chữ kanji), Cách đọc; deck kotoba: Kanji (tùy chọn), Kotoba (kana). Lọc theo bài (chip "Bài N") loại thẻ thêm vì chúng chỉ thuộc deck. Sao lưu: trường `extras` trong file (nhập luôn là gộp, không xóa từ đang có). Chỉ lưu ở trình duyệt này; muốn từ vào dữ liệu gốc (đồng bộ máy khác) thì đưa vào data/*.js hoặc CSV. Test: nhóm 'từ thêm vào deck có sẵn' trong tools/srs-test.js.

## Đề kiểm tra (làm cho mỗi unit)
- Làm RIÊNG 2 bài: **từ vựng 30 câu** và **ngữ pháp 30 câu**, không gộp. Điểm mặc định 1 điểm/câu (tổng 30), chưa chốt cách khác.
- Theo dạng đề mẫu của trường:
  - Từ vựng (ことばテスト): nhìn hình/nghĩa viết từ; chọn từ trong khung điền câu; đọc (hiragana ↔ kanji).
  - Ngữ pháp (文法テスト): chọn đáp án đúng; viết lại từ theo dạng cho sẵn; chọn từ trong khung rồi chia dạng.
- App đã tách 2 đề (xem Cấu trúc data). Câu nhìn hình dùng `pic` (emoji hoặc mô tả ngắn).

## Tình trạng
- Đã sửa trên máy (cần người dùng push nếu chưa): flashcard kanji Hán Việt/Việt, sửa lỗi lộ nghĩa khi lật, ngữ pháp shochukyu bài 01 (9 mục + romaji), giao diện trang ngữ pháp mới. Các phần giao diện chưa được mở trang kiểm tra.
- Đã làm (session 2): tách đề từ vựng / ngữ pháp (`js/quiz.js`, `css/style.css`); sửa lỗi mở link trực tiếp bài sách vàng bị đá về trang chủ (`js/data.js`). Đã chạy thử trên trình duyệt ảo.
- Đã làm (session 3): nhập lại từ vựng sách vàng bài 5–15 theo ảnh ことば; thêm `hv` cho toàn bộ từ ghép kanji sách đỏ bài 1–15.
- Đã làm (session 3): ngữ pháp sách vàng bài 3–15 theo trang 文型 cuối sách (mẫu 22–121); 5 đề từ vựng + 5 đề ngữ pháp (30 câu/đề) cho bài 3–15.
- Đã làm (session 3): kanji sách vàng bài 5–15 (chữ số 45–164, theo số in trên trang; bỏ 55–58 心主糸刀 thuộc trang 漢字のパーツ, chưa rõ bài). Phân bài: 5:45–54, 6:59–68, 7:69–79, 8:80–89, 9:90–100, 10:101–111, 11:112–121, 12:122–131, 13:132–141, 14:142–152, 15:153–164.
- Chưa làm: đề kiểm tra sách vàng bài 1–2; kanji sách vàng bài 1–4 và số 55–58; nhập ảnh các unit còn lại.
- Đã làm (Prompt 4): lưới JLPT 2 cột; deck "Của tôi" + sao lưu mở rộng; sách xanh (ことば 20 bài, 1711 từ, chưa có nghĩa); deck Somatome N3; từ ghép mỗi dòng một từ. Chưa làm: nghĩa/Hán Việt sách xanh và kanji sách xanh (cần nguồn), 9 kanji 第10課② (scan thiếu trang), deck N5–N1 Kotoba (chưa có CSV), nhãn "Sách vàng" hiện sai cho sách xanh ở thanh tiêu đề bài (js/app.js `bookLabel`, không thuộc phạm vi được sửa).
- Đã làm (Lần 4, prompt A/B/C):
  - A: nhãn sách theo tone (Sách đỏ/vàng/xanh, js/app.js); 8 chữ 見て、わかる sách vàng bài 2–4 chuyển sang `yomeru`; bổ sung âm On/Kun bài 1–4; `hv` cho từ ghép sách vàng bài 1–4; xóa 5 câu trCheck ở l09 (mã băm order-check mới 5b08293f…1192).
  - B: thẻ Kanji A (chữ → nghĩa) / B (nghĩa → chữ) thay cho thẻ từ ghép Việt → Nhật; trang danh sách thẻ `#/anki/<deck>/list`.
  - C: sách xanh 20 bài — nghĩa/Hán Việt/nhóm động từ do AI điền (`aiCheck`), cách đọc thêm (`kCheck`, 153 từ). ID thẻ của 153 từ kCheck đổi vì có cách đọc (tiến độ cũ của các thẻ đó không gắn sang).
- Chưa làm: sách xanh ngữ pháp + đề, người kiểm tra mục `aiCheck`; 9 kanji 第10課②; deck JLPT Kotoba N5–N1 (chưa có CSV); đề kiểm tra sách vàng bài 1–2.
