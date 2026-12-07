# Định dạng CSV cho deck Ôn Anki N5–N1

App chỉ đọc đúng 10 file sau (tên khác, kể cả file bắt đầu bằng `_`, không bao giờ được tải):

```
data/jlpt/n5-kotoba.csv  data/jlpt/n4-kotoba.csv  data/jlpt/n3-kotoba.csv  data/jlpt/n2-kotoba.csv  data/jlpt/n1-kotoba.csv
data/jlpt/n5-kanji.csv   data/jlpt/n4-kanji.csv   data/jlpt/n3-kanji.csv   data/jlpt/n2-kanji.csv   data/jlpt/n1-kanji.csv
```

Chưa có file thì deck hiện "chưa có dữ liệu". Deck N5–N1 cần mở qua http (GitHub Pages hoặc `node tools/serve.js`); mở thẳng `index.html` (file://) thì deck hiện "Cần mở qua GitHub Pages để dùng deck N5-N1", các deck Sách đỏ/vàng vẫn chạy.

File mẫu: `data/jlpt/_mau-kotoba.csv`, `data/jlpt/_mau-kanji.csv` (không được app tải; copy và đổi tên thành `n5-kotoba.csv`… để dùng).

## Quy tắc chung

- Mã hóa UTF-8 (có hoặc không có BOM). Xuống dòng CRLF hoặc LF đều được.
- Dòng đầu là tiêu đề. Tên cột không phân biệt hoa thường, khoảng trắng bị bỏ (`Word`, ` WORD ` đều là `word`). Cột thừa bị bỏ qua. Thứ tự cột tùy ý.
- Dấu phân cách tự nhận từ dòng tiêu đề: dấu phẩy `,`, chấm phẩy `;` (Excel máy Việt hay xuất kiểu này) hoặc tab.
- Trường có dấu phân cách, xuống dòng hoặc dấu `"` thì đặt trong ngoặc kép; dấu `"` bên trong viết thành `""`.
- Dòng trống bị bỏ qua (không tính là mục).
- Thẻ mới xuất hiện theo thứ tự dòng trong file.
- Thiếu cột bắt buộc → deck báo "Lỗi định dạng: thiếu cột bắt buộc: …" (app không hỏng, các deck khác vẫn chạy).

## Kotoba: `nX-kotoba.csv`

| Cột | Bắt buộc | Nội dung |
|---|---|---|
| `word` | có | Từ. Từ có kanji thì PHẢI ghi bằng kanji (学校, 食べる). Có thể có （お）, （する）, ～ như data sách. |
| `reading` | không | Cách đọc bằng kana (がっこう). Để TRỐNG nếu từ chỉ gồm kana (ありがとう, テレビ). |
| `meaning` | có | Nghĩa tiếng Việt. Có thể kèm câu ví dụ dạng `Nghĩa (câu JP。— dịch)`: câu ví dụ chỉ hiện ở mặt sau/mặt Nhật, không lộ ở mặt Việt. |
| `hanviet` | không | Âm Hán Việt VIẾT HOA, chỉ cho từ có kanji (HỌC HIỆU). Có thì thẻ hiện nhãn "Âm Hán Việt" + "Nghĩa tiếng Việt". |
| `vt` | không | Nhóm động từ: `I`, `II` hoặc `III` (kể cả danh từ + する, xem NOTES.md). Thẻ ghi "Động từ nhóm …" ở phía nghĩa. |
| `note` | không | Ghi chú, hiện ở mặt sau. |

```csv
word,reading,meaning,hanviet,vt,note
学校,がっこう,Trường học,HỌC HIỆU,,
ありがとう,,Cảm ơn,,,
テレビ,,"Television (Ti vi, TV)",,,
食べる,たべる,Ăn,THỰC,II,
迷う,まよう,"Lạc (道に迷う。— Lạc đường.)",MÊ,I,
```

## Kanji: `nX-kanji.csv`

| Cột | Bắt buộc | Nội dung |
|---|---|---|
| `char` | có | Đúng MỘT chữ kanji (chữ ngoài BMP như 𠮟 vẫn tính là 1). |
| `on` | không | Âm On (katakana), nhiều âm cách nhau bằng 、 (ニチ、ジツ). |
| `kun` | không | Âm Kun (hiragana, okurigana sau dấu ・), cách nhau bằng 、 (ひ、か / しか・る). |
| `hanviet` | không | Âm Hán Việt VIẾT HOA (NHẬT). |
| `meaning` | có | Nghĩa tiếng Việt. |
| `compounds` | không | Từ ghép, cách nhau bằng ` // `; mỗi từ `word|reading|meaning|hanviet` (hanviet có thể bỏ). |

```csv
char,on,kun,hanviet,meaning,compounds
日,ニチ、ジツ,ひ、か,NHẬT,"mặt trời, ngày",日本|にほん|Nhật Bản|NHẬT BẢN // 毎日|まいにち|mỗi ngày|MỖI NHẬT
𠮟,シツ,しか・る,SẤT,mắng,𠮟る|しかる|mắng
```

Thẻ: kanji đơn 1 chiều (mặt trước chỉ chữ; mặt sau ON ・ KUN + Âm Hán Việt + nghĩa); mỗi từ ghép 2 chiều.

## Cảnh báo (không chặn, xem ở trang deck: "n cảnh báo dữ liệu")

- thiếu `word` / `char` → dòng bị bỏ qua (có ghi lại); thiếu `meaning` → vẫn tạo thẻ, có cảnh báo;
- `reading` có nhưng `word` chỉ gồm kana và khác `reading` (có thể quên ghi kanji);
- từ có kanji mà thiếu `hanviet` (mức nhẹ: có từ không có Hán Việt);
- `vt` khác I/II/III (bị bỏ qua);
- `char` không đúng 1 chữ; `compounds` sai cú pháp (từ ghép đó bị bỏ);
- trùng thẻ trong cùng file: cùng nghĩa thì gộp ("trùng dòng 5, đã gộp"), khác nghĩa thì gộp nghĩa bằng " / " và cảnh báo.

Mỗi dòng dữ liệu hoặc thành thẻ, hoặc có một dòng cảnh báo giải thích. Tiến độ dùng chung theo ID với deck Sách đỏ/vàng cùng loại: từ đã học ở Sách đỏ Kotoba (cùng từ + cách đọc) không còn là thẻ mới ở N5 Kotoba.

Kiểm tra file trước khi đưa lên: copy vào `data/jlpt/`, chạy `node tools/serve.js`, mở `http://localhost:8080/index.html#/anki`, mở deck và xem danh sách cảnh báo.

## Prompt mẫu để nhờ AI chuyển tài liệu sang đúng định dạng

> Chuyển danh sách từ vựng dưới đây thành file CSV UTF-8 cho app học tiếng Nhật, đúng định dạng sau, không thêm giải thích.
> Dòng tiêu đề: `word,reading,meaning,hanviet,vt,note`
> - word: từ tiếng Nhật; từ có kanji thì BẮT BUỘC ghi bằng kanji; giữ （する） nếu là danh từ + する.
> - reading: cách đọc bằng hiragana/katakana; để trống nếu word chỉ gồm kana.
> - meaning: nghĩa tiếng Việt ngắn gọn, tự nhiên (dịch lại theo ngữ cảnh, không chép máy móc). Nếu có câu ví dụ, viết dạng `Nghĩa (câu tiếng Nhật。— bản dịch)`.
> - hanviet: âm Hán Việt VIẾT HOA, chỉ cho từ có kanji; không chắc thì để trống.
> - vt: nhóm động từ I, II hoặc III (danh từ + する là III); không phải động từ thì để trống.
> - note: để trống.
> Trường nào có dấu phẩy hoặc xuống dòng thì đặt trong ngoặc kép, dấu " bên trong viết thành "". Không bỏ dòng nào; giữ đúng thứ tự gốc. Tài liệu:
> (dán danh sách vào đây)

Với kanji, đổi tiêu đề thành `char,on,kun,hanviet,meaning,compounds` và mô tả: on = âm On bằng katakana cách nhau 、; kun = âm Kun bằng hiragana, okurigana sau ・, cách nhau 、; compounds = các từ ghép cách nhau ` // `, mỗi từ `word|reading|meaning|hanviet`.
