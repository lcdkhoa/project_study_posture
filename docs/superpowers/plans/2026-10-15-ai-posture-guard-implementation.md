# AI Posture Guard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Chuyển đổi prototype đơn lẻ `h_th_ng_ai_c_nh_b_o_t_th_h_c_t_p (1).html` thành ứng dụng Fullstack Next.js hoàn chỉnh, phân tách module chuẩn Clean Architecture, xử lý AI MediaPipe WebAssembly phía Client, lưu trữ Backend JSON File Storage, và hỗ trợ đầy đủ 2 chế độ Cá nhân & Lớp học.

**Architecture:** Sử dụng Next.js (App Router, TypeScript, Tailwind CSS) với kiến trúc Domain-Driven Modular. Client-side chịu trách nhiệm xử lý webcam, MediaPipe PoseLandmarker (GPU/WASM), phân tích hình học tư thế, và âm thanh cảnh báo. Server-side (Route Handlers) quản lý lưu trữ phiên học, cấu hình ngưỡng và danh sách học sinh thông qua JSON File Repository Pattern.

**Tech Stack:** Next.js 15/14, React, TypeScript, Tailwind CSS, `@mediapipe/tasks-vision`, Web Audio API, Web SpeechSynthesis API, Node.js `fs/promises`.

**Spec:** [`docs/specs/2026-10-15-ai-posture-guard-spec.md`](file:///d:/personal_repo/project_study_posture/docs/specs/2026-10-15-ai-posture-guard-spec.md)  
**Agent Guide:** [`agent.md`](file:///d:/personal_repo/project_study_posture/agent.md)

---

## Global Constraints

- AI Vision Pipeline (`@mediapipe/tasks-vision`) chạy 100% phía trình duyệt (Client-side), không gửi video raw lên server.
- Sử dụng Tailwind CSS với Dark Mode theme nhất quán (`bg-slate-900`, `bg-slate-950`, `text-slate-200`, `text-white`, `border-slate-800`).
- Lưu trữ dữ liệu Backend bằng Local File-based JSON Storage tại thư mục `data/` với Repository Pattern có thể hoán đổi sang Prisma DB sau này.
- Mọi hàm toán học hình học tư thế (`pose-analyzer.ts`) phải là Pure Functions, độc lập với DOM và Canvas API.
- Cảnh báo âm thanh (Web Audio) và giọng nói (Web SpeechSynthesis `vi-VN`) phải qua bộ lọc trễ debouncing ($\ge 2\text{s}$) và giãn cách tối thiểu 5s giữa 2 lần phát giọng đọc.

## Review Focus

- Xử lý khi camera không phát hiện người hoặc chỉ thấy 1 phần cơ thể: trả về `null` an toàn, không làm crash app.
- Xử lý camera bị từ chối quyền (Permission Denied): hiển thị thông báo lỗi rõ ràng, cho phép bấm thử lại.
- Xử lý khi người dùng lật gương camera (`isMirrored`): tính toán lại thứ tự hiển thị học sinh từ Trái sang Phải chuẩn xác.
- Đảm bảo tính toán thời gian vi phạm độc lập với FPS màn hình bằng `performance.now()`.
- Đảm bảo đọc/ghi tệp JSON ở backend an toàn (atomic write hoặc fallback nếu tệp chưa tồn tại).

---

### Task 1: Scaffolding Khung Dự Án Next.js & Dependencies

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `tailwind.config.ts`, `postcss.config.mjs`, `src/app/globals.css`, `src/app/layout.tsx`

**Interfaces:**
- Produces: Môi trường Next.js App Router với TypeScript, Tailwind CSS và gói `@mediapipe/tasks-vision`.

- [ ] **Step 1: Khởi tạo package.json với các dependencies cần thiết**
  Cài đặt: `next`, `react`, `react-dom`, `@mediapipe/tasks-vision`, `lucide-react`, `clsx`, `tailwind-merge`. Dev: `typescript`, `@types/node`, `@types/react`, `@types/react-dom`, `tailwindcss`, `postcss`, `autoprefixer`.
- [ ] **Step 2: Cấu hình `tsconfig.json`, `tailwind.config.ts`, `postcss.config.mjs`**
  Đảm bảo path alias `@/*` trỏ tới `./src/*`.
- [ ] **Step 3: Thiết lập `src/app/globals.css` và `src/app/layout.tsx`**
  Thiết lập dark theme (`bg-slate-950 text-slate-100`), animation `pulse-danger` và `danger-ring`.
- [ ] **Step 4: Chạy build thử nghiệm để xác nhận cấu hình**
  Chạy: `npm run build` hoặc `npx tsc --noEmit`
  Expected: PASS
- [ ] **Step 5: Commit**
  `git add . && git commit -m "chore: scaffold Next.js project with Tailwind CSS and dependencies"`

---

### Task 2: Module Storage & Repository Layer (Backend JSON Database)

**Files:**
- Create: `src/modules/storage/types/storage.types.ts`
- Create: `src/modules/storage/adapters/json-file-adapter.ts`
- Create: `src/modules/storage/repositories/settings-repo.ts`
- Create: `src/modules/storage/repositories/session-repo.ts`
- Create: `src/modules/storage/repositories/student-repo.ts`
- Test: `tests/storage.test.ts` (hoặc test script xác thực)

**Interfaces:**
- Produces:
  - `JsonFileAdapter`: `readJson<T>(filePath, defaultVal): Promise<T>`, `writeJson<T>(filePath, data): Promise<void>`
  - `SettingsRepository`: `getSettings(): Promise<SystemSettings>`, `updateSettings(partial): Promise<SystemSettings>`
  - `SessionRepository`: `listSessions(): Promise<SessionSummary[]>`, `getSession(id): Promise<SessionRecord | null>`, `saveSession(session): Promise<string>`, `deleteSession(id): Promise<boolean>`
  - `StudentRepository`: `listStudents(className?): Promise<StudentProfile[]>`, `saveStudent(student): Promise<StudentProfile>`

- [ ] **Step 1: Viết định nghĩa TypeScript types trong `storage.types.ts`**
  Khớp với spec: `SystemSettings`, `SessionRecord`, `StudentProfile`.
- [ ] **Step 2: Hiện thực `json-file-adapter.ts` với xử lý async `fs/promises`**
  Tự động tạo thư mục `data/` nếu chưa có; xử lý lỗi JSON parse an toàn.
- [ ] **Step 3: Hiện thực các Repositories: `settings-repo.ts`, `session-repo.ts`, `student-repo.ts`**
- [ ] **Step 4: Viết script kiểm thử đơn vị cho Storage Layer**
  Xác thực việc tạo thư mục, đọc/ghi tệp `data/settings.json` và `data/sessions/test.json`.
- [ ] **Step 5: Commit**
  `git add src/modules/storage/ && git commit -m "feat(storage): implement JSON file adapter and repositories"`

---

### Task 3: Backend REST API Routes (Next.js Route Handlers)

**Files:**
- Create: `src/app/api/settings/route.ts`
- Create: `src/app/api/sessions/route.ts`
- Create: `src/app/api/sessions/[id]/route.ts`
- Create: `src/app/api/students/route.ts`

**Interfaces:**
- Consumes: `SettingsRepository`, `SessionRepository`, `StudentRepository` từ `modules/storage`.
- Produces: Các endpoint HTTP REST:
  - `GET /api/settings`, `PUT /api/settings`
  - `GET /api/sessions`, `POST /api/sessions`
  - `GET /api/sessions/[id]`, `DELETE /api/sessions/[id]`
  - `GET /api/students`, `POST /api/students`

- [ ] **Step 1: Hiện thực `GET` và `PUT` trong `src/app/api/settings/route.ts`**
- [ ] **Step 2: Hiện thực `GET` và `POST` trong `src/app/api/sessions/route.ts`**
- [ ] **Step 3: Hiện thực `GET` và `DELETE` trong `src/app/api/sessions/[id]/route.ts`**
- [ ] **Step 4: Hiện thực `GET` và `POST` trong `src/app/api/students/route.ts`**
- [ ] **Step 5: Kiểm tra xác thực các endpoint API qua Next.js Server**
- [ ] **Step 6: Commit**
  `git add src/app/api/ && git commit -m "feat(api): implement REST endpoints for settings, sessions, and students"`

---

### Task 4: Core Math & Geometry Analyzer (Vision Module Pure Math)

**Files:**
- Create: `src/lib/math-utils.ts`
- Create: `src/modules/vision/types/vision.types.ts`
- Create: `src/modules/vision/services/pose-analyzer.ts`
- Test: `tests/pose-analyzer.test.ts`

**Interfaces:**
- Produces:
  - `analyzeSinglePose(landmarks: NormalizedLandmark[]): PoseMetrics | null`
  - `sortStudentsLeftToRight(poses: AnnotatedPose[], isMirrored: boolean): AnnotatedPose[]`
  - `calculateIntrinsicNeckRatio(verticalHeadToShoulder: number, shoulderWidth: number): number`

- [ ] **Step 1: Viết test cases kiểm thử các trường hợp góc lệch vai, khoảng cách và tỷ lệ gù cổ**
- [ ] **Step 2: Hiện thực `math-utils.ts` (euclidean distance, angle in degrees, clamping)**
- [ ] **Step 3: Hiện thực `pose-analyzer.ts` tách biệt 100% với DOM và Canvas**
- [ ] **Step 4: Chạy test kiểm thử toán học hình học**
  Expected: PASS toàn bộ các test cases độ lệch vai và tỷ lệ cổ.
- [ ] **Step 5: Commit**
  `git add src/lib/math-utils.ts src/modules/vision/ && git commit -m "feat(vision): implement pure pose geometry analyzer"`

---

### Task 5: Posture Evaluation, Calibration & Alert Synthesizer

**Files:**
- Create: `src/modules/posture/types/posture.types.ts`
- Create: `src/modules/posture/services/calibration-manager.ts`
- Create: `src/modules/posture/services/alert-synthesizer.ts`
- Create: `src/modules/posture/hooks/use-posture-evaluator.ts`

**Interfaces:**
- Consumes: `PoseMetrics` từ `modules/vision`.
- Produces:
  - `CalibrationManager`: `addSample(metrics)`, `calculateBaseline(): PostureBaseline`, `reset()`
  - `AlertSynthesizer`: `playAlertSound()`, `speakAlert(text: string)`, `triggerAlertFeedback(text)`
  - `usePostureEvaluator`: Hook quản lý state vi phạm, debouncing timer, tích lũy thời gian sai tư thế.

- [ ] **Step 1: Hiện thực `calibration-manager.ts` tính trung bình mẫu 3 giây**
- [ ] **Step 2: Hiện thực `alert-synthesizer.ts` bọc Web Audio API oscillator và SpeechSynthesis `vi-VN`**
  Đảm bảo có cờ debounce 5s giữa 2 lần phát giọng nói.
- [ ] **Step 3: Hiện thực hook `use-posture-evaluator.ts` xử lý 2 chế độ `personal` và `classroom`**
- [ ] **Step 4: Kiểm tra tính đúng đắn của logic chuyển đổi trạng thái cảnh báo**
- [ ] **Step 5: Commit**
  `git add src/modules/posture/ && git commit -m "feat(posture): implement calibration, alert synthesis, and posture evaluator hook"`

---

### Task 6: Vision Hooks & Canvas Renderer

**Files:**
- Create: `src/modules/vision/services/canvas-renderer.ts`
- Create: `src/modules/vision/hooks/use-camera-stream.ts`
- Create: `src/modules/vision/hooks/use-pose-landmarker.ts`

**Interfaces:**
- Consumes: `MediaPipe PoseLandmarker` WASM, Canvas 2D Context.
- Produces:
  - `useCameraStream`: `{ videoRef, stream, isMirrored, toggleMirror, startCamera, stopCamera, error }`
  - `usePoseLandmarker`: `{ isLoaded, isLoading, error, landmarkerRef, loadModel }`
  - `CanvasRenderer`: `renderFrame(ctx, video, poses, isMirrored, width, height)`

- [ ] **Step 1: Hiện thực `canvas-renderer.ts` vẽ đường nối thân trên, điểm mốc và Bounding Box có nhãn học sinh**
- [ ] **Step 2: Hiện thực `use-camera-stream.ts` quản lý `navigator.mediaDevices.getUserMedia`**
- [ ] **Step 3: Hiện thực `use-pose-landmarker.ts` nạp `@mediapipe/tasks-vision` FilesetResolver và model `pose_landmarker_lite`**
- [ ] **Step 4: Kiểm tra SSR-safety (đảm bảo không gọi `window` hay `navigator` khi render phía server)**
- [ ] **Step 5: Commit**
  `git add src/modules/vision/ && git commit -m "feat(vision): implement camera stream hook, MediaPipe loader and canvas renderer"`

---

### Task 7: Session Telemetry & Analytics Module

**Files:**
- Create: `src/modules/analytics/types/analytics.types.ts`
- Create: `src/modules/analytics/hooks/use-session-telemetry.ts`
- Create: `src/modules/analytics/services/report-exporter.ts`

**Interfaces:**
- Produces:
  - `useSessionTelemetry`: `{ stats, clockFormatted, addLog, recordViolation, resetStats, exportSession }`
  - `ReportExporter`: `exportToCsv(session)`, `exportToJson(session)`

- [ ] **Step 1: Hiện thực `use-session-telemetry.ts` theo dõi tổng thời gian, thời gian vi phạm, tỷ lệ % ngồi đúng**
- [ ] **Step 2: Hiện thực `report-exporter.ts` sinh file CSV / JSON có BOM tiếng Việt UTF-8**
- [ ] **Step 3: Viết test kiểm tra xuất dữ liệu báo cáo chuẩn định dạng**
- [ ] **Step 4: Commit**
  `git add src/modules/analytics/ && git commit -m "feat(analytics): implement session telemetry hook and KHKT report exporter"`

---

### Task 8: Giao Diện Người Dùng & Bảng Điều Khiển Giám Sát (Live Dashboard)

**Files:**
- Create: `src/components/layout/Header.tsx`
- Create: `src/components/live/VideoContainer.tsx`
- Create: `src/components/personal/PersonalTelemetryPanel.tsx`
- Create: `src/components/classroom/ClassroomMonitorGrid.tsx`
- Create: `src/components/controls/SensitivitySliders.tsx`
- Create: `src/components/analytics/SessionStatsPanel.tsx`
- Modify: `src/app/page.tsx`

**Interfaces:**
- Consumes: Toàn bộ hooks từ `vision`, `posture`, `analytics`, `storage`.
- Produces: Giao diện hoàn chỉnh của trang giám sát thời gian thực với đầy đủ 2 chế độ Cá nhân và Lớp học.

- [ ] **Step 1: Hiện thực `Header.tsx` với Mode Switcher, Status Badge, Âm thanh toggle và nút Lưu phiên**
- [ ] **Step 2: Hiện thực `VideoContainer.tsx` với video ẩn, canvas hiển thị, placeholder ban đầu và banner cảnh báo**
- [ ] **Step 3: Hiện thực `PersonalTelemetryPanel.tsx` với 3 thanh trạng thái động (Vẹo vai, Khoảng cách, Gù cổ)**
- [ ] **Step 4: Hiện thực `ClassroomMonitorGrid.tsx` hiển thị thẻ học sinh `HS #1`, `HS #2`... theo thời gian thực**
- [ ] **Step 5: Hiện thực `SensitivitySliders.tsx` và `SessionStatsPanel.tsx`**
- [ ] **Step 6: Tích hợp vòng lặp `requestAnimationFrame` trong `src/app/page.tsx`**
- [ ] **Step 7: Kiểm thử chạy ứng dụng trên trình duyệt dev server**
- [ ] **Step 8: Commit**
  `git add src/components/ src/app/page.tsx && git commit -m "feat(ui): assemble live monitoring dashboard components"`

---

### Task 9: Trang Lịch Sử Phiên Học & Quản Lý Học Sinh (History & Students)

**Files:**
- Create: `src/app/history/page.tsx`
- Create: `src/app/students/page.tsx`
- Modify: `src/components/layout/Header.tsx` (thêm link điều hướng)

**Interfaces:**
- Consumes: REST APIs `/api/sessions`, `/api/students`.
- Produces:
  - Trang `/history`: Danh sách các phiên học đã lưu, xem tỷ lệ ngồi đúng, xem nhật ký vi phạm, nút tải CSV/JSON báo cáo.
  - Trang `/students`: Thêm/sửa danh sách học sinh theo lớp để gán tên thật thay vì chỉ hiển thị `HS #1`.

- [ ] **Step 1: Hiện thực trang `/history` hiển thị bảng thống kê các phiên học từ `/api/sessions`**
- [ ] **Step 2: Hiện thực chức năng xem chi tiết và xuất báo cáo từ trang Lịch sử**
- [ ] **Step 3: Hiện thực trang `/students` quản lý hồ sơ học sinh theo lớp**
- [ ] **Step 4: Cập nhật điều hướng Header**
- [ ] **Step 5: Commit**
  `git add src/app/history/ src/app/students/ src/components/layout/Header.tsx && git commit -m "feat(pages): implement session history and student roster management"`

---

### Task 10: Kiểm Thử Toàn Diện, Tối Ưu Hóa & Nghiệm Thu (E2E Verification)

**Files:**
- Modify: Các tệp liên quan nếu phát hiện lỗi hoặc cảnh báo
- Update: `agent.md` (cập nhật trạng thái hoàn thành và lệnh chạy)

- [ ] **Step 1: Chạy kiểm tra TypeScript type-checking toàn diện**
  `npx tsc --noEmit` -> Expected: 0 errors
- [ ] **Step 2: Chạy kiểm tra Linter**
  `npm run lint` -> Expected: PASS
- [ ] **Step 3: Chạy build Production bundle của Next.js**
  `npm run build` -> Expected: Build thành công trang tĩnh và Route Handlers
- [ ] **Step 4: Kiểm thử luồng ứng dụng thực tế (Chế độ Cá nhân & Chế độ Lớp học)**
  Xác thực: Camera chạy mượt, tính toán đúng góc, lưu phiên học vào `data/sessions/` thành công.
- [ ] **Step 5: Commit cuối cùng**
  `git add . && git commit -m "chore: complete fullstack transformation and verification"`
