# Các lớp dòng thời gian và làm lại từng phần (v86, 25/12/2026)

## Thứ tự lớp (`editor/layers.js`)

Từ trên xuống: Chữ, Màu, Hiệu ứng, Hình phủ, Hình, Nhạc, Tiếng động. Mỗi loại mở thêm được nhiều lớp để chồng. Lớp Màu và Hiệu ứng phủ lên mọi hình bên dưới trong khoảng thời gian của nó.

Chạm tên lớp để thêm, làm lại, mở lớp mới hoặc xóa cả lớp. Lớp "phủ cả phim" tự dài theo phim cho tới khi người dùng tự kéo.

## Tự dựng theo phần (`editor/auto.js`)

Chọn phần: Cắt cảnh, Tốc độ, Chống rung, Màu, Hiệu ứng, Chữ, Nhạc, rồi bấm Áp dụng.

- Có Cắt cảnh: dựng mới. Phần không chọn thì giữ lớp cũ; nhạc cũ được dùng làm nhịp cắt.
- Không có Cắt cảnh: giữ nguyên nhát cắt, chỉ làm lại phần được chọn, gộp thành một bước hoàn tác.
- Làm lại chỉ thay đoạn do máy đặt (`auto: true`). Đoạn thêm tay được giữ.

## Tốc độ (`editor/pace.js`)

| Cảnh | Quyết định |
|---|---|
| Có đỉnh hành động | Uốn cong, chậm nhất đúng khoảnh khắc đó |
| Cú máy dài, dừng đẹp | Đi nhanh rồi chậm lại ở đích |
| Nét mặt, ánh mắt | Chậm nhẹ, nếu file đủ khung mỗi giây |
| Ít chuyển động | Nhanh 1,35× |
| Đang dùng tiếng gốc | Giữ nguyên |

Đổi tốc độ giữ nguyên độ dài cảnh trên dòng thời gian, nên không lệch nhạc.

## Theo kịch bản (`editor/follow.js`)

Có kịch bản ở bước 1 thì mỗi cảnh thành một phần của phim và chỉ lấy clip đã ghép cho cảnh đó. Điểm ghép: số cảnh trong tên file, tên và nhãn trùng từ, sáng tối, cỡ cảnh, có người, mức chuyển động, trừ điểm khi lệch thứ tự quay.

Giới hạn: không có AI thì máy không hiểu nội dung hình, chỉ đoán theo các dấu hiệu trên. Người dùng đổi được cảnh của từng clip và lựa chọn đó luôn thắng.

## Màu và LUT

- Lớp màu: bảy tông có sẵn, đổi tông theo mạch phim, hoặc chép từ video mẫu riêng (cả video hay một khung).
- Khi có lớp màu mang mẫu, từng cảnh chỉ cân sáng, để không áp mẫu hai lần.
- LUT .cube 33³ hoặc 17³: riêng lớp màu, riêng cảnh, gộp cảnh với lớp màu, hoặc mỗi cảnh một file. LUT chỉ chứa màu; hạt phim, tối góc và các hiệu ứng khác không nằm trong LUT.
- Vòng màu có nhật ký riêng cho từng cảnh: ‹ về trước, › tới sau.

## Hình phủ

Cảnh ở lớp trên được ghép thật lên cảnh dưới, cả khi xem và khi xuất. Khi xem trước, tối đa ba video phủ cùng lúc; khi xuất thì không giới hạn.
