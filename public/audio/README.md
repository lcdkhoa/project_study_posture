# File giọng nói cảnh báo / Voice Alert Audio Files

Đặt các file MP3 thu sẵn vào thư mục này, **đúng tên file** như bảng dưới.
- Tiếng Việt: `public/audio/<key>.mp3`
- Tiếng Anh: `public/audio/en/<key>.mp3`

✅ = đã có file. ⏳ = chưa có file (app tự đọc câu tương ứng bằng giọng SpeechSynthesis của máy theo ngôn ngữ đang chọn: `vi-VN` hoặc `en-US`).

## Tiếng Việt (`public/audio/`)

| Tên file | Khi nào phát | Câu gợi ý |
| --- | --- | --- |
| `close.mp3` ✅ | Cảnh báo "cúi sát vở" (chế độ Cá nhân) | Cúi sát vở quá rồi, ngẩng đầu lên nhé |
| `tilt.mp3` ✅ | Cảnh báo lệch vai / nghiêng đầu | Ngồi cân hai vai lại nhé |
| `slouch.mp3` ✅ | Cảnh báo cúi người/gập lưng hoặc cúi gục đầu | Ngồi thẳng lưng lên nhé |
| `generic.mp3` ✅ | Nhắc chung khi không rõ lỗi (hiện đang trùng byte với `slouch.mp3`) | Ngồi thẳng lưng lên nhé |
| `classroom.mp3` ✅ | Chế độ Lớp học, có học sinh ngồi sai (khi có file sẽ nhắc chung, không đọc `HS #`) | Các em chú ý tư thế ngồi nhé |
| `good-job.mp3` ✅ | Em đã sửa lại tư thế sau khi bị nhắc (tối đa 1 lần/20 giây) | Tốt lắm, giữ tư thế này nhé |
| `calib-level.mp3` ✅ | Hiệu chuẩn: máy đang nghiêng, nhắc lại mỗi vài giây | Hãy dựng điện thoại thẳng đứng |
| `calib-start.mp3` ✅ | Hiệu chuẩn: bắt đầu đếm ngược 7 giây để em về chỗ | Về chỗ ngồi, ngồi thẳng lưng, nhìn vào vở. Bắt đầu sau bảy giây *(file hiện có vẫn nói "năm giây", nên thu lại)* |
| `calib-hold.mp3` ✅ | Hiệu chuẩn: bắt đầu ghi tư thế | Giữ yên ba giây |
| `calib-done.mp3` ✅ | Hiệu chuẩn xong (kể cả khi chính diện có lời khuyên sàng lọc lệch vai) | Đã ghi nhớ tư thế chuẩn của em |
| `calib-retry.mp3` ✅ | Hiệu chuẩn: không thấy em trong khung hình | Chưa thấy rõ em, hãy ngồi vào giữa khung hình rồi thử lại |
| `calib-center.mp3` ✅ | Hiệu chuẩn: em ngồi lệch sang một bên | Em dịch vào giữa khung hình nhé |
| `calib-too-close.mp3` ✅ | Hiệu chuẩn: em ngồi quá gần camera | Em ngồi gần quá, lùi ra xa camera một chút |
| `calib-too-far.mp3` ✅ | Hiệu chuẩn: em ngồi quá xa camera | Em ngồi xa quá, nhích lại gần camera hơn |
| `calib-moving.mp3` ✅ | Hiệu chuẩn thất bại vì em cử động nhiều | Em cử động nhiều quá, ngồi yên rồi thử lại nhé |
| `calib-sit-up.mp3` ✅ | Hiệu chuẩn bên hông: em đang cúi rõ khi ghi | Em đang cúi, ngồi thẳng lưng lên rồi thử lại nhé |

## Tiếng Anh (`public/audio/en/`)

| Tên file | Khi nào phát | Text tiếng Anh cần đọc |
| --- | --- | --- |
| `en/close.mp3` ⏳ | Too close alert (Personal mode) | You're too close to your book. Please lift your head up. |
| `en/tilt.mp3` ⏳ | Uneven shoulders / head tilt alert | Please keep your shoulders level. |
| `en/slouch.mp3` ⏳ | Slouching / leaning forward alert | Please sit up straight. |
| `en/generic.mp3` ⏳ | General reminder | Please adjust your sitting posture. |
| `en/classroom.mp3` ⏳ | Classroom mode alert | Class, please check your sitting posture. |
| `en/good-job.mp3` ⏳ | Praise after fixing posture (max once / 20s) | Great job! Keep this posture. |
| `en/calib-level.mp3` ⏳ | Calibration: phone tilted | Please stand your phone upright. |
| `en/calib-start.mp3` ⏳ | Calibration: start 7-second countdown (**≤ 5s spoken**) | Sit up straight and look at your notebook. Starting in seven seconds. |
| `en/calib-hold.mp3` ⏳ | Calibration: start recording (3s) | Hold still for three seconds. |
| `en/calib-done.mp3` ⏳ | Calibration complete | Your upright posture has been saved. |
| `en/calib-retry.mp3` ⏳ | Calibration: student not visible | I can't see you clearly. Please sit in the center and try again. |
| `en/calib-center.mp3` ⏳ | Calibration: off-center | Please move to the center of the frame. |
| `en/calib-too-close.mp3` ⏳ | Calibration: too close | You're too close. Please move back a little. |
| `en/calib-too-far.mp3` ⏳ | Calibration: too far | You're too far. Please move a little closer. |
| `en/calib-moving.mp3` ⏳ | Calibration failed: moving too much | You moved too much. Sit still and try again. |
| `en/calib-sit-up.mp3` ⏳ | Calibration (side view): leaning forward | You're leaning forward. Sit up straight and try again. |

Gợi ý: mỗi file 1–3 giây (riêng `calib-start.mp3` ≤ 5 giây để không bị tiếng tick ở giây thứ 5 đè lên), MP3 128 kbps, mono. Sau khi thêm file, bấm "Nghe thử" / "Preview" trong mục Cài đặt để kiểm tra.
Tiếng đếm ngược và tiếng "tách" mỗi giây khi hiệu chuẩn do app tự tạo, không cần file.

Đổi hoặc thêm file trong `public/audio` (kể cả `public/audio/en/`), `public/models` hoặc nâng MediaPipe → bản build mới tự đổi tên cache (bước `postbuild` `scripts/finalize-sw.mjs`), máy người dùng tự tải lại ở lần mở app có mạng kế tiếp. Không cần sửa `sw.js`.
