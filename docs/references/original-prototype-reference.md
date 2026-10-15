# Tài Liệu Tham Chiếu Kiến Trúc Nguyên Mẫu Gốc (Original Prototype Reference)

> **Tệp nguồn:** `h_th_ng_ai_c_nh_b_o_t_th_h_c_t_p (1).html`  
> **Phiên bản gốc:** AI Posture Guard - KHKT Pro (Single-file Prototype)  
> **Mục đích tài liệu:** Lưu trữ toàn bộ phân tích kiến trúc, thuật toán hình học, luồng xử lý và mã nguồn gốc của nguyên mẫu ban đầu để phục vụ việc đối chiếu, chuyển đổi và phát triển hệ thống Fullstack Next.js.

---

## 1. Tổng Quan Kiến Trúc Nguyên Mẫu (Architecture Overview)

Nguyên mẫu ban đầu được thiết kế dưới dạng một ứng dụng web đơn tệp (Single-file HTML/JS/CSS), hoạt động 100% phía Client (Trình duyệt), khai thác năng lực tăng tốc phần cứng GPU/WASM qua WebAssembly để nhận diện tư thế người dùng với độ trễ tối thiểu (zero latency) và bảo đảm bảo mật dữ liệu riêng tư hình ảnh.

### Sơ đồ khối nguyên mẫu:
```
[Webcam Stream (navigator.mediaDevices.getUserMedia)]
       │
       ▼
[MediaPipe PoseLandmarker (Tasks Vision 0.10.14 - WASM/GPU)]
       │
       ├─► Landmarks (33 điểm mốc cơ thể)
       ▼
[Pose Geometry Analyzer]
       ├─► Shoulder Width: hypot(dx, dy)
       ├─► Shoulder Tilt Angle: atan2(|dy|, |dx|) * 180 / PI
       └─► Intrinsic Neck Ratio: (midShoulderY - noseY) / shoulderWidth
       │
       ▼
[Mode Dispatcher]
       ├─► Chế độ Cá nhân (Personal Mode - 1 HS):
       │     So sánh với Baseline đã hiệu chuẩn (Proximity %, Neck %, Tilt °)
       │
       └─► Chế độ Lớp học (Classroom Mode - Tối đa 6 HS):
             Tự động chuẩn hóa bằng Intrinsic Ratio (Bất biến theo cự ly bàn đầu / bàn cuối)
             Sắp xếp HS từ Trái sang Phải (HS #1, HS #2, ...)
       │
       ▼
[Debouncing & Alert State Machine]
       ├─► Delay bộ đếm vi phạm (2s, 3s, 5s)
       ├─► Web Audio API (Âm báo tần số kép 660Hz -> 880Hz)
       ├─► Web SpeechSynthesis API (Giọng đọc cảnh báo tiếng Việt)
       └─► Visual Feedback (Viền nhấp nháy danger-ring, Banners, Thẻ cảnh báo)
       │
       ▼
[Session Analytics & Canvas Renderer]
       ├─► Skeleton Connections & Bounding Boxes
       └─► Thống kê % ngồi đúng, thời gian vi phạm, số lượt cảnh báo
```

---

## 2. Chi Tiết Thuật Toán Hình Học (Mathematical & Geometric Algorithms)

### 2.1. Điểm mốc giải phẫu (Landmarks Used)
Hệ thống sử dụng các điểm mốc từ MediaPipe Pose:
- `nose` = Landmark 0 (Điểm mốc mũi)
- `leftEar` = Landmark 7, `rightEar` = Landmark 8 (Tai)
- `leftShoulder` = Landmark 11, `rightShoulder` = Landmark 12 (Hai mỏm cùng vai)
- `leftHip` = Landmark 23, `rightHip` = Landmark 24 (Hông, dùng dựng khung thân)

### 2.2. Công thức đo đạc hình học

#### A. Độ rộng vai (Shoulder Width)
Được tính bằng khoảng cách Euclid giữa vai trái và vai phải:
$$\text{ShoulderWidth} = \sqrt{(x_{left} - x_{right})^2 + (y_{left} - y_{right})^2}$$
*Nếu $\text{ShoulderWidth} < 0.04$, khung hình được coi là nhiễu hoặc đối tượng ở quá xa.*

#### B. Góc lệch hai vai (Shoulder Tilt Angle - Cảnh báo Vẹo cột sống)
Đo độ dốc ngang của hai vai so với trục hoành:
$$\theta_{\text{shoulder}} = \arctan\left(\frac{|y_{left} - y_{right}|}{|x_{left} - x_{right}|}\right) \times \frac{180^\circ}{\pi}$$
*Ngưỡng vi phạm mặc định:* $\theta_{\text{shoulder}} > 8^\circ$ (có thể chỉnh từ $4^\circ$ đến $18^\circ$).

#### C. Tỷ lệ nội tại Cổ - Vai (Intrinsic Neck Ratio - Cảnh báo Gù cổ / Cúi gục)
Để việc nhận diện cúi gục đầu chính xác bất kể học sinh ngồi gần hay xa camera:
$$\text{midShoulderX} = \frac{x_{left} + x_{right}}{2}, \quad \text{midShoulderY} = \frac{y_{left} + y_{right}}{2}$$
$$\text{verticalHeadToShoulder} = \text{midShoulderY} - y_{\text{nose}}$$
$$\text{neckVerticalRatio} = \frac{\text{verticalHeadToShoulder}}{\text{ShoulderWidth}}$$

- Trong **Chế độ Cá nhân**: Tỷ lệ này được so sánh với mẫu hiệu chuẩn cá nhân (`baseline.neckVerticalRatio`):
  $$\text{neckPct} = \frac{\text{neckVerticalRatio}}{\text{baseline.neckVerticalRatio}} \times 100\%$$
  *Vi phạm khi $\text{neckPct} < 78\%$ (cổ bị co ngắn do cúi gục).*
- Trong **Chế độ Lớp học**: Sử dụng tỷ lệ nội tại chuẩn của cơ thể người khi ngồi thẳng $\approx 0.54$:
  $$\text{neckPct} = \frac{\text{neckVerticalRatio}}{0.54} \times 100\%$$

#### D. Khoảng cách Mắt - Màn hình (Proximity Ratio - Chế độ Cá nhân)
$$\text{proximityPct} = \frac{\text{ShoulderWidth}}{\text{baseline.shoulderWidth}} \times 100\%$$
*Vi phạm khi $\text{proximityPct} > 125\%$ (đối tượng tiến quá sát camera).*

---

## 3. Hệ Thống Cảnh Báo & Phản Hồi (Alerting & Feedback Engine)

1. **Bộ lọc trễ vi phạm (Debouncing Timer):**
   - Không phát cảnh báo tức thì ngay khi đổi tư thế 0.1s (tránh cảnh báo rác khi học sinh chỉ cúi nhặt bút).
   - Bộ đếm `badPostureDuration` tích lũy thời gian liên tục. Chỉ khi vượt qua ngưỡng (mặc định 3.0s), trạng thái `isConfirmedViolation` mới kích hoạt.
2. **Âm thanh tổng hợp (Web Audio Synthesizer):**
   - Sóng `sine`, tần số chuyển tiếp từ $660\text{Hz} \to 880\text{Hz}$ trong 0.12s.
   - Biên độ giảm hàm mũ `exponentialRampToValueAtTime` trong 0.35s để tạo âm báo dễ chịu, không gây chói gắt.
3. **Giọng đọc tiếng Việt (Speech Synthesis):**
   - Sử dụng `window.speechSynthesis` với `SpeechSynthesisUtterance`.
   - Giọng đọc tiếng Việt (`lang: 'vi-VN'`, `rate: 1.05`).
   - Giới hạn tần suất phát giọng nói tối thiểu cách nhau 5.0s – 6.0s để không gây quá tải và ức chế cho người học.

---

## 4. Toàn Bộ Mã Nguồn Gốc (Full Source Code of Prototype)

Dưới đây là toàn bộ mã nguồn của file `h_th_ng_ai_c_nh_b_o_t_th_h_c_t_p (1).html` được sao lưu đầy đủ:

```html
<!DOCTYPE html>
<html lang="vi">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>AI Posture Guard - Hệ Thống Giám Sát Tư Thế Học Tập & Lớp Học</title>
    <script src="https://cdn.tailwindcss.com"></script>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
    <style>
        body {
            font-family: 'Inter', sans-serif;
            background-color: #0f172a;
            color: #f8fafc;
        }
        .mirror-canvas {
            transform: scaleX(-1);
        }
        @keyframes pulse-danger {
            0%, 100% { box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.7); }
            50% { box-shadow: 0 0 0 15px rgba(239, 68, 68, 0); }
        }
        .danger-ring {
            animation: pulse-danger 1.5s infinite;
        }
    </style>
</head>
<body class="min-h-screen flex flex-col">

    <!-- Header -->
    <header class="bg-slate-900/90 border-b border-slate-800 sticky top-0 z-30 backdrop-blur">
        <div class="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div class="flex items-center space-x-3">
                <div class="w-10 h-10 rounded-xl bg-indigo-600 flex items-center justify-center shadow-lg shadow-indigo-500/30">
                    <svg class="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"/>
                    </svg>
                </div>
                <div>
                    <h1 class="text-lg font-bold tracking-tight text-white">AI Posture Guard <span class="text-xs font-medium bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 px-2 py-0.5 rounded-full ml-1">KHKT Pro</span></h1>
                    <p class="text-xs text-slate-400">Hệ thống nhận diện & cảnh báo tư thế học tập Đa Chế Độ (Cá nhân & Lớp học)</p>
                </div>
            </div>

            <!-- Mode Switcher -->
            <div class="flex items-center bg-slate-950 p-1 rounded-xl border border-slate-800">
                <button id="mode-personal-btn" class="px-3.5 py-1.5 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 bg-indigo-600 text-white shadow">
                    <span>👤</span> Cá nhân (1 HS)
                </button>
                <button id="mode-classroom-btn" class="px-3.5 py-1.5 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 text-slate-400 hover:text-white">
                    <span>🏫</span> Lớp học (Nhiều HS)
                </button>
            </div>

            <div class="flex items-center gap-3">
                <!-- Status Badge -->
                <div id="model-status" class="flex items-center gap-2 bg-slate-800 px-3 py-1.5 rounded-lg border border-slate-700 text-xs font-medium text-slate-300">
                    <span id="status-dot" class="w-2.5 h-2.5 rounded-full bg-amber-400 animate-pulse"></span>
                    <span id="status-text">Chưa bật Camera</span>
                </div>

                <!-- Audio Toggle -->
                <label class="flex items-center gap-2 cursor-pointer bg-slate-800 hover:bg-slate-700 px-3 py-1.5 rounded-lg border border-slate-700 text-xs font-medium transition">
                    <input type="checkbox" id="sound-toggle" checked class="accent-indigo-500 rounded">
                    <span>Âm thanh nhắc</span>
                </label>
            </div>
        </div>
    </header>

    <!-- Main Content -->
    <main class="flex-1 max-w-7xl w-full mx-auto p-4 grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        <!-- Left Column: Camera & Skeleton View (7 cols) -->
        <div class="lg:col-span-7 flex flex-col gap-4">
            <div id="video-container" class="relative bg-slate-900 rounded-2xl border-2 border-slate-800 overflow-hidden aspect-video flex items-center justify-center shadow-2xl transition-all duration-300">
                
                <!-- Hidden Raw Video -->
                <video id="input-video" class="hidden" playsinline muted></video>
                
                <!-- Output Canvas with Skeleton & Bounding Boxes -->
                <canvas id="output-canvas" class="w-full h-full object-cover"></canvas>

                <!-- Placeholder Overlay before starting -->
                <div id="camera-placeholder" class="absolute inset-0 flex flex-col items-center justify-center bg-slate-900/95 p-6 text-center z-10">
                    <div class="w-16 h-16 rounded-2xl bg-slate-800 border border-slate-700 flex items-center justify-center mb-4 text-indigo-400">
                        <svg class="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"/>
                        </svg>
                    </div>
                    <h2 class="text-lg font-semibold text-white mb-1">Hệ thống AI Giám Sát Tư Thế Học Đường</h2>
                    <p class="text-sm text-slate-400 max-w-md mb-5">Hỗ trợ cả chế độ <strong>Góc học tập cá nhân</strong> và <strong>Camera giám sát nhiều học sinh trong lớp học</strong> (tối đa 6 học sinh cùng lúc trên 1 khung hình bằng MediaPipe Tasks Vision).</p>
                    <button id="btn-start" class="px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 active:bg-indigo-700 text-white font-semibold text-sm shadow-lg shadow-indigo-600/30 transition flex items-center gap-2">
                        <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z"/>
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>
                        </svg>
                        Bật Camera & Khởi động AI Đa Đối Tượng
                    </button>
                </div>

                <!-- Live Posture Banner Overlay -->
                <div id="posture-banner" class="hidden absolute top-4 left-4 right-4 flex items-center justify-between px-4 py-3 rounded-xl backdrop-blur-md bg-emerald-950/85 border border-emerald-500/50 text-emerald-200 z-20 transition-all">
                    <div class="flex items-center gap-3">
                        <span id="banner-icon" class="text-2xl">✅</span>
                        <div>
                            <div id="banner-title" class="font-bold text-sm uppercase tracking-wider">Tư thế chuẩn</div>
                            <div id="banner-desc" class="text-xs opacity-90">Hãy duy trì tư thế ngồi thẳng lưng này</div>
                        </div>
                    </div>
                    <div id="bad-timer-badge" class="hidden bg-red-600 text-white text-xs font-bold px-2.5 py-1 rounded-lg">
                        Vi phạm: <span id="violation-sec">0.0</span>s
                    </div>
                </div>

                <!-- Calibration Countdown Overlay -->
                <div id="calibration-overlay" class="hidden absolute inset-0 bg-slate-950/80 backdrop-blur-sm flex flex-col items-center justify-center z-30 text-center p-6">
                    <div class="text-5xl font-extrabold text-indigo-400 mb-3" id="calib-countdown">3</div>
                    <h3 class="text-xl font-bold text-white mb-1">Đang lấy mẫu tư thế chuẩn...</h3>
                    <p class="text-sm text-slate-300 max-w-sm">Vui lòng ngồi thẳng lưng, mắt nhìn thẳng vào màn hình và giữ nguyên hai vai cân đối.</p>
                </div>
            </div>

            <!-- Action Controls Bar -->
            <div class="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div class="flex flex-wrap items-center gap-2">
                    <button id="btn-calibrate" disabled class="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:pointer-events-none text-white font-semibold text-xs transition flex items-center gap-2 shadow-lg shadow-emerald-600/20">
                        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>
                        </svg>
                        <span id="btn-calibrate-text">1. Hiệu chuẩn Tư thế gốc (3s)</span>
                    </button>

                    <button id="btn-mirror" class="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium text-xs border border-slate-700 transition">
                        🔄 Lật gương Camera: <span id="mirror-state" class="text-indigo-400 font-bold">BẬT</span>
                    </button>

                    <button id="btn-reset-stats" class="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium text-xs border border-slate-700 transition">
                        Đặt lại thống kê
                    </button>
                </div>

                <div class="flex items-center gap-2 text-xs text-slate-400">
                    <span>Độ trễ báo lỗi:</span>
                    <select id="delay-select" class="bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white font-medium focus:outline-none focus:border-indigo-500">
                        <option value="2">2 giây</option>
                        <option value="3" selected>3 giây</option>
                        <option value="5">5 giây</option>
                    </select>
                </div>
            </div>

            <!-- Guide Box for KHKT Demo -->
            <div class="bg-indigo-950/30 border border-indigo-500/30 rounded-2xl p-4 text-xs text-indigo-200 space-y-1.5">
                <div class="font-bold text-indigo-300 flex items-center gap-1.5 text-sm">
                    <span>💡</span> Nguyên lý hoạt động ở Chế độ Lớp học (Nhiều học sinh):
                </div>
                <p>• Hệ thống dùng mô hình <strong>Multi-Pose Landmarker</strong> quét đồng thời tới <strong>6 học sinh</strong> trong khung hình camera mà không cần hiệu chuẩn từng người.</p>
                <p>• Thuật toán tính <strong>Tỷ lệ nội tại (Intrinsic Ratio)</strong>: So sánh khoảng cách thẳng đứng từ <em>Mũi/Tai xuống trung điểm hai Vai</em> chia cho <em>Độ rộng Vai</em> của chính học sinh đó. Nhờ vậy học sinh ngồi bàn đầu (to) hay bàn sau (nhỏ) đều đo chính xác độ gù cổ và vẹo vai.</p>
                <p>• Trên màn hình giáo viên, học sinh nào cúi gục hoặc lệch vai sẽ bị đóng khung đỏ kèm mã số <strong>(HS #1, HS #2...)</strong> để giáo viên nhắc nhở đích danh.</p>
            </div>
        </div>

        <!-- Right Column: Real-time Metrics & Analytics (5 cols) -->
        <div class="lg:col-span-5 flex flex-col gap-4">
            
            <!-- PANEL A: PERSONAL TELEMETRY (Shown in Personal Mode) -->
            <div id="panel-personal" class="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
                <div class="flex items-center justify-between">
                    <h2 class="text-sm font-bold uppercase tracking-wider text-slate-300">Thông số Hình học (Cá nhân)</h2>
                    <span id="calib-badge" class="text-[11px] bg-amber-500/20 text-amber-300 border border-amber-500/30 px-2 py-0.5 rounded-md">Mặc định</span>
                </div>

                <!-- Metric 1: Shoulder Tilt -->
                <div class="bg-slate-800/60 rounded-xl p-3.5 border border-slate-700/60 space-y-2">
                    <div class="flex justify-between items-center text-xs">
                        <span class="font-medium text-slate-300">Độ lệch hai vai (Vẹo cột sống)</span>
                        <span id="val-shoulder" class="font-mono font-bold text-emerald-400">0.0°</span>
                    </div>
                    <div class="w-full bg-slate-700 h-2 rounded-full overflow-hidden">
                        <div id="bar-shoulder" class="bg-emerald-500 h-full transition-all duration-150" style="width: 0%"></div>
                    </div>
                    <div class="flex justify-between text-[11px] text-slate-400">
                        <span>Chuẩn: &lt; <span id="lbl-thresh-shoulder">8</span>°</span>
                        <span id="status-shoulder">Bình thường</span>
                    </div>
                </div>

                <!-- Metric 2: Proximity -->
                <div class="bg-slate-800/60 rounded-xl p-3.5 border border-slate-700/60 space-y-2">
                    <div class="flex justify-between items-center text-xs">
                        <span class="font-medium text-slate-300">Khoảng cách mắt - màn hình</span>
                        <span id="val-distance" class="font-mono font-bold text-emerald-400">100%</span>
                    </div>
                    <div class="w-full bg-slate-700 h-2 rounded-full overflow-hidden">
                        <div id="bar-distance" class="bg-emerald-500 h-full transition-all duration-150" style="width: 50%"></div>
                    </div>
                    <div class="flex justify-between text-[11px] text-slate-400">
                        <span>Ngưỡng cúi gần: &gt; <span id="lbl-thresh-dist">125</span>% chuẩn</span>
                        <span id="status-distance">An toàn</span>
                    </div>
                </div>

                <!-- Metric 3: Head Slouch -->
                <div class="bg-slate-800/60 rounded-xl p-3.5 border border-slate-700/60 space-y-2">
                    <div class="flex justify-between items-center text-xs">
                        <span class="font-medium text-slate-300">Độ cúi đầu / Gù cổ (Tỷ lệ Cổ - Vai)</span>
                        <span id="val-slouch" class="font-mono font-bold text-emerald-400">100%</span>
                    </div>
                    <div class="w-full bg-slate-700 h-2 rounded-full overflow-hidden">
                        <div id="bar-slouch" class="bg-emerald-500 h-full transition-all duration-150" style="width: 50%"></div>
                    </div>
                    <div class="flex justify-between text-[11px] text-slate-400">
                        <span>Ngưỡng cúi gục: &lt; <span id="lbl-thresh-slouch">78</span>% cổ chuẩn</span>
                        <span id="status-slouch">Thẳng cổ</span>
                    </div>
                </div>
            </div>

            <!-- PANEL B: CLASSROOM MULTI-STUDENT MONITOR (Hidden by default) -->
            <div id="panel-classroom" class="hidden bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
                <div class="flex items-center justify-between">
                    <div>
                        <h2 class="text-sm font-bold uppercase tracking-wider text-indigo-300">Bảng Giám Sát Lớp Học (Giáo Viên)</h2>
                        <p class="text-[11px] text-slate-400">Sắp xếp vị trí học sinh từ Trái sang Phải trên màn hình</p>
                    </div>
                    <div class="flex items-center gap-2">
                        <span class="text-xs bg-slate-800 border border-slate-700 px-2.5 py-1 rounded-lg text-slate-300">
                            Sĩ số khung hình: <strong id="class-total-count" class="text-white">0</strong>
                        </span>
                    </div>
                </div>

                <!-- Live Student Cards Grid -->
                <div id="classroom-students-grid" class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-64 overflow-y-auto pr-1">
                    <div class="col-span-2 text-center py-8 text-xs text-slate-500 border border-dashed border-slate-800 rounded-xl">
                        Chưa phát hiện học sinh nào trong khung hình...
                    </div>
                </div>
            </div>

            <!-- Sensitivity Sliders (Shared) -->
            <div class="bg-slate-900 border border-slate-800 rounded-2xl px-5 py-3.5">
                <details class="text-xs text-slate-400">
                    <summary class="cursor-pointer hover:text-white font-semibold select-none">⚙️ Tinh chỉnh độ nhạy góc & tỷ lệ phát hiện</summary>
                    <div class="mt-3 space-y-3 bg-slate-950/60 p-3 rounded-xl border border-slate-800">
                        <div>
                            <div class="flex justify-between mb-1">
                                <span>Góc lệch vai tối đa (Cả 2 chế độ):</span>
                                <span id="slider-shoulder-val" class="text-white font-mono">8°</span>
                            </div>
                            <input type="range" id="slider-shoulder" min="4" max="18" value="8" class="w-full accent-indigo-500">
                        </div>
                        <div>
                            <div class="flex justify-between mb-1">
                                <span>Ngưỡng cúi sát màn hình (Chế độ cá nhân):</span>
                                <span id="slider-dist-val" class="text-white font-mono">125%</span>
                            </div>
                            <input type="range" id="slider-dist" min="110" max="160" value="125" class="w-full accent-indigo-500">
                        </div>
                        <div>
                            <div class="flex justify-between mb-1">
                                <span>Ngưỡng gù/cúi gục đầu (% chiều cao cổ còn lại):</span>
                                <span id="slider-slouch-val" class="text-white font-mono">78%</span>
                            </div>
                            <input type="range" id="slider-slouch" min="55" max="90" value="78" class="w-full accent-indigo-500">
                        </div>
                    </div>
                </details>
            </div>

            <!-- Session Statistics for Science Fair Report -->
            <div class="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4 flex-1 flex flex-col justify-between">
                <div class="space-y-4">
                    <div class="flex items-center justify-between">
                        <h2 class="text-sm font-bold uppercase tracking-wider text-slate-300">Thống kê Phiên học (Số liệu KHKT)</h2>
                        <span id="session-clock" class="font-mono text-xs bg-slate-800 px-2.5 py-1 rounded text-indigo-300 border border-slate-700">00:00</span>
                    </div>

                    <div class="grid grid-cols-3 gap-3 text-center">
                        <div class="bg-slate-800/50 border border-slate-700/60 rounded-xl p-3">
                            <div class="text-xs text-slate-400 mb-1">Tỷ lệ Ngồi đúng</div>
                            <div id="stat-good-pct" class="text-2xl font-extrabold text-emerald-400">100%</div>
                        </div>
                        <div class="bg-slate-800/50 border border-slate-700/60 rounded-xl p-3">
                            <div class="text-xs text-slate-400 mb-1">Lượt Cảnh báo</div>
                            <div id="stat-alerts" class="text-2xl font-extrabold text-amber-400">0</div>
                        </div>
                        <div class="bg-slate-800/50 border border-slate-700/60 rounded-xl p-3">
                            <div class="text-xs text-slate-400 mb-1">TG Vi phạm</div>
                            <div id="stat-bad-time" class="text-2xl font-extrabold text-rose-400">0s</div>
                        </div>
                    </div>

                    <!-- Violation Breakdown -->
                    <div class="space-y-2 pt-1">
                        <div class="text-xs font-semibold text-slate-400">Phân loại lỗi vi phạm (lần cảnh báo):</div>
                        <div class="grid grid-cols-3 gap-2 text-xs">
                            <div class="bg-slate-800/40 px-3 py-2 rounded-lg border border-slate-800 flex justify-between">
                                <span class="text-slate-400">Cúi gần:</span>
                                <span id="count-close" class="font-bold text-white">0</span>
                            </div>
                            <div class="bg-slate-800/40 px-3 py-2 rounded-lg border border-slate-800 flex justify-between">
                                <span class="text-slate-400">Vẹo vai:</span>
                                <span id="count-tilt" class="font-bold text-white">0</span>
                            </div>
                            <div class="bg-slate-800/40 px-3 py-2 rounded-lg border border-slate-800 flex justify-between">
                                <span class="text-slate-400">Gù/Cúi cổ:</span>
                                <span id="count-slouch" class="font-bold text-white">0</span>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- Event Log -->
                <div class="space-y-2 pt-3 border-t border-slate-800">
                    <div class="text-xs font-semibold text-slate-400">Nhật ký cảnh báo (Giáo viên / Học sinh):</div>
                    <div id="log-container" class="bg-slate-950 rounded-xl p-3 h-28 overflow-y-auto text-xs space-y-1.5 font-mono text-slate-400 border border-slate-800/80">
                        <div>[Hệ thống] Sẵn sàng khởi động...</div>
                    </div>
                </div>
            </div>

        </div>
    </main>

    <script type="module">
        import {
            PoseLandmarker,
            FilesetResolver,
            DrawingUtils
        } from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14";

        // --- DOM Elements ---
        const videoElement = document.getElementById('input-video');
        const canvasElement = document.getElementById('output-canvas');
        const canvasCtx = canvasElement.getContext('2d');
        const videoContainer = document.getElementById('video-container');
        const placeholder = document.getElementById('camera-placeholder');
        const btnStart = document.getElementById('btn-start');
        const btnCalibrate = document.getElementById('btn-calibrate');
        const btnMirror = document.getElementById('btn-mirror');
        const mirrorStateText = document.getElementById('mirror-state');
        const btnResetStats = document.getElementById('btn-reset-stats');
        const statusDot = document.getElementById('status-dot');
        const statusText = document.getElementById('status-text');
        const soundToggle = document.getElementById('sound-toggle');
        const delaySelect = document.getElementById('delay-select');

        // Mode Switcher DOM
        const modePersonalBtn = document.getElementById('mode-personal-btn');
        const modeClassroomBtn = document.getElementById('mode-classroom-btn');
        const panelPersonal = document.getElementById('panel-personal');
        const panelClassroom = document.getElementById('panel-classroom');
        const classTotalCount = document.getElementById('class-total-count');
        const classroomGrid = document.getElementById('classroom-students-grid');

        // Telemetry DOM
        const valShoulder = document.getElementById('val-shoulder');
        const barShoulder = document.getElementById('bar-shoulder');
        const statusShoulder = document.getElementById('status-shoulder');
        const valDistance = document.getElementById('val-distance');
        const barDistance = document.getElementById('bar-distance');
        const statusDistance = document.getElementById('status-distance');
        const valSlouch = document.getElementById('val-slouch');
        const barSlouch = document.getElementById('bar-slouch');
        const statusSlouch = document.getElementById('status-slouch');

        // Sliders
        const sliderShoulder = document.getElementById('slider-shoulder');
        const sliderDist = document.getElementById('slider-dist');
        const sliderSlouch = document.getElementById('slider-slouch');

        // Banner & Overlays
        const postureBanner = document.getElementById('posture-banner');
        const bannerIcon = document.getElementById('banner-icon');
        const bannerTitle = document.getElementById('banner-title');
        const bannerDesc = document.getElementById('banner-desc');
        const badTimerBadge = document.getElementById('bad-timer-badge');
        const violationSec = document.getElementById('violation-sec');
        const calibOverlay = document.getElementById('calibration-overlay');
        const calibCountdown = document.getElementById('calib-countdown');
        const calibBadge = document.getElementById('calib-badge');

        // Stats DOM
        const sessionClock = document.getElementById('session-clock');
        const statGoodPct = document.getElementById('stat-good-pct');
        const statAlerts = document.getElementById('stat-alerts');
        const statBadTime = document.getElementById('stat-bad-time');
        const countClose = document.getElementById('count-close');
        const countTilt = document.getElementById('count-tilt');
        const countSlouch = document.getElementById('count-slouch');
        const logContainer = document.getElementById('log-container');

        // --- State Variables ---
        let poseLandmarker = null;
        let isRunning = false;
        let currentMode = 'personal'; // 'personal' | 'classroom'
        let isMirrored = true;
        let isCalibrating = false;
        let calibSamples = [];

        // Baseline posture reference
        let baseline = {
            calibrated: false,
            shoulderWidth: 0.35,
            neckVerticalRatio: 0.56
        };

        // Thresholds
        let thresholds = {
            maxShoulderAngle: 8,
            maxProximityRatio: 125,
            minNeckRatio: 78
        };

        // Tracking & Timers
        let lastFrameTime = performance.now();
        let badPostureDuration = 0;
        let studentTimers = {}; // Track violation duration per student slot in classroom mode
        let lastAlertTimestamp = 0;

        // Session Analytics
        let stats = {
            totalSeconds: 0,
            badSeconds: 0,
            alertCount: 0,
            closeCount: 0,
            tiltCount: 0,
            slouchCount: 0
        };

        // --- Helper: Log Event ---
        function addLog(message, type = 'info') {
            const now = new Date().toLocaleTimeString('vi-VN');
            const div = document.createElement('div');
            if (type === 'alert') {
                div.className = 'text-rose-400 font-semibold';
            } else if (type === 'success') {
                div.className = 'text-emerald-400';
            }
            div.textContent = `[${now}] ${message}`;
            logContainer.prepend(div);
        }

        // --- Mode Switching ---
        function setMode(mode) {
            currentMode = mode;
            badPostureDuration = 0;
            studentTimers = {};

            if (mode === 'personal') {
                modePersonalBtn.className = 'px-3.5 py-1.5 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 bg-indigo-600 text-white shadow';
                modeClassroomBtn.className = 'px-3.5 py-1.5 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 text-slate-400 hover:text-white';
                panelPersonal.classList.remove('hidden');
                panelClassroom.classList.add('hidden');
                btnCalibrate.disabled = !isRunning;
                addLog('Đã chuyển sang Chế độ Cá nhân (1 Học sinh).', 'info');
            } else {
                modeClassroomBtn.className = 'px-3.5 py-1.5 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 bg-indigo-600 text-white shadow';
                modePersonalBtn.className = 'px-3.5 py-1.5 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 text-slate-400 hover:text-white';
                panelClassroom.classList.remove('hidden');
                panelPersonal.classList.add('hidden');
                btnCalibrate.disabled = true;
                addLog('Đã chuyển sang Chế độ Lớp học (Quét nhiều học sinh cùng lúc).', 'success');
            }
        }

        modePersonalBtn.addEventListener('click', () => setMode('personal'));
        modeClassroomBtn.addEventListener('click', () => setMode('classroom'));

        // --- Mirror Camera Toggle ---
        btnMirror.addEventListener('click', () => {
            isMirrored = !isMirrored;
            mirrorStateText.textContent = isMirrored ? 'BẬT' : 'TẮT';
            mirrorStateText.className = isMirrored ? 'text-indigo-400 font-bold' : 'text-slate-400 font-bold';
        });

        // --- Audio & Speech Alert Engine ---
        let audioCtx = null;
        function triggerAlertFeedback(speechMessage) {
            if (!soundToggle.checked) return;

            try {
                if (!audioCtx) {
                    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
                }
                if (audioCtx.state === 'suspended') {
                    audioCtx.resume();
                }
                const osc = audioCtx.createOscillator();
                const gain = audioCtx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(660, audioCtx.currentTime);
                osc.frequency.setValueAtTime(880, audioCtx.currentTime + 0.12);
                gain.gain.setValueAtTime(0.18, audioCtx.currentTime);
                gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.35);
                osc.connect(gain);
                gain.connect(audioCtx.destination);
                osc.start();
                osc.stop(audioCtx.currentTime + 0.35);
            } catch (e) {
                console.warn('AudioContext error:', e);
            }

            if ('speechSynthesis' in window) {
                window.speechSynthesis.cancel();
                const utter = new SpeechSynthesisUtterance(speechMessage);
                utter.lang = 'vi-VN';
                utter.rate = 1.05;
                window.speechSynthesis.speak(utter);
            }
        }

        // --- Update Threshold Sliders ---
        sliderShoulder.addEventListener('input', (e) => {
            thresholds.maxShoulderAngle = Number(e.target.value);
            document.getElementById('slider-shoulder-val').textContent = `${thresholds.maxShoulderAngle}°`;
            document.getElementById('lbl-thresh-shoulder').textContent = thresholds.maxShoulderAngle;
        });
        sliderDist.addEventListener('input', (e) => {
            thresholds.maxProximityRatio = Number(e.target.value);
            document.getElementById('slider-dist-val').textContent = `${thresholds.maxProximityRatio}%`;
            document.getElementById('lbl-thresh-dist').textContent = thresholds.maxProximityRatio;
        });
        sliderSlouch.addEventListener('input', (e) => {
            thresholds.minNeckRatio = Number(e.target.value);
            document.getElementById('slider-slouch-val').textContent = `${thresholds.minNeckRatio}%`;
            document.getElementById('lbl-thresh-slouch').textContent = thresholds.minNeckRatio;
        });

        // --- Reset Stats ---
        btnResetStats.addEventListener('click', () => {
            stats = { totalSeconds: 0, badSeconds: 0, alertCount: 0, closeCount: 0, tiltCount: 0, slouchCount: 0 };
            badPostureDuration = 0;
            studentTimers = {};
            updateStatsUI();
            addLog('Đã đặt lại bộ đếm thống kê phiên học.', 'info');
        });

        // --- Calibration Flow (Personal Mode) ---
        btnCalibrate.addEventListener('click', () => {
            if (!isRunning || isCalibrating || currentMode !== 'personal') return;
            isCalibrating = true;
            calibSamples = [];
            calibOverlay.classList.remove('hidden');
            let count = 3;
            calibCountdown.textContent = count;

            const timer = setInterval(() => {
                count--;
                if (count > 0) {
                    calibCountdown.textContent = count;
                } else {
                    clearInterval(timer);
                    finishCalibration();
                }
            }, 1000);
        });

        function finishCalibration() {
            isCalibrating = false;
            calibOverlay.classList.add('hidden');

            if (calibSamples.length > 0) {
                const avgWidth = calibSamples.reduce((acc, s) => acc + s.shoulderWidth, 0) / calibSamples.length;
                const avgNeck = calibSamples.reduce((acc, s) => acc + s.neckVerticalRatio, 0) / calibSamples.length;

                baseline.shoulderWidth = avgWidth;
                baseline.neckVerticalRatio = avgNeck;
                baseline.calibrated = true;

                calibBadge.textContent = 'Đã hiệu chuẩn cá nhân';
                calibBadge.className = 'text-[11px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-2 py-0.5 rounded-md';
                addLog(`Hiệu chuẩn thành công (${calibSamples.length} mẫu).`, 'success');
            } else {
                addLog('Không nhận diện rõ hai vai khi hiệu chuẩn. Hãy thử lại!', 'alert');
            }
        }

        // --- Core Pose Geometry Calculation ---
        function analyzeSinglePose(landmarks) {
            const nose = landmarks[0];
            const leftShoulder = landmarks[11];
            const rightShoulder = landmarks[12];

            if (!nose || !leftShoulder || !rightShoulder) return null;
            if ((leftShoulder.visibility !== undefined && leftShoulder.visibility < 0.4) ||
                (rightShoulder.visibility !== undefined && rightShoulder.visibility < 0.4)) {
                return null;
            }

            // 1. Shoulder Width
            const dxShoulder = leftShoulder.x - rightShoulder.x;
            const dyShoulder = leftShoulder.y - rightShoulder.y;
            const shoulderWidth = Math.hypot(dxShoulder, dyShoulder);
            if (shoulderWidth < 0.04) return null; // Too far/noise

            // 2. Shoulder Tilt Angle
            const shoulderAngleRad = Math.atan2(Math.abs(dyShoulder), Math.abs(dxShoulder));
            const shoulderAngleDeg = shoulderAngleRad * (180 / Math.PI);

            // 3. Intrinsic Neck Vertical Ratio (scale-invariant for classroom distance)
            const midShoulderX = (leftShoulder.x + rightShoulder.x) / 2;
            const midShoulderY = (leftShoulder.y + rightShoulder.y) / 2;
            const verticalHeadToShoulder = midShoulderY - nose.y;
            const neckVerticalRatio = verticalHeadToShoulder / shoulderWidth;

            // Bounding Box around upper body for Classroom tagging
            const xs = [nose.x, leftShoulder.x, rightShoulder.x];
            const ys = [nose.y, leftShoulder.y, rightShoulder.y];
            const pad = shoulderWidth * 0.45;
            const minX = Math.max(0.01, Math.min(...xs) - pad * 0.6);
            const maxX = Math.min(0.99, Math.max(...xs) + pad * 0.6);
            const minY = Math.max(0.01, Math.min(...ys) - pad * 0.7);
            const maxY = Math.min(0.99, Math.max(...ys) + pad * 0.9);

            return {
                shoulderWidth,
                shoulderAngleDeg,
                neckVerticalRatio,
                centerX: midShoulderX,
                box: { minX, maxX, minY, maxY }
            };
        }

        function updateStatsUI() {
            const total = Math.max(1, stats.totalSeconds);
            const goodPct = Math.max(0, Math.min(100, Math.round(((total - stats.badSeconds) / total) * 100)));

            statGoodPct.textContent = `${goodPct}%`;
            statAlerts.textContent = stats.alertCount;
            statBadTime.textContent = `${Math.round(stats.badSeconds)}s`;

            countClose.textContent = stats.closeCount;
            countTilt.textContent = stats.tiltCount;
            countSlouch.textContent = stats.slouchCount;

            const mins = String(Math.floor(stats.totalSeconds / 60)).padStart(2, '0');
            const secs = String(Math.floor(stats.totalSeconds % 60)).padStart(2, '0');
            sessionClock.textContent = `${mins}:${secs}`;
        }

        // --- Evaluate Personal Mode (1 Student) ---
        function evaluatePersonalMode(poseList, dt) {
            if (poseList.length === 0) {
                postureBanner.classList.remove('hidden');
                bannerIcon.textContent = '⚠️';
                bannerTitle.textContent = 'Không thấy rõ học sinh';
                bannerDesc.textContent = 'Vui lòng ngồi chính diện trước khung hình camera';
                return [];
            }

            // Pick largest/closest person in frame
            poseList.sort((a, b) => b.metrics.shoulderWidth - a.metrics.shoulderWidth);
            const primary = poseList[0];
            const metrics = primary.metrics;

            if (isCalibrating) {
                calibSamples.push(metrics);
                return [{ ...primary, isViolating: false, label: 'Đang lấy mẫu...' }];
            }

            const proximityPct = Math.round((metrics.shoulderWidth / baseline.shoulderWidth) * 100);
            const neckPct = Math.round((metrics.neckVerticalRatio / baseline.neckVerticalRatio) * 100);
            const tiltDeg = metrics.shoulderAngleDeg;

            const isTilted = tiltDeg > thresholds.maxShoulderAngle;
            const isTooClose = proximityPct > thresholds.maxProximityRatio;
            const isSlouching = neckPct < thresholds.minNeckRatio;

            // Update Telemetry Bars
            valShoulder.textContent = `${tiltDeg.toFixed(1)}°`;
            barShoulder.style.width = `${Math.min(100, (tiltDeg / 20) * 100)}%`;
            valShoulder.className = isTilted ? 'font-mono font-bold text-rose-400' : 'font-mono font-bold text-emerald-400';
            barShoulder.className = (isTilted ? 'bg-rose-500' : 'bg-emerald-500') + ' h-full transition-all duration-150';
            statusShoulder.textContent = isTilted ? 'Lệch vai!' : 'Cân đối';

            valDistance.textContent = `${proximityPct}%`;
            barDistance.style.width = `${Math.min(100, (proximityPct / 180) * 100)}%`;
            valDistance.className = isTooClose ? 'font-mono font-bold text-rose-400' : 'font-mono font-bold text-emerald-400';
            barDistance.className = (isTooClose ? 'bg-rose-500' : 'bg-emerald-500') + ' h-full transition-all duration-150';
            statusDistance.textContent = isTooClose ? 'Cúi quá gần!' : 'An toàn';

            valSlouch.textContent = `${neckPct}%`;
            barSlouch.style.width = `${Math.min(100, Math.max(0, neckPct))}%`;
            valSlouch.className = isSlouching ? 'font-mono font-bold text-rose-400' : 'font-mono font-bold text-emerald-400';
            barSlouch.className = (isSlouching ? 'bg-rose-500' : 'bg-emerald-500') + ' h-full transition-all duration-150';
            statusSlouch.textContent = isSlouching ? 'Đang gù / cúi đầu!' : 'Thẳng cổ';

            const hasViolation = isTilted || isTooClose || isSlouching;
            stats.totalSeconds += dt;
            postureBanner.classList.remove('hidden');

            const alertWaitTime = Number(delaySelect.value);
            let isConfirmedViolation = false;

            if (hasViolation) {
                badPostureDuration += dt;
                stats.badSeconds += dt;

                const reasons = [];
                if (isTooClose) reasons.push('Ngồi quá gần');
                if (isTilted) reasons.push('Lệch vai');
                if (isSlouching) reasons.push('Cúi gục cổ');

                badTimerBadge.classList.remove('hidden');
                violationSec.textContent = badPostureDuration.toFixed(1);

                if (badPostureDuration >= alertWaitTime) {
                    isConfirmedViolation = true;
                    postureBanner.className = 'absolute top-4 left-4 right-4 flex items-center justify-between px-4 py-3 rounded-xl backdrop-blur-md bg-rose-950/90 border border-rose-500 text-rose-100 z-20 transition-all';
                    videoContainer.classList.add('danger-ring', 'border-rose-500');
                    videoContainer.classList.remove('border-slate-800');
                    bannerIcon.textContent = '🚨';
                    bannerTitle.textContent = 'CẢNH BÁO TƯ THẾ SAI!';
                    bannerDesc.textContent = reasons.join(' • ') + ' — Hãy ngồi thẳng lưng lên!';

                    const now = performance.now();
                    if (now - lastAlertTimestamp > 5000) {
                        lastAlertTimestamp = now;
                        stats.alertCount++;
                        if (isTooClose) stats.closeCount++;
                        if (isTilted) stats.tiltCount++;
                        if (isSlouching) stats.slouchCount++;

                        addLog(`[Cá nhân] Cảnh báo: ${reasons.join(', ')}`, 'alert');
                        triggerAlertFeedback('Vui lòng ngồi thẳng lưng lên');
                    }
                } else {
                    postureBanner.className = 'absolute top-4 left-4 right-4 flex items-center justify-between px-4 py-3 rounded-xl backdrop-blur-md bg-amber-950/85 border border-amber-500/60 text-amber-200 z-20 transition-all';
                    bannerIcon.textContent = '⚠️';
                    bannerTitle.textContent = 'Phát hiện lệch tư thế...';
                    bannerDesc.textContent = reasons.join(' • ');
                }
            } else {
                badPostureDuration = 0;
                badTimerBadge.classList.add('hidden');
                videoContainer.classList.remove('danger-ring', 'border-rose-500');
                videoContainer.classList.add('border-slate-800');

                postureBanner.className = 'absolute top-4 left-4 right-4 flex items-center justify-between px-4 py-3 rounded-xl backdrop-blur-md bg-emerald-950/85 border border-emerald-500/50 text-emerald-200 z-20 transition-all';
                bannerIcon.textContent = '✅';
                bannerTitle.textContent = 'Tư thế ngồi chuẩn';
                bannerDesc.textContent = 'Cột sống và khoảng cách mắt đang ở trạng thái tốt';
            }

            updateStatsUI();
            return [{
                ...primary,
                isViolating: isConfirmedViolation,
                label: isConfirmedViolation ? 'SAI TƯ THẾ!' : 'Chuẩn'
            }];
        }

        // --- Evaluate Classroom Mode (Multiple Students) ---
        function evaluateClassroomMode(poseList, dt) {
            classTotalCount.textContent = poseList.length;

            if (poseList.length === 0) {
                classroomGrid.innerHTML = `
                    <div class="col-span-2 text-center py-8 text-xs text-slate-500 border border-dashed border-slate-800 rounded-xl">
                        Không phát hiện học sinh nào trong vùng quan sát của Camera.
                    </div>`;
                postureBanner.classList.remove('hidden');
                bannerIcon.textContent = '🏫';
                bannerTitle.textContent = 'Chế độ Giám sát Lớp học';
                bannerDesc.textContent = 'Đang chờ học sinh vào khung hình...';
                return [];
            }

            // Sort students from Left to Right on screen so IDs (HS #1, HS #2...) match visual order
            poseList.sort((a, b) => {
                const ax = isMirrored ? (1 - a.metrics.centerX) : a.metrics.centerX;
                const bx = isMirrored ? (1 - b.metrics.centerX) : b.metrics.centerX;
                return ax - bx;
            });

            stats.totalSeconds += dt;
            const alertWaitTime = Number(delaySelect.value);
            const standardClassroomNeckRatio = 0.54; // Intrinsic geometry reference for upright sitting

            let anyConfirmedViolation = false;
            let violatingStudentNames = [];
            let cardsHtml = '';
            const annotatedPoses = [];

            poseList.forEach((student, idx) => {
                const studentId = `HS #${idx + 1}`;
                const m = student.metrics;

                // Intrinsic ratio check (works regardless of whether student sits in front row or back row)
                const neckPct = Math.round((m.neckVerticalRatio / standardClassroomNeckRatio) * 100);
                const tiltDeg = m.shoulderAngleDeg;

                const isSlouching = neckPct < thresholds.minNeckRatio;
                const isTilted = tiltDeg > thresholds.maxShoulderAngle;
                const hasIssue = isSlouching || isTilted;

                if (!studentTimers[studentId]) studentTimers[studentId] = 0;

                const issueReasons = [];
                if (isSlouching) issueReasons.push('Gù/Cúi gục');
                if (isTilted) issueReasons.push('Vẹo vai');

                if (hasIssue) {
                    studentTimers[studentId] += dt;
                } else {
                    studentTimers[studentId] = 0;
                }

                const isConfirmed = studentTimers[studentId] >= alertWaitTime;
                if (isConfirmed) {
                    anyConfirmedViolation = true;
                    violatingStudentNames.push(`${studentId} (${issueReasons.join(', ')})`);
                }

                // Render Teacher Dashboard Card for this Student
                const cardBorder = isConfirmed
                    ? 'border-rose-500 bg-rose-950/40'
                    : (hasIssue ? 'border-amber-500/50 bg-amber-950/20' : 'border-slate-700/70 bg-slate-800/50');
                const badgeClass = isConfirmed
                    ? 'bg-rose-600 text-white'
                    : (hasIssue ? 'bg-amber-500/20 text-amber-300' : 'bg-emerald-500/20 text-emerald-300');
                const statusLabel = isConfirmed
                    ? `🚨 ${issueReasons.join(' + ')}`
                    : (hasIssue ? `⚠️ Đang lệch (${studentTimers[studentId].toFixed(1)}s)` : '✅ Ngồi chuẩn');

                cardsHtml += `
                    <div class="p-3 rounded-xl border ${cardBorder} transition flex flex-col justify-between gap-1.5">
                        <div class="flex items-center justify-between">
                            <span class="font-bold text-xs text-white">${studentId}</span>
                            <span class="text-[11px] font-semibold px-2 py-0.5 rounded-md ${badgeClass}">${statusLabel}</span>
                        </div>
                        <div class="flex justify-between text-[11px] text-slate-400 font-mono">
                            <span>Cổ: ${neckPct}%</span>
                            <span>Lệch vai: ${tiltDeg.toFixed(1)}°</span>
                        </div>
                    </div>
                `;

                annotatedPoses.push({
                    ...student,
                    isViolating: isConfirmed,
                    isWarning: hasIssue && !isConfirmed,
                    label: isConfirmed ? `${studentId}: ${issueReasons.join(', ')}` : `${studentId}: OK`
                });
            });

            classroomGrid.innerHTML = cardsHtml;
            postureBanner.classList.remove('hidden');

            if (anyConfirmedViolation) {
                stats.badSeconds += dt;
                badTimerBadge.classList.add('hidden');
                postureBanner.className = 'absolute top-4 left-4 right-4 flex items-center justify-between px-4 py-3 rounded-xl backdrop-blur-md bg-rose-950/90 border border-rose-500 text-rose-100 z-20 transition-all';
                videoContainer.classList.add('danger-ring', 'border-rose-500');
                videoContainer.classList.remove('border-slate-800');
                bannerIcon.textContent = '🚨';
                bannerTitle.textContent = `PHÁT HIỆN ${violatingStudentNames.length} HỌC SINH NGỒI SAI TƯ THẾ!`;
                bannerDesc.textContent = violatingStudentNames.join('  •  ');

                const now = performance.now();
                if (now - lastAlertTimestamp > 6000) {
                    lastAlertTimestamp = now;
                    stats.alertCount++;
                    stats.slouchCount++;
                    addLog(`[Lớp học] Nhắc nhở: ${violatingStudentNames.join('; ')}`, 'alert');
                    triggerAlertFeedback(`Chú ý tư thế ngồi của ${violatingStudentNames[0].split('(')[0]}`);
                }
            } else {
                badTimerBadge.classList.add('hidden');
                videoContainer.classList.remove('danger-ring', 'border-rose-500');
                videoContainer.classList.add('border-slate-800');
                postureBanner.className = 'absolute top-4 left-4 right-4 flex items-center justify-between px-4 py-3 rounded-xl backdrop-blur-md bg-emerald-950/85 border border-emerald-500/50 text-emerald-200 z-20 transition-all';
                bannerIcon.textContent = '🏫';
                bannerTitle.textContent = `Lớp học ổn định (${poseList.length} học sinh)`;
                bannerDesc.textContent = 'Tất cả học sinh trong khung hình đang giữ tư thế ngồi tốt';
            }

            updateStatsUI();
            return annotatedPoses;
        }

        // --- Render Frame & Skeletons ---
        const UPPER_BODY_CONNECTIONS = [
            { start: 11, end: 12 }, // Shoulders
            { start: 11, end: 13 }, { start: 13, end: 15 }, // Left Arm
            { start: 12, end: 14 }, { start: 14, end: 16 }, // Right Arm
            { start: 11, end: 23 }, { start: 12, end: 24 }, // Torso
            { start: 23, end: 24 },
            { start: 0, end: 11 }, { start: 0, end: 12 }    // Head to Shoulders
        ];

        function processVideoFrame() {
            if (!isRunning || !poseLandmarker) return;

            const now = performance.now();
            const dt = Math.min(0.5, (now - lastFrameTime) / 1000);
            lastFrameTime = now;

            if (videoElement.readyState >= 2) {
                canvasElement.width = videoElement.videoWidth || 640;
                canvasElement.height = videoElement.videoHeight || 480;
                const W = canvasElement.width;
                const H = canvasElement.height;

                const result = poseLandmarker.detectForVideo(videoElement, now);

                canvasCtx.save();
                canvasCtx.clearRect(0, 0, W, H);

                // Draw camera image (optionally mirrored)
                if (isMirrored) {
                    canvasCtx.translate(W, 0);
                    canvasCtx.scale(-1, 1);
                }
                canvasCtx.drawImage(videoElement, 0, 0, W, H);
                canvasCtx.restore();

                // Extract valid poses
                const validPoses = [];
                if (result.landmarks && result.landmarks.length > 0) {
                    for (const lm of result.landmarks) {
                        const metrics = analyzeSinglePose(lm);
                        if (metrics) {
                            validPoses.push({ landmarks: lm, metrics });
                        }
                    }
                }

                // Evaluate based on active mode
                const annotated = currentMode === 'personal'
                    ? evaluatePersonalMode(validPoses, dt)
                    : evaluateClassroomMode(validPoses, dt);

                // Draw Skeletons & Bounding Boxes (with readable non-flipped text)
                for (const item of annotated) {
                    const color = item.isViolating ? '#f43f5e' : (item.isWarning ? '#f59e0b' : '#10b981');
                    const lm = item.landmarks;

                    // Helper to convert normalized coords to canvas coords respecting mirror state
                    const toX = (normX) => (isMirrored ? (1 - normX) : normX) * W;
                    const toY = (normY) => normY * H;

                    // Draw upper body connections
                    canvasCtx.strokeStyle = color;
                    canvasCtx.lineWidth = 3;
                    for (const conn of UPPER_BODY_CONNECTIONS) {
                        const p1 = lm[conn.start];
                        const p2 = lm[conn.end];
                        if (p1 && p2 && (p1.visibility === undefined || p1.visibility > 0.35) && (p2.visibility === undefined || p2.visibility > 0.35)) {
                            canvasCtx.beginPath();
                            canvasCtx.moveTo(toX(p1.x), toY(p1.y));
                            canvasCtx.lineTo(toX(p2.x), toY(p2.y));
                            canvasCtx.stroke();
                        }
                    }

                    // Draw key landmarks (Nose, Ears, Shoulders)
                    for (const idx of [0, 7, 8, 11, 12]) {
                        const pt = lm[idx];
                        if (pt) {
                            canvasCtx.fillStyle = '#ffffff';
                            canvasCtx.strokeStyle = color;
                            canvasCtx.lineWidth = 2;
                            canvasCtx.beginPath();
                            canvasCtx.arc(toX(pt.x), toY(pt.y), 4.5, 0, Math.PI * 2);
                            canvasCtx.fill();
                            canvasCtx.stroke();
                        }
                    }

                    // Draw Classroom Bounding Box & Student Label
                    if (currentMode === 'classroom' || item.isViolating) {
                        const b = item.metrics.box;
                        const x1 = toX(b.minX);
                        const x2 = toX(b.maxX);
                        const boxLeft = Math.min(x1, x2);
                        const boxWidth = Math.abs(x2 - x1);
                        const boxTop = toY(b.minY);
                        const boxHeight = toY(b.maxY) - boxTop;

                        canvasCtx.strokeStyle = color;
                        canvasCtx.lineWidth = item.isViolating ? 3 : 2;
                        canvasCtx.strokeRect(boxLeft, boxTop, boxWidth, boxHeight);

                        // Label Tag above box
                        canvasCtx.font = 'bold 13px Inter, sans-serif';
                        const textWidth = canvasCtx.measureText(item.label).width;
                        const tagY = Math.max(22, boxTop);
                        canvasCtx.fillStyle = color;
                        canvasCtx.fillRect(boxLeft, tagY - 22, textWidth + 14, 22);

                        canvasCtx.fillStyle = '#ffffff';
                        canvasCtx.fillText(item.label, boxLeft + 7, tagY - 6);
                    }
                }
            }

            requestAnimationFrame(processVideoFrame);
        }

        // --- Start Webcam & Initialize Multi-Pose Landmarker ---
        btnStart.addEventListener('click', async () => {
            btnStart.disabled = true;
            btnStart.innerHTML = '<span>Đang nạp mô hình AI Đa Đối Tượng (Tasks Vision)...</span>';
            statusText.textContent = 'Đang tải WASM AI...';

            try {
                const vision = await FilesetResolver.forVisionTasks(
                    "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm"
                );

                poseLandmarker = await PoseLandmarker.createFromOptions(vision, {
                    baseOptions: {
                        modelAssetPath: "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",
                        delegate: "GPU"
                    },
                    runningMode: "VIDEO",
                    numPoses: 6, // Hỗ trợ nhận diện tối đa 6 học sinh cùng lúc
                    minPoseDetectionConfidence: 0.5,
                    minPosePresenceConfidence: 0.5,
                    minTrackingConfidence: 0.5
                });

                const stream = await navigator.mediaDevices.getUserMedia({
                    video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" },
                    audio: false
                });

                videoElement.srcObject = stream;
                await videoElement.play();

                isRunning = true;
                lastFrameTime = performance.now();
                placeholder.classList.add('hidden');
                btnCalibrate.disabled = (currentMode !== 'personal');

                statusDot.className = 'w-2.5 h-2.5 rounded-full bg-emerald-400';
                statusText.textContent = 'AI Đa Đối Tượng Đang Chạy';
                addLog('Đã khởi tạo thành công MediaPipe PoseLandmarker (Hỗ trợ tới 6 học sinh).', 'success');

                requestAnimationFrame(processVideoFrame);
            } catch (err) {
                console.error(err);
                btnStart.disabled = false;
                btnStart.textContent = 'Thử lại (Kiểm tra quyền truy cập Camera)';
                statusDot.className = 'w-2.5 h-2.5 rounded-full bg-rose-500';
                statusText.textContent = 'Lỗi Camera / Mạng';
                addLog('Lỗi khởi tạo: ' + err.message, 'alert');
            }
        });
    </script>
</body>
</html>
```

---

## 5. Các Hạn Chế Cần Cải Thiện Trong Kiến Trúc Mới

1. **Monolithic DOM Coupling:** Toàn bộ logic thị giác máy tính, vẽ Canvas, kiểm tra ngưỡng và cập nhật DOM bị trộn lẫn trong một tệp duy nhất. Không thể unit test các thuật toán hình học nếu không có môi trường DOM trình duyệt thực tế.
2. **Thiếu Tầng Dữ Liệu Lưu Trữ (No Persistence):** Khi tải lại trang (F5), toàn bộ lịch sử vi phạm, thống kê phiên học và nhật ký cảnh báo đều biến mất. Cần có Backend API và Repository lưu trữ phiên học.
3. **Quản lý Định Danh Học Sinh:** Nhãn `HS #1`, `HS #2` được gán tạm thời theo vị trí tọa độ trục X. Cần cho phép giáo viên định danh tên học sinh thật (`Nguyen Van A`), lưu danh sách lớp học và theo dõi lịch sử vi phạm theo từng cá nhân.
4. **Trừu Tượng Hóa AI Pipeline:** Cần bóc tách MediaPipe thành một Vision Hook/Worker có thể thay thế bằng mô hình khác (YOLOv8-pose, MoveNet, hoặc API máy chủ) mà không ảnh hưởng đến giao diện người dùng.
