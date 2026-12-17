# Kiểm tra sách xanh (できる日本語 中級) — Prompt 4

Nguồn: `できる中級青本冊スキャンv2.pdf` (bản scan 155 trang đôi, không có lớp chữ).
Dữ liệu chép từ danh sách **ことば** ở trang できる！ cuối mỗi bài (trang sách 26, 38, 50, …, 276).
Chép tay từ ảnh render 3,7x (OCR tesseract sai nhiều với furigana nên không dùng).

- Sách **không in nghĩa tiếng Việt, Hán Việt, ngữ pháp hay danh sách kanji** → ở Prompt 4 để trống; **Lần 4: AI điền nghĩa/Hán Việt** (`aiCheck: true`, xem mục "Lần 4" bên dưới). `grammar: []` vẫn rỗng.
- Kanji (chạy lại): lấy từ **漢字たまご 中級** (giáo trình kanji đi kèm, cùng 20 課) → `kanji` + `yomeru` (mục 読める); chi tiết cuối file.
- `k` (cách đọc) chỉ ghi khi sách in furigana cho **mọi** chữ Hán của từ đầu mục (phần trong ngoặc là ví dụ, không tính). Thiếu → Prompt 4 để trống; Lần 4 AI thêm cách đọc với `kCheck: true`.
- `-する` → `（する）`, `(な)` → `（な）` như sách đỏ/vàng; `[教科名]` → `［教科名］`.
- Dấu `*` (từ tham khảo trong sách) bị bỏ khỏi `w`: B5 擦る*, B6 埋める*, B6 浮かべる*, B10 流れる*, B11 巡る*, B17 結ぶ*, B19 浮く*, B19 振る*, B19 触れる*.
- Nhóm `g`: ①…⑤ theo sách; `話してみよう` cho phần từ của mục 話してみよう.
- Deck Kanji sách xanh: 699 chữ từ 漢字たまご 中級, thẻ từ ghép 1 chiều (không có nghĩa).

| Bài | Tiêu đề | Số từ | NGHI NGỜ (thiếu cách đọc) |
|---|---|---|---|
| 1 | 新たな出会い | 79 | 10 |
| 2 | 楽しい食事・上手な買い物 | 74 | 10 |
| 3 | 時間を生かす | 53 | 5 |
| 4 | 地域を知って生活する | 59 | 8 |
| 5 | 緊急事態！ | 93 | 9 |
| 6 | 地図を広げる | 105 | 5 |
| 7 | 世代を超えた交流 | 73 | 5 |
| 8 | 気持ちを伝える | 72 | 9 |
| 9 | 言葉を楽しむ | 79 | 8 |
| 10 | 日本を旅する | 108 | 11 |
| 11 | ライフスタイル | 112 | 13 |
| 12 | 心と体の健康 | 80 | 5 |
| 13 | トレンドに乗ってつながる | 87 | 5 |
| 14 | カルチャーショック | 69 | 5 |
| 15 | 情報社会に生きる | 79 | 5 |
| 16 | 学校生活 | 119 | 14 |
| 17 | 働くということ | 55 | 6 |
| 18 | 地球に生きる | 74 | 5 |
| 19 | 科学の力 | 149 | 7 |
| 20 | 豊かさと幸せ | 92 | 7 |
| **Tổng** | | **1711** | **152** |

Thẻ Anki (sau Lần 4): Kotoba 3420 (1710 từ × 2 chiều Nhật ↔ Việt; 1 mục trùng ID giữa các bài được gộp), Kanji 3429 (699 kanji × 2 thẻ A/B + 2031 từ ghép/読める 1 chiều). Trước Lần 4: Kotoba 1710, Kanji 2730.

## Lần 4: nghĩa / Hán Việt do AI điền (cần người kiểm tra)

Sách xanh và 漢字たまご không in nghĩa tiếng Việt / Hán Việt. Ở Lần 4, AI điền toàn bộ: vocab `m`, `hv`, `vt`; kanji `m` ("HÁN VIỆT — nghĩa"); từ ghép và 読める `vi`, `hv`. Mọi mục AI điền có `aiCheck: true`. Quy tắc "không bịa" được bỏ qua RIÊNG cho sách xanh (ghi trong NOTES.md).

| Bài | Chủ đề | Từ vựng (aiCheck) | Kanji (aiCheck) | Từ ghép (aiCheck) | 読める (aiCheck) | kCheck | vtCheck |
|---|---|---|---|---|---|---|---|
| 1 | 新たな出会い | 79/79 | 36/36 | 93/93 | 10/10 | 10 | 0 |
| 2 | 楽しい食事・上手な買い物 | 74/74 | 36/36 | 87/87 | 3/3 | 10 | 0 |
| 3 | 時間を生かす | 53/53 | 36/36 | 101/101 | 2/2 | 5 | 0 |
| 4 | 地域を知って生活する | 59/59 | 36/36 | 111/111 | 5/5 | 8 | 0 |
| 5 | 緊急事態！ | 93/93 | 36/36 | 103/103 | 6/6 | 9 | 0 |
| 6 | 地図を広げる | 105/105 | 35/35 | 91/91 | 3/3 | 5 | 0 |
| 7 | 世代を超えた交流 | 73/73 | 35/35 | 105/105 | 4/4 | 5 | 0 |
| 8 | 気持ちを伝える | 72/72 | 36/36 | 90/90 | 4/4 | 9 | 0 |
| 9 | 言葉を楽しむ | 79/79 | 35/35 | 107/107 | 1/1 | 8 | 0 |
| 10 | 日本を旅する | 108/108 | 26/26 | 76/76 | 3/3 | 11 | 0 |
| 11 | ライフスタイル | 112/112 | 35/35 | 121/121 | 9/9 | 13 | 0 |
| 12 | 心と体の健康 | 80/80 | 36/36 | 101/101 | 11/11 | 5 | 0 |
| 13 | トレンドに乗ってつながる | 87/87 | 36/36 | 109/109 | 2/2 | 5 | 0 |
| 14 | カルチャーショック | 69/69 | 35/35 | 110/110 | 5/5 | 5 | 0 |
| 15 | 情報社会に生きる | 79/79 | 36/36 | 94/94 | 6/6 | 5 | 0 |
| 16 | 学校生活 | 119/119 | 35/35 | 123/123 | 6/6 | 14 | 0 |
| 17 | 働くということ | 55/55 | 34/34 | 115/115 | 5/5 | 6 | 0 |
| 18 | 地球に生きる | 74/74 | 35/35 | 116/116 | 3/3 | 5 | 0 |
| 19 | 科学の力 | 149/149 | 35/35 | 134/134 | 5/5 | 7 | 0 |
| 20 | 豊かさと幸せ | 92/92 | 35/35 | 122/122 | 2/2 | 8 | 0 |
| **Tổng** | | **1711** | **699** | **2109** | **95** | **153** | **0** |

- `kCheck: true`: từ có chữ Hán nhưng sách không in đủ furigana; AI thêm cách đọc `k` (trước đây để trống).
- `vtCheck`: 0 — nhóm động từ I/II/III đều xác định được theo quy tắc + danh sách ngoại lệ (帰る, 入る, 走る, 知る, 切る…).

### Mục nghi ngờ

| Bài | Mục | Giá trị AI điền | Lý do |
|---|---|---|---|
| 1 | Hán Việt 見込み | KIẾN NHẬP | đa âm 込:NHẬP/VÀO/VU |
| 1 | Hán Việt 行動（する） | HÀNH ĐỘNG | đa âm 行:HÀNH/HÀNG |
| 1 | Kanji 込 | NHẬP | đa âm 込:NHẬP/VÀO/VU |
| 1 | Kanji 末 | MẠT | đa âm 末:MẠT/MẠC |
| 2 | Hán Việt 比較（する） | TỶ GIẢO | đa âm 比:TỶ/TỈ |
| 2 | Hán Việt 駐車（する） | TRÚ XA | đa âm 駐:TRÚ/CHÚ |
| 2 | Hán Việt 期間 | KỲ GIAN | đa âm 期:KỲ/KÌ |
| 2 | Hán Việt 延期（する） | DIÊN KỲ | đa âm 期:KỲ/KÌ |
| 2 | Kanji 期 | KỲ | đa âm 期:KỲ/KÌ |
| 2 | Kanji 乳 | NHŨ | đa âm 乳:NHŨ/NHỦ |
| 2 | Kanji 比 | TỶ | đa âm 比:TỶ/TỈ |
| 4 | Hán Việt 寄る | KÝ | đa âm 寄:KÝ/KÍ |
| 4 | Hán Việt 使用（する） | SỬ DỤNG | đa âm 使:SỬ/SỨ |
| 5 | Hán Việt 飛び込む | PHI NHẬP | đa âm 込:NHẬP/VÀO/VU |
| 6 | Hán Việt 吹く | XÚY | đa âm 吹:XÚY/XUY |
| 6 | Kanji 駐 | TRÚ | đa âm 駐:TRÚ/CHÚ |
| 7 | Hán Việt 寄付（する） | KÝ PHÓ | đa âm 寄:KÝ/KÍ |
| 7 | Hán Việt 期待（する） | KỲ ĐÃI | đa âm 期:KỲ/KÌ |
| 7 | Hán Việt 親孝行（する） | THÂN HIẾU HÀNH | đa âm 行:HÀNH/HÀNG |
| 7 | Kanji 簡 | GIẢN | đa âm 簡:GIẢN/GIẢNG |
| 8 | Hán Việt ～末（来月末） | MẠT | đa âm 末:MẠT/MẠC |
| 8 | Hán Việt 落ち込む | LẠC NHẬP | đa âm 込:NHẬP/VÀO/VU |
| 8 | Kanji 祈 | KỲ | đa âm 祈:KỲ/KÌ |
| 8 | Kanji 皿 | MÃNH | đa âm 皿:MÃNH/MẢNH |
| 8 | Kanji 吹 | XÚY | đa âm 吹:XÚY/XUY |
| 9 | Hán Việt 込める | NHẬP | đa âm 込:NHẬP/VÀO/VU |
| 9 | Hán Việt 4こま漫画 | MẠN HỌA | đa âm 画:HỌA/HOẠCH |
| 9 | Hán Việt 使い分ける | SỬ PHÂN | đa âm 使:SỬ/SỨ |
| 10 | Hán Việt 歩行（する） | BỘ HÀNH | đa âm 行:HÀNH/HÀNG |
| 10 | Hán Việt 洗面台 | TẨY DIỆN ĐÀI | đa âm 洗:TẨY/TIỂN |
| 10 | Hán Việt 販売（する） | PHÁN MẠI | đa âm 販:PHÁN/PHIẾN |
| 10 | Hán Việt 旅行記 | LỮ HÀNH KÝ | đa âm 行:HÀNH/HÀNG |
| 11 | Hán Việt 使い道 | SỬ ĐẠO | đa âm 使:SỬ/SỨ |
| 11 | Hán Việt 実行（する） | THỰC HÀNH | đa âm 行:HÀNH/HÀNG |
| 11 | Hán Việt 気楽さ | KHÍ NHẠC | đa âm 楽:NHẠC/LẠC |
| 11 | Hán Việt 娯楽 | NGU NHẠC | đa âm 楽:NHẠC/LẠC |
| 11 | Hán Việt 打ち込む | ĐẢ NHẬP | đa âm 込:NHẬP/VÀO/VU |
| 12 | Hán Việt 激しい | KHÍCH | đa âm 激:KHÍCH/KÍCH |
| 12 | Hán Việt 時期 | THỜI KỲ | đa âm 期:KỲ/KÌ |
| 12 | Kanji 鼻 | TỊ | đa âm 鼻:TỊ/TỴ |
| 13 | Hán Việt 短期 | ĐOẢN KỲ | đa âm 期:KỲ/KÌ |
| 13 | Hán Việt 呼び込む | HÔ NHẬP | đa âm 込:NHẬP/VÀO/VU |
| 13 | Hán Việt 読み込む | ĐỘC NHẬP | đa âm 込:NHẬP/VÀO/VU |
| 14 | Hán Việt ～期（ハネムーン期） | KỲ | đa âm 期:KỲ/KÌ |
| 14 | Hán Việt 興奮（する） | HỨNG PHẤN | đa âm 興:HỨNG/HƯNG |
| 14 | Hán Việt 見聞き（する） | KIẾN VĂN | đa âm 聞:VĂN/VẤN |
| 14 | Kanji 寄 | KÝ | đa âm 寄:KÝ/KÍ |
| 16 | Hán Việt 祈願（する） | KỲ NGUYỆN | đa âm 祈:KỲ/KÌ |
| 16 | Hán Việt 年末年始 | NIÊN MẠT NIÊN THỦY | đa âm 末:MẠT/MẠC |
| 16 | Hán Việt 通行人 | THÔNG HÀNH NHÂN | đa âm 行:HÀNH/HÀNG |
| 17 | Hán Việt 画家 | HỌA GIA | đa âm 画:HỌA/HOẠCH |
| 17 | Hán Việt 取り寄せる | THỦ KÝ | đa âm 寄:KÝ/KÍ |
| 17 | Hán Việt 強み | CƯỜNG | đa âm 強:CƯỜNG/CƯỠNG |
| 18 | Hán Việt 追い込む | TRUY NHẬP | đa âm 込:NHẬP/VÀO/VU |
| 19 | Hán Việt 洗い物 | TẨY VẬT | đa âm 洗:TẨY/TIỂN |
| 19 | Hán Việt 使いこなす | SỬ | đa âm 使:SỬ/SỨ |
| 20 | Hán Việt 会長 | HỘI TRƯỞNG | đa âm 長:TRƯỞNG/TRƯỜNG |
| 20 | Hán Việt 泊まり込む | BẠC NHẬP | đa âm 込:NHẬP/VÀO/VU |
| 13 | Từ 短期 | ĐOẢN KỲ | đã sửa lỗi đặt dấu (ĐOẢN → ĐOẢN) khi chuẩn hoá |
| 14 | ばさっと / さっと / するっと / ぴかっと / しいんと | nghĩa tượng thanh | từ tượng thanh, nghĩa phụ thuộc ngữ cảnh bài đọc |
| 14 | 当たる（かごが棚に当たる） | Va vào, chạm | chọn nghĩa theo ví dụ trong ngoặc |
| 15 | 受験表 | Phiếu dự thi | sách in 表 (thường viết 受験票) |
| 16 | 現役 | Đương nhiệm; thi ngay năm tốt nghiệp | hai nghĩa, ngữ cảnh bài là thi đại học |
| 16 | 詰める | Nhồi, lấp kín; thu hẹp | không có ví dụ trong sách, nghĩa chung |
| 16 | 長年 | TRƯỜNG NIÊN | 長 đa âm TRƯỜNG/TRƯỞNG, chọn TRƯỜNG |
| 16 | 鉛筆 | DUYÊN BÚT | 鉛 = DUYÊN (bản tự động đề xuất DIÊN) |
| 17 | 販 / 販売 / 自動販売機 | PHÁN | theo cách các sách khác trong repo đang dùng (có tài liệu ghi PHIẾN) |
| 17 | 企画 | XÍ HOẠCH | 画 đa âm HỌA/HOẠCH |
| 19 | からむ / なじむ | Quấn vào, dính vào / Hòa hợp, quen | nghĩa phụ thuộc ngữ cảnh (bài nấu ăn) |
| 19 | 画期的 | HOẠCH KỲ ĐÍCH | 画 đa âm HỌA/HOẠCH |
| 20 | 叶える | HIỆP | 叶 không có trong bảng Hán Việt của repo; điền tay |
| 20 | 復興 | PHỤC HƯNG | 興 đa âm HỨNG/HƯNG |
| 20 | 決まる（髪型が決まる） | Vào nếp, đẹp | nghĩa khẩu ngữ |
| 1–20 | từ có 込 (～込む, 込める…) | NHẬP | 込 là quốc tự, không có Hán Việt chuẩn; dùng NHẬP theo quy ước repo |
| 1–20 | từ ghép chứa kana (～込む, 使いこなす…) | chỉ HV của phần kanji | hv chỉ ghi phần chữ Hán |

## Trống

- `grammar` rỗng ở 20 bài (không làm ngữ pháp/đề ở Lần 4).
- Không còn mục `m` / `vi` trống ở 1711 từ, 699 kanji, 2109 từ ghép, 95 読める (AI điền, xem trên).

## Kanji (漢字たまご 中級)

| Bài | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17 | 18 | 19 | 20 | Tổng |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Số chữ | 36 | 36 | 36 | 36 | 36 | 35 | 35 | 36 | 35 | 26 | 35 | 36 | 36 | 35 | 36 | 35 | 34 | 35 | 35 | 35 | 699 |

- Thiếu: 第10課② (chữ số 331–339): 2 trang sách 172–173 không có trong bản scan (BỎ QUA).
- NGHI NGỜ âm có `*`: B1 谷: や*, B1 辺: なべ*, B1 達: タチ*, B3 経: た-つ*, B4 等: など*, B9 羽: わ*, B12 腹: なか*, B17 版: バン*, B17 御: お*, B20 貯: た-める*.
- Đọc đặc biệt < >: B3 相撲(すもう), B4 二十歳(はたち), B5 手伝う(てつだう), B6 真面目(まじめ), B8 迷子(まいご), B10 景色(けしき), B10 紅葉(もみじ), B10 美味しい(おいしい), B11 果物(くだもの), B12 息子(むすこ), B12 木綿(もめん), B14 最寄り(もより), B19 浮気(うわき).
- 2 cách đọc "／": B1 末: すえ／まつ, B5 その他: そのた／そのほか, B9 3羽: 3わ／3ば, B9 6羽: 6わ／6ば, B14 依存: いぞん／いそん, B18 球: きゅう／たま.
