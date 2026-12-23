# LisCine – Áp màu cho video

LisCine chạy trực tiếp trên trình duyệt và không cần API trả phí. Video, ảnh không rời khỏi máy, trừ ảnh thu nhỏ khi bạn tự bật AI ở mục Dựng.

## Cách sử dụng

1. Chọn **Video gốc của bạn** từ Ảnh hoặc Tệp.
2. Chọn **Video màu mẫu** làm Reference Video mặc định. LisCine lấy 5 khung hình rải đều, thu nhỏ cạnh dài tối đa 420 px và gộp thống kê màu. Có thể chọn **Ảnh màu mẫu** làm phương án dự phòng.
3. Bấm phát hoặc tua video gốc để xem trước style màu.
4. Chọn **Tự nhiên cân bằng**, **Điện ảnh dịu** hoặc **Trong trẻo giữ da**; điều chỉnh Cường độ style, Saturation, tương phản và mức giữ sáng gốc.
5. Dừng tại khung hình cần lấy màu, chọn LUT 17³ hoặc 33³ rồi bấm **Xuất LUT (.cube)**.

Có thể chọn một ảnh gốc thay cho video để thử nhanh. Chế độ mặc định vẫn là video.

## Hiệu năng trên iPad

Khung hình xử lý được thu nhỏ với cạnh dài tối đa 1280 px. Ứng dụng chỉ tạo ảnh làm việc tạm cho từng khung hình xem trước và giải phóng canvas sau khi đọc dữ liệu. Nên dùng video H.264/MP4 có độ phân giải phù hợp và đóng các ứng dụng nặng nếu Safari thiếu bộ nhớ.

## Mục II · Dựng

- Dòng thời gian nhiều lớp (chữ, hình, âm thanh): cắt, tách, kéo đổi lớp, khóa, hoàn tác, lưu dự án trên thiết bị.
- **✦ Dựng tự động:** chọn video mẫu và video của bạn. LisCine học nhịp cắt, chuyển cảnh, nhịp nhạc và tỷ lệ khung của mẫu, tạo nhạc nền không bản quyền cùng tốc độ rồi xếp cảnh lên dòng thời gian. Từng cảnh thay được clip, đổi đoạn, khóa lại và dựng tiếp.
- **AI (tùy chọn):** bật Gemini và dán mã API của riêng bạn để AI hiểu nội dung, chọn cảnh và viết chữ. Mã chỉ lưu trên thiết bị. Khi bật, ảnh thu nhỏ của video được gửi tới Google; với gói miễn phí, Google có thể dùng dữ liệu này để cải thiện sản phẩm. Khi tắt, mọi thứ chạy trên máy.
- Chưa có: xuất video hoàn chỉnh.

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

Mục Màu sắc: video + ảnh màu mẫu → xem trước trực tiếp → xuất LUT. Mục Dựng: dựng thủ công và tự động. Không có backend hay API trả phí, chưa xuất MP4.
