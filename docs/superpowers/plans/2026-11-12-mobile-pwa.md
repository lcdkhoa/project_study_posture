# AI Posture Guard trên điện thoại (PWA) — Kế hoạch triển khai

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Biến app thành PWA tĩnh trên Vercel, chạy êm trên điện thoại Android 13+ và laptop, có hiệu chuẩn tự làm được bằng giọng nói và đo đúng cho việc học bằng sách vở.

**Architecture:** Next.js `output: 'export'` (không server). Cài đặt lưu `localStorage`. AI MediaPipe chạy trên trình duyệt như cũ, được giới hạn nhịp; React chỉ cập nhật vài lần mỗi giây. Logic mới (hiệu chuẩn, nghiêng máy, tên camera, chọn mốc) là hàm thuần có unit test; hook/component chỉ nối dây.

**Tech Stack:** Next.js 15 App Router, React 19, Tailwind 3, `@mediapipe/tasks-vision` 0.10.35, `node --test` với `--experimental-strip-types`.

**Spec:** `docs/superpowers/specs/2026-11-12-mobile-pwa-design.md` (đọc trước khi làm bất kỳ task nào).

## Global Constraints

- Không thêm dependency mới (kể cả thư viện PWA, thư viện test React). Service worker viết tay.
- Không server, không API route, không gửi hình hay dữ liệu ra khỏi máy.
- Thiết bị chính: Android 13+ Chrome; iPhone phải chạy được nhưng ưu tiên thứ hai; laptop Chrome/Edge.
- Mọi ngưỡng mới ghi vào `THRESHOLD_SOURCES` (`posture-science.ts`) hoặc ghi chú cạnh hằng số, đánh dấu `engineering` kèm lý do; không câu chữ nào ngụ ý chẩn đoán bệnh.
- Chữ giao diện tiếng Việt có dấu; comment code tiếng Anh như hiện tại; import nội bộ có đuôi `.ts`/`.tsx` như hiện tại.
- Đơn giản, đủ trọng tâm: không thêm tính năng ngoài spec (không màn tối, không xem trước camera, không lịch sử, không xuất file).
- Mọi `localStorage`/`navigator.*` API mới bọc `try/catch` hoặc kiểm tra tồn tại; thiếu thì app vẫn chạy.
- Làm trên nhánh `feat/mobile-pwa`; mỗi task một commit, cuối commit message có dòng `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Sau mỗi task chạy: `npm test`, `npx tsc --noEmit`, `npm run build` — cả ba phải qua.

## Review Focus

1. **Em từ chối quyền camera hoặc quyền cảm biến chuyển động** → camera: hiện lời nhắc đọc được và nút thử lại; cảm biến: hiệu chuẩn vẫn chạy, bỏ qua bước dựng máy thẳng (Task 5 có test `sensor never reports: skips leveling`).
2. **Có cuộc gọi đến / chuyển app giữa buổi học hoặc giữa lúc hiệu chuẩn** → khi quay lại camera tự mở lại, đồng hồ không cộng thời gian lúc ẩn, hiệu chuẩn đang dở được hủy sạch (Task 2: test `elapsedForFrame caps hidden gaps`; hủy hiệu chuẩn khi `visibilitychange` → hidden).
3. **`localStorage` trống, bị chặn, hoặc chứa JSON hỏng/giá trị cũ** → dùng mặc định, không crash, giá trị bị kẹp trong giới hạn (Task 1: test `parseStoredSettings` với `null`, chuỗi hỏng, giá trị vượt giới hạn).
4. **Xoay điện thoại ngang/dọc** → kiểm tra máy thẳng đúng ở cả hai hướng; khung xương vẫn khớp hình (Task 5: test `rollFromGravity` cho dọc, ngược, ngang; Task 3: canvas kích thước theo `videoWidth/videoHeight` mỗi lần vẽ).
5. **Chưa có file MP3 mới và máy không có giọng tiếng Việt** → vẫn hiệu chuẩn xong nhờ tiếng bíp và chữ lớn; không lỗi khi fetch 404 (Task 2: test `playVoice falls back once and remembers missing clip`; Task 5: test bíp `tick` mỗi giây).

---

### Task 1: Bỏ server, Electron, báo cáo; build tĩnh; cài đặt lưu trên máy

**Files:**
- Delete: `src/app/api/`, `src/app/history/`, `src/app/students/`, `src/modules/storage/` (toàn bộ), `src/modules/analytics/services/report-exporter.ts`, `src/modules/analytics/services/measurement-log.ts`, `electron/`, `scripts/after-pack.cjs`, `scripts/prepare-standalone.mjs`, `scripts/start-local.mjs`, `start.bat`, `data/`, `.github/workflows/desktop-windows.yml`, `tests/api.test.ts`, `tests/storage.test.ts`, `tests/analytics.test.ts`
- Create: `src/modules/settings/settings-schema.ts`, `src/modules/settings/use-app-settings.ts`, `tests/settings-schema.test.ts`, `.github/workflows/ci.yml`
- Modify: `package.json`, `package-lock.json`, `next.config.ts`, `.gitignore`, `src/app/page.tsx`, `src/components/live/VideoContainer.tsx`, `src/components/layout/Header.tsx`, `src/modules/analytics/hooks/use-session-telemetry.ts`, `tests/posture-science.test.ts` (bỏ test measurement log)

**Interfaces:**
- Produces (`settings-schema.ts`): chuyển nguyên `SystemSettings`, `SavedBaseline`, `DEFAULT_SETTINGS`, `sanitizeBaseline`, `sanitizeSettingsPatch` từ `storage/types` + `settings-repo.ts` (giữ logic, giữ `THRESHOLD_LIMITS`), thêm:
  - `export const SETTINGS_STORAGE_KEY = 'posture-guard.settings.v1'`
  - `export function parseStoredSettings(raw: string | null): SystemSettings` — `null`/JSON hỏng → `DEFAULT_SETTINGS` (bản sao); còn lại → `DEFAULT_SETTINGS` gộp với `sanitizeSettingsPatch(parsed)` (thresholds gộp từng khóa).
- Produces (`use-app-settings.ts`): `useAppSettings(saveDelayMs = 300): { settings: SystemSettings; isLoaded: boolean; updateSettings(patch: Partial<SystemSettings>): void }` — cùng giao diện cũ; đọc `localStorage` trong `useEffect` (tránh lệch SSR), ghi debounce, ghi nốt khi unmount; mọi truy cập `localStorage` trong `try/catch`.

- [ ] **Step 1: Tạo nhánh** — `git checkout -b feat/mobile-pwa`
- [ ] **Step 2: Viết test thất bại** `tests/settings-schema.test.ts` (chuyển các case từ `tests/api.test.ts` sang hàm thuần, thêm 3 case mới):

```ts
test('parseStoredSettings: missing or corrupt storage gives defaults', () => {
  assert.deepEqual(parseStoredSettings(null), DEFAULT_SETTINGS);
  assert.deepEqual(parseStoredSettings('{not json'), DEFAULT_SETTINGS);
});
test('parseStoredSettings: clamps out-of-range values and drops unknown keys', () => {
  const s = parseStoredSettings(JSON.stringify({ thresholds: { maxShoulderAngle: 999, bogus: 1 }, alertVolume: 7, hacker: true }));
  assert.equal(s.thresholds.maxShoulderAngle, 45);
  assert.equal(s.alertVolume, 1);
  assert.ok(!('bogus' in s.thresholds));
  assert.ok(!('hacker' in s));
});
test('parseStoredSettings: a partial baseline is ignored, a complete one kept', () => { /* dùng lại dữ liệu từ api.test 'stores a complete calibration baseline' */ });
```
- [ ] **Step 3:** `npm test` → FAIL (module chưa có).
- [ ] **Step 4: Tạo `settings-schema.ts` và `use-app-settings.ts`** theo Interfaces; xóa `src/modules/storage/`; sửa mọi import (`page.tsx`, `use-posture-evaluator.ts`…) sang `@/modules/settings/...`.
- [ ] **Step 5: Gỡ phần thừa khỏi trang chính:** bỏ `handleSaveSession`, `handleDownloadMeasurements`, `MeasurementLog`, `ReportExporter`; bỏ prop/nút `onSaveSession`, `onDownloadMeasurements` trong `VideoContainer`; bỏ `buildSessionRecord` và `startTimeRef` trong `use-session-telemetry.ts`; `Header` bỏ khối `<nav>` (chỉ còn một trang). Xóa các file/thư mục ở mục Delete.
- [ ] **Step 6: Build tĩnh và package:** `next.config.ts` → `output: 'export'`, giữ `reactStrictMode: false`, bỏ `outputFileTracing*`. `npm uninstall electron electron-builder`; trong `package.json` bỏ `main`, khối `build`, script `start`, `postbuild`, `desktop`, `desktop:win`. `.gitignore`: bỏ `/dist-desktop/`, `/data/test-storage/`; thêm `/.superpowers/brainstorm/`.
- [ ] **Step 7: CI** `.github/workflows/ci.yml`: `ubuntu-latest`, Node 22, `npm ci`, `npx tsc --noEmit`, `npm test`, `npm run build`; chạy khi push `master`/`feat/**` và pull request.
- [ ] **Step 8: Kiểm tra** — `npm test` PASS; `npx tsc --noEmit` không lỗi; `npm run build` tạo `out/index.html`; `grep -r "api/" src` không còn lời gọi `fetch('/api`.
- [ ] **Step 9: Commit** — `refactor: static PWA build, drop server, Electron and reports`

---

### Task 2: Lỗi chặn trên điện thoại — âm thanh, giữ màn hình sáng, camera bị ngắt, tạm dừng

**Files:**
- Modify: `src/modules/posture/services/alert-synthesizer.ts`, `src/modules/vision/hooks/use-camera-stream.ts`, `src/app/page.tsx`, `src/components/live/VideoContainer.tsx`, `src/modules/posture/hooks/use-posture-evaluator.ts`
- Create: `src/modules/device/use-wake-lock.ts`, `src/lib/frame-time.ts`, `tests/alert-synthesizer.test.ts`, `tests/frame-time.test.ts`

**Interfaces:**
- Produces (`alert-synthesizer.ts`):
  - `export interface AudioDeps { createContext(): AudioContext | null; fetchClip(url: string): Promise<ArrayBuffer | null>; speak(text: string, volume: number): void; primeSpeech(): void }` — mặc định dùng `window.AudioContext`/`webkitAudioContext`, `fetch` (404 → `null`), `speechSynthesis`.
  - `constructor(minIntervalMs = 5000, deps?: Partial<AudioDeps>)`
  - `unlock(): void` — **đồng bộ**, gọi trong lần chạm: tạo/`resume()` context, phát 1 buffer im lặng, `deps.primeSpeech()`.
  - Giọng nói phát qua Web Audio: `fetchClip` → `decodeAudioData` → cache `AudioBuffer` theo clip; dừng clip đang phát khi có clip mới; âm lượng qua `GainNode`. `fetchClip` trả `null` hoặc decode lỗi → thêm vào `missingClips`, gọi `deps.speak(text)`.
  - `playTick(): void` — tiếng "tách" 1000 Hz, 60 ms, theo âm lượng, không debounce (dùng ở Task 5).
  - Giữ nguyên `playBeep`, `triggerFeedback` (debounce 5 s, trả `boolean`), `preview`, `setVolume`.
- Produces (`frame-time.ts`): `export function elapsedForFrame(prevMs: number, nowMs: number, maxGapSeconds = 0.5): number` — giây giữa hai lần xử lý, kẹp `[0, maxGapSeconds]`.
- Produces (`use-wake-lock.ts`): `useWakeLock(active: boolean): { isSupported: boolean }` — `navigator.wakeLock.request('screen')` khi `active`, thả khi `!active`/unmount, xin lại khi `visibilitychange` → `visible`.
- Produces (`use-camera-stream.ts`): thêm vào giá trị trả về `interrupted: boolean` (track `ended`). Khi `visibilitychange` → `visible`: track `ended` → mở lại với `prefs` hiện tại; `video.paused` → `video.play()`.
- Produces (`use-posture-evaluator.ts`): `cancelCalibration` được gọi khi trang bị ẩn (page nối `visibilitychange`).

- [ ] **Step 1: Viết test thất bại** `tests/alert-synthesizer.test.ts` với fake deps (fake context có `resume`, `createBufferSource`, `createGain`, `decodeAudioData`, `destination`, `currentTime`, `createOscillator`):
  - `unlock resumes the context once and primes speech` — sau `unlock()` hai lần: `resume` gọi ≥1, `primeSpeech` gọi 1 lần ở lần đầu (không lặp vô ích).
  - `playVoice falls back once and remembers missing clip` — `fetchClip` trả `null`: lần 1 `speak` nhận đúng `fallbackText`; lần 2 cùng clip không gọi `fetchClip` nữa, vẫn `speak`.
  - `triggerFeedback is rate limited to one alert per 5 s` — gọi 2 lần liền: `true` rồi `false`.
- [ ] **Step 2: Viết test thất bại** `tests/frame-time.test.ts`: `elapsedForFrame(1000, 1033)` ≈ 0.033; `elapsedForFrame(1000, 61000)` = 0.5 (tab ẩn 60 s không cộng); `elapsedForFrame(1000, 900)` = 0.
- [ ] **Step 3:** `npm test` → hai file mới FAIL.
- [ ] **Step 4: Sửa `alert-synthesizer.ts`** theo Interfaces (Web Audio cho mọi clip, bỏ `HTMLAudioElement`).
- [ ] **Step 5: Tạo `frame-time.ts`, `use-wake-lock.ts`;** vòng lặp trong `page.tsx` dùng `elapsedForFrame`.
- [ ] **Step 6: Nối vào trang:**
  - `handleStart`: dòng đầu tiên (trước mọi `await`) là `defaultAlertSynthesizer.unlock()`. Nút hiệu chuẩn và "Ghi mốc cả lớp" cũng gọi `unlock()` đầu tiên.
  - State `isPaused`; nút "⏸ Tạm dừng / ▶ Tiếp tục" tạm đặt trong lưới `ControlButton` (Task 7 dời xuống thanh dưới). Khi tạm dừng: không detect, không `updateTick`, không cảnh báo, xóa lớp vẽ; camera vẫn mở.
  - `useWakeLock(isCameraActive && isAiLoaded && !isPaused)`.
  - `visibilitychange` → `hidden`: hủy hiệu chuẩn đang chạy (`cancelCalibration`).
  - `interrupted` → hiện lại màn chờ với lỗi `Camera đã dừng (có cuộc gọi hoặc app khác dùng camera). Bấm "Bật camera" để mở lại.`
- [ ] **Step 7: Kiểm tra** `npm test`, `npx tsc --noEmit`, `npm run build` qua. Thủ công trên laptop (`npm run dev`): bấm Bật camera nghe được "Nghe thử"; tạm dừng thì đồng hồ đứng; chuyển tab 10 s rồi quay lại thì đồng hồ không nhảy 10 s.
- [ ] **Step 8: Commit** — `fix(mobile): unlock audio on tap, keep screen awake, recover camera, add pause`

---

### Task 3: Hiệu năng

**Files:**
- Create: `src/lib/rate-gate.ts`, `src/modules/vision/services/camera-constraints.ts`, `tests/rate-gate.test.ts`, `tests/camera-constraints.test.ts`
- Modify: `src/app/page.tsx`, `src/modules/posture/hooks/use-posture-evaluator.ts`, `src/modules/posture/services/calibration-guide.ts`, `src/modules/analytics/hooks/use-session-telemetry.ts`, `src/modules/vision/hooks/use-pose-landmarker.ts`, `src/modules/vision/hooks/use-iris-distance.ts`, `src/modules/vision/hooks/use-camera-stream.ts`, `src/modules/vision/services/canvas-renderer.ts`, `src/components/live/VideoContainer.tsx`, `tests/calibration-guide.test.ts`

**Interfaces:**
- Consumes: `elapsedForFrame` (Task 2).
- Produces:
  - `rate-gate.ts`: `export function createRateGate(intervalMs: number): (nowMs: number) => boolean` — lần gọi đầu `true`; sau đó `true` khi đã qua ≥ `intervalMs` kể từ lần `true` trước.
  - `export const DETECTION_INTERVAL_MS = 66` (≈15 lần/s) và `export const UI_INTERVAL_MS = 200` trong `rate-gate.ts`.
  - `camera-constraints.ts`: chuyển `buildVideoConstraints` + `CameraPreferences`/`CameraFacing` từ `use-camera-stream.ts` sang đây (hook re-export type); độ phân giải `width: { ideal: 1280 }, height: { ideal: 720 }`.
  - `calibration-guide.ts`: `export function isCalibrationDisplayChanged(prev: CalibrationState, next: CalibrationState): boolean` — `true` khi khác `phase`, `issue`, `failure`, `restarts`, hoặc `Math.ceil` của số giây đếm ngược còn lại (dùng `calibrationCountdown` hiện có cho `sampling`).
  - `use-posture-evaluator.ts`: `evaluateFrame` **không** gọi `setLastResult` nữa và hook không trả `lastResult`; `updateCalibration` luôn ghi ref, chỉ `setCalibration` khi `isCalibrationDisplayChanged`.
  - `use-session-telemetry.ts`: `updateTick` cộng dồn vào ref; thêm `flush(): void` đẩy ref vào state.
  - `use-pose-landmarker.ts`: thêm `setMaxPoses(n: number): Promise<void>` (`landmarker.setOptions({ numPoses: n })`, nuốt lỗi kèm `console.warn`).
  - `canvas-renderer.ts`: `CanvasRenderer.drawOverlay(ctx, poses, options)` thay `renderFrame` — `clearRect` rồi vẽ khung xương/nhãn, **không** `drawImage`.

- [ ] **Step 1: Test thất bại** `tests/rate-gate.test.ts`: gate 100 ms với các mốc 0, 50, 100, 150, 260 → `[true, false, true, false, true]`.
- [ ] **Step 2: Test thất bại** `tests/camera-constraints.test.ts`: `buildVideoConstraints({ facing: 'environment' })` có `width.ideal === 1280`, `height.ideal === 720`, `facingMode.ideal === 'environment'`; có `deviceId` → `deviceId.exact` và không có `facingMode`.
- [ ] **Step 3: Test thất bại** trong `tests/calibration-guide.test.ts`: `isCalibrationDisplayChanged` → `false` giữa hai khung liên tiếp cùng giây của `sampling`, `true` khi sang giây kế tiếp và khi đổi `issue`.
- [ ] **Step 4:** `npm test` → FAIL.
- [ ] **Step 5: Cài đặt** các hàm theo Interfaces.
- [ ] **Step 6: Vòng lặp trong `page.tsx`:**
  - RAF chạy liên tục, nhưng detect + đánh giá + vẽ chỉ chạy khi `detectGate(now)`; `dt = elapsedForFrame(lastProcessedMs, now)` tính giữa hai lần *xử lý*.
  - `lastResult` là state của trang, chỉ `setLastResult` và `flush()` telemetry khi `uiGate(now)`.
  - Đặt `canvas.width/height = video.videoWidth/videoHeight` trước mỗi lần vẽ nếu khác (xoay máy).
  - Effect `[isAiLoaded, mode]` → `setMaxPoses(mode === 'personal' ? 1 : 6)`.
- [ ] **Step 7: Hiển thị:** trong `VideoContainer` thẻ `<video>` hiện ra (`absolute inset-0 w-full h-full object-contain`, `style={{ transform: isMirrored ? 'scaleX(-1)' : undefined }}`); `<canvas>` cùng vị trí/`object-contain`, `pointer-events-none`, nền trong suốt. Mô hình mống mắt thử `GPU` rồi `CPU`, như `use-pose-landmarker.ts`.
- [ ] **Step 8: Kiểm tra** ba lệnh qua. Thủ công (`npm run dev`, Chrome DevTools → Performance, ghi 5 s): khung xương khớp hình ở cả chế độ lật gương và không lật; React Profiler ≤ ~5 commit/s khi không hiệu chuẩn.
- [ ] **Step 9: Commit** — `perf: throttle detection and React updates, draw overlay over live video`

---

### Task 4: Đo đúng — người đủ hai vai, "cúi sát vở", mốc theo vị trí và camera

**Files:**
- Create: `src/modules/posture/services/baseline-store.ts`, `tests/baseline-store.test.ts`
- Modify: `src/modules/vision/types/vision.types.ts`, `src/modules/vision/services/pose-analyzer.ts`, `src/modules/posture/services/posture-evaluator-core.ts`, `src/modules/posture/types/posture.types.ts`, `src/modules/posture/services/posture-science.ts`, `src/modules/posture/services/alert-phrases.ts`, `src/modules/posture/services/calibration-guide.ts`, `src/modules/settings/settings-schema.ts`, `src/modules/vision/hooks/use-camera-stream.ts`, `src/app/page.tsx`, `src/components/controls/SensitivitySliders.tsx`, `src/components/personal/PersonalTelemetryPanel.tsx`, `src/components/analytics/SessionStatsPanel.tsx`, `docs/references/nguon-khoa-hoc.html`, `tests/pose-analyzer.test.ts`, `tests/posture-evaluator.test.ts`, `tests/calibration-guide.test.ts`, `tests/posture-science.test.ts`, `tests/settings-schema.test.ts`

**Interfaces:**
- Produces:
  - `PoseMetrics.hasBothShoulders: boolean` (= điều kiện `frontOk` hiện có trong `analyzeSinglePose`). Test helper `makePose`/`metrics` mặc định `true`.
  - `PostureThresholds` **bỏ** `minEyeDistanceCm` (khỏi type, `DEFAULT_THRESHOLDS`, `THRESHOLD_SOURCES`, `THRESHOLD_LIMITS`, slider); `parseStoredSettings` tự bỏ khóa cũ.
  - `PostureBaseline` + `SavedBaseline` thêm `cameraDeviceId?: string`, `levelChecked?: boolean` (sanitize: chuỗi ≤ 256; boolean).
  - `SystemSettings.personalBaselines: { front: SavedBaseline | null; side: SavedBaseline | null }` thay `personalBaseline`. Patch `personalBaselines` gộp theo từng vị trí (`{ side: null }` chỉ xóa mốc bên hông); `useAppSettings.updateSettings` gộp lồng như `thresholds`.
  - `use-camera-stream.ts`: trả thêm `activeDeviceId?: string` từ `track.getSettings().deviceId` sau mỗi lần mở.
  - `baseline-store.ts`: `export function selectBaseline(saved: SystemSettings['personalBaselines'], view: CameraView, activeDeviceId?: string): PostureBaseline` — có mốc cho `view` và (mốc không có `cameraDeviceId` hoặc `activeDeviceId` chưa biết hoặc hai cái bằng nhau) → `{ calibrated: true, ...mốc }`; ngược lại `{ ...DEFAULT_BASELINE, view }` (chuyển `DEFAULT_BASELINE` từ hook sang file này).
  - `calibration-guide.ts`: `advisoryMessage(advisory: CalibrationAdvisory, levelChecked: boolean): string` — `levelChecked` thì bỏ câu "Hãy kiểm tra camera có đặt thẳng không."; giữ phần còn lại.
  - `measureFront`: khi đã hiệu chuẩn, `proximityPct` = `round(baseline.eyeDistanceCm / eyeDistanceCm * 100)` nếu có cả hai số cm mống mắt, ngược lại `round(m.shoulderWidth / baseline.shoulderWidth * 100)`; `isTooClose = exceedsAbove(proximityPct, maxProximityRatio, …)`. Chưa hiệu chuẩn → `isTooClose = false`. `eyeDistanceCm`/`distanceSource` giữ để hiển thị.
  - Chữ: `ALERT_PHRASES.close = { label: 'Cúi sát vở', text: 'Cúi sát vở quá rồi, ngẩng đầu lên nhé' }`; `VIOLATION_LABELS.close = 'Cúi sát vở'`; lý do trong `describeViolations` = `'Cúi sát vở'`; nhãn "Quá gần" trong `SessionStatsPanel` → "Cúi sát vở".

- [ ] **Step 1: Test thất bại** (thêm/sửa):
  - `pose-analyzer.test.ts` → `profile-only pose is flagged as missing a shoulder`: dùng dữ liệu của test `'side view: a profile is measurable even when the far shoulder is hidden'`, assert `metrics.hasBothShoulders === false`.
  - `posture-evaluator.test.ts` → `front view ignores a pose without both shoulders`: chỉ một pose `hasBothShoulders: false` → `annotatedPoses.length === 0`, `hasViolation === false`; `classroom ignores a pose without both shoulders` → `annotatedPoses.length === 0`.
  - `posture-evaluator.test.ts` → thay test `'distance uses iris cm, then scaled cm, then the % fallback'` bằng:
    - `close to the book: iris ratio vs calibration` — baseline `eyeDistanceCm: 40`, hiện tại `eyeDistanceCm: 30` → `proximityPct === 133`, `isTooClose === true`; hiện tại 36 → `111`, `false`.
    - `close to the book: shoulder ratio when no iris` — baseline `shoulderWidth 0.30`, hiện tại `0.39`, không có cm → `proximityPct === 130`, `isTooClose === true`.
    - `uncalibrated never warns about distance` — baseline chưa hiệu chuẩn, `eyeDistanceCm: 20` → `isTooClose === false`, `telemetry.eyeDistanceCm === 20`.
  - `baseline-store.test.ts`: mốc `front` với `cameraDeviceId: 'A'` → `selectBaseline(saved, 'front', 'A').calibrated === true`; `'B'` → `false`; `undefined` → `true`; `'side'` khi chỉ có mốc front → `false` và `view === 'side'`.
  - `calibration-guide.test.ts`: `advisoryMessage(a, true)` không chứa `'kiểm tra camera'`; `advisoryMessage(a, false)` có.
  - `settings-schema.test.ts`: `personalBaselines` lưu được mốc đầy đủ cho từng vị trí kèm `cameraDeviceId`/`levelChecked`; `{ side: null }` không xóa `front`; khóa `minEyeDistanceCm` cũ bị bỏ.
- [ ] **Step 2:** `npm test` → các test trên FAIL.
- [ ] **Step 3: Cài đặt** theo Interfaces; bỏ `minEyeDistanceCm` khắp nơi; panel số đo đổi tiêu đề "Khoảng cách mắt – màn hình" thành "Mặt lại gần máy (so với lúc hiệu chuẩn)", số cm chỉ ghi phụ "(~X cm, tham khảo)".
- [ ] **Step 4: Nối trang:** effect `[view, activeDeviceId, settings.personalBaselines]` → `setBaseline(selectBaseline(...))`; `onCalibrated` lưu `personalBaselines: { [b.view]: { ...b, cameraDeviceId: activeDeviceId, levelChecked: b.levelChecked } }`.
- [ ] **Step 5: Nguồn khoa học:** tìm khuyến nghị khoảng cách mắt khi đọc/viết cho học sinh (Bộ Y tế/Bộ GD&ĐT, WHO, nghiên cứu cận thị học đường). Ghi kết quả có link vào `docs/references/nguon-khoa-hoc.html` và vào `note` của `maxProximityRatio` (vẫn `engineering`, mặc định 125% = còn 80% khoảng cách lúc ngồi thẳng). Không tìm được nguồn chuẩn thì ghi rõ "nhóm tự chọn, cần thực nghiệm". Không đổi số mặc định.
- [ ] **Step 6: Kiểm tra** ba lệnh qua.
- [ ] **Step 7: Commit** — `feat(posture): book-distance alert relative to calibration, per-view per-camera baselines`

---

### Task 5: Hiệu chuẩn mới — dựng máy thẳng, đếm ngược, giọng nói từng bước

**Files:**
- Create: `src/modules/device/device-roll.ts`, `src/modules/device/use-device-roll.ts`, `tests/device-roll.test.ts`
- Modify: `src/modules/posture/services/calibration-guide.ts`, `src/modules/posture/hooks/use-posture-evaluator.ts`, `src/modules/posture/services/alert-phrases.ts`, `src/components/live/CalibrationOverlay.tsx`, `src/app/page.tsx`, `public/audio/README.md`, `tests/calibration-guide.test.ts`, `tests/offline-assets.test.ts`

**Interfaces:**
- Consumes: `AlertSynthesizer.unlock()`, `playTick()`, `playBeep()` (Task 2); `isCalibrationDisplayChanged` (Task 3); `PostureBaseline.levelChecked`, `advisoryMessage(a, levelChecked)` (Task 4).
- Produces:
  - `device-roll.ts`: `export function rollFromGravity(ax: number, ay: number): number | undefined` — góc lệch (độ, có dấu, trong `(-45, 45]`) của trục trọng lực trong mặt phẳng màn hình so với trục **gần nhất** của máy (dọc, ngược, ngang trái, ngang phải đều coi là thẳng; dấu khác nhau giữa Android/iOS không ảnh hưởng vì chỉ dùng trị tuyệt đối để kiểm tra). Trả `undefined` khi `hypot(ax, ay) < 3` m/s² (máy nằm gần phẳng).
  - `use-device-roll.ts`: `useDeviceRoll(): { rollRef: React.MutableRefObject<number | undefined>; requestAccess(): Promise<boolean> }` — `requestAccess` gọi `DeviceMotionEvent.requestPermission()` **ngay đầu** nếu có (iOS), gắn listener `devicemotion` đọc `accelerationIncludingGravity`, resolve `true` nếu có sự kiện hợp lệ trong 1000 ms, ngược lại `false`. Gỡ listener khi unmount.
  - `calibration-guide.ts`:
    - `CalibrationPhase` thêm `'leveling' | 'countdown'`; `CalibrationFailure` thêm `'not-level' | 'slouched'`; `CalibrationState` thêm `levelChecked: boolean`; `CalibrationEvent` thêm `{ type: 'tick' }` và `{ type: 'level-ok' }`.
    - `CalibrationConfig` thêm (đều `engineering`, ghi lý do trong comment): `maxRollDeg: 3`, `levelStableSeconds: 0.5`, `noSensorSeconds: 1.5`, `countdownSeconds: 5`, `maxUprightNeckDeg: 30`, `maxUprightTrunkDeg: 20`; đổi `minPositioningSeconds` thành `0.5` (lời hướng dẫn giờ phát trong lúc đếm ngược).
    - `startCalibrationState(view: CameraView = 'front', hasTiltSensor = false)` → `leveling` (không event) nếu có cảm biến, ngược lại `countdown` với event voice `calib-start`.
    - `stepCalibration(state, metrics, dt, cfg, eyeDistanceCm?, rollDeg?)` thêm tham số cuối `rollDeg?: number`.
    - `export function skipCountdown(state: CalibrationState): CalibrationState` — `countdown` → `positioning` (`phaseElapsed: 0`); phase khác giữ nguyên.
    - Thêm `FAILURE_MESSAGES['not-level'] = 'Chưa dựng được máy thẳng. Dựa điện thoại vào vật cố định cho thẳng đứng rồi thử lại.'`, `FAILURE_MESSAGES.slouched = 'Em đang cúi khi ghi. Ngồi thẳng lưng rồi thử lại.'`; clip thất bại: `not-level` → `calib-level`, `slouched` → `calib-sit-up`.
  - `alert-phrases.ts`: thêm clip `'calib-level'` ("Hãy dựng điện thoại thẳng đứng"), `'calib-hold'` ("Giữ yên ba giây"), `'calib-sit-up'` ("Em đang cúi, ngồi thẳng lưng lên rồi thử lại nhé"); `'calib-start'` text → "Về chỗ ngồi, ngồi thẳng lưng, nhìn vào vở. Bắt đầu sau năm giây".
  - `use-posture-evaluator.ts`: `startCalibration(hasTiltSensor: boolean)`, thêm `skipCountdown()`, `evaluateFrame(..., rawEyeDistanceCm?, rollDeg?)`; event `tick` → `playTick()`, `level-ok` → `playBeep()` (khi `soundEnabled`; tick phát cả khi beep tắt nhưng giọng nói bật — đây là tín hiệu hiệu chuẩn, không phải cảnh báo).

Máy trạng thái (bổ sung vào chú thích đầu file):

```
leveling -> countdown -> positioning -> sampling -> done -> idle
   |            ^                          |
   |            +---- (side, slouched, restarts < max) ----+
   +-> failed('not-level')        sampling -> failed('moving' | 'slouched' | 'too-few-samples')
```
- `leveling`: `rollDeg === undefined` liên tục ≥ `noSensorSeconds` → `countdown`, `levelChecked: false`. `|rollDeg| <= maxRollDeg` liên tục ≥ `levelStableSeconds` → events `level-ok` + voice `calib-start`, sang `countdown`, `levelChecked: true`. Không thẳng: voice `calib-level` lần đầu sau 0,5 s rồi mỗi `retryPromptEverySeconds`. Quá `positioningTimeoutSeconds` → `failed('not-level')`.
- `countdown`: event `tick` mỗi khi `Math.floor(phaseElapsed)` tăng mà chưa đủ `countdownSeconds`; đủ `countdownSeconds` → `positioning` (không tick ở khung chuyển phase). `sampling` tick theo cùng quy tắc.
- `positioning`: như hiện tại; khi sang `sampling` phát voice `calib-hold`.
- `sampling`: event `tick` mỗi mốc nguyên giây; khi xong, nếu `view === 'side' && levelChecked` và trung bình `neckAngleDeg > maxUprightNeckDeg` hoặc `trunkAngleDeg > maxUprightTrunkDeg` → `restarts < maxRestarts`: voice `calib-sit-up`, về `countdown` (`restarts + 1`, xóa mẫu); ngược lại `failed('slouched')`. Baseline ghi `levelChecked`.

- [ ] **Step 1: Test thất bại** `tests/device-roll.test.ts`: `rollFromGravity(0, 9.8)` ≈ 0; `(0, -9.8)` ≈ 0; `(9.8, 0)` ≈ 0; `(9.8 * sin 5°, 9.8 * cos 5°)` có trị tuyệt đối ≈ 5 (±0.01); `(9.8 * sin 50°, 9.8 * cos 50°)` có trị tuyệt đối ≈ 40; `(0.1, 0.1)` → `undefined`.
- [ ] **Step 2: Test thất bại** trong `tests/calibration-guide.test.ts` (helper `run` nhận thêm `rollDeg`):
  - `with a tilt sensor, calibration starts by leveling the phone` — `startCalibrationState('front', true).state.phase === 'leveling'`, không event.
  - `tilted phone is asked to stand upright, then level-ok starts the countdown` — roll 7° trong 1 s → có voice `calib-level`; roll 1° trong 0,6 s → có `level-ok` + voice `calib-start`, phase `countdown`, `levelChecked === true`.
  - `sensor never reports: skips leveling` — roll `undefined` 1,6 s → `countdown`, `levelChecked === false`.
  - `leveling times out` — roll 10° quá 25 s → `failed`, `failure === 'not-level'`.
  - `countdown ticks each second and then positions` — từ `countdown` chạy 5,1 s → đúng 4 event `tick` (tại mốc 1, 2, 3, 4 s; mốc 5 s là lúc chuyển phase, không tick), phase `positioning`.
  - `skipCountdown jumps to positioning` — phase `positioning`, `phaseElapsed === 0`.
  - `sampling says hold and ticks` — khi sang `sampling` có voice `calib-hold`; 3 s sampling có đúng 2 event `tick` (mốc 1 và 2 s).
  - `side view: slouched recording goes back to the countdown, then fails` — `levelChecked: true`, neck 40° suốt: lần 1 có voice `calib-sit-up` và phase `countdown`, `restarts === 1`; sau `maxRestarts` lần → `failure === 'slouched'`.
  - `side view without a level check records any posture` — `levelChecked: false`, neck 40° → baseline được ghi, `levelChecked === false`.
  - Sửa các test cũ cho luồng mới (bắt đầu từ `countdown`, dùng `skipCountdown` khi cần), giữ nguyên ý nghĩa từng test.
- [ ] **Step 3: Sửa `tests/offline-assets.test.ts`**: thêm `const PENDING_RECORDINGS = ['calib-level', 'calib-hold', 'calib-sit-up']` (comment: người dùng sẽ tự tạo bằng text-to-speech; xóa tên khỏi danh sách khi thêm file); test chỉ yêu cầu MP3 cho clip không nằm trong danh sách.
- [ ] **Step 4:** `npm test` → các test mới FAIL.
- [ ] **Step 5: Cài đặt** `device-roll.ts`, `use-device-roll.ts`, máy trạng thái, phrases, hook.
- [ ] **Step 6: Nối trang:** handler nút hiệu chuẩn: `defaultAlertSynthesizer.unlock()` → `const ok = await roll.requestAccess()` → `startCalibration(ok)`. Vòng lặp truyền `roll.rollRef.current` vào `evaluateFrame`.
- [ ] **Step 7: `CalibrationOverlay`:** chữ lớn (≥ 16 px) cho từng phase:
  - `leveling`: "📱 Dựng máy thẳng" + `Máy đang nghiêng ${Math.abs(roll).toFixed(0)}°` (hoặc "Đang chờ cảm biến…").
  - `countdown`: số đếm ngược lớn + nút "Bỏ qua đếm ngược" (≥ 44 px) gọi `skipCountdown`.
  - `positioning`/`sampling`/`done`/`failed`: như hiện tại, thêm chữ cho 2 lỗi mới; `done` dùng `advisoryMessage(a, levelChecked)`.
  - Khi `alertVolume === 0` hoặc (`!speechEnabled && !soundEnabled`): dòng cảnh báo "🔇 Bật âm thanh để nghe hướng dẫn".
- [ ] **Step 8: `public/audio/README.md`:** cập nhật bảng theo spec mục 9 (2 dòng sửa, 3 dòng mới), bỏ câu "Bản .exe cần build lại", đổi "Windows/điện thoại" thành "điện thoại/máy tính".
- [ ] **Step 9: Kiểm tra** ba lệnh qua. Thủ công trên laptop: hiệu chuẩn không có cảm biến → vào thẳng đếm ngược, nghe tiếng tách, xong có giọng "Đã ghi nhớ".
- [ ] **Step 10: Commit** — `feat(calibration): level check, countdown and step-by-step voice guidance`

---

### Task 6: Chọn camera trên máy nhiều camera

**Files:**
- Create: `src/modules/vision/services/camera-labels.ts`, `src/components/controls/CameraPicker.tsx`, `tests/camera-labels.test.ts`
- Modify: `src/modules/vision/hooks/use-camera-stream.ts`, `src/modules/settings/settings-schema.ts`, `src/app/page.tsx`, `src/components/live/VideoContainer.tsx`, `src/components/personal/PersonalTelemetryPanel.tsx`, `tests/settings-schema.test.ts`

**Interfaces:**
- Consumes: `activeDeviceId` (Task 4), `CameraFacing` (Task 3 `camera-constraints.ts`).
- Produces:
  - `camera-labels.ts`:
    - `export type CameraKind = 'front' | 'back-main' | 'back-wide' | 'back-tele' | 'virtual' | 'other'`
    - `export interface CameraOption { deviceId: string; name: string; kind: CameraKind; facing?: CameraFacing; note?: string }`
    - `export function listCameraOptions(devices: { deviceId: string; label: string }[]): CameraOption[]` — bỏ `virtual`; giữ thứ tự gốc.
  - Quy tắc đặt tên (khớp không phân biệt hoa thường, cả tiếng Anh lẫn tiếng Việt):
    - iOS: `Front Camera`/`trước` → "Camera trước"; `Back Camera`/`mặt sau` → "Camera sau – chính"; `Ultra Wide`/`siêu rộng` → "Camera sau – góc rộng", `note: 'Ảnh méo ở rìa — ngồi giữa khung hình'`; `Telephoto`/`tele` → "Camera sau – tele"; `Dual`, `Triple`, `Desk View` → `virtual`.
    - Android: `/camera2? (\d+), facing (front|back)/` → đánh số theo thứ tự xuất hiện trong từng hướng: "Camera trước", "Camera trước 2"…; "Camera sau 1", "Camera sau 2"… (`kind: 'front' | 'other'`, `facing` theo nhãn).
    - Nhãn rỗng → `Camera ${i + 1}`; nhãn khác (webcam laptop) → giữ nguyên, `kind: 'other'`.
  - `use-camera-stream.ts`: trả thêm `activeFacing?: CameraFacing` (`track.getSettings().facingMode`) và `fellBack: boolean` (camera đã lưu không mở được, đã dùng mặc định). `selectDevice(deviceId)` mở `{ facing: prefs.facing, deviceId }` và không tự đặt lật gương nữa.
  - `settings-schema.ts`: `cameraFocalRatios: Record<string, number>` thay `cameraFocalRatio` (khóa chuỗi ≤ 256, giá trị kẹp 0.2–5, tối đa 20 mục; patch thay cả map).
  - `CameraPicker` props: `{ options: CameraOption[]; activeDeviceId?: string; onSelect(deviceId: string): void }` — danh sách nút (≥ 44 px), mục đang dùng được tô, hiện `note` nếu có.

- [ ] **Step 1: Test thất bại** `tests/camera-labels.test.ts`:
  - iOS: `['Front Camera', 'Back Camera', 'Back Ultra Wide Camera', 'Back Telephoto Camera', 'Back Dual Wide Camera', 'Back Triple Camera']` → tên `['Camera trước', 'Camera sau – chính', 'Camera sau – góc rộng', 'Camera sau – tele']`, mục góc rộng có `note`.
  - Android: `['camera2 1, facing front', 'camera2 0, facing back', 'camera2 2, facing back']` → `['Camera trước', 'Camera sau 1', 'Camera sau 2']`, `facing` lần lượt `user, environment, environment`.
  - Nhãn rỗng `['', '']` → `['Camera 1', 'Camera 2']`; `'Integrated Camera (04f2:b6dd)'` giữ nguyên, `kind: 'other'`.
- [ ] **Step 2: Test thất bại** `settings-schema.test.ts`: `cameraFocalRatios` kẹp giá trị 9 → 5, bỏ khóa dài > 256 ký tự, giữ tối đa 20 mục; khóa cũ `cameraFocalRatio` bị bỏ.
- [ ] **Step 3:** `npm test` → FAIL.
- [ ] **Step 4: Cài đặt** theo Interfaces.
- [ ] **Step 5: Nối trang:**
  - Effect `[activeDeviceId, activeFacing]` (chỉ khi camera vừa đổi) → `setIsMirrored(activeFacing !== 'environment')` và lưu `mirrorCamera`; nút "Lật gương" vẫn chỉnh tay được sau đó.
  - Tiêu cự: `cameraFocalRatios[activeDeviceId]`; hiệu chỉnh bằng thước ghi vào map theo `activeDeviceId`; đổi camera **không** xóa map.
  - `fellBack` → `addLog('Không tìm thấy camera đã chọn lần trước, đang dùng camera mặc định.', 'info')`.
  - Thay ô `<select>` "Chọn camera" trong `VideoContainer` bằng `CameraPicker` (Task 7 dời vào bảng Cài đặt).
- [ ] **Step 6: Kiểm tra** ba lệnh qua. Thủ công trên laptop có 2 webcam (nếu có): đổi camera, lật gương tự đặt, hiệu chỉnh thước của từng camera được giữ.
- [ ] **Step 7: Commit** — `feat(camera): friendly camera list, auto mirror by facing, per-camera focal calibration`

---

### Task 7: Giao diện kiểu A (app camera) cho điện thoại và laptop

**Files:**
- Create: `src/components/live/status-text.ts`, `src/components/live/StatusPill.tsx`, `src/components/live/BottomBar.tsx`, `src/components/live/SessionChips.tsx`, `src/components/live/StartScreen.tsx`, `src/components/settings/SettingsSheet.tsx`, `tests/status-text.test.ts`
- Modify: `src/app/page.tsx`, `src/app/layout.tsx`, `src/app/globals.css`, `src/components/live/VideoContainer.tsx`, `src/components/controls/AudioSettingsPanel.tsx`, `src/components/controls/SensitivitySliders.tsx`, `src/components/personal/PersonalTelemetryPanel.tsx`, `src/components/classroom/ClassroomMonitorGrid.tsx`, `src/modules/settings/settings-schema.ts`, `src/modules/posture/hooks/use-posture-evaluator.ts`
- Delete: `src/components/layout/Header.tsx`, `src/components/analytics/SessionStatsPanel.tsx`

**Interfaces:**
- Consumes: mọi handler hiện có trong `page.tsx` (Task 1–6), `CameraPicker` (Task 6), `isPaused` (Task 2).
- Produces:
  - `status-text.ts`: `export type StatusTone = 'ok' | 'warn' | 'danger' | 'idle' | 'setup'`; `export function describeStatus(input: { evalResult: EvaluationResult; mode: PostureMode; view: CameraView; isCalibrated: boolean; isPaused: boolean }): { tone: StatusTone; icon: string; title: string; detail: string }` — chuyển logic banner từ `VideoContainer.tsx:157-200`, thêm trạng thái tạm dừng (`idle`, "Đang tạm dừng").
  - `SystemSettings` bỏ `largeView` (patch cũ bị bỏ qua).
  - `use-posture-evaluator.ts`: khi `triggerFeedback` trả `true` → `navigator.vibrate?.(200)` (bọc `try/catch`).
- Bố cục (bản phác đã duyệt `.superpowers/brainstorm/35703-1794474006/content/monitor-layout.html`, kiểu A):
  - **Điện thoại (< `lg`)**: khung camera `h-[100dvh]` toàn màn hình; `StatusPill` trên cùng (đệm `env(safe-area-inset-top)`); `SessionChips` (⏱ đồng hồ · 👍 % ngồi đúng · 🔔 số lần nhắc) ngay trên `BottomBar`; `BottomBar` (đệm `env(safe-area-inset-bottom)`) 3 nút tròn ≥ 56 px: **🎯 Hiệu chuẩn** (chế độ Lớp học: **Ghi mốc cả lớp**) · **⏸ Tạm dừng / ▶ Tiếp tục** · **⚙️ Cài đặt**.
  - **Laptop (≥ `lg`)**: hai cột — camera bên trái; bên phải rộng ~380 px: `StatusPill`, `SessionChips`, `PersonalTelemetryPanel` hoặc `ClassroomMonitorGrid`, 3 nút như `BottomBar` dạng hàng ngang.
  - **`StartScreen`** (trước khi bật camera): nút lớn "Bật camera", một dòng "Hình ảnh xử lý ngay trên máy, không gửi đi đâu", gợi ý "Đặt điện thoại bên hông nếu được — đo gù chính xác hơn", chỗ hiện lỗi camera/AI.
  - **`SettingsSheet`**: `<dialog>` mở bằng `showModal()`, trượt từ dưới lên trên điện thoại, khung bên phải trên laptop. Các mục theo thứ tự: Chế độ (Cá nhân / Lớp học) · Vị trí camera (Chính diện / Bên hông) · Camera (`CameraPicker`, nút đổi trước/sau, Lật gương) · Cảnh báo (độ trễ 2/3/5 s, Beep, Giọng nói, `AudioSettingsPanel`) · **Nâng cao** (`<details>`): `SensitivitySliders`, số đo chi tiết (`PersonalTelemetryPanel` trên điện thoại), hiệu chỉnh bằng thước, nhật ký sự kiện (`logs`).
  - Toàn app: nút ≥ 44 px, chữ chính ≥ 14 px, `layout.tsx` export `viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#020617' }`, `<title>` "AI Posture Guard".
  - Bỏ nút Toàn màn hình và Khung lớn (app đã toàn màn hình).

- [ ] **Step 1: Test thất bại** `tests/status-text.test.ts`: không có người → tone `idle`, title chứa "CHƯA THẤY"; vi phạm đã xác nhận ở chế độ cá nhân → `danger`, detail chứa lý do; đang lệch chưa xác nhận → `warn`; cá nhân chưa hiệu chuẩn → `setup`; `isPaused` → `idle`, title "Đang tạm dừng"; bình thường → `ok`.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3: Cài đặt** `status-text.ts` và các component; viết lại phần render của `page.tsx` và `VideoContainer.tsx` theo bố cục trên (giữ nguyên toàn bộ logic/handler); xóa `Header.tsx`, `SessionStatsPanel.tsx`.
- [ ] **Step 4: Kiểm tra** ba lệnh qua. Thủ công `npm run dev` với Chrome DevTools giả lập 360×780 (Android) và 1440×900: không cuộn ngang; mọi nút bấm được bằng ngón tay; mở/đóng Cài đặt; xoay ngang giả lập vẫn dùng được.
- [ ] **Step 5: Commit** — `feat(ui): full-screen camera layout with bottom bar and settings sheet`

---

### Task 8: PWA (cài lên màn hình chính, chạy offline), Vercel, tài liệu

**Files:**
- Create: `src/app/manifest.ts`, `public/sw.js`, `src/components/pwa/ServiceWorkerRegister.tsx`, `public/icons/icon-192.png`, `public/icons/icon-512.png`, `public/icons/icon-maskable-512.png`, `scripts/make-icons.mjs`, `vercel.json`, `tests/pwa.test.ts`
- Modify: `src/app/layout.tsx`, `README.md`, `agent.md`

**Interfaces:**
- `manifest.ts`: `export const dynamic = 'force-static'`; `name: 'AI Posture Guard'`, `short_name: 'Posture Guard'`, `lang: 'vi'`, `start_url: '/'`, `display: 'standalone'`, `background_color: '#020617'`, `theme_color: '#020617'`, icons 192/512 (`purpose: 'any'`) và maskable 512.
- `sw.js`: `const CACHE = 'posture-guard-v1'` (comment: tăng số khi đổi chiến lược cache). Chỉ xử lý `GET` cùng origin. `install`: cache `['/', '/manifest.webmanifest', '/icons/icon-192.png']`, `skipWaiting()`. `activate`: xóa cache khác tên, `clients.claim()`. `fetch`: điều hướng (`request.mode === 'navigate'`) → mạng trước, lỗi thì trả `'/'` đã cache; đường dẫn bắt đầu `/_next/static/`, `/models/`, `/mediapipe/`, `/audio/`, `/icons/` → cache trước, chưa có thì tải rồi lưu.
- `ServiceWorkerRegister`: client component, chỉ đăng ký `/sw.js` khi `process.env.NODE_ENV === 'production'` và có `navigator.serviceWorker`; gắn trong `layout.tsx`.
- `scripts/make-icons.mjs`: tạo PNG bằng `node:zlib` (không thêm thư viện) — nền `#4f46e5`, hình khiên/dấu tick trắng đơn giản; chạy tay một lần, commit PNG; không gắn vào build.
- `vercel.json`: header `Cache-Control: no-cache` cho `/sw.js`; `public, max-age=604800` cho `/models/(.*)`, `/mediapipe/(.*)`, `/audio/(.*)`.

- [ ] **Step 1: Test thất bại** `tests/pwa.test.ts`: `manifest()` có `display === 'standalone'`, `start_url === '/'`, có icon 192 và 512 và một icon `purpose: 'maskable'`; mọi `src` icon tồn tại trong `public/`; `public/sw.js` chứa chuỗi `'/models/'` và `'/mediapipe/'`; `vercel.json` parse được và có rule cho `/sw.js`.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3: Cài đặt** các file theo Interfaces; chạy `node scripts/make-icons.mjs`.
- [ ] **Step 4: Tài liệu:**
  - `README.md` viết lại: app là gì (1 đoạn); mở link Vercel (để chỗ `<URL Vercel>`); cài lên màn hình chính trên Android (Chrome → ⋮ → Thêm vào màn hình chính) và iPhone (Safari → Chia sẻ → Thêm vào MH chính); iPhone dưới iOS 18.4 cần đặt "Tự động khóa: Không bao giờ"; cách nối repo với Vercel (Import Git Repository → Framework Next.js → giữ mặc định → Deploy; mỗi nhánh có link xem thử); lệnh lập trình viên (`npm install`, `npm run dev`, `npm test`, `npx tsc --noEmit`, `npm run build`); file giọng nói xem `public/audio/README.md`.
  - `agent.md`: bỏ mọi phần server/storage/API/Electron/lịch sử/danh sách lớp; cập nhật sơ đồ thư mục theo cấu trúc mới (`modules/settings`, `modules/device`, `components/live|settings|pwa`); nguyên tắc vàng 1 đổi thành "không có backend, mọi thứ chạy và lưu trên máy"; thêm nguyên tắc "đơn giản, đủ trọng tâm (dự án KHKT)".
- [ ] **Step 5: Kiểm tra** ba lệnh qua. Thủ công: `npm run build` rồi phục vụ thư mục `out/` (`python -m http.server -d out 8080`), mở `http://localhost:8080` trong Chrome → DevTools › Application: manifest hợp lệ, service worker `activated`; bật camera một lần, bật Offline, tải lại trang → app vẫn mở và nạp được AI.
- [ ] **Step 6: Commit** — `feat(pwa): installable offline app with service worker, Vercel config and docs`

---

## Sau khi xong cả 8 task

- Review toàn nhánh (whole-branch review) đối chiếu spec.
- Người dùng: nối repo với Vercel, mở link xem thử của nhánh trên **máy Android 13+** (và iPhone nếu có) và thử đúng mục 14 của spec: tự hiệu chuẩn nghe được giọng; màn hình không tắt sau 5 phút; đổi camera trước/sau/góc rộng; cài lên màn hình chính rồi mở lại khi tắt mạng.
- Người dùng thêm 3 file MP3 mới và thay 2 file sửa theo `public/audio/README.md`, rồi xóa tên khỏi `PENDING_RECORDINGS` trong `tests/offline-assets.test.ts`.
