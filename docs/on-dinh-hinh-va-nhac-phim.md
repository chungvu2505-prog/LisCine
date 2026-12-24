# Ổn định hình và nhạc phim trong LisCine (v85, 24/12/2026)

## Ổn định hình (`editor/stabilize.js`)

1. **Đo:** đọc từng khung trong đoạn được dùng, chia thành nhiều ô nhỏ, tìm xem mỗi ô dời đi đâu. Lấy phép dời, xoay, phóng chung của số đông, nên người đi lại trong khung ít làm lệch kết quả.
2. **Làm mượt:** thử lần lượt đứng yên, trôi đều, cong mềm. Chọn đường có `độ rung còn lại + giá × phần cắt khung` nhỏ nhất.
3. **Crop:** tính mức phóng nhỏ nhất để không khung nào hở mép.

| Mức | Phóng tối đa | Hợp với |
|---|---|---|
| Ít cắt khung | 1,06 | Rung nhẹ |
| Đề xuất | 1,14 | Quay tay thường ngày, mức dùng khi dựng tự động |
| Mượt nhất | 1,25 | Rung mạnh, chấp nhận mất hình |

Dựng tự động chỉ ổn định cảnh rung thật và khi độ rung giảm được ít nhất 30%. Phép sửa nằm trong cảnh, tệp gốc giữ nguyên.

Đo lại trên hình đã sửa của tám đoạn quay thật, mức Đề xuất: độ rung giảm từ 20% tới 77%, không khung nào hở mép.

**Giới hạn:** không sửa được nhòe do rung và méo kiểu "thạch rau câu" của cảm biến. Cảnh có người chiếm gần hết khung có thể đo sai.

## Nhạc phim (`editor/score.js`)

| Phong cách | Nhịp | Người kể |
|---|---|---|
| Chủ đề cảm xúc | 64–78 | Piano, rồi cello, violin |
| Sử thi dàn nhạc | 78–96 | Oboe, kèn cor, trống lớn |
| Đế chế cổ đại | 74–90 | Sáo pan, kalimba, trống bộ lạc |
| Piano tâm sự | 62–76 | Piano, dây nền |
| Hoài niệm Á Đông | 58–72 | Sáo trúc, violin, cổ tranh |

- **Chủ đề:** một giai điệu tám ô đi suốt phim. Phần lớn đi liền bậc, có một tiếng gọi quãng rộng, và nốt trì hoãn được giải xuống.
- **Hòa âm:** bè trầm đi xuống từng bậc, hợp âm treo rồi mới giải.
- **Dàn nhạc:** một nhạc cụ mở đầu, thêm dần từng lớp. Gần một phách im lặng ngay trước cao trào, rồi cả dàn vào.
- **Theo hình:** mỗi cảnh có một mức cảm xúc, nhạc dâng và lắng theo mức đó.
- **Diễn tấu:** nốt dài dâng hoặc lắng dần, rung vào muộn, sáo luyến từ dưới lên, nốt chung giữa hai hợp âm được ngân tiếp.

“Đế chế cổ đại” chỉ mượn không khí (dây trầm, trống bộ lạc, sáo pan, kalimba). Giai điệu do máy viết mới, không lấy từ game nào.

**Giới hạn:** tiếng nhạc cụ là mẫu thu miễn phí, không bằng dàn nhạc thật. Claude chỉ kiểm được bằng số đo (độ to từng chặng, tiếng chủ đề so với phần đệm, khoảng lặng), không nghe được.

## Nguồn

- Grundmann, Kwatra, Essa, *Auto-Directed Video Stabilization with Robust L1 Optimal Camera Paths*, CVPR 2011.
- Bannister và cộng sự, *Suppressing the Chills*, Frontiers in Psychology 2018: tổng hợp các đặc điểm nhạc gắn với cảm giác nổi da gà.
- Berklee Online, *What Iconic Movies Teach About Timing, Pacing, and Emotional Contour in Film Scoring*.
- Aftermath, trích sách về nhạc Age of Empires.
