# Chế độ dựng, giọng đọc và kiểm tra trước khi đăng (v91)

## Ba chế độ

| | Clip ngắn Viral | Điện ảnh & Kể chuyện | YouTube dài & Thương mại |
|---|---|---|---|
| Khung | 9:16 | 16:9 hoặc 2.39:1 | 16:9 |
| Khung hình | 30 | 24 | 30 (đổi 60 khi xuất) |
| Mỗi cảnh | 1–2,5 giây | 3–6 giây | 2,5–5 giây |
| Âm lượng | -14 LUFS | khoảng -17 LUFS | khoảng -15 LUFS |

Đỉnh âm luôn dưới -1 dBTP. Chưa chọn chế độ thì app chạy như v89. Mã: `editor/modes.js`, `editor/modebar.js`.

## Clip ngắn

- Bốn chặng: Hook, Khám phá, Điểm nhấn, Kết. Cảnh mở được chấm theo nét và sáng 30%, người hoặc hành động 25%, chủ thể ở giữa 25%, màu nổi 20%. Cảnh có độ sáng dưới 45 không được mở đầu.
- Luôn có câu mở và lời kết, trừ khi tắt phần Chữ hoặc chọn Nối vòng. Thứ tự lấy chữ: lời người dùng, gợi ý của Gemini, tên dự án.
- Tối đa hai chuyển cảnh, tiếng động nhẹ ở câu mở và hai chỗ sang chặng. Không mở từ màn đen, không phủ hạt lấp lánh cả clip.
- Ảnh tĩnh tự phóng nhẹ từ 1,00 lên 1,06. Chữ nằm trong vùng an toàn: chừa trên 10%, dưới 18%, phải 14%.

Mã: `editor/viral.js`, phần `viral` trong `editor/auto.js`.

## Giọng đọc

Lớp riêng `o1`. Ba nguồn: thu micro, chọn file, giọng Gemini. Nhạc hạ 10 đến 14 dB khi có lời (vào 120 ms, nhả 350 ms), nghe thử và file xuất giống nhau. Phụ đề 3 đến 5 từ, chia theo những quãng có tiếng; đây là ước lượng theo độ dài chữ, không phải nhận dạng từng từ.

- Giọng có sẵn của máy (Web Speech) chỉ nghe thử được: trình duyệt không cho ghi lại.
- Không dùng địa chỉ Edge TTS vì đó không phải dịch vụ công khai của Microsoft.

Mã: `editor/voice.js`, `editor/loudness.js`, `speak` và `transcribe` trong `editor/gemini.js`.

## Kiểm tra trước khi đăng

`editor/ready.js` đo trên chính bản dựng khi mở hộp Xuất: khung đầu, câu mở, vùng an toàn, âm lượng, dải màu, lớp âm thanh, hạt phủ, lời kết, chủ đề. Lỗi đỏ trừ 20 điểm, vàng trừ 10. Điểm này đo lỗi kỹ thuật, không dự đoán lượt xem. So chủ đề cần Gemini nhìn cảnh; tắt Gemini thì app nói rõ là chưa so.

## File xuất

Khung hình được đổi sang I420, BT.709, dải truyền hình trước khi mã hóa (`editor/yuv.js`, `editor/tv.js`). Trước v91, file ra ở dải đầy đủ nên có trình phát hiện sai độ tương phản. Trình duyệt không nhận khung I420 thì quay về cách cũ.

## Chưa kiểm chứng

Safari trên iPad thật, Gemini với khóa thật (gắn thẻ, giọng đọc).
