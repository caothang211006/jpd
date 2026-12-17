# Run-log Prompt 4

## Nguồn sách xanh (Phần C)
1. `できる中級青本冊スキャンv2.pdf`: 155 trang đôi, ảnh scan (nền màu 2149x1517 + lớp chữ đen trắng CCITT), không có lớp text.
2. Mục lục (trang đôi 1): 20 課, trang bắt đầu 15, 27, 39, 51, 63, 75, 87, 101, 115, 129, 143, 157, 171, 183, 195, 207, 223, 235, 247, 261.
3. Mỗi bài có trang できる！ cuối bài với khung **ことば** (nhóm 話してみよう, ①–⑤): từ + furigana nhỏ.
4. Danh sách ことば KHÔNG có nghĩa tiếng Việt, Hán Việt; sách không có danh sách kanji theo bài.
5. Tìm trang できる！ bằng tesseract (đầu trang), rồi render lớp chữ ở 3,7x, cắt từ thanh ことば xuống.
6. Tesseract đọc furigana sai nhiều → chép tay từ ảnh, từng bài (20 lô), `node --check` từng file.
7. Kết quả: 1711 từ / 20 bài; 152 từ thiếu cách đọc (sách không in đủ furigana) → để trống, NGHI NGỜ (tools/blue-check.md).
8. (Chạy lại) Zip `漢字たまご 中級` (2 PDF scan 108 + 103 trang đôi, 26 mp3) là giáo trình kanji đi kèm できる日本語 中級: 20 課 cùng chủ đề sách xanh (課1 交流会/天気, 課2 mua sắm, 課5 thiên tai…) → dùng làm kanji sách xanh, ghép theo số 課. mp3 không dùng.

## Sự cố / lựa chọn
| Phần/bước | Sự cố | Lựa chọn | Lý do |
|---|---|---|---|
| A | Thẻ "chưa có dữ liệu" (N5–N1 Kotoba) đứng cùng hàng với thẻ Kanji có số liệu | Giữ cao bằng nhau theo hàng; chỉ thu padding/chữ của thẻ trống | Yêu cầu "cùng hàng cao bằng nhau" ưu tiên; thẻ trống cùng hàng với thẻ trống thì gọn |
| B | srs.js (không được sửa) từ chối file sao lưu version > 1 | Giữ `version: 1`, thêm trường `mydecks: {version: 1, decks}` | File mới vẫn nhập được ở bản cũ (trường lạ bị bỏ qua); file cũ vẫn nhập được ở bản mới |
| B | Xóa deck "Của tôi" | Không xóa tiến độ, chỉ xóa bộ lọc của deck đó | Theo yêu cầu; tiến độ dùng chung theo ID thẻ |
| C | Sách không in nghĩa / Hán Việt / ngữ pháp | BỎ QUA: `m: ''`, không `hv`, `grammar: []` | Không bịa dữ liệu |
| C (chạy lại) | Kanji sách xanh lấy từ 漢字たまご 中級: 699 chữ, 2109 từ ghép, 95 từ 読める; sách kanji cũng không in nghĩa/Hán Việt | `m: ''`, `vi: ''`; thẻ từ ghép 1 chiều (`oneWayIfNoMeaning` cho cả `chukyu-kanji`), mặt sau ghi "Sách không in nghĩa cho từ này." | Không bịa dữ liệu; ID theo mẫu chung (H|chữ|k2m, C|từ|đọc) |
| C (chạy lại) | Bản scan 漢字たまご 中級1 thiếu 2 trang 172–173 (第10課②, chữ số 331–339) | BỎ QUA 9 chữ đó | Không có ảnh nguồn |
| C (chạy lại) | 読み方: sách in On katakana, Kun hiragana có gạch "なが-れる" | On = token katakana, Kun = token hiragana, "-" → "・" (như sách đỏ/vàng), giữ thứ tự sách, nối "、" | Theo định dạng data hiện có |
| C (chạy lại) | 10 âm có dấu `*` (âm đặc biệt): B1 谷: や*, B1 辺: なべ*, B1 達: タチ*, B3 経: た-つ*, B4 等: など*, B9 羽: わ*, B12 腹: なか*, B17 版: バン*, B17 御: お*, B20 貯: た-める* | Bỏ `*`, giữ âm, NGHI NGỜ | `*` là ký hiệu sách |
| C (chạy lại) | 13 từ trong ngoặc < > (đọc đặc biệt): B3 相撲(すもう), B4 二十歳(はたち), B5 手伝う(てつだう), B6 真面目(まじめ), B8 迷子(まいご), B10 景色(けしき), B10 紅葉(もみじ), B10 美味しい(おいしい), B11 果物(くだもの), B12 息子(むすこ), B12 木綿(もめん), B14 最寄り(もより), B19 浮気(うわき) | Bỏ < >, giữ cách đọc sách in | — |
| C (chạy lại) | 6 từ có 2 cách đọc "／": B1 末: すえ／まつ, B5 その他: そのた／そのほか, B9 3羽: 3わ／3ば, B9 6羽: 6わ／6ば, B14 依存: いぞん／いそん, B18 球: きゅう／たま | Giữ nguyên "／" trong k | Không chọn thay sách |
| C | Thẻ Kotoba không nghĩa thì chiều Việt → Nhật vô nghĩa | Deck sách xanh chỉ tạo thẻ jp2vi khi không có nghĩa (`oneWayIfNoMeaning`), mặt sau ghi "Sách không in nghĩa cho từ này." | Không đổi ID (vẫn `V|nw|nr|jp2vi`); thêm nghĩa sau này sẽ tự có thẻ vi2jp |
| C | Từ có chữ Hán không được in furigana (VD 作る, 定員) | `k: ''`, NGHI NGỜ (152 mục) | Không suy cách đọc |
| C | Dấu `*` sau 9 từ (擦る*, …) | Bỏ `*` khỏi `w`, liệt kê trong blue-check.md | `*` là ký hiệu của sách, không thuộc từ |
| C | Tiêu đề tiếng Việt của 20 bài cho manifest | Dịch tiêu đề bài (chỉ tiêu đề, không phải dữ liệu từ vựng) | manifest cần `vi`; ghi rõ trong manifest |
| C | js/app.js `bookLabel`/`bookShort` coi mọi sách không đỏ là "Sách vàng" | Không sửa (app.js ngoài phạm vi được sửa); thanh tiêu đề bài sách xanh ghi "Sách vàng · Bài n" | Ghi vào NOTES.md "Chưa làm" |
| C | flash.js / quiz.js dùng `vocab` của bài: thẻ/câu sách xanh không có nghĩa | Không sửa (không được đụng flash.js, quiz.js) | Sách xanh đủ đáp án chỉ khi có nguồn nghĩa |
| C | 1 mục trùng ID giữa các bài sách xanh | buildCards gộp như sách đỏ/vàng (1711 từ → 1710 thẻ) | Quy tắc chung |
| D | Nguồn Somatome là file xlsx (không phải PDF) có cột Kun chứa chữ Latin | Ô đó để trống + NGHI NGỜ (xem csv-report-somatome-n3.txt) | Không đoán |
| E | On của Somatome còn hiragana | 0 ô cần đổi (đã là katakana); 留 "リュウ、ル": ル chỉ có trong 留守 → NGHI NGỜ, giữ nguyên | Theo yêu cầu |
| E | Đếm ô `on` có hiragana ở N5–N1 (không sửa) | n5 240/240, n4 400/402, n3 384/384, n2 595/597, n1 511/606 | PDF DORA in âm ON bằng hiragana (Prompt 3) |
| Kiểm tra | Không có puppeteer-core / Chrome thật trong môi trường | Dùng Playwright Chromium có sẵn | Kết quả ghi "Chromium (Playwright)"; puppeteer-core: chưa kiểm tra |
| Kiểm tra | 404 khi mở #/anki qua http | Đúng như cũ: 5 file nX-kotoba.csv chưa có → "chưa có dữ liệu" | Không phải lỗi mới |
| C (chạy lại) | Kiểm tra lại sau khi thêm kanji | node --check 20 file, srs-test 238/238, csv-test 21/21, order-check = H0, ID thẻ cũ trước = sau (20312) | — |
| C (chạy lại) | Màn ôn Anki ghi "Sách vàng · Bài n" cho thẻ sách xanh (bookLabel của app.js) | js/anki.js `lessonText` ghi "Sách xanh" khi tone = blue; thanh tiêu đề trang bài (app.js) vẫn sai | app.js ngoài phạm vi được sửa |

## Lần 4 (prompt A/B/C)

| Giai đoạn | Việc | Kết quả |
|---|---|---|
| A | A1 bookLabel/bookShort theo tone (red/gold/blue); anki.js dùng lại bookLabel | xong |
| A | A2 8 chữ 見て、わかる → yomeru; manifest kanji 2: 16→13, 3: 18→16, 4: 20→17; xóa SEE_ONLY | xong |
| A | A3 9 chữ bổ sung âm | xong |
| A | A4 hv cho 132 lượt từ ghép bài 1–4 (6 nghi ngờ, data-fixes.md) | xong |
| A | A5 xóa 5 câu l09; mã băm mới 5b08293f…1192 (chỉ 5 đề l09 đổi) | xong |
| A | A6 README/NOTES "Tình trạng" | làm cuối, sau C |

GIAI ĐOẠN A XONG

| Giai đoạn | Việc | Kết quả |
|---|---|---|
| B | B1–B3 thẻ A (ID giữ) + thẻ B `H|chữ|m2k` (ID mới), "HÁN VIỆT — nghĩa", không "—" lẻ, không từ ghép trên thẻ chữ | xong |
| B | B4 từ ghép 1 thẻ `C|…|jp2vi` (ID giữ); bỏ `C|…|vi2jp` ở deck kanji (đổi ID, ghi NOTES) | xong |
| B | B5 `#/anki/<deck>/list` | xong |
| B | B6 srs-test 259/259 (261/261 với ANKI_IDS_BEFORE) | xong |
| B | B7 Chromium: ôn thẻ A, B, từ ghép (sách đỏ), danh sách: tìm 日, lọc Mới, mở rộng dòng, 390 px không tràn | xong |
| B | số thẻ shokyu-kanji | 1208 -> 1207 |
| B | số thẻ shochukyu-kanji | 1031 -> 767 |
| B | số thẻ chukyu-kanji | 2730 -> 699 |
| B | số thẻ n5-kanji | 2134 -> 1427 |
| B | số thẻ n4-kanji | 3442 -> 2324 |
| B | số thẻ n3-kanji | 3110 -> 2131 |
| B | số thẻ n2-kanji | 3345 -> 2568 |
| B | số thẻ n1-kanji | 2550 -> 2184 |
| B | số thẻ somatome-n3-kanji | 1709 -> 1336 |

GIAI ĐOẠN B XONG

## Sách xanh dịch AI

| Bài | Số mục | aiCheck | kCheck | vtCheck | Nghi ngờ |
|---|---|---|---|---|---|
| 1 | 218 | 218 | 10 | 0 | 4 |
| 2 | 200 | 200 | 10 | 0 | 7 |
| 3 | 192 | 192 | 5 | 0 | 0 |
| 4 | 211 | 211 | 8 | 0 | 2 |
| 5 | 238 | 238 | 9 | 0 | 1 |
| 6 | 234 | 234 | 5 | 0 | 2 |
| 7 | 217 | 217 | 5 | 0 | 4 |
| 8 | 202 | 202 | 9 | 0 | 5 |
| 9 | 222 | 222 | 8 | 0 | 3 |
| 10 | 213 | 213 | 11 | 0 | 4 |
| 11 | 277 | 277 | 13 | 0 | 5 |
| 12 | 228 | 228 | 5 | 0 | 3 |
| 13 | 234 | 234 | 5 | 0 | 3 |
| 14 | 219 | 219 | 5 | 0 | 4 |
| 15 | 215 | 215 | 5 | 0 | 0 |
| 16 | 283 | 283 | 14 | 0 | 3 |
| 17 | 209 | 209 | 6 | 0 | 3 |
| 18 | 228 | 228 | 5 | 0 | 1 |
| 19 | 323 | 323 | 7 | 0 | 2 |
| 20 | 251 | 251 | 8 | 0 | 2 |

Số mục = từ vựng + kanji + từ ghép + 読める của bài; mỗi bài đã chạy `node --check` sau khi ghi (đạt cả 20).
C4: sửa chú thích đầu 20 file data/chukyu (AI điền, cần kiểm tra). C5: tools/blue-check.md (bảng Lần 4 + mục nghi ngờ). C7: bỏ qua 9 chữ 第10課②.
Sửa thêm: lỗi đặt dấu Hán Việt khi tự chuẩn hoá (VD ĐỎAN → ĐOẢN, TÒAN → TOÀN; 177 chỗ, chỉ ở giá trị Lần 4 thêm).

| Deck | Trước Lần 4 | Sau B | Sau C |
|---|---|---|---|
| chukyu-kotoba | 1710 | 1710 | 3420 (1710 jp2vi + 1710 vi2jp) |
| chukyu-kanji | 2730 | 699 | 3429 (699 A + 699 B + 2031 từ ghép) |

C6: srs-test 264/264; Playwright #/l/chukyu-1/vocab, /flash, #/anki/chukyu-kotoba, #/anki/chukyu-kanji, #/anki/chukyu-kanji/list: có nghĩa, không còn "Sách không in nghĩa", 0 lỗi console.

GIAI ĐOẠN C XONG

A6: README.md + NOTES.md "Tình trạng" cập nhật (sau B và C).
