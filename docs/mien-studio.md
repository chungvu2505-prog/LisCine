# Miên Studio, bản 1

Trang riêng tại `/LisCine/mien/`, dùng lại phần đo hình, màu, nhạc và xuất file của LisCine. LisCine không đổi.

## Ý chính

App giao từng cảnh cần quay nên biết sẵn cảnh nào đặt vào đâu, không phải đoán nội dung clip như LisCine. Năm cảnh: Vòng hoàn thành, Quán về đêm, Tay chọn đá, Cận cảnh xâu đá, Một nhịp nghỉ.

## Ba màn hình

1. Hôm nay: câu chuyện, năm cảnh cần quay, chữ sẽ hiện, lịch 10 clip trong khoảng ba tuần, ô nhập số liệu.
2. Thả clip: chọn nhiều clip cùng lúc, app xếp vào cảnh, sửa tay được. Clip cũ dùng lại được, app tránh lấy lại đúng đoạn đã dùng.
3. Duyệt: xem, sửa chữ, đổi đoạn, chọn nhạc hoặc xuất không nhạc, lưu MP4 1080×1920, chép caption.

## Mã

- `mien/kit.js`: kịch bản, khung 9 cảnh (khoảng 20 giây), chọn đoạn đẹp, học từ số liệu. Hàm thuần.
- `mien/make.js`: đo clip, lên màu ấm, vẽ chữ, ghép tiếng, đóng file. Có Gemini thì viết kịch bản và xếp cảnh.
- `mien/app.js`: giao diện, lưu trong IndexedDB `mien-studio`. Kho nhạc dùng chung với LisCine.

## Quy ước

- Kịch bản mẫu nói thẳng với người xem, không giả làm tin nhắn của khách. Chuyện thật phải được người kể đồng ý.
- App nhắc khi chữ hứa chữa bệnh, đổi vận, tài lộc.
- Bản đầu chỉ có loại clip Vòng kể chuyện. Thêm loại khác khi chủ tiệm thấy clip đáng đăng.

## Giới hạn

- Tắt Gemini thì app xếp cảnh bằng số đo, hay nhầm giữa kệ quán và sản phẩm; cần sửa tay.
- Không tự đăng lên TikTok, không tự lấy số liệu.
- File trên 350 MB bị từ chối để tránh tràn bộ nhớ iPad.
- Chưa thử trên iPad thật và chưa thử Gemini bằng khóa thật.

## Bản 2: duyệt, báo cáo và số liệu trong Claude

Trang chính của chủ tiệm là artifact riêng tư https://claude.ai/artifact/Ek3A6P55nk7B7oW5nGDRV5 (slug `6f491d25-2006-495a-b459-d71710f2682c`). Cùng mã với `/LisCine/mien/`; các mục dưới đây chỉ hiện khi mở trong Claude.

- `mien/cloud.js`: báo cáo, kế hoạch, hàng chờ duyệt, số liệu. `mien/queue.js`: hàm thuần dựng lệnh cho Buffer. `tools/mien-artifact.mjs`: gom file để cập nhật artifact.
- Dữ liệu chung: `posts` (bài), `plans` (kế hoạch), `reports` (báo cáo), `stats` (số chủ tiệm tự nhập).
- Trạng thái bài: review, changes, sending, waiting, scheduled, check, dropped. Chỉ nút Duyệt trên trang mới được ghi `approved` và đưa bài sang `sending` hoặc `waiting`.
- Trang thử gửi video thẳng sang Buffer. Không được thì bài ở `waiting`, Claude chuyển file ở lần làm việc buổi sáng hoặc khi chủ tiệm nhắn.
- Hai lịch: mỗi sáng 7:41 và Chủ nhật 19:38 (giờ Việt Nam).
- Trong Claude, trang không gọi được Gemini; kịch bản do Claude viết qua kế hoạch.

Giới hạn: Buffer không cho đọc nội dung bình luận qua kết nối này, chỉ có số liệu. Clip và nhạc đã thêm ở trang GitHub không tự chuyển sang trang trong Claude. Video tối đa 32 MB, gửi thẳng sang Buffer khoảng 22 MB.
