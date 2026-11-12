# Thiết kế: AI Posture Guard chạy trên điện thoại (PWA) và hiệu chuẩn tư thế mới

Ngày: 2026-11-12 · Trạng thái: chờ duyệt

## 1. Mục đích và lý do

AI Posture Guard là sản phẩm dự thi **Khoa học Kỹ thuật (KHKT) của học sinh**. App theo dõi tư thế ngồi học, nhắc khi em cúi sát vở, lệch vai hoặc gù lưng. App **không chẩn đoán** cong vẹo cột sống.

Hiện app chỉ chạy được trên laptop Windows (Electron hoặc server Node trên `127.0.0.1`). Thực tế học sinh dùng **điện thoại** là chính; phụ huynh có thể đặt **laptop** cạnh bàn học để thay. Khi một học sinh dùng thử:

- Em không tự hiệu chuẩn được. Em phải nhờ bạn: vừa bấm nút vừa về tư thế ngồi thẳng thì không nhìn được màn hình.
- Em **không nghe thấy tiếng thông báo nào** nên không biết đúng hay sai, đã xong chưa. Nguyên nhân trong code: trình duyệt điện thoại chặn âm thanh không bắt đầu từ một lần chạm. App phát tiếng từ vòng lặp khung hình (`alert-synthesizer.ts:36`) và nuốt lỗi `NotAllowedError` (`alert-synthesizer.ts:101-107`).

**Thành công là:** một học sinh tự mở link trên điện thoại, tự hiệu chuẩn một mình nhờ giọng nói, rồi học 30–60 phút mà máy không tắt màn hình, không nóng ran, và nhắc đúng lúc em cúi sát vở.

## 2. Mục tiêu, không làm, và điều cấm

**Mục tiêu**
1. Chạy trên điện thoại (iPhone Safari, Android Chrome) và laptop dưới dạng **PWA**, dùng offline sau lần mở đầu.
2. Âm thanh và giọng nói **chắc chắn phát được** trên điện thoại.
3. **Hiệu chuẩn tự làm được một mình**, hướng dẫn hoàn toàn bằng giọng nói.
4. Chạy êm 30–60 phút: không tắt màn hình, không giật, không nóng máy quá mức.
5. Chọn được từng camera trên máy nhiều camera.
6. Đo đúng cho việc **học bằng sách vở** (không phải nhìn màn hình máy tính).

**Không làm**
- Không có server, không đăng nhập, không đồng bộ, không gửi báo cáo cho phụ huynh/giáo viên.
- Không lưu lịch sử phiên học. Không quản lý danh sách lớp. Không xuất CSV/JSON (kể cả "Tải số liệu đo").
- Không làm bản `.exe` / Electron nữa.
- Không xem từ xa (phụ huynh xem bằng laptop nghĩa là laptop *là* thiết bị giám sát đặt cạnh bàn).
- Không chuyển AI sang Web Worker trong đợt này (để sau nếu vẫn giật).
- *(Quyết định của người viết)* Không làm "Màn tối" (bản phác C), không có ảnh xem trước camera, không tách "Tự làm / Có bạn giúp". Người dùng đã xem các phần này trên bản phác, nhưng chúng bị cắt sau khi người dùng nhấn mạnh "đơn giản, đủ trọng tâm".
- *(Quyết định của người viết)* Không làm cách giữ màn hình sáng thay thế (kiểu phát video im lặng lặp lại). Wake Lock chạy được trên Android Chrome và trên iOS 18.4 trở lên, kể cả khi mở PWA từ màn hình chính; máy cũ hơn thì ghi trong README là cần chỉnh "Tự động khóa" thành "Không bao giờ".

**Điều cấm (làm thì coi như hỏng dù vẫn chạy)**
- Thêm tính năng ngoài trọng tâm. Đây là dự án KHKT của học sinh: **đơn giản, đủ trọng tâm**.
- Gửi hình ảnh hay dữ liệu của em ra khỏi máy.
- Thêm ngưỡng "chuẩn" không có nguồn. Quy tắc trong `agent.md`: mọi ngưỡng ghi nguồn trong `posture-science.ts` (`THRESHOLD_SOURCES`), phân biệt `standard` / `engineering`.
- Bất kỳ câu chữ nào ngụ ý app chẩn đoán bệnh cột sống.

## 3. Ràng buộc

- Giữ stack hiện tại: Next.js 15 (App Router), React 19, Tailwind 3, `@mediapipe/tasks-vision` 0.10.35, test bằng `node --test`. Không thêm thư viện PWA. Service worker viết tay.
- Triển khai trên **Vercel** (gói Hobby, phi thương mại), tự build khi push lên `master`. Mỗi nhánh có link xem thử để test trên điện thoại thật.
- Camera trên điện thoại cần HTTPS: Vercel đáp ứng. Laptop chạy dev thì dùng `localhost`.
- Mô hình và WASM: pose lite 5,6 MB, face 3,6 MB, WASM khoảng 11 MB mỗi biến thể (có 3 biến thể, trình duyệt chỉ tải 1).
- Giữ hai chế độ **Cá nhân** và **Lớp học** (người dùng xác nhận cần cả hai). Giữ hai vị trí camera **chính diện** và **bên hông**; em nào đặt kiểu nào là tùy em.
- Giao diện tiếng Việt có dấu, như hiện tại.
- **Thiết bị chính: Android 13 trở lên, trình duyệt Chrome** (đa số học sinh). iPhone vẫn phải chạy được, nhưng ưu tiên thứ hai.

## 4. Những điều người dùng đã quyết

1. **PWA** trên Vercel. Bỏ Electron, bỏ `.exe`, bỏ workflow build Windows trong CI.
2. Dùng **cả hai chế độ** (Cá nhân và Lớp học) trên điện thoại.
3. Học sinh học **chủ yếu bằng sách vở**.
4. **Không có báo cáo.** Bỏ quản lý danh sách lớp, lịch sử phiên, lưu phiên, xuất CSV/JSON, tải số liệu đo.
5. Phụ huynh có thể dùng **laptop đặt cạnh bàn** làm thiết bị giám sát (cùng một app).
6. Bố cục màn hình giám sát **kiểu A, kiểu app camera**: hình camera chiếm cả màn hình, khung xương vẽ đè lên, dải trạng thái lớn ở trên, các chip nhỏ (thời gian / % ngồi đúng / số lần nhắc), thanh dưới có 3 nút tròn lớn **Hiệu chuẩn · Tạm dừng/Tiếp tục · Cài đặt**. Cài đặt mở thành bảng trượt từ dưới lên. Trên laptop (màn rộng) tự chia hai cột: camera bên trái, trạng thái và số đo bên phải.
7. Luồng hiệu chuẩn mới (mục 6) đã được duyệt về thứ tự bước.
8. Giữ mọi thứ **đơn giản**.

Bản phác đã duyệt: `.superpowers/brainstorm/35703-1794474006/content/monitor-layout.html` (kiểu A) và `calibration-flow.html`.

## 5. Kiến trúc mới

- `next.config.ts`: `output: 'export'`, tức là trang tĩnh, Vercel phục vụ thư mục `out/`. Bỏ `standalone` và cấu hình tracing.
- **Xóa:** `src/app/api/**`, `src/app/history/`, `src/app/students/`, `src/modules/storage/adapters|repositories|data-dir.ts`, `src/modules/analytics/services/report-exporter.ts`, `measurement-log.ts`, `electron/`, `scripts/after-pack.cjs`, `scripts/prepare-standalone.mjs`, `scripts/start-local.mjs`, `start.bat`, `data/`, `.github/workflows/desktop-windows.yml`, khối `build` và các script/dependency Electron trong `package.json`, cùng các test chỉ dành cho phần bị xóa (`api.test.ts`, `storage.test.ts`, phần liên quan trong `analytics.test.ts`).
- **Cài đặt lưu trên máy** bằng `localStorage`, có `try/catch` (chế độ ẩn danh có thể chặn). Giữ logic `sanitizeSettingsPatch` / `sanitizeBaseline` (chuyển thành hàm thuần ở client) để dữ liệu cũ hoặc hỏng không làm sai số đo. `useAppSettings` giữ nguyên giao diện hàm (`settings`, `isLoaded`, `updateSettings`) để trang chính ít phải sửa.
- **CI mới** (`.github/workflows/ci.yml`): chạy `tsc --noEmit` và `npm test` trên Ubuntu. Không build `.exe`.
- **PWA:**
  - `app/manifest.ts`: tên, `display: standalone`, `theme_color`, `background_color`, icon 192 và 512 PNG (cách tạo icon do người làm chọn).
  - `public/sw.js` viết tay: cache app shell khi cài. Mô hình, WASM và audio cache-first theo lần tải đầu (không precache cả 3 biến thể WASM). Có tên phiên bản cache để xóa cache cũ.
  - Đăng ký service worker chỉ ở bản production.
  - `vercel.json`: `sw.js` không cache phía CDN (`Cache-Control: no-cache`); `/models/*` và `/mediapipe/*` cache lâu.
- **MediaPipe offline:** vẫn ưu tiên file trong `public/`, CDN chỉ là dự phòng như hiện tại. `prepare-assets.mjs` giữ nguyên (chạy ở `prebuild` trên Vercel).
- **Tài liệu:** cập nhật `README.md` (link Vercel, cách nối Vercel với repo, cách cài PWA lên màn hình chính trên iPhone/Android) và `agent.md` (bỏ phần server/storage/Electron, cập nhật sơ đồ thư mục).

## 6. Hiệu chuẩn tư thế mới (chế độ Cá nhân)

Một luồng duy nhất cho cả "tự làm" lẫn "có bạn giúp":

1. **Bấm "Hiệu chuẩn"** (nút tròn ở thanh dưới). Lần chạm này:
   - mở khóa âm thanh (xem mục 7);
   - xin quyền cảm biến nghiêng trên iPhone (`DeviceOrientationEvent.requestPermission()` chỉ gọi được trong lần chạm);
   - nếu âm lượng app bằng 0 hoặc giọng nói đang tắt thì báo ngay trên màn hình: "Bật âm thanh để nghe hướng dẫn".
2. **Kiểm tra máy đặt thẳng** bằng cảm biến nghiêng (`deviceorientation`): nếu máy nghiêng sang trái/phải quá một ngưỡng nhỏ thì hiện "Máy đang nghiêng X°" và nói "Hãy dựng máy thẳng", bíp khi đã thẳng.
   - Máy không có cảm biến (laptop) hoặc em từ chối quyền thì bỏ qua bước này, không chặn.
   - Ngưỡng nghiêng là ngưỡng `engineering`, ghi nguồn hoặc lý do vào `THRESHOLD_SOURCES`.
   - Ý nghĩa: lệch vai đo được khi máy nghiêng là sai số của máy, không phải của em. App hiện đang phải nhắc "kiểm tra camera có đặt thẳng không" (`calibration-guide.ts:382`).
3. **Đếm ngược 5 giây để em về chỗ.** Giọng nói: "Về chỗ, ngồi thẳng lưng, nhìn vào vở". Có nút **"Bỏ qua đếm ngược"** cho trường hợp có bạn giúp.
4. **Căn khung hình bằng giọng nói**, như `stepCalibration` hiện tại (quá xa / quá gần / lệch tâm / không thấy người). Giờ chắc chắn nghe được.
5. **Ghi tư thế 3 giây**, có tiếng "tách" ngắn mỗi giây để em biết máy vẫn đang đo. Cuối cùng nói "Xong rồi".
   - **Góc bên hông:** nếu lúc ghi, góc cổ hoặc góc thân so với phương thẳng đứng vượt một mức "rõ ràng đang cúi" thì không ghi, nói "Ngồi thẳng lưng lên rồi thử lại". Làm vậy để tránh ghi tư thế gù làm chuẩn. Góc so với phương thẳng đứng chỉ đáng tin khi máy đặt thẳng: nếu bước 2 bị bỏ qua thì không áp dụng kiểm tra này. Mức này là ngưỡng `engineering` có ghi lý do.
   - **Góc chính diện:** giữ như hiện tại (không biết được em có thật sự ngồi thẳng không). Lời khuyên sàng lọc về lệch vai vẫn giữ, nhưng chỉ đưa ra khi máy đã được kiểm tra là thẳng.
6. Thất bại hay hoàn thành đều có **giọng nói và chữ lớn trên màn hình**.

Giữ các phần hiện có: máy trạng thái thuần trong `calibration-guide.ts` (thêm pha `leveling` và `countdown`), mốc hiệu chuẩn lưu lại để không phải hiệu chuẩn mỗi lần mở app, cùng các test hiện có. Chế độ **Lớp học** giữ cách "Ghi mốc cả lớp" như cũ; chỉ hưởng phần mở khóa âm thanh và kiểm tra máy thẳng (nếu làm đơn giản được).

## 7. Sửa các lỗi chặn trên điện thoại

- **Mở khóa âm thanh:** thêm `AlertSynthesizer.unlock()`, gọi trong lần chạm "Bật camera" và "Hiệu chuẩn". Hàm này tạo và `resume()` `AudioContext`, phát một clip im lặng qua `HTMLAudioElement`, và gọi `speechSynthesis.speak` với câu rỗng. Khi `audio.play()` bị `NotAllowedError` thì chuyển sang giọng đọc của máy thay vì im lặng.
- **Giữ màn hình sáng:** `navigator.wakeLock.request('screen')` khi giám sát. Xin lại khi `visibilitychange` trở về `visible`. Trình duyệt không hỗ trợ thì bỏ qua.
- **Camera bị ngắt:** nghe `track.onended` và `visibilitychange`. Khi quay lại thì gọi lại `video.play()` hoặc mở lại camera. Trong lúc mất hình thì dừng đồng hồ buổi học và hiện trạng thái "Camera đã dừng — chạm để mở lại".
- Nút **Tạm dừng/Tiếp tục**: dừng AI, đồng hồ và cảnh báo, nhưng vẫn giữ camera.

## 8. Hiệu năng

- Chỉ cập nhật state React khoảng 4–5 lần/giây; dữ liệu theo khung hình để trong `ref`. Hiện mỗi khung hình đều gọi `setLastResult` (`use-posture-evaluator.ts:248`) và `setStats` (`use-session-telemetry.ts:44`).
- Chạy AI khoảng 10–15 lần/giây thay vì mỗi khung hình. Bộ đếm thời gian (`dt`) vẫn đúng vì đã tính theo thời gian thật.
- `numPoses`: 1 ở chế độ Cá nhân, 6 ở chế độ Lớp học (`setOptions` khi đổi chế độ).
- Độ phân giải camera lý tưởng 1280×720 thay vì 1920×1080.
- Hiển thị `<video>` trực tiếp (lật gương bằng CSS `scaleX(-1)`), canvas trong suốt chồng lên chỉ vẽ khung xương. Bỏ việc vẽ lại toàn bộ hình vào canvas mỗi khung (`canvas-renderer.ts:41`).
- Mô hình mống mắt: thử `GPU` trước rồi mới `CPU` (giống mô hình pose), giữ nhịp 200 ms.

## 9. Đo khi học bằng sách vở

- **Bỏ cảnh báo theo khoảng cách cm** (ngưỡng OSHA 50 cm dành cho màn hình máy tính; camera đo mắt → điện thoại, không phải mắt → vở). Có thể vẫn hiện số cm để tham khảo trong bảng số đo trên laptop/cài đặt.
- **"Cúi sát vở"** ở góc chính diện *(quyết định của người viết)*: giữ **hai cờ riêng như hiện tại**, chỉ đổi cách tính cờ "quá gần":
  - `isHeadDropped` (đầu hạ thấp, `headHeightPct` < `minHeadHeightPct`) giữ nguyên, loại `slouch`.
  - `isTooClose` luôn tính theo **tỉ lệ lại gần so với lúc hiệu chuẩn** (`proximityPct` > `maxProximityRatio`). Nếu có mống mắt thì dùng tỉ lệ khoảng cách mống mắt (cm lúc hiệu chuẩn / cm hiện tại), không có thì dùng cỡ vai. Bỏ ngưỡng `minEyeDistanceCm` khỏi `PostureThresholds` và loại bỏ nó khi đọc cài đặt cũ.
  - Hai cờ kết hợp kiểu **HOẶC**, cờ nào bật cũng nhắc "cúi sát vở". Nhãn và giọng nói của loại `close` đổi sang ngữ cảnh vở.
  - Chế độ Lớp học giữ nguyên (chỉ đo đầu hạ thấp và lệch vai).
  - Ngưỡng là `engineering`. Người làm tìm khuyến nghị về khoảng cách mắt khi đọc/viết (Bộ Y tế / Bộ GD&ĐT, WHO, nghiên cứu cận thị học đường) để ghi làm cơ sở trong `THRESHOLD_SOURCES` và `docs/references/nguon-khoa-hoc.html`. Không tìm được nguồn chuẩn thì ghi rõ là ngưỡng nhóm tự chọn.
- **Góc bên hông:** giữ góc cúi cổ và gập thân theo thang RULA như hiện tại.
- Lời nói và nhãn cảnh báo đổi sang ngữ cảnh vở. **Người dùng sẽ tự tạo file MP3 bằng công cụ chuyển chữ thành giọng nói** theo bảng dưới (đã thống nhất tên file). Các file khác trong `public/audio` giữ nguyên. Khi file chưa có, app dùng giọng đọc của máy, theo cơ chế dự phòng hiện có. Đếm ngược và tiếng "tách" mỗi giây là tiếng bíp do Web Audio tạo ra, không cần file.

  | Tên file | Mới / sửa | Khi nào phát | Câu |
  | --- | --- | --- | --- |
  | `calib-level.mp3` | mới | Máy đang nghiêng (bước 2), nhắc lại mỗi vài giây | Hãy dựng điện thoại thẳng đứng |
  | `calib-start.mp3` | sửa | Bắt đầu đếm ngược (bước 3) | Về chỗ ngồi, ngồi thẳng lưng, nhìn vào vở. Bắt đầu sau năm giây |
  | `calib-hold.mp3` | mới | Bắt đầu ghi tư thế (bước 5) | Giữ yên ba giây |
  | `calib-sit-up.mp3` | mới | Bên hông: đang cúi rõ khi ghi (bước 5) | Em đang cúi, ngồi thẳng lưng lên rồi thử lại nhé |
  | `close.mp3` | sửa | Cảnh báo "cúi sát vở" | Cúi sát vở quá rồi, ngẩng đầu lên nhé |

  `public/audio/README.md` cập nhật theo bảng này và bỏ câu "Bản .exe cần build lại".
- Màn hướng dẫn đặt máy gợi ý: "Đặt bên hông nếu được, đo gù chính xác hơn".

## 10. Chọn camera

- Trong bảng Cài đặt: danh sách camera với **tên dễ hiểu**, không có ảnh xem trước.
  - iPhone có tên rõ ("Back Ultra Wide Camera" → "Camera sau – góc rộng"). **Ẩn** "Back Dual/Triple Camera" vì chúng tự đổi ống kính, làm tiêu cự thay đổi.
  - Android tên dạng `camera2 N, facing back|front` → "Camera sau 1/2…", "Camera trước".
  - Tên chưa có (chưa cấp quyền) thì "Camera 1/2…".
- Sau khi mở camera: đọc `track.getSettings().facingMode` để **tự đặt lật gương** (camera trước: bật; camera sau: tắt). Sửa lỗi chọn từ danh sách mà không đổi lật gương (`use-camera-stream.ts:152`).
- **Hiệu chỉnh tiêu cự bằng thước lưu riêng từng camera** (map `deviceId → focalRatio`), không xóa khi đổi camera (hiện bị xóa ở `page.tsx:227,238`).
- Ghi chú ngắn khi chọn góc rộng: "Ảnh méo ở rìa — ngồi giữa khung hình".
- Camera đã lưu không còn (iOS đổi `deviceId`) thì quay về camera mặc định và báo một dòng.

## 11. Các lỗi logic khác cần sửa

- Góc chính diện: chỉ chấm người thấy đủ hai vai (`pose-analyzer.ts:120` trả về số đo khi chỉ có chuỗi bên hông, và `pickPrimaryPose` không lọc). Áp dụng cho cả chế độ Lớp học.
- Mốc hiệu chuẩn lưu theo vị trí camera (`front` / `side`) để đổi qua lại không mất mốc. Một mốc cho mỗi vị trí trên mỗi máy là đủ (không làm nhiều hồ sơ học sinh).
- *(Quyết định của người viết)* Mốc lưu kèm `deviceId` của camera lúc hiệu chuẩn. Đổi sang camera khác (ví dụ từ camera trước sang camera sau góc rộng) thì coi mốc đó là chưa hiệu chuẩn và nhắc hiệu chuẩn lại, vì cỡ vai và tỉ lệ cổ phụ thuộc vào ống kính.
- *(Quyết định của người viết)* Mốc lưu thêm cờ `levelChecked` (bước kiểm tra máy thẳng đã qua hay chưa). Lời khuyên sàng lọc lệch vai:
  - khi `levelChecked` đúng thì hiện bình thường;
  - khi không có cảm biến (laptop) thì vẫn hiện, kèm câu nhắc "hãy kiểm tra camera có đặt thẳng không" như hiện tại.

## 12. Giao diện

- Kiểu A như mục 4. Nút tối thiểu 44 px. Chữ chính tối thiểu 14 px. Chừa vùng tai thỏ bằng `env(safe-area-inset-*)`, đặt `viewport-fit=cover`.
- Header gọn: bỏ menu điều hướng (chỉ còn một trang). Chọn chế độ Cá nhân/Lớp học và vị trí camera chính diện/bên hông nằm trong Cài đặt, hoặc ở màn đầu trước khi bật camera.
- Bảng Cài đặt gồm: chế độ, vị trí camera, chọn camera, lật gương, độ trễ cảnh báo, ngưỡng (gom trong mục "Nâng cao"), âm lượng và nghe thử, hiệu chỉnh khoảng cách bằng thước.
- Android: rung (`navigator.vibrate`) khi cảnh báo, nếu có hỗ trợ.
- Màn đầu (trước khi bật camera): một nút lớn "Bật camera", một dòng nói hình ảnh không rời khỏi máy, và gợi ý đặt máy.

## 13. Để người làm tự quyết

- Cách chia nhỏ component, tên file mới, cấu trúc bảng Cài đặt.
- Cách tạo icon PWA.
- Mức "nghiêng quá" và "rõ ràng đang cúi" cụ thể, miễn ghi lý do và đánh dấu `engineering`.
- Thứ tự làm. Gợi ý: (1) lỗi chặn trên điện thoại, (2) chuyển sang PWA và xóa phần thừa, (3) hiệu năng, (4) hiệu chuẩn mới, (5) camera, (6) giao diện.
- Câu chữ tiếng Việt cụ thể của các lời nhắc mới.

## 14. Cách kiểm tra

- Unit test cho mọi hàm thuần mới: máy trạng thái hiệu chuẩn với các pha mới, kiểm tra máy thẳng, "cúi sát vở", đặt tên camera, sanitize cài đặt trên `localStorage`, lọc người đủ hai vai.
- `tsc --noEmit` và `npm test` qua trên CI.
- Thử thật trên **một máy Android 13+ (Chrome)**, và nếu có thì thêm một iPhone, qua link xem thử của Vercel:
  - nghe được giọng hướng dẫn khi tự hiệu chuẩn;
  - màn hình không tắt sau 5 phút;
  - đổi camera trước/sau/góc rộng;
  - cài lên màn hình chính rồi mở lại khi tắt mạng.
- Trên laptop (Chrome/Edge): bố cục hai cột, webcam chạy.
