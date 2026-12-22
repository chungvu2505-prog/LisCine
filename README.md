# LisCine – Cân chỉnh màu theo ảnh tham chiếu

LisCine là công cụ cân chỉnh màu chạy trực tiếp trên trình duyệt. Ảnh được xử lý ngay trên thiết bị, không tải lên máy chủ.

## Chức năng

- Chọn ảnh gốc và ảnh tham chiếu từ Ảnh hoặc Tệp.
- Chuyển tông màu bằng thuật toán Reinhard trong không gian CIE Lab.
- Tự động cân bằng sáng và sắc trắng.
- Điều chỉnh cường độ áp màu từ 0–100%.
- So sánh ảnh trước và sau.
- Xuất LUT định dạng `.cube` ở mức 17³ hoặc 33³.
- Tự thu nhỏ ảnh làm việc, cạnh dài tối đa 1800 px để giảm tải bộ nhớ.

## Bật GitHub Pages

1. Mở repository LisCine trên GitHub, vào **Settings → Pages**.
2. Trong **Build and deployment**, chọn **Deploy from a branch**.
3. Chọn nhánh **main**, thư mục **/(root)** rồi nhấn **Save**.

Sau khi GitHub triển khai xong, mở:  
https://chungvu2505-prog.github.io/LisCine/

Trên iPad, mở bằng Safari. Có thể chọn **Chia sẻ → Thêm vào màn hình chính** để cài LisCine như ứng dụng.

## Kiểm tra nhanh

### DaVinci Resolve

1. Trong LisCine, chọn ảnh gốc và ảnh tham chiếu, cân chỉnh rồi xuất tệp `.cube`.
2. Trong DaVinci Resolve, mở trang **Color**, vào trình quản lý LUT và chọn **Open LUT Folder**.
3. Chép tệp LUT vào thư mục LUT, làm mới danh sách rồi áp LUT lên một clip để kiểm tra.

### CapCut

1. Xuất tệp `.cube` từ LisCine.
2. Mở dự án CapCut và tìm mục LUT hoặc nhập LUT tùy chỉnh nếu phiên bản đang dùng hỗ trợ.
3. Nhập tệp và kiểm tra kết quả trên clip. Khả năng nhập LUT tùy nền tảng và phiên bản CapCut.

### Kiểm tra ngoại tuyến trên Safari iPad A16

1. Mở trang LisCine đã triển khai bằng Safari và chờ tải xong.
2. Chọn **Chia sẻ → Thêm vào màn hình chính**, mở LisCine một lần khi vẫn có mạng.
3. Bật Chế độ máy bay rồi mở lại LisCine. Kiểm tra giao diện có tải được khi ngoại tuyến hay không.

## Lưu ý về LUT

LUT `.cube` là phép biến đổi màu tĩnh được tạo từ cặp ảnh gốc và ảnh tham chiếu hiện tại. LUT không tự thích ứng khi đổi cảnh, độ sáng hoặc điều kiện ánh sáng. Hãy cân chỉnh lại với cảnh mới.

## Chi phí và phạm vi

LisCine xử lý ảnh cục bộ, không cần backend hoặc API trả phí. Bản này chỉ tập trung vào Phase 1; chưa triển khai phát hiện cảnh hay xuất dữ liệu timeline.

## Chạy thử trên máy tính

Nếu có Python, mở terminal tại thư mục dự án và chạy:

```bash
python3 -m http.server 8000
```

Sau đó mở http://localhost:8000.

## Giấy phép

MIT. Xem tệp LICENSE.
