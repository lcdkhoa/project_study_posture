# Posture Guard

Ứng dụng web nhắc em ngồi học đúng tư thế: camera điện thoại hoặc laptop nhìn em ngồi, thư viện MediaPipe Pose chạy
ngay trên máy và nhắc bằng giọng nói khi em cúi sát vở, lệch vai hoặc cúi người/gập lưng. Không có máy chủ, **hình ảnh và
dữ liệu không rời khỏi máy**. Ứng dụng chỉ nhắc nhở, không chẩn đoán bệnh.

## Dùng thử

1. Mở link: `<URL Vercel>` (Android 13+ dùng Chrome, iPhone dùng Safari, laptop dùng Chrome/Edge).
2. **Mở một lần khi có mạng và bật camera.** Lần mở đầu, app tự tải sẵn giao diện và toàn bộ giọng nói; mô hình nhận diện và WASM
   được lưu khi camera bật lần đầu. Từ lần sau app chạy được cả khi tắt mạng.

### Cài lên màn hình chính

- **Android:** Chrome → ⋮ → **Thêm vào màn hình chính**. Mở app khi có mạng và bật camera một lần là đủ.
- **iPhone:** Safari → **Chia sẻ** → **Thêm vào MH chính**. Sau đó **mở biểu tượng vừa cài trên màn hình chính khi có
  mạng và bật camera một lần**: app đã cài trên iPhone có bộ nhớ riêng, không dùng chung với Safari, nên những gì đã
  tải trong Safari không có sẵn cho app.
  iPhone dưới iOS 18.4: vào *Cài đặt → Màn hình & Độ sáng → Tự động khóa → Không bao giờ* để màn hình không tắt khi đang theo dõi.

## Đưa lên Vercel

Vercel → **Add New → Project → Import Git Repository** → chọn repo → giữ mặc định → **Deploy**.
Mỗi nhánh có một link xem thử riêng. `vercel.json` đặt `"framework": null` (app là web tĩnh, không dùng preset
Next.js — preset đó đòi file `routes-manifest.json` của server Next và báo lỗi), lệnh build `npm run build` và thư
mục `out`, để bước chuẩn bị WASM (`prebuild`) và bước ghi phiên bản cache cho service worker (`postbuild`) luôn chạy.
Đổi file trong `public/audio`, `public/models` hoặc nâng MediaPipe → bản build mới tự đổi tên cache, máy người dùng tự tải lại.

## Giọng nói cảnh báo

Đặt file MP3 vào `public/audio/` theo bảng trong [public/audio/README.md](public/audio/README.md).
Thiếu file nào thì app đọc bằng giọng tiếng Việt của máy. File `calib-start.mp3` hiện đọc "…Bắt đầu sau năm giây"
trong khi app đếm ngược 7 giây; có thể thu lại thành "…Bắt đầu sau bảy giây" (xem bảng trong file trên).

## Lệnh cho lập trình viên

```bash
npm install          # cũng chép WASM MediaPipe vào public/mediapipe
npm run dev          # http://localhost:3000
npm test             # unit test (node:test)
npx tsc --noEmit     # kiểm tra kiểu
npm run build        # xuất site tĩnh vào out/
```

Biểu tượng app tạo bằng `node scripts/make-icons.mjs` (chạy tay, đã commit PNG).
Kiến trúc và quy ước code: xem [agent.md](agent.md).
