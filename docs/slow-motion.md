# Slow motion và phim đồ vật (v92)

Rút ra từ lần dựng thử 14 clip đá quý quay 60 hình mỗi giây, dọc, cầm tay.

## Bản cũ sai ở đâu
- Chọn cảnh ở tốc độ gốc rồi mới kéo chậm: cảnh cầm tay bị chấm là “rung máy” dù chiếu chậm thì êm, cú lia quá nhanh vẫn được chọn.
- Không biết cảnh cầm vòng trên tay là hình đắt nhất.
- Thể loại trà đạo nhận tông “Phim lạnh”.

## Cách làm mới (`editor/slowmo.js`)
1. `slowRate`: 60 hình/giây → 0,5×; 120 → 0,3×; 24 đến 30 → 0,7× kèm lời nhắc nên quay 60 hình/giây.
2. `stretch`: đổi mỗi file sang thời gian trên phim, giảm rung và tốc độ lia theo cùng tỷ lệ. Mọi bước chấm điểm, chọn đoạn, đặt nhát cắt làm trên thời gian đó, xong mới đổi về giây của file.
3. `subject`: vật nét trên nền mờ được cộng điểm; `findHands` xem mỗi 1,3 giây một khung, xoay bốn hướng để nhận ra bàn tay quay cận. Thấy tay từ hai khung trở lên mới tính.
4. `arcOf`: mở bằng không gian, cảnh trên tay nằm ở 50 đến 86% phim, kết bằng hình lặng, không cảnh nào quá dài.
5. Cảnh đầu mờ vào, cảnh cuối tắt dần. Thể loại đồ vật mặc định tông Phim ấm.

## Giới hạn
- Máy không đọc được chữ trên biển hiệu, nên có thể cắt khi tên quán chưa hiện đủ. Dời điểm vào ở thẻ Cảnh.
- Lần dựng đầu lâu hơn vì phải tìm bàn tay, tối đa 90 giây, clip nhiều màu da được xem trước; kết quả được nhớ cho lần sau.
- Chế độ Clip ngắn vẫn dùng slow motion nhưng không mờ vào từ màn đen, và cảnh trên tay được cộng điểm khi chọn cảnh mở đầu.
