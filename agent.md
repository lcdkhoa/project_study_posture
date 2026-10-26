# AI Posture Guard - Hướng Dẫn Kỹ Thuật Dành Cho AI Agent (agent.md)

> **Tài liệu kim chỉ nam (Agent Operational Guide)**  
> **Dự án:** AI Posture Guard - Hệ thống Giám sát & Cảnh báo Tư thế Học tập Đa chế độ (KHKT Pro)  
> **Phiên bản:** Fullstack Next.js Modular Architecture  
> **Cập nhật lần cuối:** 2026-10-15

---

## 1. Giới Thiệu & Triết Lý Thiết Kế (System Overview & Principles)

Dự án này là hệ thống Fullstack theo dõi tư thế học tập của học sinh trong thời gian thực, hỗ trợ 2 chế độ:
1. **Cá nhân (1 Học sinh):** Góc học tập tại nhà hoặc bàn riêng. Có bước hiệu chuẩn tư thế chuẩn 3 giây (`baseline`).
2. **Lớp học (Đa Học sinh, tối đa 6 HS):** Giám sát đồng thời nhiều học sinh qua một camera góc rộng. Giáo viên bấm "Ghi mốc cả lớp" khi các em ngồi thẳng; mỗi em được so với tư thế của chính mình (không dùng hằng số tỷ lệ cơ thể chung).

Chế độ Cá nhân có 2 vị trí camera: **chính diện** (khoảng cách mắt theo cm, lệch vai, nghiêng đầu, cúi đầu tương đối) và **bên hông** (góc cúi cổ, gập thân theo độ, theo thang RULA).

> **Quy tắc khoa học:** mọi ngưỡng phải ghi nguồn trong `modules/posture/services/posture-science.ts` (`THRESHOLD_SOURCES`), phân biệt `standard` (chuẩn đã công bố) và `engineering` (nhóm tự chọn, cần thực nghiệm). Không được thêm con số "chuẩn" không có nguồn. Danh sách nguồn: `docs/references/nguon-khoa-hoc.html`. Ứng dụng không chẩn đoán gù/vẹo cột sống.

### 4 Nguyên tắc cốt lõi bất khả xâm phạm (Golden Rules):
1. **Bảo mật & Độ trễ tối thiểu (Edge-first Vision):** Mô hình AI thị giác máy tính (`@mediapipe/tasks-vision`) **BẮT BUỘC CHẠY PHÍA CLIENT (Trình duyệt)** bằng GPU/WASM. Tuyệt đối không gửi luồng video liên tục về máy chủ backend. Máy chủ backend chỉ nhận các sự kiện vi phạm, nhật ký và số liệu tóm tắt phiên học.
2. **Phân tách ranh giới Module (Strict Boundary Separation):**
   - Tầng UI (`components/`) **KHÔNG ĐƯỢC** chứa các phép toán vector/hình học trực tiếp; mọi tính toán phải đi qua `modules/vision/services/pose-analyzer.ts`.
   - Logic kiểm tra vi phạm và kích hoạt cảnh báo phải nằm trong `modules/posture/`.
3. **Pure Math & Testability:** Tất cả các hàm tính toán góc, tỷ lệ khoảng cách, chuẩn hóa tọa độ phải là **Pure Functions** (hàm thuần khiết, không phụ thuộc DOM hay Canvas), dễ dàng viết Unit Test.
4. **Cơ chế chống cảnh báo ảo (Debouncing):** Mọi cảnh báo âm thanh và giọng nói phải qua bộ lọc trễ (`badPostureDuration >= delayThreshold`) và có khoảng giãn cách tối thiểu giữa 2 lần phát giọng đọc ($\ge 5\text{s}$) để tránh gây nhiễu loạn cho người học.

---

## 2. Bản Đồ Thư Mục & Phân Trách Nhiệm (Directory Blueprint)

```
project_study_posture/
├── agent.md                                      # Tài liệu này (Quy chuẩn hoạt động cho Agent)
├── docs/
│   ├── references/original-prototype-reference.md# Bản sao lưu & mổ xẻ nguyên mẫu ban đầu
│   └── specs/2026-10-15-ai-posture-guard-spec.md # Bản đặc tả kỹ thuật chi tiết
├── data/                                         # Local JSON Database
│   ├── sessions/                                 # Lưu từng phiên học dạng file JSON {id}.json
│   ├── students/                                 # Danh sách lớp học & thông tin học sinh
│   └── settings.json                             # Cấu hình ngưỡng toàn cục
├── src/
│   ├── app/                                      # Next.js App Router (Layout & Pages)
│   │   ├── page.tsx                              # Trang giám sát Live (Cá nhân & Lớp học)
│   │   ├── history/page.tsx                      # Xem lại lịch sử các phiên học đã lưu
│   │   ├── students/page.tsx                     # Quản trị danh sách học sinh
│   │   └── api/                                  # Backend Route Handlers
│   │       ├── sessions/route.ts                 # GET / POST phiên học
│   │       ├── sessions/[id]/route.ts            # GET / DELETE phiên học
│   │       ├── students/route.ts                 # GET / POST học sinh
│   │       └── settings/route.ts                 # GET / PUT cài đặt ngưỡng
│   │
│   ├── modules/                                  # Các miền nghiệp vụ độc lập (Domain Modules)
│   │   ├── vision/                               # Thị giác máy tính & AI Engine
│   │   │   ├── hooks/use-pose-landmarker.ts      # Nạp MediaPipe WASM / GPU Task Model
│   │   │   ├── hooks/use-camera-stream.ts        # Quản lý Webcam navigator.mediaDevices
│   │   │   ├── services/pose-analyzer.ts         # Thuật toán hình học cốt lõi
│   │   │   ├── services/canvas-renderer.ts       # Vẽ Skeleton, Bounding Box, Nhãn tiếng Việt
│   │   │   └── types/vision.types.ts             # Kiểu dữ liệu Landmarks, BoundingBox
│   │   │
│   │   ├── posture/                              # Nghiệp vụ tư thế & Cảnh báo
│   │   │   ├── hooks/use-posture-evaluator.ts    # Đánh giá vi phạm (Personal / Classroom)
│   │   │   ├── services/alert-synthesizer.ts     # Web Audio API + SpeechSynthesis tiếng Việt
│   │   │   ├── services/calibration-manager.ts   # Quản lý bộ đếm lấy mẫu 3s (Personal mode)
│   │   │   └── types/posture.types.ts            # Kiểu dữ liệu Ngưỡng, Trạng thái vi phạm
│   │   │
│   │   ├── analytics/                            # Thống kê & Báo cáo
│   │   │   ├── hooks/use-session-telemetry.ts    # Đồng hồ bấm giờ, % đúng, đếm lỗi
│   │   │   ├── services/report-exporter.ts       # Xuất báo cáo CSV / JSON phục vụ KHKT
│   │   │   └── types/analytics.types.ts
│   │   │
│   │   └── storage/                              # Backend Data Access Layer (Repository Pattern)
│   │       ├── adapters/json-file-adapter.ts     # Adapter đọc/ghi file an toàn (Async FS)
│   │       ├── repositories/session-repo.ts      # CRUD phiên học
│   │       ├── repositories/student-repo.ts      # CRUD danh sách học sinh
│   │       ├── repositories/settings-repo.ts     # CRUD cấu hình
│   │       └── types/storage.types.ts            # Schema hợp đồng dữ liệu
│   │
│   ├── components/                               # Giao diện người dùng (Tailwind CSS)
│   │   ├── layout/Header.tsx                     # Header chuyển chế độ, trạng thái AI, bật/tắt âm
│   │   ├── live/VideoContainer.tsx               # Khung hiển thị Video + Canvas + Cảnh báo
│   │   ├── personal/PersonalTelemetryPanel.tsx   # Số đo theo vị trí camera (chính diện / bên hông)
│   │   ├── classroom/ClassroomMonitorGrid.tsx    # Danh sách thẻ học sinh (HS #1, HS #2...)
│   │   ├── controls/SensitivitySliders.tsx       # Tinh chỉnh ngưỡng phát hiện
│   │   └── analytics/SessionStatsPanel.tsx       # Số liệu tổng hợp & Hộp nhật ký thời gian thực
│   │
│   └── lib/                                      # Utilities
│       ├── constants.ts                          # Các giá trị mặc định chuẩn
│       ├── math-utils.ts                         # Toán vector, tính góc, tỷ lệ
│       └── formatters.ts                         # Định dạng thời gian (mm:ss), số thực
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

## 4. Hợp Đồng Dữ Liệu & Backend Repositories (Data Contracts)

Tầng Backend sử dụng **Repository Pattern** để trừu tượng hóa thao tác lưu trữ.

### Vị trí lưu trữ dữ liệu (Local File Storage):
- `data/sessions/{id}.json`: Chứa chi tiết phiên học (thời gian, % ngồi chuẩn, số lượt cảnh báo, nhật ký).
- `data/students/{className}.json`: Danh sách học sinh theo từng lớp.
- `data/settings.json`: Lưu ngưỡng tinh chỉnh của hệ thống.

### Hướng dẫn nâng cấp cơ sở dữ liệu sau này:
Nếu người dùng muốn chuyển sang **SQLite / PostgreSQL (Prisma ORM)**:
1. Giữ nguyên interface trong `src/modules/storage/repositories/`.
2. Tạo file adapter mới `src/modules/storage/adapters/prisma-adapter.ts`.
3. Thay thế adapter trong Repository mà **KHÔNG CẦN CHỈNH SỬA** bất kỳ API Route hay Component UI nào.

---

## 5. Hướng Dẫn Vận Hành & Lệnh Thực Thi (Agent Commands)

### Khởi động dự án:
```powershell
npm run dev
# Mở trình duyệt tại http://localhost:3000
```

### Kiểm tra tính toàn vẹn (Verification):
```powershell
# Kiểm tra TypeScript type safety
npx tsc --noEmit

# Kiểm tra Linter
npm run lint

# Build bản sản xuất
npm run build
```

---

## 6. Hướng Dẫn Khi Mở Rộng Tính Năng Mới (Extensibility Guide)

- **Nếu muốn tích hợp Camera IP (RTSP/ONVIF):** Tạo adapter trong `modules/vision/hooks/use-camera-stream.ts` hỗ trợ luồng WebRTC từ media server thay vì chỉ gọi `getUserMedia`.
- **Nếu muốn bổ sung phát hiện buồn ngủ (Drowsiness / Yawning):** Thêm MediaPipe FaceLandmarker hoặc phân tích mắt nhắm lâu trong `modules/vision/services/`, sau đó bổ sung chỉ số vào `modules/posture/types/posture.types.ts`.
- **Nếu muốn xuất file PDF / Excel báo cáo KHKT:** Mở rộng service `modules/analytics/services/report-exporter.ts` tích hợp thư viện `jspdf` hoặc `xlsx`.

---

## 7. Offline, Âm Thanh & Bản Desktop (cập nhật 2026-10-26)

- **Offline:** `scripts/prepare-assets.mjs` (chạy ở `postinstall`/`predev`/`prebuild`) chép WASM của đúng phiên bản `@mediapipe/tasks-vision` đã cài vào `public/mediapipe/wasm` (không commit). Model `public/models/pose_landmarker_lite.task` được commit. `use-pose-landmarker.ts` nạp file nội bộ trước, CDN chỉ là dự phòng; hằng `MEDIAPIPE_VERSION` phải trùng version trong `package.json` (có test kiểm tra). Font Inter dùng `@fontsource-variable/inter`, không gọi Google Fonts.
- **Thư mục dữ liệu:** mọi repository đọc `POSTURE_DATA_DIR` lúc gọi (`modules/storage/data-dir.ts`), mặc định `./data`. Test API dùng thư mục tạm; KHÔNG để test ghi vào `data/`. Id phiên học phải qua `isSafeId` (chống path traversal).
- **Cảnh báo:** `EvaluationResult.newAlerts` chỉ có phần tử ở frame vi phạm vượt ngưỡng trễ (rising edge) → mỗi đợt vi phạm đếm 1 lần. Dùng `violationKinds` (`close`/`tilt`/`slouch`), không so khớp chuỗi tiếng Việt. Giọng nói phát `public/audio/<key>.mp3` (`alert-phrases.ts`), thiếu file thì dùng SpeechSynthesis.
- **Cài đặt:** `useAppSettings` tải/lưu `/api/settings` (debounce). Body PUT đi qua `sanitizeSettingsPatch`.
- **Desktop:** `next.config.ts` dùng `output: "standalone"`; `postbuild` chép static/public vào `.next/standalone`. `electron/main.cjs` chạy server đó bằng `utilityProcess` trên `127.0.0.1:<cổng ngẫu nhiên>` (secure context → camera không cần HTTPS), dữ liệu ở `userData/data`. `scripts/after-pack.cjs` chép server vào `resources/server` (electron-builder tự bỏ `node_modules`/`.next` khỏi extraResources). Build: `npm run desktop:win`; CI: `.github/workflows/desktop-windows.yml`.
- **Hiệu chuẩn có hướng dẫn:** `modules/posture/services/calibration-guide.ts` là máy trạng thái thuần (positioning → sampling → done/failed) chạy theo từng frame trong `usePostureEvaluator`. Kiểm tra khung hình (`checkFraming`), đếm lại khi học sinh cử động, từ chối mẫu khi đang cúi (`minUprightNeckRatio`) hoặc vai lệch nhiều, và lưu `tiltOffsetDeg` để bù máy đặt nghiêng. Baseline lưu trong `settings.personalBaseline` và được nạp lại khi mở app. Khi học sinh sửa tư thế sau cảnh báo, app phát `good-job` (tối đa 1 lần/20 giây).
