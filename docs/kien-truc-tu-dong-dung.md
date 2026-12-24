# Kiến trúc tự động dựng của LisCine (v84, 24/12/2026)

LisCine chạy hoàn toàn trên trình duyệt: JavaScript thuần, WebCodecs, MoveNet, IndexedDB, và Gemini bằng mã riêng của người dùng (không bắt buộc). Không có máy chủ, Next.js, Python, FFmpeg hay Whisper, nên bốn năng lực dưới đây được làm bằng hàm thuần trong `editor/`.

## 1. Luồng dữ liệu

```
File quay
  │  media.js + analysis.js     mỗi 0,2 giây: rung, nét, sáng, mặt người, cú máy
  ▼
Mốc (moments) ── scenes.js      sức hút, loại khoảnh khắc
  │
  ├─► segments.js               GIỮ / ĐẮT / BỎ + độ chắc + lý do ◄── người dùng đổi nhãn
  │
  ├─► director.js               kịch bản 5 phần → chọn đoạn (beam search) → độ dài → điểm cắt
  │        ▲       │
  │        │       ▼
  │        │   critic.js        18 bản thử → chấm 6 tiêu chí theo bộ luật → sửa từng bước → giữ bản cao nhất
  │        │       │
  │        │       ▼
  │        │   Dòng thời gian ──► người dùng sửa, 👍, 👎
  │        │                          │
  │        └── learn.js ◄─────────────┘   cặp thích hơn / kém hơn → trọng số, nhịp, ví dụ
  │                │
  │                └─► gemini.js, cinema.js   ví dụ gu dựng gửi kèm khi AI bật
  ▼
schema.js                       kiểm rồi xuất JSON: SegmentAnalysis, EditDecisionList, CinemaScript
```

## 2. Công thức

### Phân loại đoạn (`segments.js`)

- Chất lượng một mốc: `q = 0,30·vững + 0,25·nét + 0,10·sáng + 0,35·sức hút`. Mốc hỏng có `q = 0`.
- `P(giữ) = σ((q − θ) / 0,05)`. `θ` là ngưỡng của chính clip đó, nên clip nào cũng được so với chính nó.
- `P(đắt) = σ((w − θw) / 0,04)`. `θw` là mức 93% sức hút của toàn bộ tư liệu.
- `P(giữ) < 0,5` là BỎ. Còn lại, `P(đắt) ≥ 0,5` là ĐẮT, không thì GIỮ.
- Độ chắc: BỎ là `1 − P(giữ)`; ĐẮT và GIỮ là số nhỏ hơn giữa `P(giữ)` và khả năng của nhãn. Đây là mức chắc của công thức, chưa được hiệu chỉnh bằng số liệu lớn. Tỷ lệ đúng thật hiện ở mục “AI học từ bạn”.

### Chấm từng video (`segments.js`)

`Điểm = 0,50·chất lượng + 0,35·sức hút + 0,15·tỷ lệ dùng được`, tính trên tám mốc tốt nhất của clip. Từ 0,68 là Hay, dưới 0,52 là Dở. Hai mốc này chọn theo 20 clip quay thật, có thể cần chỉnh khi gặp kiểu tư liệu khác.

### Bộ luật (`rules.js`, `rules/cinema_v1_anti_slop.json`)

Bộ luật “Cinema Standard (Anti-Slop)” do người dùng soạn là bộ mặc định. Dán hoặc mở JSON khác ở thẻ Đánh giá là máy đổi cách chấm. Mục lạ được báo lại, không lặng lẽ bỏ qua.

| Mục trong JSON | Máy làm gì | Mức |
|---|---|---|
| `weights` | Trọng số sáu tiêu chí của giám khảo | Tính điểm |
| `require_new_info_per_cut` | Cảnh sau phải khác chủ thể, cỡ cảnh, bối cảnh hoặc có hành động mới | Trừ 0,03 mỗi chỗ |
| `preserve_dramatic_pauses_sec` | Chừa ít nhất 0,35 giây sau đỉnh cảm xúc bằng cách lùi điểm vào; chỗ nghỉ của lời dẫn nằm trong 0,35–1,2 giây | Tự sửa, còn thiếu thì trừ 0,03 |
| `prefer_j_l_cuts` | Tách tiếng gốc, cho đổi sớm (J) hoặc muộn (L) tới 0,4 giây | Chỉ khi chọn “Không nhạc, giữ tiếng gốc” |
| `forbid_periodic_autocut` | Bắt các cảnh dài gần bằng nhau, hoặc ba cảnh liền bằng nhau | Trừ 0,03–0,06 |
| `min_angle_or_scale_delta_deg` | Cùng chủ thể thì khung phải đổi đủ | Trừ 0,02 |
| `axis_180_policy` | So hướng mặt và hướng lia giữa hai cảnh cùng phần | Cảnh báo; `forbid` thì trừ 0,05 |
| `hook_requires_payoff` | Chủ thể mở đầu phải trở lại ở nửa sau với hình đủ mạnh | Trừ 0,05 |
| `teleprompter_tags` | Bản đọc có thẻ BEAT, EMPHASIS, LOWER, HOLD_EYE | Xuất ở thẻ Kịch bản |
| `reject_ungrounded_timestamps` | Cảnh lấy hình ngoài tệp nguồn thì loại cả bản dựng, không tắt được | Cổng chặn |
| `max_consecutive_talking_head_sec` | Người nói liền quá 25 giây thì loại bản dựng | Cổng chặn |

Mức trừ điểm do LisCine đặt, vì bộ luật không ghi. Hai chỗ chỉ là ước lượng từ hình:

- **30 độ:** máy không đo được góc quay. Nó coi thay đổi cỡ chủ thể khoảng 1,3 lần, hoặc bố cục đổi rõ, là tương đương 30 độ.
- **Trục 180:** máy suy từ hướng mặt và hướng lia, không biết hai mặt có phải cùng một người. Vì vậy mặc định chỉ cảnh báo.

### Giám khảo (`critic.js`)

`Điểm = Σ trọng số × tiêu chí − lỗi nền − điểm phạm luật`, mỗi tiêu chí từ 0 đến 1.

| Tiêu chí | Trọng số | Đo bằng |
|---|---|---|
| Cảm xúc | 51% | 47% hình chạm người xem, 27% mở đầu trong 3 giây, 26% giữ người xem |
| Câu chuyện | 23% | Đúng loại cảnh từng phần cần, và độ mạnh của hình tương quan với năng lượng kịch bản |
| Nhịp | 10% | Độ dài cảnh có biến thiên quanh 0,34; chỗ dồn thì ngắn |
| Hướng mắt | 7% | Khoảng cách từ mặt người cuối cảnh trước tới mặt người đầu cảnh sau |
| Bố cục 2D | 5% | Hướng nhìn, hướng máy và độ sáng nối vào nhau |
| Không gian 3D | 4% | Bảng nối cỡ cảnh |

Lỗi nền: trừ tới 0,12 khi hình rung, mờ, và tới 0,05 khi lặp clip.

Đường giữ người xem, tính mỗi 0,1 giây:

- `I = (0,50·hình đắt + 0,18·chuyển động + 0,14·độ sạch + 0,18·độ mới) × chán(t)`
- `chán(t) = 1` khi cảnh còn mới, sau đó giảm theo hàm mũ. Mặt người và cú máy đang đi được ở lại lâu hơn.
- `h = 0,008 + 0,09·(1 − I)`, gấp đôi trong 3 giây đầu. `R(t) = exp(−Σ h·Δt)`.

Các hằng số do LisCine chọn. `R(t)` chỉ để so các bản với nhau, không phải dự báo lượt xem.

### Tìm bản hay nhất

1. Dựng 18 bản, đổi nhịp (0,86; 1; 1,16), độ bám trình tự quay, cách mở đầu. Khi có AI, nhạc riêng hoặc cảnh khóa thì dựng 10 bản cùng khung.
2. Mỗi bản được sửa từng bước nhỏ: đổi chỗ hai cảnh, hoặc chuyển nửa phách từ cảnh này sang cảnh khác. Chỉ giữ thay đổi làm điểm tăng.
3. Bản giống bản vừa bị chê bị trừ tới 0,12 điểm.

### Học từ người dùng (`learn.js`)

| Người dùng làm | Bài học |
|---|---|
| Bỏ một cảnh | trung bình các cảnh được giữ ≻ cảnh bị bỏ |
| Đổi hình khác | hình mới ≻ hình cũ |
| Đưa cảnh lên đầu | cảnh đó ≻ cảnh mở đầu cũ |
| Khóa cảnh | cảnh đó ≻ trung bình |
| Rút ngắn, kéo dài | hệ số nhịp |
| Đổi nhãn đoạn | đoạn đó so với các đoạn mang nhãn ngược lại |
| 👍 và 👎 | trọng số các tiêu chí của giám khảo |

- Hàm mất mát theo cặp: `L = −log σ(3·w·(thắng − thua)) + λ|w|²`. Mỗi trọng số bị chặn trong ±0,4 và nhân `n/(n+4)`, nên ít dữ liệu thì chỉ nghiêng nhẹ.
- **Bộ đánh giá:** kiểm chéo 5 phần trên chính các lần sửa. Học xong mà đoán kém hơn lúc chưa học thì không áp dụng.
- Lưu trên thiết bị, tối đa 400 sự kiện, xuất và nhập được bằng JSON.

## 3. JSON Schema

Bản đầy đủ nằm ở `schemas/segment-analysis.json`, `schemas/edit-decision-list.json`, `schemas/cinema-script.json`. Ví dụ rút gọn:

```json
{ "id": "C3.2", "from": 2.6, "to": 4.6, "label": "KEEP", "confidence": 0.72, "reasons": ["đúng đỉnh hành động", "máy vững"], "score": 0.68, "by": "ai" }
```
```json
{ "id": "S4", "file_id": "…", "source_in": 1.4, "source_out": 4.2, "record_in": 9.1, "record_out": 11.9, "speed": 1, "role": "Hé lộ", "reason": "…", "locked": false, "by": "ai" }
```
```json
{ "id": "L2", "shots": ["S3", "S4"], "start": 7.1, "end": 15.5, "text": "…", "emphasis": ["chậm"], "pause_before": 0.3, "pause_after": 0.3, "spoken_seconds": 5.2, "max_syllables": 25, "tone": "…", "size": "cận mặt", "angle": "ngang mắt", "camera": "lia sang phải" }
```

Trước khi xuất, `schema.js` kiểm thêm phần nghĩa: hình phải nằm trong tệp nguồn, cảnh không chồng nhau, tốc độ khớp độ dài, câu dẫn trỏ tới cảnh có thật. Sai thì không xuất và báo chỗ sai.

## 4. Prompt và cách chống bịa mốc giờ

AI không bao giờ được viết giờ. Nó chỉ chọn mã khung (`2.5`) hoặc mã câu (`L1`); ứng dụng tra mã ra giờ thật. Có ba lớp chặn:

1. **Prompt:** cấm mốc giờ, cấm mã ngoài danh sách, bắt điền `sees` (thấy gì) trước khi viết `text`, cho phép để rỗng.
2. **Khuôn trả lời:** không có trường nào để ghi giờ.
3. **Lọc kết quả:** bỏ mã lạ, xóa mốc giờ lọt vào câu chữ, cắt câu dài về trọn ý, cảnh báo số liệu không có trong thông tin người dùng cho.

Prompt nằm ở `narrationPrompt()` trong `editor/cinema.js` và `instructions()` trong `editor/gemini.js`.

Tốc độ đọc mặc định là 3,2, 3,9 hoặc 4,6 tiếng mỗi giây tùy đoạn êm hay dồn. Đây là mức LisCine chọn, chưa đo theo giọng của người dùng.

## 5. Chia việc theo từng phần

| Phần | Tệp | Bài thử |
|---|---|---|
| Nhãn đoạn | `segments.js`, `best.js` | Kín clip, không chồng, nhãn người dùng thắng máy |
| Bộ luật | `rules.js` | Từng luật nhắc đúng chỗ, cổng chặn loại hẳn, luật hỏng bị từ chối, tiếng J/L không chồng |
| Giám khảo | `critic.js`, `director.js`, `auto.js` | Bản tốt hơn điểm cao hơn, sửa chỉ tăng điểm, cảnh khóa đứng yên |
| Lời dẫn | `cinema.js` | Chặn mốc giờ, mã lạ, số bịa; vừa số giây |
| Học | `learn.js` | Đúng hướng, bị chặn biên, không đếm trùng, dữ liệu trái chiều không áp dụng |
| Giao diện, khuôn | `brain.js`, `schema.js` | Bài thử trình duyệt đi hết vòng: dựng, sửa, học, dựng lại, xuất |

## 6. Giới hạn và bước sau

- Máy không hiểu nội dung nếu không bật Gemini. Nó thấy một con cá đẹp và nét, nhưng không biết con cá không phải sản phẩm. Khi đó hãy đổi nhãn đoạn sang Bỏ.
- Máy dò nét giữa chừng giờ bị nhận ra: mốc nào nét chưa tới 43% lúc nét nhất của clip thì coi là hỏng.
- Chưa nghe lời nói trong clip, nên chưa cắt theo câu thoại. Việc tiếp theo hợp lý là nhận ra chỗ có tiếng nói để không cắt giữa câu.
- Chuyển cảnh và tiếng động tự thêm vẫn đang tắt từ v82.
- Chưa thử trên iPad thật và với Gemini thật.

## Nguồn

- Sun, Farhadi, Seitz, *Ranking Domain-Specific Highlights by Analyzing Edited Videos*, ECCV 2014: học thứ hạng từ cặp đoạn được giữ và đoạn bị cắt.
- Rochan và cộng sự, *Adaptive Video Highlight Detection by Learning from User History*, arXiv 2007.09598: đoạn hay là chuyện của từng người, nên cần học theo lịch sử người dùng.
- Walter Murch, Quy tắc số sáu. Bảng nối cảnh: arXiv 2511.02505 và 1907.07345.
