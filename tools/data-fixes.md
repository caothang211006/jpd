# Thay đổi data đã làm

Mỗi dòng: file | vị trí | trước -> sau | lý do. Vị trí "TV" = examVocab, "NP" = examGrammar, đánh số đề và câu theo thứ tự trong file (trước khi xáo).

## Lỗi đề đã liệt kê

- data/shochukyu/l07.js | NP1 câu 25 | q "社長はもう＿＿＿。（尊敬語（そんけいご）で）" -> "社長はもう＿＿＿。［尊敬語（そんけいご）で］" | ngoặc （ lồng trong （ làm công cụ bỏ furigana để lại "で）"; đổi sang ［］, nội dung giữ nguyên. Bản dịch giữ nguyên, bỏ trCheck.
- data/shochukyu/l06.js | TV4 câu 15 | (lần 1: vá trong js/quiz.js — đã gỡ ở lần 2, xem mục "Lần 2"). Bỏ trCheck.
- data/shochukyu/l04.js | TV5 câu 8 | xóa tr "Trung tâm (VD: trung tâm cư dân) — viết bằng katakana" | câu là đề viết từ bằng tiếng Việt, không phải câu cần dịch; khi trả lời app hiện dòng "Từ: センター". Bỏ trCheck.
- data/shochukyu/l11.js | TV2 câu 20 | (lần 1: vá trong js/quiz.js — đã gỡ ở lần 2, xem mục "Lần 2"). Bỏ trCheck.

## Soát 25 câu trCheck

Đã sửa bản dịch (và bỏ trCheck):
- data/shochukyu/l05.js | TV1 câu 18 | "…làm gãy cái ghế…" -> "Vừa ngồi lên ghế thì tôi đã làm hỏng cái ghế mất rồi." | 壊す = làm hỏng/vỡ, không riêng "gãy".
- data/shochukyu/l06.js | NP4 câu 3 | "Hôm nay là Chủ nhật nên…" -> "Hôm nay lại là Chủ nhật nên đường đông nhỉ." | ～し nêu lý do kèm ý "lại còn".
- data/shochukyu/l07.js | NP5 câu 1 | "Thầy có biết là thầy giáo đã viết…" -> "Anh/chị có biết chuyện thầy đã viết cuốn sách này không ạ?" | ご存じ là kính ngữ cho người nghe, không phải cho 先生.
- data/shochukyu/l07.js | NP5 câu 27 | "Thái hành boa-rô thành sợi nhỏ…" -> "Thái nhỏ hành lá rồi cho vào canh miso." | ネギ cho vào canh miso là hành lá; 細く切る = thái nhỏ.
- data/shochukyu/l08.js | TV4 câu 13 | "…người hàng xóm giúp đỡ." -> "…người dân sống gần đó giúp đỡ." | lạc trên núi, 近所の人 = người ở gần đó.
- data/shochukyu/l12.js | TV5 câu 12 | "…dùng dụng cụ kéo giãn cổ để kéo giãn cổ." -> "Khi bị đau cổ, tôi kéo giãn cổ bằng dụng cụ giãn cổ (neck stretcher)." | câu lặp.
- data/shochukyu/l14.js | NP5 câu 12 | "…hay là mình chọn món…nhỉ." -> "Khi tặng quà, chắc mình sẽ chọn món mà người nhận sẽ thích." | V-ようかな = tự nhủ ý định.

Bản dịch đúng, chỉ bỏ trCheck: l03 TV2 câu 19, l04 NP1 câu 11, l04 NP2 câu 4, l07 NP1 câu 25, l06 TV4 câu 15, l10 TV2 câu 17, l10 NP4 câu 30, l11 TV2 câu 20, l13 NP4 câu 25, l13 NP5 câu 28, l14 TV5 câu 17, l15 NP4 câu 11.

## Soát 30 câu ngẫu nhiên có tr

Chọn bằng seed cố định 20261017 trong 1965 câu có tr không đánh trCheck. 29/30 đúng. Sửa 1:
- data/shochukyu/l11.js | NP4 câu 1 | "Từ khi đến Nhật, ngày nào tôi cũng xem…" -> "Từ khi đến Nhật, tôi đã bắt đầu xem tin tức Nhật Bản mỗi ngày." | ～ようになりました = thay đổi thói quen, bản cũ mất ý này.

## l09 (KHÔNG sửa — chỉ nhận định)

Năm câu trCheck của l09 giữ nguyên, kể cả dấu trCheck:
- NP1 câu 29 マニュアルを見れば、すぐわかりますよ — vế sau không phải ý chí/nhờ vả. Đúng.
- NP2 câu 3 静かなら、ここで勉強してもいいですよ — なら + cho phép. Đúng.
- NP3 câu 27 明日晴れれば、ピクニックに行きましょう; NP4 câu 30 仕事が早く終われば、飲みに行きましょう; NP5 câu 27 洗濯物が乾けば、しまってください — vế ば dùng động từ không ý chí (晴れる・終わる・乾く), chủ ngữ khác vế sau, nên vế sau ý chí/nhờ vả vẫn chấp nhận được. Văn nói tự nhiên hơn với たら (晴れたら・終わったら・乾いたら). Bản dịch cả 5 câu đúng nghĩa.
- Đề xuất nếu muốn sửa: đổi đáp án sang たら hoặc thêm why nói rõ quy tắc trên. Chờ quyết định.

## Nhóm động từ

- Thêm trường `vt` vào 433 từ vựng ở 28 file (cả l09, vì đây là trường mới, không đổi nội dung bài). Chi tiết: tools/verb-check.md.

Kiểm tra: so từng bài cũ/mới bằng Node — ngoài các dòng trên và trường `vt`, data không đổi gì.

## Lần 2

Đưa 2 chỗ vá trong code về data. Thêm trường `full` (câu đã điền đáp án, có furigana); explain() dùng `full` khi có, còn lại như cũ (điền chỗ trống đầu). Không đổi q, opt, ans nên thứ tự đề và mã băm order-check không đổi.
- data/shochukyu/l06.js | TV4 câu 15 | thêm full: "このホテルには朝食付きのプランと朝食なしのプランがあります。" | câu 2 chỗ trống, điền cả hai.
- data/shochukyu/l11.js | TV2 câu 20 | thêm full: "…食事代がたくさんかかりました。" ("食事～代" -> "食事代") | bỏ ký hiệu ～. Lựa chọn "～代" trong khung giữ nguyên như sách.

Nhóm động từ:
- data/shochukyu/l09.js | vocab 焦げる | thêm vtCheck: true | data không có dạng chia nào để đối chiếu nhóm II.
- data/shochukyu/l11.js | vocab 折れる | thêm vtCheck: true | như trên.

## Lần 3 — kanji bài 1–5 từ ảnh (kanji_1-5.zip)

Ảnh: 14 ảnh sổ kanji sách vàng — 第1課 tr.7 (3 ảnh trùng), tr.8, tr.9; 第2課 tr.17, 18, 19; 第3課 tr.27, 28, 29; 第4課 tr.39, 40, 41. Không có trang của bài 5.
Kết quả: KHÔNG thêm chữ nào. 44 chữ chính (số 1–44) đều đã có trong data bài 1–4 với cùng chữ và bài; bài 5 (chữ 45–54) có sẵn từ trước, không có ảnh để đối chiếu.
Mục 読める／見て、わかる trên ảnh là từ, không phải bảng kanji → không thêm (theo yêu cầu chỉ thêm kanji).

Chênh lệch ảnh ↔ data (KHÔNG ghi đè, chờ xác nhận):
- 仕: On ảnh có thêm ジ. 事: On ảnh có thêm ズ. 教: Kun ảnh có thêm おそ・わる. 転: Kun ảnh có thêm ころ・がす、ころ・がる、ころ・げる. 留: Kun ảnh có thêm と・まる.
- 品: từ ghép ảnh ghi スポーツ用品, data ghi 用品. 引: Kun ảnh có thêm ひ・ける. 切: Kun ảnh có thêm き・れる. 開: Kun ảnh có thêm ひら・ける. 閉: Kun ảnh có thêm と・ざす、と・じる.
- 明: dòng cách đọc in rất nhỏ; đọc được あか・す、あか・らむ、あか・り、あか・るむ、あき・らか、あ・くる (data chưa có) — chờ xác nhận.
- Data có thêm từ ghép không có trên trang: 験→受験, 民→区民.
- Bài 1–4: data lưu các chữ của mục 読める／見て、わかる thành mục kanji riêng (bài 1: 可 給 履 歴 書; bài 2: 払 返 無 価 税 込; bài 3: 専 門 就 職 必 着; bài 4: 申 込 参 加 他 費 在 勤). Chữ thuộc 見て、わかる (bài 2: 価 税 込; bài 3: 必 着; bài 4: 費 在 勤) vì vậy đang có trong trang kanji và flashcard kanji — trái quy tắc đã chốt; chưa sửa (cần xóa/chuyển mục cũ). Ô tìm kanji (js/search.js) bỏ qua các chữ này.
- Từ ghép kanji bài 1–4 chưa có trường hv (bài 5–15 có); ảnh không ghi Hán Việt nên không bổ sung.

## Lần 4

Giai đoạn A (sách vàng bài 1–4, l09):
- data/shochukyu/l01.js | kanji 仕 | on: 'シ' -> on: 'シ、ジ' | A3: bổ sung âm theo ảnh sổ kanji (Lần 3)
- data/shochukyu/l01.js | kanji 事 | on: 'ジ' -> on: 'ジ、ズ' | A3: bổ sung âm theo ảnh sổ kanji (Lần 3)
- data/shochukyu/l01.js | kanji 教 | kun: 'おし・える' -> kun: 'おし・える、おそ・わる' | A3: bổ sung âm theo ảnh sổ kanji (Lần 3)
- data/shochukyu/l01.js | kanji 転 | kun: 'ころ・ぶ' -> kun: 'ころ・ぶ、ころ・がす、ころ・がる、ころ・げる' | A3: bổ sung âm theo ảnh sổ kanji (Lần 3)
- data/shochukyu/l01.js | kanji 留 | kun: 'と・める' -> kun: 'と・める、と・まる' | A3: bổ sung âm theo ảnh sổ kanji (Lần 3)
- data/shochukyu/l02.js | kanji 引 | kun: 'ひ・く' -> kun: 'ひ・く、ひ・ける' | A3: bổ sung âm theo ảnh sổ kanji (Lần 3)
- data/shochukyu/l02.js | kanji 切 | kun: 'き・る' -> kun: 'き・る、き・れる' | A3: bổ sung âm theo ảnh sổ kanji (Lần 3)
- data/shochukyu/l02.js | kanji 開 | kun: 'あ・く、ひら・く、あ・ける' -> kun: 'あ・く、ひら・く、あ・ける、ひら・ける' | A3: bổ sung âm theo ảnh sổ kanji (Lần 3)
- data/shochukyu/l02.js | kanji 閉 | kun: 'し・まる、し・める' -> kun: 'し・まる、し・める、と・ざす、と・じる' | A3: bổ sung âm theo ảnh sổ kanji (Lần 3)
- data/shochukyu/l02.js | kanji 価 | xóa khỏi kanji[] -> yomeru src 見て、わかる | A2: chữ thuộc mục 見て、わかる
- data/shochukyu/l02.js | kanji 税 | xóa khỏi kanji[] -> yomeru src 見て、わかる | A2: chữ thuộc mục 見て、わかる
- data/shochukyu/l02.js | kanji 込 | xóa khỏi kanji[] -> yomeru src 見て、わかる | A2: chữ thuộc mục 見て、わかる
- data/shochukyu/l02.js | yomeru | (mới) {jp:'価格', k:'かかく', hv:'GIÁ CÁCH', vi:'giá cả', src:'見て、わかる'} | A2
- data/shochukyu/l02.js | yomeru | (mới) {jp:'税', k:'ぜい', hv:'THUẾ', vi:'thuế', src:'見て、わかる'} | A2
- data/shochukyu/l02.js | yomeru | (mới) {jp:'税込', k:'ぜいこみ', hv:'THUẾ VÀO', vi:'đã bao gồm thuế', src:'見て、わかる'} | A2
- data/shochukyu/l03.js | kanji 必 | xóa khỏi kanji[] -> yomeru src 見て、わかる | A2: chữ thuộc mục 見て、わかる
- data/shochukyu/l03.js | kanji 着 | xóa khỏi kanji[] -> yomeru src 見て、わかる | A2: chữ thuộc mục 見て、わかる
- data/shochukyu/l03.js | yomeru | (mới) {jp:'必着', k:'ひっちゃく', hv:'TẤT TRƯỚC', vi:'phải đến nơi trước hạn (nộp hồ sơ)', src:'見て、わかる'} | A2
- data/shochukyu/l04.js | kanji 費 | xóa khỏi kanji[] -> yomeru src 見て、わかる | A2: chữ thuộc mục 見て、わかる
- data/shochukyu/l04.js | kanji 在 | xóa khỏi kanji[] -> yomeru src 見て、わかる | A2: chữ thuộc mục 見て、わかる
- data/shochukyu/l04.js | kanji 勤 | xóa khỏi kanji[] -> yomeru src 見て、わかる | A2: chữ thuộc mục 見て、わかる
- data/shochukyu/l04.js | yomeru | (mới) {jp:'～費', k:'～ひ', hv:'PHÍ', vi:'phí, chi phí ～', src:'見て、わかる'} | A2
- data/shochukyu/l04.js | yomeru | (mới) {jp:'在住', k:'ざいじゅう', hv:'TẠI TRÚ', vi:'cư trú', src:'見て、わかる'} | A2
- data/shochukyu/l04.js | yomeru | (mới) {jp:'在学', k:'ざいがく', hv:'TẠI HỌC', vi:'đang theo học', src:'見て、わかる'} | A2
- data/shochukyu/l04.js | yomeru | (mới) {jp:'在勤', k:'ざいきん', hv:'TẠI CẦN', vi:'đang làm việc', src:'見て、わかる'} | A2
- data/manifest.js | shochukyu-2 | kanji: 16 -> kanji: 13 | A2: đếm = số mục kanji[]
- data/manifest.js | shochukyu-3 | kanji: 18 -> kanji: 16 | A2: đếm = số mục kanji[]
- data/manifest.js | shochukyu-4 | kanji: 20 -> kanji: 17 | A2: đếm = số mục kanji[]
- data/shochukyu/l01.js | kanji[].w | thêm hv cho 30 từ ghép: 仕事 SĨ SỰ; 事故 SỰ CỐ; 事務所 SỰ VỤ SỞ; 大事 ĐẠI SỰ; 行事 HÀNH SỰ; 働く ĐỘNG; 教える GIÁO; 教室 GIÁO THẤT; 水泳 THỦY VỊNH; 泳ぐ VỊNH; 英語 ANH NGỮ; 運転 VẬN CHUYỂN; 運ぶ VẬN; 自転車 TỰ CHUYỂN XA; 転ぶ CHUYỂN; この方 PHƯƠNG; 読み方 ĐỘC PHƯƠNG; 夕方 TỊCH PHƯƠNG; 方法 PHƯƠNG PHÁP; 行方 HÀNH PHƯƠNG; 留学 LƯU HỌC; 留守 LƯU THỦ; 可 KHẢ; 不可 BẤT KHẢ; 時給 THỜI CẤP; 履歴書 LÝ LỊCH THƯ | A4: Hán Việt từ ghép, ghép theo âm Hán Việt từng chữ trong data
- data/shochukyu/l02.js | kanji[].w | thêm hv cho 35 từ ghép: 服 PHỤC; 洋服 DƯƠNG PHỤC; 食料品 THỰC LIỆU PHẨM; 返品 PHẢN PHẨM; 品物 PHẨM VẬT; 用品 DỤNG PHẨM; 電気 ĐIỆN KHÍ; 電子辞書 ĐIỆN TỬ TỪ THƯ; 別 BIỆT; 別れる BIỆT; 特別 ĐẶC BIỆT; 引く DẪN; ～引き DẪN; 割引 CÁT DẪN; 送る TỐNG; 送料 TỐNG LIỆU; 転送 CHUYỂN TỐNG; 送信 TỐNG TÍN; 切る THIẾT; 売り切れ MẠI THIẾT; 品切れ PHẨM THIẾT; 大切 ĐẠI THIẾT; 安い AN; 不安 BẤT AN; 安心 AN TÂM; 開く KHAI; 開ける KHAI; 開始 KHAI THỦY; 閉まる BẾ; 閉める BẾ; 開閉 KHAI BẾ; 払う PHẤT; 無料 VÔ LIỆU | A4: Hán Việt từ ghép, ghép theo âm Hán Việt từng chữ trong data
- data/shochukyu/l03.js | kanji[].w | thêm hv cho 31 từ ghép: 進学 TIẾN HỌC; 進む TIẾN; 試験 THÍ NGHIỆM; 入試 NHẬP THÍ; 体験入学 THỂ NGHIỆM NHẬP HỌC; 経験 KINH NGHIỆM; 受験 THỤ NGHIỆM; 卒業 TỐT NGHIỆP; 授業 THỤ NGHIỆP; 説明 THUYẾT MINH; 小説 TIỂU THUYẾT; 明るい MINH; 明日 MINH NHẬT; 写真 TẢ CHÂN; 写す TẢ; 真ん中 CHÂN TRUNG; 願書 NGUYỆN THƯ; お願い NGUYỆN; 学部 HỌC BỘ; ～部 BỘ; 部長 BỘ TRƯỞNG; 部屋 BỘ ỐC; 学科 HỌC KHOA; 専門 CHUYÊN MÔN; 就職 TỰU CHỨC | A4: Hán Việt từ ghép, ghép theo âm Hán Việt từng chữ trong data
- data/shochukyu/l04.js | kanji[].w | thêm hv cho 36 từ ghép: 住所 TRÚ SỞ; 住む TRÚ; 所 SỞ; 国民 QUỐC DÂN; 市民 THỊ DÂN; 区民 KHU DÂN; 区役所 KHU DỊCH SỞ; 役に立つ DỊCH LẬP; 知る TRI; お知らせ TRI; 問い合わせ VẤN HỢP; 質問 CHẤT VẤN; 集合 TẬP HỢP; 合う HỢP; 試合 THÍ HỢP; 定員 ĐỊNH VIÊN; 予定 DỰ ĐỊNH; 定食 ĐỊNH THỰC; 会社員 HỘI XÃ VIÊN; 無料 VÔ LIỆU; 無い VÔ; 無理 VÔ LÝ; 集まる TẬP; 集める TẬP; 収集日 THU TẬP NHẬT; 友達 HỮU ĐẠT; 友人 HỮU NHÂN; 申し込み THÂN NHẬP; 参加 THAM GIA; 他 THA | A4: Hán Việt từ ghép, ghép theo âm Hán Việt từng chữ trong data
- data/shochukyu/l09.js | NP1 câu 29 | xóa câu "わからないことがあれば、マニュアルを＿＿＿、すぐわかりますよ" (trCheck) | A5: vế sau không ý chí, câu gây tranh cãi; quyết định xóa
- data/shochukyu/l09.js | NP2 câu 3 | xóa câu "静か＿＿＿、ここで勉強してもいいですよ" (trCheck) | A5
- data/shochukyu/l09.js | NP3 câu 27 | xóa câu "明日＿＿＿、ピクニックに行きましょう。" (trCheck) | A5
- data/shochukyu/l09.js | NP4 câu 30 | xóa câu "仕事が早く＿＿＿、飲みに行きましょう" (trCheck) | A5
- data/shochukyu/l09.js | NP5 câu 27 | xóa câu "洗濯物が＿＿＿、しまってください。" (trCheck) | A5. 5 đề ngữ pháp l09 còn 29 câu; code/test không cứng 30 câu nên không sửa code.

Mã băm order-check: 85c8ccbf…71ef -> 5b08293f2eab76a602d26e4fad6884b5d2ac3d559226d1feee1ed8d97a531192. So `--dump` từng đề: chỉ 5 đề shochukyu-9 exam-grammar 1–5 đổi; 129 đề còn lại giữ nguyên thứ tự.

### hv nghi ngờ

- data/shochukyu/l01.js | 行事 | HÀNH SỰ | chữ đa âm 行:HÀNH/HÀNG
- data/shochukyu/l01.js | 行方 | HÀNH PHƯƠNG | chữ đa âm 行:HÀNH/HÀNG
- data/shochukyu/l01.js | 履歴書 | LÝ LỊCH THƯ | chữ đa âm 履:LÝ/LÍ
- data/shochukyu/l03.js | 部長 | BỘ TRƯỞNG | chữ đa âm 長:TRƯỞNG/TRƯỜNG
- data/shochukyu/l04.js | 申し込み | THÂN NHẬP | 込 trong data l04 ghi NHẬP, l02 ghi VÀO; chọn theo bài
- data/shochukyu/l02.js | 税込 (yomeru) | THUẾ VÀO | 込 là chữ Nhật tạo, data l02 ghi m "VÀO"

Giai đoạn C (sách xanh, data/chukyu/l01–l20) — tóm tắt, chi tiết từng bài ở tools/blue-check.md:
- data/chukyu/l01–l20 | vocab (1711 từ) | m: '' -> nghĩa AI; + hv (từ có chữ Hán), + vt I/II/III (động từ), aiCheck: true | sách không in nghĩa; ngoại lệ "không bịa" chỉ cho sách xanh
- data/chukyu/l01–l20 | vocab k (153 từ) | k: '' -> cách đọc hiragana, kCheck: true | sách không in đủ furigana; ID thẻ Anki của 153 từ này đổi (V|w|w|… -> V|w|k|…)
- data/chukyu/l01–l20 | kanji (699 chữ) | m: '' -> 'HÁN VIỆT — nghĩa', aiCheck: true | sách không in nghĩa/Hán Việt
- data/chukyu/l01–l20 | từ ghép (2109) + 読める (95) | vi: '' -> nghĩa, + hv, aiCheck: true | như trên
- data/chukyu/l01–l20 | chú thích đầu file | "m, hv để trống" -> "AI điền (Lần 4), cần kiểm tra: aiCheck/kCheck/vtCheck" | C4
- Không đổi: w, g, c, on, kun, part, jp, k đã có; không thêm/bớt mục; grammar vẫn rỗng.
