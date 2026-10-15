'use client';

import React from 'react';
import type { EvaluationResult, PostureMode } from '@/modules/posture/types/posture.types.ts';

interface VideoContainerProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  isActive: boolean;
  isLoadingAi: boolean;
  isMirrored: boolean;
  mode: PostureMode;
  isCalibrating: boolean;
  calibrationCountdown: number;
  evalResult: EvaluationResult;
  delaySeconds: number;
  onStartCamera: () => void;
  onStartCalibration: () => void;
  onToggleMirror: () => void;
  onResetStats: () => void;
  onDelayChange: (delay: number) => void;
  onSaveSession: () => void;
}

export function VideoContainer({
  videoRef,
  canvasRef,
  isActive,
  isLoadingAi,
  isMirrored,
  mode,
  isCalibrating,
  calibrationCountdown,
  evalResult,
  delaySeconds,
  onStartCamera,
  onStartCalibration,
  onToggleMirror,
  onResetStats,
  onDelayChange,
  onSaveSession,
}: VideoContainerProps) {
  const isDanger = evalResult.isConfirmedViolation;
  const isWarning = evalResult.hasViolation && !evalResult.isConfirmedViolation;

  // Banner styling
  let bannerClass = 'bg-emerald-950/85 border-emerald-500/50 text-emerald-200';
  let bannerIcon = '✅';
  let bannerTitle = mode === 'personal' ? 'TƯ THẾ CHUẨN' : 'LỚP HỌC ỔN ĐỊNH';
  let bannerDesc =
    mode === 'personal'
      ? 'Cột sống và khoảng cách mắt đang ở trạng thái tốt'
      : 'Tất cả học sinh trong khung hình đang giữ tư thế ngồi tốt';

  if (isDanger) {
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
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Video & Canvas Frame */}
      <div
        id="video-container"
        className={`relative bg-slate-900 rounded-2xl border-2 overflow-hidden aspect-video flex items-center justify-center shadow-2xl transition-all duration-300 ${
          isDanger ? 'danger-ring border-rose-500' : 'border-slate-800'
        }`}
      >
        {/* Hidden Raw Video */}
        <video ref={videoRef} className="hidden" playsInline muted />

        {/* Output Canvas */}
        <canvas ref={canvasRef} className="w-full h-full object-cover" />

        {/* Placeholder Before Camera Starts */}
        {!isActive && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900/95 p-6 text-center z-10">
            <div className="w-16 h-16 rounded-2xl bg-slate-800 border border-slate-700 flex items-center justify-center mb-4 text-indigo-400">
              <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="1.5"
                  d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"
                />
              </svg>
            </div>
            <h2 className="text-lg font-semibold text-white mb-1">Hệ Thống AI Giám Sát Tư Thế Học Đường</h2>
            <p className="text-xs sm:text-sm text-slate-400 max-w-md mb-5">
              Hỗ trợ cả chế độ <strong>Góc học tập cá nhân</strong> và{' '}
              <strong>Camera giám sát nhiều học sinh trong lớp học</strong> (tối đa 6 học sinh cùng lúc
              bằng MediaPipe Tasks Vision WebAssembly).
            </p>
            <button
              onClick={onStartCamera}
              disabled={isLoadingAi}
              className="px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 active:bg-indigo-700 disabled:opacity-50 text-white font-semibold text-xs sm:text-sm shadow-lg shadow-indigo-600/30 transition flex items-center gap-2"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z"
                />
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                />
              </svg>
              {isLoadingAi ? 'Đang nạp mô hình AI (Tasks Vision)...' : 'Bật Camera & Khởi Động AI'}
            </button>
          </div>
        )}

        {/* Live Posture Banner Overlay */}
        {isActive && (
          <div
            className={`absolute top-4 left-4 right-4 flex items-center justify-between px-4 py-3 rounded-xl backdrop-blur-md border z-20 transition-all ${bannerClass}`}
          >
            <div className="flex items-center gap-3">
              <span className="text-2xl">{bannerIcon}</span>
              <div>
                <div className="font-bold text-xs sm:text-sm uppercase tracking-wider">{bannerTitle}</div>
                <div className="text-xs opacity-90 truncate max-w-xs sm:max-w-md">{bannerDesc}</div>
              </div>
            </div>

            {evalResult.hasViolation && mode === 'personal' && (
              <div className="bg-red-600 text-white text-xs font-bold px-2.5 py-1 rounded-lg">
                Vi phạm: <span>{evalResult.violationDuration.toFixed(1)}</span>s
              </div>
            )}
          </div>
        )}

        {/* Calibration Countdown Overlay */}
        {isCalibrating && (
          <div className="absolute inset-0 bg-slate-950/85 backdrop-blur-sm flex flex-col items-center justify-center z-30 text-center p-6">
            <div className="text-5xl font-extrabold text-indigo-400 mb-3 animate-bounce">
              {calibrationCountdown}
            </div>
            <h3 className="text-xl font-bold text-white mb-1">Đang lấy mẫu tư thế chuẩn...</h3>
            <p className="text-sm text-slate-300 max-w-sm">
              Vui lòng ngồi thẳng lưng, mắt nhìn thẳng vào màn hình và giữ nguyên hai vai cân đối.
            </p>
          </div>
        )}
      </div>

      {/* Action Controls Bar */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {mode === 'personal' && (
            <button
              onClick={onStartCalibration}
              disabled={!isActive || isCalibrating}
              className="px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:pointer-events-none text-white font-semibold text-xs transition flex items-center gap-2 shadow-lg shadow-emerald-600/20"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span>1. Hiệu chuẩn Tư thế gốc (3s)</span>
            </button>
          )}

          <button
            onClick={onToggleMirror}
            className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium text-xs border border-slate-700 transition flex items-center gap-1.5"
          >
            <span>🔄 Lật gương:</span>
            <span className={isMirrored ? 'text-indigo-400 font-bold' : 'text-slate-400 font-bold'}>
              {isMirrored ? 'BẬT' : 'TẮT'}
            </span>
          </button>

          <button
            onClick={onResetStats}
            className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium text-xs border border-slate-700 transition"
          >
            Đặt lại thống kê
          </button>

          <button
            onClick={onSaveSession}
            disabled={!isActive}
            className="px-3.5 py-2.5 rounded-xl bg-indigo-600/90 hover:bg-indigo-600 disabled:opacity-40 text-white font-medium text-xs border border-indigo-500/30 transition flex items-center gap-1.5 shadow-sm"
          >
            <span>💾</span> Lưu Phiên Học
          </button>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-400">
          <span>Độ trễ báo lỗi:</span>
          <select
            value={delaySeconds}
            onChange={(e) => onDelayChange(Number(e.target.value))}
            className="bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white font-medium focus:outline-none focus:border-indigo-500"
          >
            <option value="2">2 giây</option>
            <option value="3">3 giây</option>
            <option value="5">5 giây</option>
          </select>
        </div>
      </div>

      {/* Guide Box for Science Fair (KHKT) */}
      <div className="bg-indigo-950/30 border border-indigo-500/30 rounded-2xl p-4 text-xs text-indigo-200 space-y-1.5">
        <div className="font-bold text-indigo-300 flex items-center gap-1.5 text-sm">
          <span>💡</span> Nguyên lý hoạt động ở Chế độ Lớp học (Nhiều học sinh):
        </div>
        <p>
          • Hệ thống dùng mô hình <strong>Multi-Pose Landmarker</strong> quét đồng thời tới{' '}
          <strong>6 học sinh</strong> trong khung hình camera mà không cần hiệu chuẩn từng người.
        </p>
        <p>
          • Thuật toán tính <strong>Tỷ lệ nội tại (Intrinsic Ratio)</strong>: So sánh khoảng cách
          thẳng đứng từ <em>Mũi xuống trung điểm hai Vai</em> chia cho <em>Độ rộng Vai</em> của chính
          học sinh đó. Nhờ vậy học sinh ngồi bàn đầu (to) hay bàn sau (nhỏ) đều đo chính xác độ gù
          cổ và vẹo vai.
        </p>
        <p>
          • Trên màn hình giáo viên, học sinh nào cúi gục hoặc lệch vai sẽ bị đóng khung đỏ kèm mã
          số <strong>(HS #1, HS #2...)</strong> để giáo viên nhắc nhở đích danh.
        </p>
      </div>
    </div>
  );
}
