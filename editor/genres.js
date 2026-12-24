/* 16 thể loại video và các phong cách nhạc. Tên hiển thị tiếng Việt; style, mood, arrangement, ending_rules tiếng Anh. */
export const ENDING_RULES = { require: ["resolved cadence", "gradual decrescendo", "natural tail", "full arrangement ending"], forbid: ["abrupt ending", "mid-phrase cut", "hard chop", "sudden stop"] };
export const SONG_ARC = { intro: [0.05, 0.1], body: [0.5, 0.65], climax: [0.15, 0.2], outro: [0.1, 0.15] };
export const SECTION_NAMES = { intro: "Mở đầu", bodyA: "Thân bài 1", bodyB: "Thân bài 2", climax: "Cao trào", outro: "Kết" };
const list = s => s.split(", ");
/* id | nhóm | tên | nhịp cắt đặc trưng | bpm | styles | mood | arrangement | nhịp cắt tính bằng giây */
export const GENRES = Object.fromEntries([
  ["short", "Mạng xã hội", "Video ngắn (TikTok, Reels, Shorts)", "Cắt nhanh 1 đến 3 giây, mở đầu hút mắt", [110, 130], "modern funk, nu-disco, electro-pop, lo-fi beat, light future bass", "upbeat, crisp, catchy, clean", "tight groove, crisp downbeats, clean outro", [1, 3]],
  ["dance", "Mạng xã hội", "Bắt trend, nhảy múa, thử thách", "Khớp trống, có điểm rơi rõ", [118, 135], "UK garage, jersey club, trap pop, house, hyper-pop", "energetic, bouncy, punchy, playful", "riser, drop, resolved stop", [1, 2]],
  ["vlog", "Mạng xã hội", "Nhật ký đời thường (Vlog)", "Tự nhiên, nhịp vừa, ít kỹ xảo", [95, 118], "acoustic pop, indie folk, chillhop, soft lo-fi, intimate piano", "warm, cozy, friendly, uplifting", "fingerpicked guitar, soft claps, fade tail", [2, 4]],
  ["reveal", "Mạng xã hội", "Trước và sau, lột xác, biến hình", "Tích tụ rồi bùng nhẹ lúc lộ diện", [100, 126], "emotional theme, cinematic electronic, hybrid pop, future R&B", "anticipatory, dramatic, satisfying, bold", "build-up riser, impact hit, ring-out", [1.5, 4]],
  ["review", "Thương mại", "Đánh giá sản phẩm, trải nghiệm thật", "Có thoại, cần nền sạch và nhỏ", [90, 115], "soft corporate, light lo-fi, acoustic underscore", "authentic, trustworthy, low-clutter, calm", "low midrange, muted pluck, gentle fade", [2, 5]],
  ["demo", "Thương mại", "Hướng dẫn, giới thiệu sản phẩm", "Rõ từng bước, nhấn ở lời kêu gọi", [100, 124], "corporate pop, tech minimal, clean synthwave", "modern, clear, confident, structured", "marimba pulse, soft swell, clean cadence", [2, 4]],
  ["advert", "Thương mại", "Quảng cáo bán hàng", "Dồn nhẹ 15 đến 30 giây, đẩy về cuối", [112, 130], "commercial electro-pop, upbeat trap, future house, epic orchestral", "energetic, persuasive, bright, driving", "layered synth, final hit, short tail", [1, 3]],
  ["luxury", "Thương mại", "Phim thương hiệu, hàng cao cấp", "Khung chậm, sang trọng, tiết chế", [70, 100], "emotional theme, intimate piano, eastern memory, minimalist neo-classical, deep downtempo, noir jazz", "luxurious, refined, intimate, mysterious", "cello + felt piano, wide reverb, long decay", [2.5, 6]],
  ["travel", "Nghệ thuật", "Du lịch, khám phá", "Lia máy rộng, chuyển mượt", [95, 125], "epic orchestral, ancient empire, tropical house, indie folk, cinematic acoustic", "adventurous, airy, free, inspiring", "open pads, 2-bar phrasing, warm resolve", [2, 4]],
  ["film", "Nghệ thuật", "Điện ảnh, kể chuyện có chiều sâu", "Mở, thắt, cao trào rõ", [65, 108], "emotional theme, epic orchestral, ancient empire, intimate piano, orchestral hybrid, ambient score, post-rock", "emotional, epic, deep, melancholic", "strings + brass swell, dynamic arc, natural tail", [2.5, 6]],
  ["zen", "Nghệ thuật", "Tĩnh tại, thiền, trà, trầm hương, thủ công", "Cắt chậm từ 2 đến 5 giây, ưu tiên tiếng động thật", [60, 80], "eastern memory, ancient empire, asian ambient, zen lo-fi, organic downtempo, spa ambient", "serene, mindful, grounded, spacious", "guzheng/woodblock, 8-bar swell, natural fade", [2, 6]],
  ["food", "Nghệ thuật", "Ẩm thực, quán cà phê, âm thanh thực tế", "Cận cảnh, chừa chỗ cho tiếng chạm", [78, 105], "bossa nova, lo-fi jazz, acoustic jazz trio, intimate piano", "cozy, appetizing, smooth, nostalgic", "nylon guitar, brush drums, soft cadence", [2, 4]],
  ["learn", "Kiến thức", "Tài liệu, chia sẻ kiến thức", "Mạch lạc, ít biến động", [82, 110], "minimalist electronic, light ambient pulse, pizzicato strings", "focused, neutral, intelligent, steady", "pizzicato, clean bed, gradual decrescendo", [3, 6]],
  ["business", "Kiến thức", "Doanh nghiệp, hội thảo, đào tạo", "Trang nhã, không lấn người nói", [92, 118], "modern corporate, ambient piano, emotional theme", "professional, reliable, clean, balanced", "soft piano, low volume floor, clean stop", [3, 6]],
  ["event", "Sự kiện", "Tổng kết sự kiện, lễ hội", "Ghép nhiều cảnh, tăng dần về cuối", [110, 128], "uplifting house, indie dance, cinematic pop, epic orchestral", "celebratory, euphoric, warm, festive", "progressive build, anthem swell, resolve", [1, 3]],
  ["action", "Hành động", "Thể thao, tập luyện, hành động", "Cắt siêu nhanh, nhiều cú nhấn", [125, 150], "hybrid trailer, drum and bass, rock alternative, hard trap", "intense, gritty, powerful, relentless", "heavy percussion, fast risers, impact tail", [0.5, 2]]
].map(([id, group, name, cut, bpm, styles, mood, arrangement, shot]) => [id, { id, group, name, cut, bpm, styles: list(styles), mood: list(mood), arrangement: list(arrangement), ending_rules: ENDING_RULES, shot }]));

/* Vòng hòa âm theo nửa cung so với chủ âm. A, B: hai nửa thân bài; C: cao trào; K: câu kết giải quyết về chủ âm. */
export const PROGS = {
  pop: { minor: 0, A: "9:m 5 0 7", B: "5 7 9:m 0", C: "5 0 7 9:m", K: "5 7:s4 0" },
  bright: { minor: 0, A: "0 7 9:m 5", B: "9:m 5 0 7", C: "5 7 0 9:m", K: "5 7 0" },
  dream: { minor: 0, A: "5:M7 7:6 9:m7 0:M7", B: "2:m7 9:m7 5:M7 7:s4", C: "5:M7 7 4:m7 9:m7", K: "5:M7 7:s4 0:M9" },
  lofi: { minor: 0, A: "2:m9 7:13 0:M9 9:m7", B: "5:M9 4:m7 2:m9 0:M9", C: "2:m9 7:13 4:m7 9:m7", K: "2:m9 7:13 0:M9" },
  funk: { minor: 1, A: "0:m7 5:7 0:m7 5:7", B: "8:M7 10 0:m7 0:m7", C: "8:M7 10 0:m7 3:M7", K: "8:M7 10 0:m9" },
  disco: { minor: 0, A: "2:m7 7:13 0:M7 9:m7", B: "5:M7 4:m7 2:m7 7:13", C: "5:M7 7:13 4:m7 9:m7", K: "2:m7 7:13 0:M9" },
  minor: { minor: 1, A: "0:m 8 3 10", B: "8 10 0:m 3", C: "8 3 10 0:m", K: "8 10 0:m" },
  dark: { minor: 1, A: "0:m 0:m 8 7", B: "0:m 3 8 10", C: "0:m 8 5:m 7", K: "5:m 7 0:m" },
  epic: { minor: 1, A: "0:m 8 5:m 10", B: "8 3 10 0:m", C: "0:m 8 3 10", K: "8 10 0:m" },
  neo: { minor: 1, A: "0:m9 8:M7 3 10:s4", B: "5:m7 0:m9 8:M7 7", C: "8:M7 10 0:m9 3:M7", K: "5:m7 7 0:m9" },
  noir: { minor: 1, A: "0:m9 5:m7 2:h 7:7", B: "8:M7 5:m7 2:h 7:7", C: "5:m7 10:13 3:M7 8:M7", K: "2:h 7:7 0:m9" },
  /* Hòa âm nhạc phim. "7:m/10" là hợp âm thứ trên bậc 7 với bè trầm ở bậc 10: bè trầm đi xuống từng bậc như một tiếng thở dài. */
  lament: { minor: 1, A: "0:m 7:m/10 8:M7 3/7", B: "5:m7 0:m/3 8:M7 7:s4", C: "8 10 3 0:m/3 8 10 0:m 7", K: "8:M7 10:s4 0:s2" },
  saga: { minor: 1, A: "0:m 8 3 10", B: "5:m 0:m/3 8 7:s4", C: "8 10 0:m 3/7 8 10 5:m 7", K: "8 10 0:m" },
  empire: { minor: 1, A: "0:5 0:m7 10/0 0:5", B: "0:m 10/0 5/0 0:m7", C: "0:m 10 5 0:m 3 10 5 0:m", K: "10/0 5:s2/0 0:5" },
  letter: { minor: 0, A: "0 4:m/11 5:M7/9 5:m6/8", B: "9:m7 4:m/7 5:M7 7:s4", C: "5 7/5 4:m7 9:m 5 7 9:m 7", K: "5:M7 5:m6 0:s2" },
  memory: { minor: 1, A: "0:m7 8:M7 3:s2 10:s2", B: "5:m7 0:m7 8:M7 10:s4", C: "8:M7 10 0:m7 3 8 10 0:m 10", K: "8:M7 10:s4 0:s2" },
  bossa: { minor: 0, A: "0:M9 2:7 2:m7 7:13", B: "5:M9 5:m6 4:m7 9:7", C: "2:m9 7:13 0:M9 9:7", K: "2:m9 7:13 0:69" },
  swing: { minor: 0, A: "0:69 9:7 2:m7 7:13", B: "5:M7 5:m6 0:69 9:7", C: "2:m9 7:13 4:m7 9:7", K: "2:m9 7:13 0:69" },
  zen: { minor: 0, A: "0:s2 9:m7 5:s2 0:s2", B: "9:m7 5:s2 2:m7 7:s4", C: "5:s2 0:s2 9:m7 7:s4", K: "5:s2 7:s4 0:s2" },
  ambient: { minor: 0, A: "0:s2 5:M7 9:m7 5:M7", B: "2:m7 5:M7 0:s2 7:s4", C: "5:M7 7 9:m7 0:M7", K: "5:M7 7:s4 0" },
  rock: { minor: 1, A: "0:5 8:5 3:5 10:5", B: "8:5 10:5 0:5 0:5", C: "0:5 10:5 8:5 10:5", K: "8:5 10:5 0:5" }
};
/* Mỗi bước là một nốt móc kép; số là lực 1–9. k trống cái, s trống con, h hi-hat, o hi-hat mở, p gõ phụ. */
export const GROOVES = {
  funk: { kit: { k: "live.kick", s: "live.snare", h: "live.hat", o: "live.open", p: "live.tamb" }, A: { k: "9..5..7...8..4..", s: "....9..2.2..9..3", h: "6353635363536353", p: "....5.......5..." }, B: { k: "9..5..7..38..5..", s: "....9..2.3..9.24", h: "63536353635363.3", o: "..............6.", p: "..5...5...5...5." }, bass: "9..7.5..8..6.7.5", swing: 0.1 },
  disco: { kit: { k: "dance.kick", s: "dance.clap", h: "live.hat", o: "live.open", p: "live.shaker" }, A: { k: "9...9...9...9...", s: "....7.......7...", o: "..6...6...6...6.", p: "4353435343534353" }, B: { k: "9...9...9...9...", s: "....8.......8..3", h: "5.35.35.35.35.35", o: "..7...7...7...7.", p: "5363536353635363" }, bass: "8.o.8.o.8.o.8.oo" },
  four: { kit: { k: "dance.kick", s: "dance.clap", h: "dance.hat", o: "dance.open", p: "live.shaker" }, A: { k: "9...9...9...9...", s: "....8.......8...", o: "..5...5...5...5." }, B: { k: "9...9...9...9..4", s: "....8.......8...", h: "4.4.4.4.4.4.4.44", o: "..6...6...6...6.", p: "3252325232523252" }, bass: "..8...8...8...8.", duck: 0.75 },
  deep: { kit: { k: "dance.kick", s: "live.rim", h: "dance.hat", o: "dance.open", p: "live.shaker" }, A: { k: "9...9...9...9...", s: "...4..5....4..5.", h: "..5...5...5...5.", p: "3.2.3.2.3.2.3.2." }, B: { k: "9...9...9...9...", s: "....6..4....6..4", o: "..5...5...5...5.", h: "..5..35...5..35.", p: "3252325232523252" }, bass: "9..7..5...8..6..", duck: 0.55 },
  garage: { kit: { k: "dance.kick", s: "live.snare", h: "dance.hat", o: "dance.open", p: "live.rim" }, A: { k: "9.........7.....", s: "....9.......9...", h: "..63..63..63..63", p: "...4..3....4...." }, B: { k: "9......4..8.....", s: "....9..3....9..3", h: "..63.363..63.363", o: "..........5.....", p: "...4..3..3.4..3." }, bass: "9..6..7...8...5.", swing: 0.3, duck: 0.35 },
  jersey: { kit: { k: "dance.kick", s: "dance.clap", h: "dance.hat", o: "dance.open", p: "live.rim" }, A: { k: "9...9...9..9..9.", s: "....7.......7...", h: "..5...5...5...5." }, B: { k: "9...9...9..9..9.", s: "....8.......8.44", h: "5.5.5.5.5.5.5555", p: "..4..4..4..4..4." }, bass: "9...8...9..8..8.", duck: 0.5 },
  trap: { kit: { k: "electro.kick", s: "dance.clap", h: "dance.hat", o: "dance.open", p: "live.rim" }, A: { k: "9......6..8.....", s: "........9.......", h: "5.5.5.5.5.5.5.5." }, B: { k: "9..5...6..8..5..", s: "........9......3", h: "5.5.5.555.5.5555", o: "..............5.", p: "......4......4.." }, bass: "9......6..8.....", duck: 0.3 },
  heavy: { kit: { k: "electro.kick", s: "power.snare", h: "dance.hat", o: "dance.open", p: "power.tomlo" }, A: { k: "9..6..9...8...6.", s: "........9.......", h: "6.6.6.666.6.6666" }, B: { k: "9..7..9..68..77.", s: "........9.....45", h: "6666.6666.666666", o: "......6.......6.", p: "............6.7." }, bass: "9..7..9...8...7.", duck: 0.3 },
  lofi: { kit: { k: "live.kick", s: "live.rim", h: "live.hat", o: "live.open", p: "live.shaker" }, A: { k: "8......4..7.....", s: "....6.......6...", h: "4.3.4.3.4.3.4.3." }, B: { k: "8..3...4..7..3..", s: "....7..2....7...", h: "4.3.4.334.3.4.3.", p: "2.1.2.1.2.1.2.1." }, bass: "8.....5...7..4..", swing: 0.34 },
  folk: { kit: { k: "live.kick", s: "live.clap", h: "live.shaker", o: "live.tamb", p: "live.tamb" }, A: { k: "7.......6.......", h: "5.3.4.3.5.3.4.3." }, B: { k: "8.......7.....4.", s: "....5.......5...", h: "5343534353435343", p: "....4.......4..." }, bass: "8.......7...5..." },
  corporate: { kit: { k: "dance.kick", s: "live.rim", h: "live.shaker", o: "live.open", p: "live.clap" }, A: { k: "6.......6.......", h: "3.2.3.2.3.2.3.2." }, B: { k: "8.......8..4....", s: "....5.......5...", h: "4.3.4.3.4.3.4.3.", p: "....4.......4..." }, bass: "8.......7......." },
  synthwave: { kit: { k: "electro.kick", s: "electro.snare", h: "dance.hat", o: "dance.open", p: "dance.clap" }, A: { k: "9...7...9...7...", s: "....7.......7...", h: "4.4.4.4.4.4.4.4." }, B: { k: "9...7...9...7..4", s: "....9.......9...", h: "5353535353535353", p: "....5.......5..." }, bass: "8.7.8.7.8.7.8.7." },
  tropical: { kit: { k: "dance.kick", s: "dance.clap", h: "live.shaker", o: "dance.open", p: "live.conga" }, A: { k: "9...9...9...9...", h: "4.3.4.3.4.3.4.3.", p: "...4..5....4..5." }, B: { k: "9...9...9...9...", s: "....7.......7...", h: "4353435343534353", o: "..4...4...4...4.", p: "...5..6..3.5..6." }, bass: "9..7..7...8..7..", duck: 0.6 },
  halftime: { kit: { k: "electro.kick", s: "dance.clap", h: "live.shaker", o: "dance.open", p: "live.rim" }, A: { k: "9..............4", s: "........7.......", h: "3.2.3.2.3.2.3.2." }, B: { k: "9.....6...7.....", s: "........9.......", h: "4.3.4.3.4.3.4343", p: "...3...3......3." }, bass: "9.........7.....", duck: 0.45 },
  bossa: { kit: { k: "live.kick", s: "live.rim", h: "live.shaker", o: "live.open", p: "live.conga" }, A: { k: "6.....4.6.....4.", s: "5..4..5...4..4..", h: "3.2.3.2.3.2.3.2." }, B: { k: "6.....4.6.....4.", s: "5..5..5...5..5..", h: "3232323232323232", p: "......3.......34" }, bass: "8.....6.7.....6." },
  brush: { kit: { k: "live.kick", s: "brush.tap", h: "brush.swirl", o: "live.ride", p: "live.ride" }, A: { k: "4.......3.......", s: "....4.......4...", h: "4.......4......." }, B: { k: "5.......4.....3.", s: "....5..2....5..2", h: "4.......4.......", p: "5...4.3.5...4.3." }, bass: "7...6...7...6...", swing: 0.55 },
  taiko: { kit: { k: "taiko.36", s: "taiko.48", h: "live.shaker", o: "hall.cym", p: "taiko.55" }, A: { k: "8.......5......." }, B: { k: "9.....5.8.....5.", s: "....4.......5.44", p: "..3...3...3...3." }, bass: "9.......9......." },
  trailer: { kit: { k: "taiko.36", s: "power.snare", h: "live.shaker", o: "hall.cym", p: "taiko.48" }, A: { k: "9..6..6.9..6..6.", p: "..44..44..44..44" }, B: { k: "9..7..7.9..7..77", s: "....9.......9...", p: "5454545454546567", h: "4343434343434343" }, bass: "9.99.99.9.99.99." },
  postrock: { kit: { k: "power.kick", s: "power.snare", h: "live.ride", o: "live.crash", p: "live.tomlo" }, A: { k: "7.......5.......", h: "4...3...4...3..." }, B: { k: "9.....5.8.....5.", s: "....8.......8...", h: "6.4.6.4.6.4.6.4." }, bass: "8.7.8.7.8.7.8.7." },
  rock: { kit: { k: "power.kick", s: "power.snare", h: "live.hat", o: "live.open", p: "live.crash" }, A: { k: "9.....7.9.7.....", s: "....9.......9...", h: "6.5.6.5.6.5.6.5." }, B: { k: "9..6..7.9.7..6..", s: "....9.......9..5", o: "6...6...6...6...", h: "6.5.6.5.6.5.6.5." }, bass: "8.8.8.8.8.8.8.8." },
  dnb: { kit: { k: "power.kick", s: "power.snare", h: "dance.hat", o: "dance.open", p: "live.snare" }, A: { k: "9.........8.....", s: "....9.......9...", h: "5.4.5.4.5.4.5.4." }, B: { k: "9..5......8..4..", s: "....9..3.3..9..3", h: "5454545454545454", o: "......5.......5.", p: ".......2.2.....2" }, bass: "9.....7...8.....", duck: 0.3 },
  zen: { kit: { k: "taiko.36", s: "live.block", h: "live.shaker", o: "live.tri", p: "live.blocklo" }, A: { s: "5..............." }, B: { k: "5...............", s: "5.....3.........", p: "............3..." }, bass: "7..............." },
  downtempo: { kit: { k: "dance.kick", s: "live.rim", h: "live.shaker", o: "dance.open", p: "live.congalo" }, A: { k: "7.........5.....", h: "3.2.3.2.3.2.3.2." }, B: { k: "8.........6..3..", s: "....5.......5...", h: "3232323232323232", p: "......4....3..4." }, bass: "8.........6.....", swing: 0.12 },
  still: { kit: { k: "taiko.36", s: "live.rim", h: "live.shaker", o: "hall.cym", p: "live.tri" }, A: {}, B: { k: "4...............", h: "2...1...2...1..." }, bass: "7..............." },
  pulse: { kit: { k: "dance.kick", s: "live.rim", h: "dance.hat", o: "dance.open", p: "live.block" }, A: { h: "3...3...3...3..." }, B: { k: "6.......6.......", s: "......3.......3.", h: "3.2.3.2.3.2.3.2." }, bass: "7.......6......." }
};
/* Từng phong cách nói rõ nhạc cụ. keys: [nhạc cụ, kiểu đệm]; lead: giai điệu; pad: lớp nền; bass: lớp trầm; key: chủ âm (MIDI 48 = Đô). */
const S = (groove, prog, key, keys, lead, pad, bass, more = {}) => ({ groove, prog, key, keys, lead, pad, bass, verb: 0.22, ...more });
export const STYLES = {
  "emotional theme": S("still", "lament", 50, ["soft", "roll"], "cello", ["legato"], "cellobass", { extra: "violin", verb: 0.44 }),
  "epic orchestral": S("taiko", "saga", 50, ["cello", "ostinato"], "horn", ["legato", "choir"], "cellobass", { extra: "brass", verb: 0.42 }),
  "ancient empire": S("still", "empire", 50, ["kalimba", "arp8"], "panflute", ["legato"], "cellobass", { extra: "ooh", verb: 0.46 }),
  "intimate piano": S("still", "letter", 48, ["soft", "roll"], "piano", ["legato"], "cellobass", { extra: "violin", verb: 0.38 }),
  "eastern memory": S("zen", "memory", 50, ["guzheng", "zen"], "violin", ["legato"], "cellobass", { extra: "ooh", verb: 0.46 }),
  "modern funk": S("funk", "funk", 52, ["clean", "chank"], "muted", ["rhodes"], "ebass", { extra: "brass", verb: 0.12 }),
  "nu-disco": S("disco", "disco", 48, ["rhodes", "stab"], "clean", ["warm", "strings"], "ebass", { extra: "strings", verb: 0.16 }),
  "electro-pop": S("four", "pop", 55, ["pluck", "arp8"], "bell", ["saws"], "synthbass", { extra: "pluck" }),
  "lo-fi beat": S("lofi", "lofi", 50, ["rhodes", "lazy"], "vibes", ["warm"], "upright", { dusty: 1 }),
  "light future bass": S("halftime", "dream", 53, ["saws", "swellchop"], "bell", ["warm"], "sub", { extra: "pluck", verb: 0.28 }),
  "UK garage": S("garage", "disco", 53, ["rhodes", "stab"], "pluck", ["warm"], "sub", { extra: "saws" }),
  "jersey club": S("jersey", "pop", 50, ["pluck", "stab"], "bell", ["saws"], "sub", { extra: "saws" }),
  "trap pop": S("trap", "minor", 50, ["pluck", "arp8"], "flute", ["warm"], "sub", { extra: "bell" }),
  "house": S("four", "funk", 50, ["piano", "stab"], "pluck", ["warm"], "synthbass", { extra: "saws" }),
  "hyper-pop": S("four", "bright", 57, ["pluck", "arp16"], "bell", ["saws"], "synthbass", { extra: "saws" }),
  "acoustic pop": S("folk", "bright", 55, ["steel", "strum"], "piano", ["warm"], "ebass", { extra: "strings", verb: 0.18 }),
  "indie folk": S("folk", "bright", 48, ["nylon", "finger"], "steel", ["strings"], "upright", { extra: "violin", verb: 0.24 }),
  "chillhop": S("lofi", "lofi", 53, ["clean", "lazy"], "rhodes", ["warm"], "ebass", { dusty: 1 }),
  "soft lo-fi": S("lofi", "dream", 48, ["soft", "lazy"], "vibes", ["warm"], "upright", { dusty: 1, verb: 0.26 }),
  "cinematic electronic": S("halftime", "epic", 50, ["pluck", "arp16"], "cello", ["saws", "strings"], "sub", { extra: "brass", verb: 0.32 }),
  "hybrid pop": S("four", "minor", 52, ["piano", "roll"], "bell", ["strings"], "synthbass", { extra: "saws", verb: 0.25 }),
  "future R&B": S("halftime", "dream", 49, ["rhodes", "lazy"], "bell", ["warm"], "sub", { extra: "saws", verb: 0.28 }),
  "soft corporate": S("corporate", "bright", 50, ["muted", "pulse8"], "piano", ["warm"], "ebass", { extra: "strings" }),
  "light lo-fi": S("lofi", "dream", 55, ["rhodes", "lazy"], "nylon", ["warm"], "upright", { dusty: 1 }),
  "acoustic underscore": S("folk", "bright", 52, ["nylon", "finger"], "piano", ["warm"], "upright", { extra: "cello", verb: 0.2 }),
  "corporate pop": S("corporate", "pop", 48, ["marimba", "arp8"], "piano", ["warm", "strings"], "ebass", { extra: "muted" }),
  "tech minimal": S("deep", "minor", 57, ["marimba", "arp16"], "pluck", ["glass"], "sub", { extra: "pluck" }),
  "clean synthwave": S("synthwave", "minor", 45, ["pluck", "arp16"], "leadsoft", ["saws"], "synthbass", { extra: "bell", verb: 0.3 }),
  "commercial electro-pop": S("four", "bright", 50, ["piano", "stab"], "pluck", ["saws"], "synthbass", { extra: "brass" }),
  "upbeat trap": S("trap", "funk", 53, ["brass", "stab"], "flute", ["warm"], "sub", { extra: "saws" }),
  "future house": S("deep", "minor", 53, ["organ", "stab"], "pluck", ["saws"], "synthbass", { extra: "bell" }),
  "minimalist neo-classical": S("still", "neo", 50, ["soft", "roll"], "cello", ["strings"], "cellobass", { extra: "violin", verb: 0.42 }),
  "deep downtempo": S("downtempo", "neo", 49, ["rhodes", "lazy"], "cello", ["warm", "glass"], "sub", { extra: "strings", verb: 0.36 }),
  "noir jazz": S("brush", "noir", 48, ["rhodes", "lazy"], "trumpet", ["strings"], "upright", { extra: "vibes", verb: 0.34 }),
  "tropical house": S("tropical", "pop", 54, ["marimba", "syncop"], "flute", ["warm"], "sub", { extra: "pluck" }),
  "cinematic acoustic": S("folk", "bright", 50, ["steel", "finger"], "piano", ["strings"], "cellobass", { extra: "horn", verb: 0.32 }),
  "orchestral hybrid": S("taiko", "epic", 50, ["pizz", "arp8"], "horn", ["strings", "choir"], "cellobass", { extra: "brass", verb: 0.4 }),
  "ambient score": S("still", "ambient", 50, ["soft", "sparse"], "violin", ["warm", "strings"], "sub", { extra: "choir", verb: 0.48 }),
  "post-rock": S("postrock", "minor", 52, ["clean", "arp16"], "drive", ["strings"], "ebass", { extra: "drive", verb: 0.38 }),
  "asian ambient": S("zen", "zen", 50, ["guzheng", "zen"], "bamboo", ["warm", "glass"], "sub", { extra: "strings", verb: 0.46 }),
  "zen lo-fi": S("lofi", "zen", 52, ["guzheng", "sparse"], "vibes", ["warm"], "upright", { dusty: 1, verb: 0.32 }),
  "organic downtempo": S("downtempo", "zen", 55, ["guzheng", "sparse"], "flute", ["warm"], "sub", { extra: "strings", verb: 0.34 }),
  "spa ambient": S("still", "ambient", 53, ["harp", "sparse"], "flute", ["glass", "warm"], "sub", { extra: "choir", verb: 0.5 }),
  "bossa nova": S("bossa", "bossa", 50, ["nylon", "bossa"], "flute", ["rhodes"], "upright", { extra: "vibes", verb: 0.2 }),
  "lo-fi jazz": S("lofi", "swing", 53, ["piano", "lazy"], "trumpet", ["warm"], "upright", { dusty: 1, verb: 0.24 }),
  "acoustic jazz trio": S("brush", "swing", 48, ["piano", "lazy"], "nylon", ["none"], "upright", { extra: "vibes", verb: 0.2 }),
  "minimalist electronic": S("pulse", "dream", 50, ["marimba", "arp8"], "rhodes", ["glass"], "sub", { extra: "pluck" }),
  "light ambient pulse": S("pulse", "ambient", 48, ["pluck", "pulse8"], "soft", ["warm"], "sub", { extra: "strings", verb: 0.34 }),
  "pizzicato strings": S("pulse", "bright", 50, ["pizz", "arp8"], "marimba", ["strings"], "cellobass", { extra: "harp" }),
  "modern corporate": S("corporate", "pop", 53, ["muted", "pulse8"], "piano", ["warm"], "ebass", { extra: "strings" }),
  "ambient piano": S("still", "ambient", 48, ["soft", "roll"], "piano", ["warm"], "cellobass", { extra: "strings", verb: 0.38 }),
  "uplifting house": S("four", "pop", 53, ["piano", "stab"], "bell", ["saws"], "synthbass", { extra: "strings" }),
  "indie dance": S("disco", "bright", 57, ["clean", "arp8"], "leadsoft", ["warm"], "ebass", { extra: "saws" }),
  "cinematic pop": S("halftime", "pop", 50, ["piano", "roll"], "violin", ["strings"], "ebass", { extra: "horn", verb: 0.32 }),
  "hybrid trailer": S("trailer", "epic", 48, ["strings", "ostinato"], "horn", ["choir"], "synthbass", { extra: "brass", verb: 0.34 }),
  "drum and bass": S("dnb", "minor", 53, ["pluck", "arp8"], "leadsoft", ["saws"], "synthbass", { extra: "strings" }),
  "rock alternative": S("rock", "rock", 52, ["drive", "power"], "drive", ["none"], "ebass", { extra: "strings", verb: 0.16 }),
  "hard trap": S("heavy", "dark", 49, ["pluck", "arp8"], "bell", ["choir"], "sub", { extra: "brass", verb: 0.22 })
};
export const GROUPS = [...new Set(Object.values(GENRES).map(g => g.group))];
/* Tên cũ của không khí nhạc trong phong cách cắt và kết quả AI, quy về thể loại mới. */
export const MOODS = { energetic: "Sôi động", chill: "Thư giãn", cinematic: "Điện ảnh", happy: "Vui tươi" };
export const genreOfMood = (mood, type = "marketing") => ({ energetic: type === "marketing" ? "advert" : "short", chill: "vlog", cinematic: type === "marketing" ? "luxury" : "film", happy: type === "mv" ? "event" : "vlog" }[mood] || "vlog");
/* Gợi ý thể loại từ bản dựng: độ dài cảnh trung vị và loại video. */
export function suggestGenre({ shot = 2, type = "marketing", faces = 0 } = {}) {
  if (type === "film") return shot > 3.4 ? "zen" : "film";
  if (type === "mv") return shot < 1.2 ? "dance" : shot > 2.6 ? "film" : "event";
  return shot < 0.9 ? "advert" : shot < 1.8 ? "short" : shot < 2.6 ? (faces > 0.5 ? "vlog" : "demo") : shot < 3.6 ? "food" : "luxury";
}
