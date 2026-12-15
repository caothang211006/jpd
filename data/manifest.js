/* Catalogue of both textbooks.
   `file` points at the lesson's content script; leave it null and the card
   shows up greyed out as "chưa có nội dung" until a file is added. */
(function () {

  JPD.book({
    id: 'shokyu',
    name: 'できる日本語 初級 — Sách đỏ',
    tone: 'red',
    lessons: [
      { id: 'shokyu-1',  n: 1,  jp: 'はじめまして',   vi: 'Làm quen',
        file: 'data/shokyu/l01.js', words: 47, grammar: 9, kanji: 36, tests: 0, testTypes: '' },
      { id: 'shokyu-2',  n: 2,  jp: '買い物・食事',   vi: 'Mua sắm & ăn uống',
        file: 'data/shokyu/l02.js', words: 77, grammar: 9, kanji: 30, tests: 0, testTypes: '' },
      { id: 'shokyu-3',  n: 3,  jp: 'スケジュール',   vi: 'Lịch trình',
        file: 'data/shokyu/l03.js', words: 78, grammar: 10, kanji: 47, tests: 0, testTypes: '' },
      { id: 'shokyu-4',  n: 4,  jp: '私の国・町',     vi: 'Đất nước & thành phố của tôi',
        file: 'data/shokyu/l04.js', words: 68, grammar: 8, kanji: 39, tests: 0, testTypes: '' },
      { id: 'shokyu-5',  n: 5,  jp: '休みの日',       vi: 'Ngày nghỉ',
        file: 'data/shokyu/l05.js', words: 59, grammar: 8, kanji: 39, tests: 0, testTypes: '' },
      { id: 'shokyu-6',  n: 6,  jp: '一緒に！',       vi: 'Cùng nhau!',
        file: 'data/shokyu/l06.js', words: 55, grammar: 14, kanji: 25, tests: 0, testTypes: '' },
      { id: 'shokyu-7',  n: 7,  jp: '友達の家で',     vi: 'Ở nhà bạn',
        file: 'data/shokyu/l07.js', words: 69, grammar: 9, kanji: 33, tests: 0, testTypes: '' },
      { id: 'shokyu-8',  n: 8,  jp: '大切な人',       vi: 'Người quan trọng',
        file: 'data/shokyu/l08.js', words: 81, grammar: 9, kanji: 12, tests: 0, testTypes: '' },
      { id: 'shokyu-9',  n: 9,  jp: '好きなこと',     vi: 'Điều mình thích',
        file: 'data/shokyu/l09.js', words: 61, grammar: 7, kanji: 10, tests: 0, testTypes: '' },
      { id: 'shokyu-10', n: 10, jp: 'バスツアー',     vi: 'Tour xe buýt',
        file: 'data/shokyu/l10.js', words: 69, grammar: 10, kanji: 9, tests: 0, testTypes: '' },
      { id: 'shokyu-11', n: 11, jp: '私の生活',       vi: 'Cuộc sống của tôi',
        file: 'data/shokyu/l11.js', words: 49, grammar: 6, kanji: 10, tests: 0, testTypes: '' },
      { id: 'shokyu-12', n: 12, jp: '病気・けが',     vi: 'Ốm đau & chấn thương',
        file: 'data/shokyu/l12.js', words: 52, grammar: 6, kanji: 31, tests: 1, testTypes: 'de' },
      { id: 'shokyu-13', n: 13, jp: '私のおすすめ',   vi: 'Gợi ý của tôi',
        file: 'data/shokyu/l13.js', words: 40, grammar: 7, kanji: 23, tests: 1, testTypes: 'de' },
      { id: 'shokyu-14', n: 14, jp: '国の習慣',       vi: 'Phong tục của đất nước',
        file: 'data/shokyu/l14.js', words: 62, grammar: 7, kanji: 30, tests: 1, testTypes: 'de' },
      { id: 'shokyu-15', n: 15, jp: 'テレビ・雑誌から', vi: 'Từ TV & tạp chí',
        file: 'data/shokyu/l15.js', words: 48, grammar: 6, kanji: 28, tests: 1, testTypes: 'de' }
    ]
  });

  JPD.book({
    id: 'shochukyu',
    name: 'できる日本語 初中級 — Sách vàng',
    tone: 'gold',
    lessons: [
      { id: 'shochukyu-1',  n: 1,  jp: '新しい一歩',           vi: 'Bước đi mới',
        file: 'data/shochukyu/l01.js', words: 50, grammar: 9, kanji: 15, tests: 0, testTypes: '' },
      { id: 'shochukyu-2',  n: 2,  jp: '楽しいショッピング',   vi: 'Mua sắm vui vẻ',
        file: 'data/shochukyu/l02.js', words: 64, grammar: 8, kanji: 16, tests: 0, testTypes: '' },
      { id: 'shochukyu-3',  n: 3,  jp: '私の目標',             vi: 'Mục tiêu của tôi',
        file: 'data/shochukyu/l03.js', words: 64, grammar: 9, kanji: 18, tests: 10, testTypes: 'tuvung nguphap' },
      { id: 'shochukyu-4',  n: 4,  jp: '住んでいる町',         vi: 'Thành phố đang sống',
        file: 'data/shochukyu/l04.js', words: 49, grammar: 8, kanji: 20, tests: 10, testTypes: 'tuvung nguphap' },
      { id: 'shochukyu-5',  n: 5,  jp: '大変な１日',           vi: 'Một ngày vất vả',
        file: 'data/shochukyu/l05.js', words: 70, grammar: 7, kanji: 10, tests: 10, testTypes: 'tuvung nguphap' },
      { id: 'shochukyu-6',  n: 6,  jp: '旅行に行こう',         vi: 'Cùng đi du lịch',
        file: 'data/shochukyu/l06.js', words: 53, grammar: 8, kanji: 10, tests: 10, testTypes: 'tuvung nguphap' },
      { id: 'shochukyu-7',  n: 7,  jp: '西川さんの家',         vi: 'Nhà anh Nishikawa',
        file: 'data/shochukyu/l07.js', words: 61, grammar: 8, kanji: 11, tests: 10, testTypes: 'tuvung nguphap' },
      { id: 'shochukyu-8',  n: 8,  jp: 'ありがとう',           vi: 'Cảm ơn',
        file: 'data/shochukyu/l08.js', words: 36, grammar: 8, kanji: 10, tests: 10, testTypes: 'tuvung nguphap' },
      { id: 'shochukyu-9',  n: 9,  jp: 'アルバイト先で',       vi: 'Ở nơi làm thêm',
        file: 'data/shochukyu/l09.js', words: 84, grammar: 11, kanji: 11, tests: 10, testTypes: 'tuvung nguphap' },
      { id: 'shochukyu-10', n: 10, jp: '旅行に行って',         vi: 'Đi du lịch về',
        file: 'data/shochukyu/l10.js', words: 73, grammar: 10, kanji: 11, tests: 10, testTypes: 'tuvung nguphap' },
      { id: 'shochukyu-11', n: 11, jp: '地域社会の中で',       vi: 'Trong cộng đồng địa phương',
        file: 'data/shochukyu/l11.js', words: 34, grammar: 8, kanji: 10, tests: 10, testTypes: 'tuvung nguphap' },
      { id: 'shochukyu-12', n: 12, jp: '私の健康法',           vi: 'Cách giữ sức khỏe của tôi',
        file: 'data/shochukyu/l12.js', words: 50, grammar: 12, kanji: 10, tests: 10, testTypes: 'tuvung nguphap' },
      { id: 'shochukyu-13', n: 13, jp: '親の気持ち・子の気持ち', vi: 'Lòng cha mẹ, lòng con cái',
        file: 'data/shochukyu/l13.js', words: 37, grammar: 7, kanji: 10, tests: 10, testTypes: 'tuvung nguphap' },
      { id: 'shochukyu-14', n: 14, jp: 'イベント・行事',       vi: 'Sự kiện & lễ hội',
        file: 'data/shochukyu/l14.js', words: 78, grammar: 9, kanji: 11, tests: 10, testTypes: 'tuvung nguphap' },
      { id: 'shochukyu-15', n: 15, jp: '気になるニュース',     vi: 'Tin tức đáng chú ý',
        file: 'data/shochukyu/l15.js', words: 54, grammar: 8, kanji: 12, tests: 10, testTypes: 'tuvung nguphap' }
    ]
  });

  /* Sách xanh (Prompt 4): danh sách ことば chép từ bản scan sách xanh; kanji từ
     漢字たまご 中級 (cùng 20 課). Sách không in nghĩa, không có ngữ pháp.
     Tiêu đề tiếng Việt là bản dịch tiêu đề bài. */
  JPD.book({
    id: 'chukyu',
    name: 'できる日本語 中級 — Sách xanh',
    tone: 'blue',
    lessons: [
      { id: 'chukyu-1',  n: 1,  jp: '新たな出会い', vi: 'Gặp gỡ mới',
        file: 'data/chukyu/l01.js', words: 79, grammar: 0, kanji: 36, tests: 0, testTypes: '' },
      { id: 'chukyu-2',  n: 2,  jp: '楽しい食事・上手な買い物', vi: 'Bữa ăn vui, mua sắm khéo',
        file: 'data/chukyu/l02.js', words: 74, grammar: 0, kanji: 36, tests: 0, testTypes: '' },
      { id: 'chukyu-3',  n: 3,  jp: '時間を生かす', vi: 'Tận dụng thời gian',
        file: 'data/chukyu/l03.js', words: 53, grammar: 0, kanji: 36, tests: 0, testTypes: '' },
      { id: 'chukyu-4',  n: 4,  jp: '地域を知って生活する', vi: 'Hiểu khu vực để sinh sống',
        file: 'data/chukyu/l04.js', words: 59, grammar: 0, kanji: 36, tests: 0, testTypes: '' },
      { id: 'chukyu-5',  n: 5,  jp: '緊急事態！', vi: 'Tình huống khẩn cấp!',
        file: 'data/chukyu/l05.js', words: 93, grammar: 0, kanji: 36, tests: 0, testTypes: '' },
      { id: 'chukyu-6',  n: 6,  jp: '地図を広げる', vi: 'Mở rộng tấm bản đồ',
        file: 'data/chukyu/l06.js', words: 105, grammar: 0, kanji: 35, tests: 0, testTypes: '' },
      { id: 'chukyu-7',  n: 7,  jp: '世代を超えた交流', vi: 'Giao lưu vượt thế hệ',
        file: 'data/chukyu/l07.js', words: 73, grammar: 0, kanji: 35, tests: 0, testTypes: '' },
      { id: 'chukyu-8',  n: 8,  jp: '気持ちを伝える', vi: 'Truyền đạt cảm xúc',
        file: 'data/chukyu/l08.js', words: 72, grammar: 0, kanji: 36, tests: 0, testTypes: '' },
      { id: 'chukyu-9',  n: 9,  jp: '言葉を楽しむ', vi: 'Vui cùng ngôn từ',
        file: 'data/chukyu/l09.js', words: 79, grammar: 0, kanji: 35, tests: 0, testTypes: '' },
      { id: 'chukyu-10', n: 10, jp: '日本を旅する', vi: 'Du lịch Nhật Bản',
        file: 'data/chukyu/l10.js', words: 108, grammar: 0, kanji: 26, tests: 0, testTypes: '' },
      { id: 'chukyu-11', n: 11, jp: 'ライフスタイル', vi: 'Lối sống',
        file: 'data/chukyu/l11.js', words: 112, grammar: 0, kanji: 35, tests: 0, testTypes: '' },
      { id: 'chukyu-12', n: 12, jp: '心と体の健康', vi: 'Sức khỏe tinh thần và thể chất',
        file: 'data/chukyu/l12.js', words: 80, grammar: 0, kanji: 36, tests: 0, testTypes: '' },
      { id: 'chukyu-13', n: 13, jp: 'トレンドに乗ってつながる', vi: 'Bắt kịp xu hướng để kết nối',
        file: 'data/chukyu/l13.js', words: 87, grammar: 0, kanji: 36, tests: 0, testTypes: '' },
      { id: 'chukyu-14', n: 14, jp: 'カルチャーショック', vi: 'Sốc văn hóa',
        file: 'data/chukyu/l14.js', words: 69, grammar: 0, kanji: 35, tests: 0, testTypes: '' },
      { id: 'chukyu-15', n: 15, jp: '情報社会に生きる', vi: 'Sống trong xã hội thông tin',
        file: 'data/chukyu/l15.js', words: 79, grammar: 0, kanji: 36, tests: 0, testTypes: '' },
      { id: 'chukyu-16', n: 16, jp: '学校生活', vi: 'Đời sống học đường',
        file: 'data/chukyu/l16.js', words: 119, grammar: 0, kanji: 35, tests: 0, testTypes: '' },
      { id: 'chukyu-17', n: 17, jp: '働くということ', vi: 'Làm việc là gì',
        file: 'data/chukyu/l17.js', words: 55, grammar: 0, kanji: 34, tests: 0, testTypes: '' },
      { id: 'chukyu-18', n: 18, jp: '地球に生きる', vi: 'Sống trên Trái Đất',
        file: 'data/chukyu/l18.js', words: 74, grammar: 0, kanji: 35, tests: 0, testTypes: '' },
      { id: 'chukyu-19', n: 19, jp: '科学の力', vi: 'Sức mạnh khoa học',
        file: 'data/chukyu/l19.js', words: 149, grammar: 0, kanji: 35, tests: 0, testTypes: '' },
      { id: 'chukyu-20', n: 20, jp: '豊かさと幸せ', vi: 'Sung túc và hạnh phúc',
        file: 'data/chukyu/l20.js', words: 92, grammar: 0, kanji: 35, tests: 0, testTypes: '' }
    ]
  });

})();
