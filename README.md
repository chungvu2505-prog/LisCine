# LisCine – Áp màu cho video

LisCine chạy trực tiếp trên trình duyệt, không tải video/ảnh lên máy chủ và không cần API trả phí.

## Cách sử dụng

1. Chọn **Video của bạn** từ Ảnh hoặc Tệp.
2. Chọn **Ảnh màu mẫu** có tông màu mong muốn.
3. Bấm phát hoặc tua video để xem trước màu được áp lên từng khung hình.
4. Điều chỉnh **Cường độ áp màu**, **Tự động cân bằng** và thanh **Trước / Sau**.
5. Dừng tại khung hình cần lấy màu, chọn LUT 17³ hoặc 33³ rồi bấm **Xuất LUT (.cube)**.

Có thể chọn một ảnh gốc thay cho video để thử nhanh. Chế độ mặc định vẫn là video.

## Hiệu năng trên iPad

Khung hình xử lý được thu nhỏ với cạnh dài tối đa 1280 px. Ứng dụng chỉ tạo ảnh làm việc tạm cho từng khung hình xem trước và giải phóng canvas sau khi đọc dữ liệu. Nên dùng video H.264/MP4 có độ phân giải phù hợp và đóng các ứng dụng nặng nếu Safari thiếu bộ nhớ.

LisCine chỉ xem trước màu trên video, chưa xuất lại video thành MP4. LUT được tạo từ thống kê màu của khung hình hiện tại và ảnh mẫu; khi đổi cảnh hoặc ánh sáng, hãy cân chỉnh và xuất LUT lại.

## Bật GitHub Pages

1. Mở repository, vào **Settings → Pages**.
2. Chọn **Deploy from a branch**.
3. Chọn nhánh **main**, thư mục **/(root)** rồi nhấn **Save**.

Mở ứng dụng: https://chungvu2505-prog.github.io/LisCine/

## Kiểm tra LUT

- **DaVinci Resolve:** mở trang Color → LUTs → Open LUT Folder, chép tệp .cube vào thư mục LUT, làm mới danh sách rồi áp LUT lên clip.
- **CapCut:** tìm mục LUT/nhập LUT tùy phiên bản và nền tảng; khả năng hỗ trợ tùy phiên bản ứng dụng.

## Kiểm tra PWA ngoại tuyến trên Safari iPad

1. Mở LisCine bằng Safari khi có mạng và chờ tải xong.
2. Chọn Chia sẻ → Thêm vào màn hình chính, mở ứng dụng một lần khi còn mạng.
3. Bật Chế độ máy bay và mở lại để kiểm tra phần giao diện đã lưu ngoại tuyến.

## Phạm vi và chi phí

Bản này tập trung Phase 1: video + ảnh màu mẫu → xem trước trực tiếp → xuất LUT. Không có backend, API trả phí, xuất MP4 hay chức năng Phase 2.
