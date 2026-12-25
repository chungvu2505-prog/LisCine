# LisCine

Ứng dụng web làm phim và hậu kỳ, 100% tiếng Việt, chạy ngay trên trình duyệt (tối ưu cho Safari trên iPad). Không có máy chủ, không thuê bao.

Mở ứng dụng: https://chungvu2505-prog.github.io/LisCine/




## Dựng tự động theo kịch bản (v81)
- LisCine xem từng khung của mọi file, nhận ra cú lia, đẩy, kéo máy có chủ ý (khác với rung tay), cỡ cảnh, nét mặt, ánh mắt, đỉnh hành động.
- Chưa có kịch bản thì tự viết: 16 thể loại, mỗi thể loại 5 phần. Có thể xem và sửa kịch bản trước khi dựng.
- Từ v82, tự động dựng tạm thời chỉ cắt thẳng: không tự thêm chuyển cảnh và tiếng động. Hai thứ này vẫn thêm bằng tay được. Bật lại ở hằng số `AUTO` trong `editor/auto.js`.
- Từng cảnh được chọn theo vai trò trong kịch bản và cách nối với cảnh bên cạnh. Hiệu ứng, tốc độ đều có lý do; quay ít khung mỗi giây thì không làm chậm quá mức.
- Mã nguồn: `editor/director.js`, `editor/styles.js`. Căn cứ: Murch; arXiv 2511.02505; arXiv 1907.07345; Leake và cộng sự, Stanford 2017.

## Xuất file (v80)
- Video MP4, MOV, WebM, MKV từ 480P tới 4K, 24 đến 60 khung/giây, chọn tốc độ bit và bộ mã hóa; GIF; âm thanh WAV, MP3, M4A; phụ đề SRT, VTT, TXT; ảnh PNG, JPG; LUT, EDL.
- iPad: nút lưu mở bảng Chia sẻ (Lưu vào Tệp, Lưu video). Máy tính: lưu về thư mục Tải về hoặc chọn nơi lưu. Bản vừa xuất được giữ lại trên máy cho tới lần xuất sau.
- Bộ mã hóa AAC, MP3 và GIF chạy trong trình duyệt, giấy phép ở `vendor/`.

## Clip ngắn Viral và Dựng chuyên nghiệp (v91)

- Chọn chế độ ở đầu thẻ Tự dựng: Clip ngắn (9:16), Điện ảnh (16:9, 2.39:1) hoặc YouTube dài.
- Lớp Giọng đọc, nhạc tự hạ khi có lời, phụ đề chạy theo giọng.
- Chấm điểm trước khi đăng, lỗi nào sửa được thì có nút sửa ngay.
- Cách làm và giới hạn: [docs/che-do-dung-va-giong-doc.md](docs/che-do-dung-va-giong-doc.md).

## Miên Studio

Trang riêng cho tiệm Miên Gems: mỗi ngày một câu chuyện, năm cảnh cần quay, app dựng thành clip dọc. Mở https://chungvu2505-prog.github.io/LisCine/mien/. Chi tiết: [docs/mien-studio.md](docs/mien-studio.md).

## Kho nhạc thật và bắt nhịp (v93)

- Thả MP3, M4A, WAV vào Kho nhạc, chia bốn mood; dự án nào cũng dùng lại được.
- Dò từng phách thật, hiện vạch trên thanh Nhạc, điểm cắt hít vào phách (lệch tối đa 80 ms).
- Xuất tắt nhạc nền để gắn nhạc trend trong TikTok, Reels.
- Cách làm và giới hạn: [docs/kho-nhac-va-bat-nhip.md](docs/kho-nhac-va-bat-nhip.md).

## Slow motion điện ảnh (v92)

- Chọn Tốc độ “Slow motion cả phim”, hoặc để Tự động với thể loại Tĩnh tại, thiền, trà hay Phim thương hiệu: máy tính chuyện làm chậm ngay từ lúc chọn cảnh. File 60 hình mỗi giây chiếu ở 0,5×.
- Phim đồ vật: ưu tiên món đồ nằm riêng trên nền mờ, nhận ra cảnh cầm trên tay và để dành cho cao trào. Cách làm: [docs/slow-motion.md](docs/slow-motion.md).

## 3D & VFX bằng lời (v89)

- Gõ điều muốn có, ví dụ “khói bay lên từ tay” hay “chữ “An Yên” bằng vàng sau lưng người”. Máy đọc câu, tìm người trong cảnh, bám theo và dựng ngay trên thiết bị, 0đ.
- 14 loại vật 3D, chữ 3D tiếng Việt, 25 hiệu ứng, 11 chất liệu; ảnh, logo và file `.glb` của bạn. Bật Gemini miễn phí thì tả vật bất kỳ.
- Cách làm và giới hạn: [docs/3d-va-vfx.md](docs/3d-va-vfx.md).

## Chỉnh rồi bấm Áp dụng (v88)

- Mọi bảng có thanh Áp dụng ở dưới: nhạc, cảnh, chữ, hiệu ứng, màu, cả lớp. Chọn được phạm vi một cảnh hay mọi cảnh, có nút Hủy.
- Tùy chỉnh nhạc: kiểu, nhịp, cảm xúc, âm lượng, vào ra êm, tiếng gốc, cách khớp hình.
- Trang tự báo khi có bản mới. Cách làm: [docs/thanh-ap-dung.md](docs/thanh-ap-dung.md).

## Chạm là tới, nhạc linh hoạt, cảnh quay tay (v87)

- Chạm thanh màu sang mục Màu; chạm hình, chữ, hiệu ứng, nhạc thì mở đúng bảng của phần đó.
- Bảng Nhạc: nhạc của tôi, AI tạo, tiếng video mẫu hoặc không nhạc; chỉ ra khung nên cắt, nên chuyển và khớp hình vào nhạc.
- Chế độ Quay tay: né chỗ giật và lúc chỉnh khung, nối nhát cắt theo đà máy.
- Cách làm: [docs/quay-tay-va-doc-nhac.md](docs/quay-tay-va-doc-nhac.md).

## Các lớp và làm lại từng phần (v86)

- Dòng thời gian xếp lớp: Chữ, Màu, Hiệu ứng, Hình, Nhạc, Tiếng động; chồng nhiều lớp cùng loại, có hình phủ.
- Tự dựng: chọn phần cần làm rồi bấm Áp dụng. Có kịch bản thì video tự xếp theo cảnh.
- Chép màu từ video mẫu riêng, vòng màu tới lui, xuất LUT `.cube` ngay trong hộp Xuất.
- Cách làm: [docs/cac-lop-va-lam-lai-tung-phan.md](docs/cac-lop-va-lam-lai-tung-phan.md).

## Ổn định hình và nhạc phim (v85)

- **Ổn định hình:** đo đường máy từng khung, làm mượt rồi crop vừa đủ để che mép. Ba mức ở thẻ Cảnh; dựng tự động có nút Chống rung.
- **Nhạc phim:** năm phong cách có chủ đề riêng, dàn nhạc vào dần, nín lặng trước cao trào, cường độ theo cảm xúc từng cảnh.
- Cách làm: [docs/on-dinh-hinh-va-nhac-phim.md](docs/on-dinh-hinh-va-nhac-phim.md).

## Giao diện gọn và bộ luật dựng (v84)

- Cột phải chia bốn thẻ biểu tượng: Tự dựng, Kịch bản, Đánh giá, Cảnh. Chạm một cảnh thì mở thẻ Cảnh.
- Bộ luật mặc định: `rules/cinema_v1_anti_slop.json`. Dán JSON khác ở thẻ Đánh giá để dạy máy cách chấm khác.
- Mỗi file quay có nhãn Hay, Được, Dở kèm lý do.

## AI giải thích và học từ bạn (v83)

- **Giám khảo:** máy dựng thử nhiều bản, chấm 6 tiêu chí theo bộ luật, giữ bản cao điểm nhất và chỉ ra chỗ dễ chán.
- **Nhãn từng đoạn:** Đắt, Giữ, Bỏ kèm độ chắc và lý do. Đổi nhãn thì lần dựng sau theo bạn.
- **Lời dẫn:** mỗi phần có số giây, chỗ nghỉ, chữ cần nhấn, cỡ cảnh; AI không được tự viết mốc giờ.
- **Học:** bỏ cảnh, đổi cảnh, rút ngắn, 👍, 👎 đều thành bài học, lưu trên thiết bị, kiểm chéo rồi mới áp dụng.
- Công thức, khuôn JSON và prompt: [docs/kien-truc-tu-dong-dung.md](docs/kien-truc-tu-dong-dung.md).

## Nhạc nền, chuyển cảnh, keyframe (v79)
- **Nhạc nền tự soạn:** nút nốt nhạc trên thanh dòng thời gian. 16 thể loại video, 54 phong cách, 3 thanh chỉnh. Mỗi bản có 4 chặng (mở đầu, thân bài, cao trào, kết), phách bám nhát cắt, kết về chủ âm và ngân thêm 3 đến 5 giây. Mọi thứ chạy trong trình duyệt. Nguồn tiếng nhạc cụ: `assets/music/CREDITS.txt`.
- **Chuyển cảnh:** cảnh cũ vẫn chạy trong lúc chuyển, cảnh mới chạy lấy đà trước nhát cắt.
- **Keyframe:** phóng, dời, xoay, độ rõ; phím K hoặc nút hình thoi.

## Ba bước

1. **Tiền kỳ & Kịch bản:** thả kịch bản (PDF, Word, văn bản), ảnh hiện trường và ghi chú. Có bóc tách kịch bản, ý tưởng tổng thể, storyboard phác thảo trên ảnh thật, lịch quay có ảnh để in hoặc lưu PDF, rồi chuyển thẳng sang bước 2.
2. **Dựng phim theo mẫu:** học nhịp cắt, chuyển cảnh, hiệu ứng và nhịp nhạc của video mẫu, xếp file quay lên dòng thời gian. Chế độ **Cắt điện ảnh cảm xúc** không cần video mẫu hay kịch bản: máy bỏ đoạn thừa, nhận ra khoảnh khắc đắt (nét mặt, ánh mắt, hành động, vật nổi bật) ngay trên thiết bị, tự xếp cảnh nào trước cảnh nào sau, uốn tốc độ, thêm tiếng động và chữ. **Phong cách cắt** có năm kiểu (hơi thở, trong hành động, theo ánh mắt, hook, theo câu nhạc); máy phân loại từng nhát cắt, soi từng khung quanh điểm vào ra và ghi lý do. Đưa nhạc riêng thì cắt theo câu nhạc, cảnh đắt rơi vào cao trào. Lưu được video mẫu thành phong cách riêng. Mọi cảnh thay được clip, hiệu ứng, tốc độ và khôi phục được bản AI.
3. **Chỉnh màu thông minh:** cân bằng trắng → cân sáng → áp màu mẫu, bật tắt từng bước, chỉnh tay, vòng màu, biểu đồ Waveform, Parade, Vectorscope.

**Xuất:** video MP4, LUT .cube 33³/17³, HaldCLUT, danh sách cắt EDL, lịch quay PDF.

## AI (tùy chọn)

Bấm ✦ trên thanh đầu trang, dán mã API Gemini của riêng bạn. Mã chỉ lưu trên thiết bị. Khi bật, kịch bản, ghi chú và ảnh thu nhỏ được gửi tới Google; với gói miễn phí, Google có thể dùng dữ liệu này để cải thiện sản phẩm. Khi tắt, mọi thứ chạy trên máy: vẫn bóc tách kịch bản cơ bản, dựng theo mẫu và chỉnh màu, nhưng treatment phải tự viết.

Ảnh storyboard do LisCine tự vẽ từ cỡ cảnh, góc máy và ảnh hiện trường, không dùng AI tạo ảnh trả phí.

## Cấu trúc

| Tệp | Vai trò |
| --- | --- |
| `index.html`, `liscine.css` | Khung giao diện và hệ thiết kế |
| `editor-workspace.js` | Trạng thái, dòng thời gian, phát, tự lưu, hoàn tác |
| `editor/prep*.js`, `script.js`, `sketch.js` | Bước 1 |
| `editor/auto.js`, `plan.js`, `analysis.js`, `media.js`, `music.js` | Bước 2 |
| `editor/grade.js`, `color.js`, `glcolor.js` | Bước 3 |
| `editor/export.js` | Xuất dự án |
| `mau-cu.html`, `app.js`, `styles.css`, `wb-inline.js` | Công cụ màu cũ, lưu lại vì có tách người và nền |
| `vendor/` | pdf.js (Apache-2.0), Mediabunny (MPL-2.0) |

## Kiểm tra

`npm test` cho phần tính toán. `npm run test:browser` cho thao tác thật trên trình duyệt; cách tạo video thử nằm trong `.github/workflows/regression.yml`.

## Bật GitHub Pages

**Settings → Pages → Deploy from a branch → main → /(root) → Save.**
