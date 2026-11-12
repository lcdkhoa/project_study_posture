'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { EvaluationResult, PostureMode } from '@/modules/posture/types/posture.types.ts';
import type { CameraDevice, CameraFacing } from '@/modules/vision/hooks/use-camera-stream.ts';
import type { CameraView } from '@/modules/vision/types/vision.types.ts';
import { isCalibrationActive, type CalibrationState } from '@/modules/posture/services/calibration-guide.ts';
import { CalibrationOverlay } from './CalibrationOverlay.tsx';

interface VideoContainerProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  isActive: boolean;
  isLoadingAi: boolean;
  isMirrored: boolean;
  mode: PostureMode;
  view: CameraView;
  calibration: CalibrationState;
  calibrationRollDeg?: number;
  isGuidanceMuted: boolean;
  isCalibrated: boolean;
  evalResult: EvaluationResult;
  delaySeconds: number;
  cameraFacing: CameraFacing;
  cameraDevices: CameraDevice[];
  cameraDeviceId?: string;
  isLargeView: boolean;
  videoAspect?: { width: number; height: number } | null;
  errorText?: string | null;
  isPaused: boolean;
  onTogglePause: () => void;
  onStartCamera: () => void;
  onStartCalibration: () => void;
  onCancelCalibration: () => void;
  onSkipCountdown: () => void;
  onViewChange: (view: CameraView) => void;
  isClassroomCalibrating: boolean;
  onStartClassroomCalibration: () => void;
  onToggleMirror: () => void;
  onSwitchFacing: () => void;
  onSelectDevice: (deviceId: string) => void;
  onToggleLargeView: () => void;
  onResetStats: () => void;
  onDelayChange: (delay: number) => void;
}

interface ControlButtonProps {
  icon: string;
  label: string;
  caption: string;
  onClick: () => void;
  disabled?: boolean;
  step?: number;
  variant?: 'primary' | 'success' | 'neutral';
  active?: boolean;
}

/**
 * Button with an always-visible caption (phones have no hover) plus a tooltip.
 */
function ControlButton({ icon, label, caption, onClick, disabled, step, variant = 'neutral', active }: ControlButtonProps) {
  const variantClass =
    variant === 'success'
      ? 'bg-emerald-600 hover:bg-emerald-500 border-emerald-500/40 text-white'
      : variant === 'primary'
        ? 'bg-indigo-600 hover:bg-indigo-500 border-indigo-500/40 text-white'
        : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200';

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={caption}
      aria-label={`${label}: ${caption}`}
      className={`flex flex-col items-start gap-1 text-left px-3 py-2.5 rounded-xl border transition disabled:opacity-40 disabled:pointer-events-none ${variantClass}`}
    >
      <span className="flex items-center gap-1.5 text-xs font-semibold">
        {step !== undefined && (
          <span className="w-4 h-4 rounded-full bg-white/20 text-[10px] flex items-center justify-center">{step}</span>
        )}
        <span>{icon}</span>
        <span>{label}</span>
        {active !== undefined && (
          <span className={active ? 'text-indigo-300 font-bold' : 'text-slate-500 font-bold'}>{active ? 'BẬT' : 'TẮT'}</span>
        )}
      </span>
      <span className="text-[11px] leading-snug opacity-75 font-normal">{caption}</span>
    </button>
  );
}

export function VideoContainer({
  videoRef,
  canvasRef,
  isActive,
  isLoadingAi,
  isMirrored,
  mode,
  view,
  calibration,
  calibrationRollDeg,
  isGuidanceMuted,
  isCalibrated,
  evalResult,
  delaySeconds,
  cameraFacing,
  cameraDevices,
  cameraDeviceId,
  isLargeView,
  videoAspect,
  errorText,
  isPaused,
  onTogglePause,
  onStartCamera,
  onStartCalibration,
  onCancelCalibration,
  onSkipCountdown,
  onViewChange,
  isClassroomCalibrating,
  onStartClassroomCalibration,
  onToggleMirror,
  onSwitchFacing,
  onSelectDevice,
  onToggleLargeView,
  onResetStats,
  onDelayChange,
}: VideoContainerProps) {
  const frameRef = useRef<HTMLDivElement | null>(null);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [showHelp, setShowHelp] = useState<boolean>(false);

  // CSS fullscreen always works (iPhone Safari has no element fullscreen);
  // the Fullscreen API additionally hides the browser bars where supported.
  const enterFullscreen = useCallback(() => {
    setIsFullscreen(true);
    frameRef.current?.requestFullscreen?.().catch(() => undefined);
  }, []);

  const exitFullscreen = useCallback(() => {
    setIsFullscreen(false);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
  }, []);

  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) setIsFullscreen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    document.addEventListener('fullscreenchange', onFsChange);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const isDanger = evalResult.isConfirmedViolation;
  const isWarning = evalResult.hasViolation && !evalResult.isConfirmedViolation;

  // Banner styling
  let bannerClass = 'bg-emerald-950/85 border-emerald-500/50 text-emerald-200';
  let bannerIcon = '✅';
  let bannerTitle = mode === 'personal' ? 'TƯ THẾ CHUẨN' : 'LỚP HỌC ỔN ĐỊNH';
  let bannerDesc =
    mode === 'personal'
      ? 'Tư thế đầu, vai và khoảng cách mắt đang ổn'
      : 'Tất cả học sinh trong khung hình đang giữ tư thế ngồi tốt';

  const isCalibrating = isCalibrationActive(calibration);
  const showCalibration = calibration.phase !== 'idle';
  const noStudent = evalResult.annotatedPoses.length === 0 && !isCalibrating;

  if (noStudent) {
    bannerClass = 'bg-slate-900/85 border-slate-600 text-slate-200';
    bannerIcon = '👀';
    bannerTitle = mode === 'personal' ? 'CHƯA THẤY HỌC SINH' : 'CHƯA THẤY HỌC SINH NÀO';
    bannerDesc = 'Hãy ngồi vào giữa khung hình, thấy rõ đầu và hai vai';
  } else if (isDanger) {
    bannerClass = 'bg-rose-950/90 border-rose-500 text-rose-100';
    bannerIcon = '🚨';
    bannerTitle =
      mode === 'personal'
        ? 'CẢNH BÁO TƯ THẾ SAI!'
        : `PHÁT HIỆN ${evalResult.violatingStudents.length} HỌC SINH NGỒI SAI!`;
    bannerDesc =
      evalResult.reasons.length > 0
        ? evalResult.reasons.join(' • ') + ' — Hãy ngồi thẳng lưng lên!'
        : 'Hãy chỉnh lại tư thế ngồi!';
  } else if (isWarning) {
    bannerClass = 'bg-amber-950/85 border-amber-500/60 text-amber-200';
    bannerIcon = '⚠️';
    bannerTitle = 'Phát hiện lệch tư thế...';
    bannerDesc = evalResult.reasons.join(' • ');
  } else if (mode === 'personal' && !isCalibrated) {
    // Without the student's own upright posture most measurements are unavailable
    bannerClass = 'bg-slate-900/85 border-amber-500/50 text-amber-100';
    bannerIcon = '🎯';
    bannerTitle = 'CHƯA HIỆU CHUẨN';
    bannerDesc =
      view === 'side'
        ? 'Bấm Hiệu chuẩn để đo góc cúi cổ và gập người'
        : 'Bấm Hiệu chuẩn để đo cúi đầu và so với tư thế ngồi thẳng của em';
  }

  const overlayButtonClass =
    'px-3 py-2 rounded-xl bg-slate-950/70 hover:bg-slate-900/90 backdrop-blur border border-slate-600/60 text-white text-xs font-semibold transition';

  return (
    <div className="flex flex-col gap-4">
      {/* Video & Canvas Frame */}
      <div
        ref={frameRef}
        id="video-container"
        // Frame follows the camera's own shape (landscape webcam, portrait phone)
        style={isFullscreen ? undefined : { aspectRatio: videoAspect ? `${videoAspect.width} / ${videoAspect.height}` : '16 / 9' }}
        className={`relative bg-black overflow-hidden flex items-center justify-center shadow-2xl transition-all duration-300 ${
          isFullscreen ? 'fixed inset-0 z-50 w-screen h-[100dvh]' : `rounded-2xl border-2 w-full ${isLargeView ? 'max-h-[85vh]' : 'max-h-[75vh]'}`
        } ${isDanger ? 'danger-ring border-rose-500' : 'border-slate-800'}`}
      >
        {/* Live video (mirrored by CSS) with a transparent skeleton canvas on top; contain keeps edge students visible */}
        <video
          ref={videoRef}
          className="absolute inset-0 w-full h-full object-contain"
          style={{ transform: isMirrored ? 'scaleX(-1)' : undefined }}
          playsInline
          muted
        />
        <canvas ref={canvasRef} className="absolute inset-0 w-full h-full object-contain pointer-events-none" />

        {/* Placeholder Before Camera Starts */}
        {!isActive && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900/95 p-6 text-center z-10">
            <h2 className="text-lg font-semibold text-white mb-1">Hệ Thống AI Giám Sát Tư Thế Học Đường</h2>
            <p className="text-xs sm:text-sm text-slate-400 max-w-md mb-5">
              Hỗ trợ <strong>Góc học tập cá nhân</strong> và <strong>giám sát nhiều học sinh trong lớp</strong> (tối
              đa 6 học sinh cùng lúc). AI chạy ngay trên máy này, hình ảnh không gửi đi đâu và không cần internet.
            </p>
            <button
              onClick={onStartCamera}
              disabled={isLoadingAi}
              className="px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 active:bg-indigo-700 disabled:opacity-50 text-white font-semibold text-xs sm:text-sm shadow-lg shadow-indigo-600/30 transition flex items-center gap-2"
            >
              <span className="w-5 h-5 rounded-full bg-white/20 text-[11px] flex items-center justify-center">1</span>
              {isLoadingAi ? 'Đang nạp mô hình AI...' : 'Bật Camera & Khởi Động AI'}
            </button>
            <p className="text-[11px] text-slate-500 mt-3 max-w-sm">
              Trình duyệt sẽ hỏi quyền dùng Camera, hãy chọn <strong>Cho phép</strong>.
            </p>
            {errorText && <p className="text-xs text-rose-300 mt-3 max-w-md">{errorText}</p>}
          </div>
        )}

        {/* Live Posture Banner Overlay (the calibration panel takes its place) */}
        {isActive && isPaused && (
          <div className="absolute top-4 left-4 right-4 flex items-center gap-3 px-4 py-3 rounded-xl backdrop-blur-md border z-20 bg-slate-900/90 border-slate-600 text-slate-200">
            <span className="text-2xl">⏸</span>
            <div>
              <div className="font-bold text-xs sm:text-sm uppercase tracking-wider">ĐANG TẠM DỪNG</div>
              <div className="text-xs opacity-90">Máy không đo và không cảnh báo. Bấm Tiếp tục để học tiếp.</div>
            </div>
          </div>
        )}

        {isActive && !isPaused && !showCalibration && (
          <div
            className={`absolute top-4 left-4 right-4 flex items-center justify-between px-4 py-3 rounded-xl backdrop-blur-md border z-20 transition-all ${bannerClass}`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="text-2xl">{bannerIcon}</span>
              <div className="min-w-0">
                <div className="font-bold text-xs sm:text-sm uppercase tracking-wider">{bannerTitle}</div>
                <div className="text-xs opacity-90 truncate">{bannerDesc}</div>
              </div>
            </div>

            {evalResult.hasViolation && mode === 'personal' && (
              <div className="bg-red-600 text-white text-xs font-bold px-2.5 py-1 rounded-lg shrink-0">
                Vi phạm: <span>{evalResult.violationDuration.toFixed(1)}</span>s
              </div>
            )}
          </div>
        )}

        {/* Quick camera buttons on the video, like a phone camera app */}
        {isActive && (
          <div className="absolute bottom-4 right-4 z-20 flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={onSwitchFacing}
              className={overlayButtonClass}
              title="Chuyển giữa camera trước và camera sau (điện thoại, máy tính bảng)"
            >
              🔄 {cameraFacing === 'user' ? 'Camera sau' : 'Camera trước'}
            </button>
            <button
              type="button"
              onClick={isFullscreen ? exitFullscreen : enterFullscreen}
              className={overlayButtonClass}
              title={isFullscreen ? 'Thoát toàn màn hình (phím Esc)' : 'Phóng khung camera ra toàn màn hình'}
            >
              {isFullscreen ? '✕ Thoát toàn màn hình' : '⛶ Toàn màn hình'}
            </button>
          </div>
        )}

        {/* Guided calibration over the live video */}
        {isActive && (
          <CalibrationOverlay
            calibration={calibration}
            rollDeg={calibrationRollDeg}
            isGuidanceMuted={isGuidanceMuted}
            onRetry={onStartCalibration}
            onClose={onCancelCalibration}
            onSkipCountdown={onSkipCountdown}
          />
        )}
      </div>

      {/* Action Controls */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-semibold text-slate-300">
            Điều khiển
            <span className="font-normal text-slate-500">
              {' '}— làm theo thứ tự các bước được đánh số
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowHelp((v) => !v)}
            className="w-7 h-7 rounded-full bg-slate-800 border border-slate-700 text-slate-200 text-xs font-bold hover:bg-slate-700"
            title="Hướng dẫn sử dụng"
            aria-expanded={showHelp}
          >
            ?
          </button>
        </div>

        {showHelp && (
          <div className="text-xs text-slate-300 bg-slate-950/60 border border-slate-800 rounded-xl p-3 space-y-1.5">
            <ol className="space-y-1.5 list-decimal list-inside">
              <li><strong>Bật camera</strong>: bấm nút giữa khung hình và cho phép dùng camera.</li>
              {mode === 'personal' && (
                <li>
                  <strong>Chọn vị trí camera</strong>: <em>Chính diện</em> (webcam laptop) đo khoảng cách mắt, lệch vai,
                  nghiêng đầu. <em>Bên hông</em> (camera đặt ngang hông, cách 1–2 m) đo góc cúi cổ và gập người theo độ.
                </li>
              )}
              {mode === 'personal' && (
                <li>
                  <strong>Hiệu chuẩn</strong>: ngồi thẳng lưng 3 giây để máy ghi nhớ tư thế chuẩn của em.
                </li>
              )}
              {mode === 'classroom' && (
                <li>
                  <strong>Ghi mốc cả lớp</strong>: nhắc các em ngồi thẳng, bấm nút và chờ 3 giây. Mỗi em được so với tư
                  thế của chính mình.
                </li>
              )}
              <li><strong>Lưu phiên học</strong>: cuối buổi bấm Lưu để xem lại và xuất báo cáo ở trang Lịch Sử Phiên.</li>
            </ol>
            <p>
              Trong lúc học, máy tự cảnh báo bằng tiếng beep, giọng nói và khung đỏ khi ngồi sai quá {delaySeconds}{' '}
              giây. Bật/tắt Beep và Giọng nói ở thanh trên cùng.
            </p>
            <p>
              Dùng <strong>Camera sau</strong> trên điện thoại để quay cả nhóm. <strong>Toàn màn hình</strong> để xem to
              như app camera (bấm Esc để thoát).
            </p>
          </div>
        )}

        {mode === 'personal' && (
          <div className="flex flex-col gap-1 text-xs">
            <span className="font-semibold text-slate-300">📐 Vị trí camera</span>
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Vị trí camera">
              {(
                [
                  ['front', 'Chính diện', 'Webcam trước mặt: khoảng cách mắt, lệch vai, nghiêng đầu'],
                  ['side', 'Bên hông', 'Camera ngang hông: góc cúi cổ và gập người theo độ'],
                ] as const
              ).map(([value, label, caption]) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={view === value}
                  onClick={() => onViewChange(value)}
                  disabled={isCalibrating}
                  className={`text-left px-3 py-2 rounded-xl border transition disabled:opacity-40 ${
                    view === value
                      ? 'bg-indigo-600/30 border-indigo-400 text-white'
                      : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  <div className="font-semibold">{label}</div>
                  <div className="text-[11px] opacity-75">{caption}</div>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {mode === 'classroom' && (
            <ControlButton
              step={2}
              icon="🎯"
              variant="success"
              label={isClassroomCalibrating ? 'Đang ghi mốc...' : 'Ghi mốc cả lớp (3s)'}
              caption="Khi các em đang ngồi thẳng: máy ghi nhớ tư thế của từng em để so sánh"
              onClick={onStartClassroomCalibration}
              disabled={!isActive || isClassroomCalibrating}
            />
          )}
          {mode === 'personal' && (
            <ControlButton
              step={2}
              icon="🎯"
              variant="success"
              label={isCalibrated ? 'Hiệu chuẩn lại' : 'Hiệu chuẩn tư thế (3s)'}
              caption={
                isCalibrated
                  ? 'Đã lưu tư thế chuẩn. Làm lại khi đổi chỗ ngồi hoặc dời máy'
                  : 'Máy hướng dẫn em vào vị trí rồi ghi nhớ tư thế ngồi thẳng trong 3 giây'
              }
              onClick={onStartCalibration}
              disabled={!isActive || isCalibrating || isPaused}
            />
          )}
          <ControlButton
            icon={isPaused ? '▶' : '⏸'}
            label={isPaused ? 'Tiếp tục' : 'Tạm dừng'}
            caption="Dừng đo và cảnh báo khi em nghỉ giải lao. Camera vẫn mở"
            onClick={onTogglePause}
            disabled={!isActive}
          />
          <ControlButton
            icon="🪞"
            label="Lật gương"
            caption="Đảo hình trái–phải cho giống soi gương. Nên tắt khi dùng camera sau"
            onClick={onToggleMirror}
            active={isMirrored}
          />
          <ControlButton
            icon="🖥️"
            label="Khung lớn"
            caption="Cho khung camera rộng hết trang, các bảng số liệu chuyển xuống dưới"
            onClick={onToggleLargeView}
            active={isLargeView}
          />
          <ControlButton
            icon="↺"
            label="Đặt lại thống kê"
            caption="Xóa đồng hồ và số lần cảnh báo, bắt đầu đếm lại từ đầu"
            onClick={onResetStats}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-400">
          <label className="flex flex-col gap-1" title="Sai tư thế liên tục bao lâu thì mới phát cảnh báo">
            <span className="font-semibold text-slate-300">⏱️ Độ trễ báo lỗi</span>
            <select
              value={delaySeconds}
              onChange={(e) => onDelayChange(Number(e.target.value))}
              className="bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white font-medium focus:outline-none focus:border-indigo-500"
            >
              <option value="2">2 giây</option>
              <option value="3">3 giây</option>
              <option value="5">5 giây</option>
            </select>
            <span className="text-[11px] text-slate-500">
              Sai tư thế liên tục bao lâu mới cảnh báo. Càng lớn càng ít báo nhầm.
            </span>
          </label>

          {cameraDevices.length > 1 && (
            <label className="flex flex-col gap-1" title="Chọn webcam khi máy có nhiều camera">
              <span className="font-semibold text-slate-300">📷 Chọn camera</span>
              <select
                value={cameraDeviceId || ''}
                onChange={(e) => onSelectDevice(e.target.value)}
                className="bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white font-medium focus:outline-none focus:border-indigo-500"
              >
                <option value="">Mặc định ({cameraFacing === 'user' ? 'camera trước' : 'camera sau'})</option>
                {cameraDevices.map((d) => (
                  <option key={d.deviceId} value={d.deviceId}>
                    {d.label}
                  </option>
                ))}
              </select>
              <span className="text-[11px] text-slate-500">Máy có webcam rời (USB) thì chọn ở đây.</span>
            </label>
          )}
        </div>
      </div>

      {/* Guide Box for Science Fair (KHKT) */}
      {mode === 'classroom' && (
        <details className="bg-indigo-950/30 border border-indigo-500/30 rounded-2xl p-4 text-xs text-indigo-200 space-y-1.5">
          <summary className="font-bold text-indigo-300 cursor-pointer text-sm">
            💡 Nguyên lý hoạt động ở Chế độ Lớp học (Nhiều học sinh)
          </summary>
          <p className="mt-2">
            • Hệ thống dùng mô hình <strong>MediaPipe Pose Landmarker</strong> quét đồng thời tới{' '}
            <strong>6 học sinh</strong> trong khung hình camera.
          </p>
          <p>
            • Khi bấm <strong>Ghi mốc cả lớp</strong>, máy ghi nhớ tư thế ngồi thẳng của <em>từng em</em>: độ cao mũi so
            với vai (chia cho bề rộng vai để không phụ thuộc em ngồi gần hay xa camera) và độ nghiêng của vai, của đầu.
            Sau đó mỗi em chỉ được so với chính mình, vì vóc người và góc nhìn của camera tới mỗi chỗ ngồi đều khác nhau.
          </p>
          <p>
            • Camera chính diện không đo được góc cúi theo độ, nên chỉ số cúi đầu là chỉ số tương đối. Ứng dụng không đo
            được độ cong (gù, vẹo) của cột sống.
          </p>
          <p>
            • Trên màn hình giáo viên, học sinh nào cúi gục hoặc lệch vai sẽ bị đóng khung đỏ kèm mã số{' '}
            <strong>(HS #1, HS #2...)</strong> để giáo viên nhắc nhở đích danh.
          </p>
        </details>
      )}
    </div>
  );
}
