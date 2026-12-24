# 3D & VFX bằng lời (v89)

Mọi thứ chạy trên máy người dùng, không tốn tiền, không cần máy chủ.

## Đường đi của một yêu cầu
1. `editor/intent.js` đọc câu tiếng Việt (có dấu hoặc không dấu): vật, chất liệu, màu, vị trí, lúc nào, chuyển động, sau người hay trước. Chữ không hiểu thì báo “Chưa hiểu”, không làm bừa.
2. Có bật Gemini (khóa miễn phí của người dùng): `plan3d` trong `editor/gemini.js` gửi 4 ảnh nhỏ của cảnh và danh mục vật; kết quả lọc qua `cleanItem`. Vật ngoài danh mục (rồng, xe máy) được ghép từ khối cơ bản (`shape: "made"`). Lỗi mạng thì quay về bước 1.
3. `editor/vfxpanel.js` xem cảnh: MoveNet tìm đầu, mặt, thân, chân; MediaPipe Hands tìm tay ở cảnh cận; đo hướng, màu và độ sáng.
4. `editor/track.js` làm mượt vị trí, không vắt qua nhát cắt. Cảnh bên dưới đổi thì `underSign` khác đi và bảng hiện “Bấm Áp dụng để bám lại”.
5. `editor/scene3d.js` (three.js) và `editor/vfx.js` (shader) vẽ theo thời gian, nên xem trước và xuất giống nhau. Vật sau lưng dùng mặt nạ người từ `editor/person.js`.

## Lớp
Đoạn 3D có `kind: "scene"`, nằm giữa Hiệu ứng và Hình, vẽ trước lớp màu nên cùng tông với phim. Chỉnh ở bảng là bản nháp (`state.draft3`), bấm Áp dụng mới vào phim.

## Giới hạn
- Bộ hiểu trên máy chỉ biết các từ trong `intent.js`; muốn vật bất kỳ cần bật Gemini.
- Vật ghép từ khối cơ bản đơn giản hơn mô hình của dịch vụ trả phí. Có thể nhập file `.glb` (không nén Draco/Meshopt).
- Chưa đo trên iPad thật.

## Thư viện
three.js 0.188.0 (MIT), MediaPipe Selfie Segmentation và Hands (Apache-2.0). Giấy phép nằm trong `vendor/`.
