# AI Posture Guard - Hướng Dẫn Kỹ Thuật Dành Cho AI Agent (agent.md)

> **Tài liệu kim chỉ nam (Agent Operational Guide)**
> **Dự án:** AI Posture Guard - nhắc tư thế ngồi học (dự án KHKT của học sinh)
> **Phiên bản:** PWA tĩnh (Next.js `output: 'export'`) chạy hoàn toàn trên trình duyệt, host trên Vercel
> **Cập nhật lần cuối:** 2026-11-12

---

## 1. Giới Thiệu & Triết Lý Thiết Kế

Ứng dụng theo dõi tư thế học tập trong thời gian thực, dùng chủ yếu trên điện thoại Android 13+ (Chrome), iPhone (Safari) là ưu tiên thứ hai, ngoài ra chạy trên laptop. Hỗ trợ 2 chế độ:
1. **Cá nhân (1 học sinh):** có bước hiệu chuẩn tư thế chuẩn (`baseline`) với cảm biến nghiêng máy và giọng hướng dẫn.
2. **Lớp học (đa học sinh, tối đa 6):** một camera góc rộng; giáo viên bấm "Ghi mốc cả lớp" khi các em ngồi thẳng; mỗi em được so với tư thế của chính mình.

Chế độ Cá nhân có 2 vị trí camera: **chính diện** (cúi sát vở = mặt lại gần máy so với lúc hiệu chuẩn, số cm chỉ để tham khảo; lệch vai, nghiêng đầu, cúi đầu tương đối) và **bên hông** (góc cúi cổ, gập thân theo độ, theo thang RULA).

> **Quy tắc khoa học:** mọi ngưỡng phải ghi nguồn trong `modules/posture/services/posture-science.ts` (`THRESHOLD_SOURCES` cho ngưỡng cảnh báo, `CALIBRATION_SOURCES` cho giới hạn khi hiệu chuẩn), phân biệt `standard` (chuẩn đã công bố) và `engineering` (nhóm tự chọn, cần thực nghiệm). Không được thêm con số "chuẩn" không có nguồn. Danh sách nguồn: `docs/references/nguon-khoa-hoc.html`. Ứng dụng không chẩn đoán gù/vẹo cột sống.

### Nguyên tắc cốt lõi (Golden Rules):
1. **Không có backend:** mọi thứ chạy và lưu trên máy của người dùng (cài đặt, mốc hiệu chuẩn trong `localStorage`). Không API route, không server, không gửi hình hay dữ liệu đi đâu. Mô hình AI (`@mediapipe/tasks-vision`) chạy phía client bằng GPU/WASM.
2. **Phân tách ranh giới module:**
   - Tầng UI (`components/`) **KHÔNG ĐƯỢC** chứa phép toán vector/hình học; mọi tính toán đi qua `modules/vision/services/pose-analyzer.ts`.
   - Logic kiểm tra vi phạm và kích hoạt cảnh báo nằm trong `modules/posture/`.
3. **Pure Math & Testability:** hàm tính góc, tỷ lệ, chuẩn hóa tọa độ là hàm thuần (không phụ thuộc DOM/Canvas) để viết unit test.
4. **Chống cảnh báo ảo (Debouncing):** mọi cảnh báo âm thanh/giọng nói phải qua độ trễ (`badPostureDuration >= delayThreshold`) và cách nhau tối thiểu 5 s.
5. **Đơn giản, đủ trọng tâm (dự án KHKT):** không thêm tính năng ngoài phạm vi (không lịch sử, không xuất file, không tài khoản). Thêm thư viện mới chỉ khi thật cần.

---

## 2. Bản Đồ Thư Mục

```
project_study_posture/
├── agent.md                         # Tài liệu này
├── README.md                        # Hướng dẫn người dùng + lập trình viên
├── vercel.json                      # framework null (web tĩnh) + buildCommand/outputDirectory (để chạy pre/postbuild) + header cache
├── docs/                            # Spec, plan, tài liệu tham khảo khoa học
├── scripts/
│   ├── prepare-assets.mjs           # Chép WASM MediaPipe vào public/mediapipe (không commit)
│   ├── finalize-sw.mjs              # postbuild: điền tên cache (hash nội dung) + danh sách precache vào out/sw.js
│   └── make-icons.mjs               # Tạo icon PWA (chạy tay, PNG đã commit)
├── public/
│   ├── sw.js                        # Service worker viết tay (offline)
│   ├── icons/ models/ audio/        # Icon, model .task, giọng nói MP3 (xem audio/README.md)
│   └── mediapipe/                   # WASM (sinh tự động)
├── tests/                           # node --test, import có đuôi .ts
└── src/
    ├── app/
    │   ├── layout.tsx               # Layout, đăng ký service worker
    │   ├── manifest.ts              # Web app manifest (force-static)
    │   ├── page.tsx                 # Màn hình chính (live)
    │   └── globals.css
    ├── components/
    │   ├── live/                    # StartScreen, VideoContainer, StatusPill, BottomBar,
    │   │                            # SessionChips, CalibrationOverlay, status-text.ts
    │   ├── settings/SettingsSheet.tsx   # Bảng cài đặt (<dialog>)
    │   ├── controls/                # CameraPicker, SensitivitySliders, AudioSettingsPanel
    │   ├── personal/PersonalTelemetryPanel.tsx
    │   ├── classroom/ClassroomMonitorGrid.tsx
    │   └── pwa/ServiceWorkerRegister.tsx
    ├── modules/
    │   ├── vision/                  # hooks: use-pose-landmarker, use-camera-stream, use-iris-distance
    │   │                            # services: pose-analyzer, iris-distance, metric-smoother,
    │   │                            #   canvas-renderer, camera-constraints, camera-labels
    │   ├── posture/                 # hooks: use-posture-evaluator
    │   │                            # services: posture-evaluator-core, posture-science,
    │   │                            #   calibration-guide, baseline-store, alert-synthesizer, alert-phrases
    │   ├── analytics/               # use-session-telemetry (số liệu phiên, chỉ trong bộ nhớ)
    │   ├── settings/                # settings-schema (thuần), use-app-settings (localStorage)
    │   └── device/                  # device-roll, use-device-roll (cảm biến nghiêng), use-wake-lock
    └── lib/                         # math-utils, frame-time, rate-gate
```

---

## 3. Công Thức Toán Học & Thuật Toán Hình Học (Core Math Specification)

Khi sửa đổi hoặc bổ sung logic trong `pose-analyzer.ts`, các Agent kế tiếp **BẮT BUỘC** tuân thủ các công thức hình học chuẩn hóa sau:

### 3.1. Các điểm mốc cơ thể quan trọng (MediaPipe Pose Landmarks)
- Mũi: `landmarks[0]`
- Tai trái: `landmarks[7]`, Tai phải: `landmarks[8]`
- Vai trái: `landmarks[11]`, Vai phải: `landmarks[12]`
- Hông trái: `landmarks[23]`, Hông phải: `landmarks[24]`

### 3.2. Công thức toán
Tọa độ MediaPipe được chuẩn hóa riêng theo từng trục (x theo bề rộng, y theo chiều cao ảnh), nên **mọi góc phải tính sau khi nhân x với tỉ lệ khung hình** (`aspect = width / height`). Nếu không, góc trên ảnh 16:9 bị sai lệch.

1. **Độ rộng vai (Shoulder Width):** khoảng cách hai vai theo tọa độ đã nhân aspect, báo cáo theo phần bề rộng ảnh. Nếu `shoulderWidth < 0.04` và không thấy được chuỗi tai–vai–hông, loại bỏ đối tượng.

2. **Lệch vai / nghiêng đầu (chính diện):** góc của đường nối hai vai / hai tai so với phương ngang (`signedTiltDegrees`), trừ đi góc đo lúc hiệu chuẩn để bù camera đặt không thẳng.

3. **Độ cao đầu (chính diện, chỉ số tương đối):**
   ```typescript
   const neckVerticalRatio = (midShoulderY - nose.y) / shoulderSpan;
   const headHeightPct = neckVerticalRatio / baseline.neckVerticalRatio * 100;
   ```
   Camera chính diện không có chiều sâu nên không đổi được sang độ cúi; ngưỡng là `engineering`.

4. **Góc cúi cổ / gập thân (bên hông):** góc của đường vai→tai và hông→vai so với phương thẳng đứng (`analyzeSideView`), tính độ thay đổi so với lúc hiệu chuẩn. Cổ chấm theo thang RULA (0–10° = 1, 10–20° = 2, > 20° = 3, ngửa = 4).

5. **Khoảng cách mắt (chính diện):** `distance = focalPx × 11,7 mm / irisPx` (MediaPipe Face Landmarker, mống mắt). Tiêu cự lưu theo tỉ lệ bề rộng ảnh, hiệu chỉnh một lần bằng thước. Khi không thấy mống mắt: `d = d0 × w0 / w` (mô hình camera lỗ kim).

6. **Lọc nhiễu:** trung bình động hàm mũ theo hằng số thời gian (`metric-smoother.ts`) và vùng trễ (hysteresis) quanh mỗi ngưỡng.

4. **Sắp xếp vị trí học sinh từ Trái sang Phải trên màn hình (Classroom Sorting):**
   Khi camera ở chế độ Lật gương (`isMirrored === true`), tọa độ hiển thị trục X bị đảo:
   ```typescript
   poseList.sort((a, b) => {
     const ax = isMirrored ? (1 - a.metrics.centerX) : a.metrics.centerX;
     const bx = isMirrored ? (1 - b.metrics.centerX) : b.metrics.centerX;
     return ax - bx;
   });
   ```

---

---

## 4. Vận Hành & Lệnh

```bash
npm run dev          # http://localhost:3000 (service worker không đăng ký ở dev)
npm test             # unit test
npx tsc --noEmit     # kiểm tra kiểu
npm run build        # xuất site tĩnh vào out/ (prebuild chép WASM)
```

Cả ba lệnh test/tsc/build phải qua trước khi commit.

## 5. Offline, PWA & Âm Thanh

- **Offline:** `scripts/prepare-assets.mjs` (`postinstall`/`predev`/`prebuild`) chép WASM đúng phiên bản `@mediapipe/tasks-vision` vào `public/mediapipe/wasm`. Model `public/models/pose_landmarker_lite.task` được commit. `use-pose-landmarker.ts` nạp file nội bộ trước, CDN chỉ là dự phòng; hằng `MEDIAPIPE_VERSION` phải trùng `package.json` (có test). Font Inter dùng `@fontsource-variable/inter`.
- **Service worker (`public/sw.js`):** chỉ xử lý GET cùng origin (không cache CDN). Điều hướng: mạng trước, lỗi thì trả `/` đã cache. `/_next/static/`, `/models/`, `/mediapipe/`, `/audio/`, `/icons/`: cache trước. File trong repo chứa chỗ giữ chỗ (`__BUILD__`, `__MODELS__`, `__PRECACHE__`); bước `postbuild` (`scripts/finalize-sw.mjs`) viết lại `out/sw.js`:
  - `CACHE` = hash nội dung mọi file precache (`/`, manifest, icon, mọi file `/_next/static/**`, mọi `/audio/*.mp3`); `MODEL_CACHE` = hash nội dung `models/` và `mediapipe/`. Cache khác tên bị xóa khi SW mới kích hoạt.
  - **Quy tắc:** đổi file trong `public/audio`, `public/models` hoặc nâng MediaPipe → bản build mới tự đổi tên cache, máy người dùng tự tải lại. Không sửa tên cache bằng tay.
  - Khi cài, SW tải sẵn shell (bắt buộc), manifest, icon, mọi file `/_next/static` và mọi giọng nói (từng file, lỗi một file không làm hỏng cả lần cài). Model và WASM (lớn, 3 biến thể WASM) **không** tải sẵn: cache khi dùng lần đầu, nên người dùng phải bật camera một lần khi có mạng.
  - Vercel phải chạy `npm run build` (đã ghi trong `vercel.json`) để `prebuild`/`postbuild` chạy.
- **Giọng nói offline:** `fetchClip` trả `null` khi máy chủ báo thiếu file (404) → clip bị đánh dấu "thiếu" cả phiên, dùng SpeechSynthesis. Lỗi mạng (offline, chưa cache) thì lần này đọc bằng SpeechSynthesis nhưng lần sau thử lại file.
- **Cảnh báo:** `EvaluationResult.newAlerts` chỉ có phần tử ở frame vi phạm vượt ngưỡng trễ (rising edge). Dùng `violationKinds` (`close`/`tilt`/`slouch`), không so khớp chuỗi tiếng Việt. Giọng nói phát `public/audio/<key>.mp3` (`alert-phrases.ts`), thiếu file thì dùng SpeechSynthesis.
- **Cài đặt:** `useAppSettings` đọc/ghi `localStorage` (khóa trong `settings-schema.ts`), dữ liệu đọc ra luôn qua `parseStoredSettings`.
- **Hiệu chuẩn có hướng dẫn:** `calibration-guide.ts` là máy trạng thái thuần (kiểm tra thăng bằng, đếm ngược, lấy mẫu, done/failed) chạy theo từng frame trong `usePostureEvaluator`. Bên hông và máy đã được kiểm tra thẳng: từ chối khi đang cúi rõ (`maxUprightNeckDeg`/`maxUprightTrunkDeg`). Chính diện không từ chối, chỉ đưa lời khuyên sàng lọc khi vai vẫn lệch lúc ngồi thẳng; lưu `tiltOffsetDeg` để bù máy đặt nghiêng. Dựng máy thẳng quá thời gian thì bỏ qua bước này (`levelChecked: false`) chứ không báo lỗi. Baseline lưu qua `baseline-store.ts`. Khi học sinh sửa tư thế sau cảnh báo, app phát `good-job` (tối đa 1 lần/20 giây).
