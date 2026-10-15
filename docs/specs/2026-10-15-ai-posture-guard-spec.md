# Đặc Tả Kiến Trúc Hệ Thống: AI Posture Guard Fullstack

> **Ngày lập đặc tả:** 2026-10-15  
> **Trạng thái:** Bản thảo đề xuất (Spec / Design Document)  
> **Tác giả:** Senior Fullstack Architect  
> **Nền tảng mục tiêu:** Next.js (App Router, TypeScript, Tailwind CSS, Local File-based JSON Storage)

---

## 1. Giới Thiệu & Mục Tiêu Dự Án (Introduction & Goals)

Hệ thống **AI Posture Guard** là giải pháp phần mềm thông minh hỗ trợ giám sát, phân tích và cảnh báo sai lệch tư thế học tập của học sinh trong thời gian thực. Hệ thống giải quyết hai bài toán thực tiễn quan trọng trong học đường:
1. **Phòng chống các tật học đường:** Cận thị (do ngồi cúi quá sát màn hình/mặt bàn), gù lưng/thoái hóa đốt sống cổ (do cúi gục đầu), vẹo cột sống (do nghiêng lệch một bên vai).
2. **Hỗ trợ giám sát trong lớp học:** Giáo viên không thể liên tục quan sát 20–30 học sinh cùng lúc. Hệ thống cung cấp camera AI đa đối tượng (tối đa 6 học sinh/khung hình) tự động phát hiện và định danh học sinh vi phạm.

### Mục tiêu kỹ thuật khi chuyển đổi sang Fullstack:
- **Tách bạch Module (Decoupled Architecture):** Tách rời hoàn toàn tầng giao diện (UI), tầng xử lý hình ảnh AI (Computer Vision Pipeline), tầng tính toán hình học (Pose Geometry), tầng âm thanh cảnh báo (Audio Synthesizer), và tầng dữ liệu máy chủ (Storage/Backend).
- **Lưu trữ dữ liệu có tính hệ thống (Persistence):** Thay vì mất hết số liệu sau khi refresh trình duyệt, hệ thống lưu trữ lịch sử từng phiên học, số lần vi phạm, thời lượng vi phạm, danh sách học sinh và xuất báo cáo khoa học kỹ thuật (KHKT).
- **Chuẩn bị khả năng nâng cấp (Extensibility):** Dễ dàng thay thế mô hình AI (MediaPipe $\to$ YOLO/RTMPose) hoặc thay thế cơ sở dữ liệu (JSON File $\to$ SQLite / PostgreSQL) mà không phải viết lại logic giao diện.

---

## 2. Kiến Trúc Tổng Thể (System Architecture)

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                            TRÌNH DUYỆT (CLIENT)                             │
│                                                                             │
│  ┌──────────────────────────┐         ┌──────────────────────────────────┐  │
│  │   Webcam Media Stream    │         │       React UI Components        │  │
│  │  (navigator.mediaDevices)│         │ (Header, Live View, Panels, Log) │  │
│  └─────────────┬────────────┘         └────────────────▲─────────────────┘  │
│                │                                       │ (State / Metrics)  │
│                ▼                                       │                    │
│  ┌──────────────────────────┐         ┌────────────────┴─────────────────┐  │
│  │   MediaPipe Vision WASM  ├────────►│     Pose Geometry Analyzer       │  │
│  │   (GPU / WebAssembly)    │Landmarks│  (Angles, Intrinsic Ratios, Dist)│  │
│  └──────────────────────────┘         └────────────────┬─────────────────┘  │
│                                                        │                    │
│                                                        ▼                    │
│                                       ┌──────────────────────────────────┐  │
│                                       │    Posture State Machine         │  │
│                                       │ (Personal Mode / Classroom Mode) │  │
│                                       └────────┬─────────────────┬───────┘  │
│                                                │ (Triggers)      │          │
│                                                ▼                 ▼          │
│                                       ┌────────────────┐ ┌───────────────┐  │
│                                       │Alert Feedback  │ │Session Hook   │  │
│                                       │(WebAudio+Speech│ │(Local Stats)  │  │
│                                       └────────────────┘ └───────┬───────┘  │
└──────────────────────────────────────────────────────────────────┼──────────┘
                                                                   │ HTTP / Fetch
                                                                   ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                         NEXT.JS BACKEND (API ROUTES)                        │
│                                                                             │
│  ┌───────────────────────┐ ┌───────────────────────┐ ┌───────────────────┐  │
│  │  /api/sessions (CRUD) │ │ /api/students (Manage)│ │ /api/settings     │  │
│  └───────────┬───────────┘ └───────────┬───────────┘ └─────────┬─────────┘  │
│              │                         │                       │            │
│              ▼                         ▼                       ▼            │
│  ┌───────────────────────────────────────────────────────────────────────┐  │
│  │                       Data Repositories Layer                         │  │
│  │     (SessionRepository, StudentRepository, SettingsRepository)        │  │
│  └───────────────────────────────────┬───────────────────────────────────┘  │
│                                      │                                      │
│                                      ▼                                      │
│  ┌───────────────────────────────────────────────────────────────────────┐  │
│  │                 File-based JSON Storage Adapter                       │  │
│  │                     (LowDB / Local JSON Files)                        │  │
│  │                  data/sessions/*.json, settings.json                  │  │
│  └───────────────────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Cấu Trúc Mã Nguồn Chuẩn (Project Directory Structure)

```
project_study_posture/
├── agent.md                                      # Chỉ dẫn toàn diện cho AI Agent
├── package.json                                  # Cấu hình dự án Next.js & dependencies
├── tsconfig.json                                 # TypeScript compiler options
├── tailwind.config.ts                            # Tailwind CSS styling tokens
├── next.config.ts                                # Next.js configuration
├── docs/                                         # Tài liệu dự án
│   ├── references/
│   │   └── original-prototype-reference.md       # Lưu vết nguyên mẫu ban đầu
│   └── specs/
│       └── 2026-10-15-ai-posture-guard-spec.md   # Bản đặc tả kỹ thuật này
├── data/                                         # Kho dữ liệu cục bộ (JSON-based)
│   ├── sessions/                                 # Lịch sử phiên học JSON
│   ├── students/                                 # Danh sách hồ sơ học sinh
│   └── settings.json                             # Cấu hình hệ thống & ngưỡng mặc định
├── src/
│   ├── app/                                      # Next.js App Router
│   │   ├── layout.tsx                            # Root Layout với Dark Theme
│   │   ├── globals.css                           # Tailwind CSS & animations
│   │   ├── page.tsx                              # Trang giám sát thời gian thực
│   │   ├── history/
│   │   │   └── page.tsx                          # Trang xem lại lịch sử phiên học & báo cáo
│   │   ├── students/
│   │   │   └── page.tsx                          # Quản lý danh sách học sinh theo lớp
│   │   └── api/                                  # Backend API Routes
│   │       ├── sessions/route.ts                 # GET / POST phiên học
│   │       ├── sessions/[id]/route.ts            # GET / DELETE chi tiết phiên học
│   │       ├── students/route.ts                 # GET / POST / PUT học sinh
│   │       └── settings/route.ts                 # GET / PUT cấu hình ngưỡng
│   │
│   ├── modules/                                  # Module hoá các miền nghiệp vụ
│   │   ├── vision/                               # Module thị giác máy tính
│   │   │   ├── hooks/use-pose-landmarker.ts      # Khởi tạo và nạp MediaPipe WASM
│   │   │   ├── hooks/use-camera-stream.ts        # Quản lý Webcam & chuyển đổi Mirror
│   │   │   ├── services/pose-analyzer.ts         # Tính toán hình học thuần túy (Pure math)
│   │   │   ├── services/canvas-renderer.ts       # Vẽ khung xương & bounding box
│   │   │   └── types/vision.types.ts             # Landmark, Pose, BoundingBox types
│   │   │
│   │   ├── posture/                              # Module nghiệp vụ tư thế & cảnh báo
│   │   │   ├── hooks/use-posture-evaluator.ts    # Logic đánh giá cá nhân / lớp học
│   │   │   ├── services/alert-synthesizer.ts     # Bộ phát âm thanh Web Audio + Web Speech
│   │   │   ├── services/calibration-manager.ts   # Hiệu chuẩn tư thế chuẩn (3 giây)
│   │   │   └── types/posture.types.ts            # Enums, Ngưỡng, Trạng thái vi phạm
│   │   │
│   │   ├── analytics/                            # Module thống kê phiên học
│   │   │   ├── hooks/use-session-telemetry.ts    # Đo lường thời gian, tính % đúng
│   │   │   ├── services/report-exporter.ts       # Xuất báo cáo CSV / JSON
│   │   │   └── types/analytics.types.ts          # Thống kê, Event logs
│   │   │
│   │   └── storage/                              # Module truy xuất dữ liệu Backend
│   │       ├── adapters/json-file-adapter.ts     # Đọc/ghi tệp JSON an toàn
│   │       ├── repositories/session-repo.ts      # Thao tác dữ liệu phiên học
│   │       ├── repositories/student-repo.ts      # Thao tác dữ liệu học sinh
│   │       ├── repositories/settings-repo.ts     # Thao tác cấu hình ngưỡng
│   │       └── types/storage.types.ts            # Data Schemas
│   │
│   ├── components/                               # Tầng giao diện người dùng (UI)
│   │   ├── layout/                               # Header điều hướng, Navigation
│   │   ├── live/                                 # Video frame, Canvas overlay, Banner
│   │   ├── personal/                             # Đồng hồ đo góc vai, khoảng cách, gù cổ
│   │   ├── classroom/                            # Grid thẻ trạng thái học sinh
│   │   ├── controls/                             # Sliders tinh chỉnh ngưỡng, Nút hiệu chuẩn
│   │   └── analytics/                            # Bảng số liệu KHKT, Cột nhật ký thời gian thực
│   │
│   └── lib/                                      # Utilities và hằng số
│       ├── constants.ts                          # Giá trị mặc định (thresholds, timings)
│       ├── math-utils.ts                         # Hàm tính toán khoảng cách, góc, chuẩn hóa
│       └── formatters.ts                         # Định dạng thời lượng (mm:ss), ngày tháng
```

---

## 4. Mô Hình Dữ Liệu & Hợp Đồng Dữ Liệu (Data Schemas)

### 4.1. Cấu hình hệ thống (`Settings`)
```typescript
export interface SystemSettings {
  thresholds: {
    maxShoulderAngle: number;    // Độ nghiêng vai tối đa (độ, mặc định 8)
    maxProximityRatio: number;   // Cận màn hình tối đa (% so với chuẩn, mặc định 125)
    minNeckRatio: number;        // Tỷ lệ cổ tối thiểu (% so với chuẩn, mặc định 78)
  };
  detectionDelaySeconds: number; // Độ trễ xác nhận vi phạm (2, 3, 5s)
  soundAlertEnabled: boolean;    // Bật/tắt âm thanh cảnh báo
  speechAlertEnabled: boolean;   // Bật/tắt giọng đọc tiếng Việt
  mirrorCamera: boolean;         // Trạng thái lật gương camera
}
```

### 4.2. Phiên giám sát (`SessionRecord`)
```typescript
export interface SessionRecord {
  id: string;                    // UUIDv4 hoặc timestamp id
  mode: 'personal' | 'classroom';// Chế độ giám sát
  title: string;                 // Tên phiên (vd: "Góc học tập - Toán", "Lớp 10A1 - Tiết 3")
  startTime: string;             // ISO Timestamp
  endTime?: string;              // ISO Timestamp
  totalSeconds: number;          // Tổng thời lượng phiên (giây)
  goodPostureSeconds: number;    // Thời lượng ngồi chuẩn (giây)
  goodPosturePercentage: number; // Tỷ lệ ngồi chuẩn (0 - 100%)
  totalAlerts: number;           // Tổng số lần kích hoạt cảnh báo
  violationsBreakdown: {
    closeCount: number;          // Số lần cúi quá gần
    tiltCount: number;           // Số lần vẹo vai
    slouchCount: number;         // Số lần gù/cúi gục đầu
  };
  studentReports?: {             // Dành cho chế độ lớp học
    studentId: string;
    studentName: string;
    violationSeconds: number;
    alertCount: number;
  }[];
  logs: {
    timestamp: string;
    message: string;
    type: 'info' | 'alert' | 'success';
  }[];
}
```

### 4.3. Hồ sơ học sinh (`StudentProfile`)
```typescript
export interface StudentProfile {
  id: string;                    // Mã học sinh (vd: "HS01")
  name: string;                  // Họ và tên (vd: "Nguyễn Văn A")
  className: string;             // Lớp (vd: "10A1")
  seatIndex?: number;            // Vị trí bàn từ trái qua phải (1, 2, ...)
  notes?: string;                // Ghi chú về thị lực, cột sống
}
```

---

## 5. Danh Sách API Endpoints (Backend REST API)

| Phương thức | Đường dẫn URI | Mô tả chức năng | Request Body | Response Body |
|---|---|---|---|---|
| `GET` | `/api/settings` | Lấy cấu hình ngưỡng và âm thanh hiện tại | Không | `SystemSettings` |
| `PUT` | `/api/settings` | Cập nhật cấu hình ngưỡng và âm thanh | `Partial<SystemSettings>` | `SystemSettings` |
| `GET` | `/api/sessions` | Lấy danh sách tóm tắt các phiên học đã lưu | Query: `?limit=20&mode=personal` | `{ sessions: SessionSummary[] }` |
| `POST` | `/api/sessions` | Lưu dữ liệu một phiên học vừa hoàn thành | `Omit<SessionRecord, 'id'>` | `{ success: boolean, id: string }` |
| `GET` | `/api/sessions/[id]` | Lấy chi tiết đầy đủ của một phiên học | Không | `SessionRecord` |
| `DELETE` | `/api/sessions/[id]` | Xóa một phiên học | Không | `{ success: boolean }` |
| `GET` | `/api/students` | Lấy danh sách học sinh theo lớp | Query: `?className=10A1` | `{ students: StudentProfile[] }` |
| `POST` | `/api/students` | Thêm mới học sinh | `Omit<StudentProfile, 'id'>` | `StudentProfile` |

---

## 6. Chiến Lược Triển Khai Xử Lý AI (Computer Vision Pipeline)

1. **Khởi tạo không chặn UI (Non-blocking Lazy Load):**
   - MediaPipe WASM và mô hình Task Model (`pose_landmarker_lite.task`) chỉ được nạp khi người dùng bấm nút **"Bật Camera"**.
   - Trạng thái nạp model được hiển thị tường minh: `Chưa bật` $\to$ `Đang tải WASM AI...` $\to$ `AI Đang Chạy`.
2. **Cơ chế tính toán độc lập khung hình (Frame-rate Independent Delta Time):**
   - Sử dụng `performance.now()` để đo chính xác khoảng thời gian $\Delta t$ giữa các frame, đảm bảo bộ đếm vi phạm chính xác theo giây thực tế dù máy tính yếu (15 FPS) hay mạnh (60 FPS).
3. **Phân tách Pure Math và Canvas Renderer:**
   - Hàm `analyzeSinglePose(landmarks)` nhận mảng landmarks thuần túy và trả về object hình học (không gọi Canvas API). Điều này cho phép viết các bài Unit Test độc lập.
   - Hàm `renderSkeleton(ctx, annotatedPoses, options)` nhận dữ liệu đã phân tích để vẽ trực quan lên Canvas.

---

## 7. Kế Hoạch Kiểm Thử & Nghiệm Thu (Verification & Acceptance Criteria)

- **Độ ổn định AI:** Hoạt động ổn định liên tục trên webcam tiêu chuẩn 720p/1080p, nhận diện chính xác 1 đến 6 học sinh đồng thời.
- **Tính toán hình học chuẩn:** Góc vẹo vai và tỷ lệ cúi gục đầu phản ánh chính xác khi người dùng nghiêng vai hoặc cúi sát màn hình.
- **Lưu trữ dữ liệu:** Bấm "Kết thúc & Lưu phiên học" sẽ gửi dữ liệu về `/api/sessions`, tạo tệp JSON trong thư mục `data/sessions/`, và hiển thị ngay trên trang Lịch sử.
- **Tài liệu bàn giao:** File `agent.md` mô tả toàn bộ cấu trúc để các AI Agent kế tiếp có thể đọc hiểu và mở rộng mà không làm hỏng kiến trúc cốt lõi.
