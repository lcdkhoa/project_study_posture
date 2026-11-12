# File giọng nói cảnh báo

Đặt các file MP3 thu sẵn vào thư mục này, **đúng tên file** như bảng dưới.
✅ = đã có file. Thiếu file nào thì app tự đọc câu tương ứng bằng giọng tiếng Việt của máy (cần cài gói giọng tiếng Việt trên điện thoại/máy tính).

| Tên file | Khi nào phát | Câu gợi ý |
| --- | --- | --- |
| `close.mp3` ✅ | Cảnh báo "cúi sát vở" (chế độ Cá nhân) | Cúi sát vở quá rồi, ngẩng đầu lên nhé |
| `tilt.mp3` ✅ | Lệch vai (cả khi hiệu chuẩn thấy vai lệch) | Ngồi cân hai vai lại nhé |
| `slouch.mp3` ✅ | Cúi người/gập lưng hoặc cúi gục đầu (cả khi hiệu chuẩn thấy em đang cúi) | Ngồi thẳng lưng lên nhé |
| `generic.mp3` ✅ | Nhắc chung khi không rõ lỗi (đang dùng chung file với `slouch.mp3`) | Ngồi thẳng lưng lên nhé |
| `classroom.mp3` ✅ | Chế độ Lớp học, có học sinh ngồi sai | Các em chú ý tư thế ngồi nhé |
| `good-job.mp3` ✅ | Em đã sửa lại tư thế sau khi bị nhắc (tối đa 1 lần/20 giây) | Tốt lắm, giữ tư thế này nhé |
| `calib-level.mp3` ✅ | Hiệu chuẩn: máy đang nghiêng, nhắc lại mỗi vài giây | Hãy dựng điện thoại thẳng đứng |
| `calib-start.mp3` ✅ | Hiệu chuẩn: bắt đầu đếm ngược để em về chỗ | Về chỗ ngồi, ngồi thẳng lưng, nhìn vào vở. Bắt đầu sau bảy giây (file hiện có vẫn nói "năm giây", nên thu lại) |
| `calib-hold.mp3` ✅ | Hiệu chuẩn: bắt đầu ghi tư thế | Giữ yên ba giây |
| `calib-done.mp3` ✅ | Hiệu chuẩn xong | Đã ghi nhớ tư thế chuẩn của em |
| `calib-retry.mp3` ✅ | Hiệu chuẩn: không thấy em trong khung hình | Chưa thấy rõ em, hãy ngồi vào giữa khung hình rồi thử lại |
| `calib-center.mp3` ✅ | Hiệu chuẩn: em ngồi lệch sang một bên | Em dịch vào giữa khung hình nhé |
| `calib-too-close.mp3` ✅ | Hiệu chuẩn: em ngồi quá gần camera | Em ngồi gần quá, lùi ra xa camera một chút |
| `calib-too-far.mp3` ✅ | Hiệu chuẩn: em ngồi quá xa camera | Em ngồi xa quá, nhích lại gần camera hơn |
| `calib-moving.mp3` ✅ | Hiệu chuẩn thất bại vì em cử động nhiều | Em cử động nhiều quá, ngồi yên rồi thử lại nhé |
| `calib-sit-up.mp3` ✅ | Hiệu chuẩn bên hông: em đang cúi rõ khi ghi | Em đang cúi, ngồi thẳng lưng lên rồi thử lại nhé |

Gợi ý: mỗi file 1–3 giây, MP3 128 kbps, mono. Sau khi thêm file, bấm "Nghe thử" trong mục
"Âm thanh & giọng nói cảnh báo" để kiểm tra.
Tiếng đếm ngược và tiếng "tách" mỗi giây khi hiệu chuẩn do app tự tạo, không cần file.

Đổi file trong `public/audio`, `public/models` hoặc nâng MediaPipe → bản build mới tự đổi tên cache (bước `postbuild`
`scripts/finalize-sw.mjs`), máy của các em tự tải lại file mới ở lần mở app có mạng kế tiếp. Không cần sửa `sw.js`.
