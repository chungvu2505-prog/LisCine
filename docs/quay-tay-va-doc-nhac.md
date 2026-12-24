# Dựng cảnh quay tay và đọc nhạc (v87, 25/12/2026)

## Quay tay (`editor/handheld.js`)

Đo tay máy 10 lần mỗi giây, ghi lại 5 mốc mỗi giây: máy trôi nhanh bao nhiêu, đổi hướng gấp không, run nhiều không. Từ đó chia ra:

| Trạng thái | Cách nhận | Xử lý |
|---|---|---|
| Khung thở nhẹ | Trôi chậm, run ít | Giữ, ưu tiên làm điểm vào và điểm ra |
| Chỉnh khung | Đang yên, dời nhanh dưới một giây rồi lại yên | Bỏ |
| Giật máy | Đổi vận tốc đột ngột hoặc run mạnh | Bỏ, tránh ở hai mép cắt |
| Cú lia có chủ ý | Đi đều một hướng, kéo dài | Giữ, nối với cảnh cùng hướng |

- **Điểm cắt:** mỗi cảnh được nhích tối đa 0,9 giây trong clip gốc. Cả chuỗi được chọn cùng lúc, tính giật ở mép, khung có yên không, nét mặt, khoảnh khắc đắt và đà máy nối giữa hai cảnh. Độ dài trên phim không đổi nên vẫn đúng nhạc.
- **Nhịp:** cảnh dài hơn khoảng 12%, ưu tiên cắt lúc thở, theo ánh mắt, sang phản ứng.
- **Ổn định:** nét mặt và khoảnh khắc lắng dùng mức “Giữ hơi tay”, chỉ gỡ phần run nhanh. Cảnh còn lại dùng mức Đề xuất.
- Chỉ bật khi hơn 35% tư liệu là quay tay. Clip giật gần hết chỉ bị bỏ tối đa 45%.

Đo trên 20 clip thật, bốn thể loại, so với tắt chế độ này (chưa tính ổn định hình): phần dính lúc chỉnh khung từ trung bình 2,4% xuống 0%, điểm nối đà máy từ 0,16 lên 0,23. Giật ở mép cắt vốn đã thấp nên gần như không đổi. Đây là số đo do chính LisCine tính, chưa có người xem chấm.

## Đọc nhạc (`editor/musicmap.js`, `editor/musicpanel.js`)

- **Nên cắt:** phách nhấn, đầu ô nhịp, đầu câu. Nhạc êm thì thưa, nhạc dâng thì dày.
- **Nên chuyển:** đầu ô nhịp mà độ to hai ô sau khác hẳn hai ô trước: nhạc dâng, nhạc lắng, cao trào.
- **Khớp cắt:** dời các nhát đang có vào phách gần và mạnh, mỗi cảnh đổi độ dài trong khoảng 0,55 đến 1,7 lần, không vượt quá phần hình còn lại.
- **Đặt chuyển:** chỉ chạy khi người dùng bấm. Tự động chuyển cảnh vẫn tắt.
- **Dựng lại:** chọn cảnh và cắt mới theo bài.

Bài không có nhịp rõ thì máy nói thẳng là chưa gợi ý được.

## Chạm là tới

Thanh màu mở mục Màu. Hình, chữ, hiệu ứng, nhạc, tiếng động mở mục Dựng với bảng riêng. Muốn chỉnh màu riêng một cảnh: chạm cảnh, bấm nút Màu.

## Nguồn

- PremiumBeat, về nối hai cảnh cùng có chuyển động máy: nối cùng hướng, hoặc đợi máy chuyển hướng rồi mới cắt.
- Yilmaz, Lotman, Karjus, Tikka, Frontiers in Neuroscience 2023: chuyển động máy ảnh hưởng cảm giác nhập cuộc, chưa chắc ảnh hưởng cảm xúc.
- Ngưỡng nhận biết rút từ 20 clip quay tay thật của người dùng.
