# AI Posture Guard

Ứng dụng web nhắc em ngồi học đúng tư thế: camera điện thoại hoặc laptop nhìn em ngồi, AI (MediaPipe Pose) chạy
ngay trên máy và nhắc bằng giọng nói khi em cúi sát vở, lệch vai hoặc gù lưng. Không có máy chủ, **hình ảnh và
dữ liệu không rời khỏi máy**. Ứng dụng chỉ nhắc nhở, không chẩn đoán bệnh.

## Dùng thử

1. Mở link: `<URL Vercel>` (Android 13+ dùng Chrome, iPhone dùng Safari, laptop dùng Chrome/Edge).
2. **Mở một lần khi có mạng và bật camera** để máy tải sẵn mô hình AI, WASM và giọng nói. Từ lần sau app chạy được cả khi tắt mạng.

### Cài lên màn hình chính

- **Android:** Chrome → ⋮ → **Thêm vào màn hình chính**.
- **iPhone:** Safari → **Chia sẻ** → **Thêm vào MH chính**.
  iPhone dưới iOS 18.4: vào *Cài đặt → Màn hình & Độ sáng → Tự động khóa → Không bao giờ* để màn hình không tắt khi đang theo dõi.

## Đưa lên Vercel

Vercel → **Add New → Project → Import Git Repository** → chọn repo → Framework **Next.js** → giữ mặc định → **Deploy**.
Mỗi nhánh có một link xem thử riêng.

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
