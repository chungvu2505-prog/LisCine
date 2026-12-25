# Kho nhạc thật và bắt nhịp (v93)

## Nguồn nhạc

Thứ tự ở mục Nhạc: Nhạc MP3 của tôi / Kho nhạc (mặc định), tiếng của video mẫu, không nhạc, Tự tạo nhạc bằng code (Thử nghiệm - Synth). App không bao giờ tự chọn Synth.

- Kho có bốn mood: Sang trọng / Đá quý, Trà đạo / Thiền / Thư giãn, Nhịp nhanh / Bán hàng / TikTok, Điện ảnh / Cảm xúc.
- File nằm trong IndexedDB riêng (`liscine-music`) trên máy, tạo dự án mới vẫn còn. Không tải lên mạng. Xóa dữ liệu trang web trong Safari thì mất kho.
- LisCine không kèm sẵn bài nào: giấy phép Pixabay, Mixkit không cho phát lại file nhạc rời trên trang khác. Người dùng tự tải về rồi thả vào.
- Chưa chọn bài thì app lấy bài lâu chưa dùng nhất trong mood hợp thể loại. Kho trống thì vẫn dựng, không nhạc, có lời nhắc.

Mã: `editor/library.js`.

## Bắt nhịp

`readBeats` trong `editor/beats.js`: giải mã ở 22 kHz, đo tiếng gõ, tiếng trầm (trống kick) tính nặng hơn hi-hat, rồi đi theo từng phách nên bài nhanh chậm nhẹ vẫn đúng. Kết quả: BPM, `beats[]` (giây từng phách), phách nhấn, cao trào (`peak`). Số liệu được nhớ cùng bài hát.

- Đoạn nhạc được chọn sao cho cao trào rơi vào khoảng hai phần ba phim.
- Điểm cắt đặt trên phách; dựng xong kiểm lại, nhát nào lệch quá 80 ms thì hít vào.
- Hết phim nhạc tắt dần 0,5 giây.
- Vạch trên thanh Nhạc: trắng là phách, trắng cao là đầu ô nhịp hoặc tiếng gõ mạnh, vàng là chỗ nên cắt, hồng là chỗ nên chuyển cảnh, ▲ là cao trào.

Kết quả đo trên bài tạo sẵn có đáp án (118, 128 và 92 dần lên 99 BPM): phách lệch khoảng 6 ms. Bài “Vibe Ace” của Kevin MacLeod: 96% phách trùng thư viện librosa trong 80 ms. Nhạc co giãn nhiều như Hungarian Dance: chỉ khoảng 63%, nên bài không có trống rõ thì cần nghe lại bằng tai.

## Bộ nhớ trên iPad

Mỗi lúc chỉ giải mã một bài, xong là bỏ bản giải mã. Đổi bài khi chưa tới lượt thì bỏ qua bài cũ. Trình phát của bài đã gỡ khỏi dòng thời gian được giải phóng.

## Xuất tắt nhạc nền

Nút ở đầu hộp Xuất. Bỏ nhạc nền, giữ giọng đọc, tiếng động và tiếng gốc nếu cảnh đang mở tiếng. Tên file thêm “ - khong nhac”. Mở lại trang thì nút tự tắt.
