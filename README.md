# AI Posture Guard

Hệ thống giám sát và cảnh báo tư thế ngồi học cho một học sinh hoặc một nhóm (tối đa 6 em/khung hình).
AI (MediaPipe Pose) chạy ngay trên máy bằng GPU/WebAssembly, **hình ảnh không gửi đi đâu và không cần internet**.

## Cách dùng trên laptop Windows

### Cách 1 — File .exe (khuyên dùng, không cần cài gì)

1. Tải `AI-Posture-Guard-<version>-portable.exe` (chạy luôn) hoặc `AI Posture Guard Setup <version>.exe` (cài đặt)
   từ mục **Artifacts** của lần chạy workflow *Build Windows app* trên GitHub Actions.
2. Mở file. Windows có thể hiện "Windows protected your PC" vì file chưa ký số: bấm **More info → Run anyway**.
3. Bấm **Bật Camera & Khởi Động AI**. Lần đầu Windows có thể hỏi quyền camera
   (*Settings → Privacy & security → Camera*).

Dữ liệu phiên học lưu tại `%APPDATA%\AI Posture Guard\data`.

### Cách 2 — Chạy từ mã nguồn

Cần [Node.js 20+](https://nodejs.org). Bấm đúp `start.bat`: lần đầu cần internet để cài thư viện và build,
sau đó chạy offline và tự mở trình duyệt tại `http://localhost:3000`. Dữ liệu lưu trong thư mục `data/`.

## Camera và HTTPS

| Cách chạy | Cần HTTPS? |
| --- | --- |
| File .exe, hoặc mở `http://localhost:3000` trên chính máy chạy app | Không |
| Điện thoại mở app qua Wi-Fi bằng `http://192.168.x.x:3000` | Có (trình duyệt chặn camera nếu không có HTTPS) |

## Giọng nói cảnh báo

Đặt file MP3 vào `public/audio/` theo bảng trong [public/audio/README.md](public/audio/README.md).
Thiếu file nào thì app đọc bằng giọng tiếng Việt của máy.

## Lệnh cho lập trình viên

```bash
npm install          # cũng chép WASM MediaPipe vào public/mediapipe
npm run dev          # http://localhost:3000
npm test             # unit test (node:test)
npx tsc --noEmit     # kiểm tra kiểu
npm run build && npm start     # bản production trên localhost
npm run desktop      # chạy app Electron
npm run desktop:win  # build .exe Windows vào dist-desktop/
```

Kiến trúc và quy ước code: xem [agent.md](agent.md).
