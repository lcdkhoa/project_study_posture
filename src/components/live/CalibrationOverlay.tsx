'use client';

import React from 'react';
import {
  advisoryMessage,
  calibrationCountdown,
  FAILURE_MESSAGES,
  FRAMING_HINTS,
  type CalibrationState,
} from '@/modules/posture/services/calibration-guide.ts';

interface CalibrationOverlayProps {
  calibration: CalibrationState;
  onRetry: () => void;
  onClose: () => void;
}

/**
 * Guided calibration UI drawn over the live video, so the student can see
 * themselves while getting into position.
 */
export function CalibrationOverlay({ calibration, onRetry, onClose }: CalibrationOverlayProps) {
  const { phase, issue, failure, restarts, view, advisory } = calibration;
  if (phase === 'idle') return null;

  const showGuide = phase === 'positioning' || phase === 'sampling';
  const guideColor =
    phase === 'sampling' ? 'border-emerald-400' : issue ? 'border-amber-400' : 'border-emerald-400/80';

  let tone = 'bg-indigo-950/90 border-indigo-500/60 text-indigo-100';
  let title = '';
  let body = '';

  if (phase === 'positioning') {
    title = 'Bước 1/2 · Vào vị trí';
    body = issue
      ? FRAMING_HINTS[view][issue]
      : view === 'side'
        ? 'Tốt! Ngồi thẳng lưng, vai thả lỏng, mắt nhìn thẳng màn hình như lúc đọc bài...'
        : 'Tốt! Ngồi thẳng lưng, vai thả lỏng ngang nhau, mắt nhìn thẳng màn hình...';
    if (issue) tone = 'bg-amber-950/90 border-amber-500/60 text-amber-100';
  } else if (phase === 'sampling') {
    title = 'Bước 2/2 · Giữ yên';
    body =
      restarts > 0
        ? 'Em vừa cử động, máy đang đếm lại. Giữ yên tư thế ngồi thẳng nhé.'
        : 'Giữ yên tư thế ngồi thẳng, máy đang ghi nhớ.';
  } else if (phase === 'done') {
    tone = 'bg-emerald-950/90 border-emerald-500/60 text-emerald-100';
    title = '✅ Đã ghi nhớ tư thế chuẩn';
    body = advisory
      ? advisoryMessage(advisory, false)
      : 'Lần sau mở app không cần hiệu chuẩn lại, trừ khi em đổi chỗ ngồi hoặc dời máy.';
  } else if (phase === 'failed') {
    tone = 'bg-rose-950/90 border-rose-500/60 text-rose-100';
    title = 'Hiệu chuẩn chưa được';
    body = failure ? FAILURE_MESSAGES[failure] : 'Hãy thử lại.';
  }

  return (
    <>
      {showGuide && (
        // Where to sit: head and shoulders (front) or ear, shoulder and hip (side) should fill this box
        <div
          className={`absolute border-[3px] border-dashed z-20 pointer-events-none transition-colors ${guideColor} ${
            view === 'side'
              ? 'left-[20%] right-[20%] top-[6%] bottom-[4%] rounded-[30%_30%_12px_12px]'
              : 'left-1/4 right-1/4 top-[12%] bottom-[6%] rounded-[40%_40%_12px_12px]'
          }`}
        />
      )}

      {phase === 'sampling' && (
        <div className="absolute inset-0 flex items-center justify-center z-20 pointer-events-none">
          <div className="text-7xl font-extrabold text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.8)]">
            {calibrationCountdown(calibration)}
          </div>
        </div>
      )}

      <div className={`absolute top-4 left-4 right-4 z-30 px-4 py-3 rounded-xl backdrop-blur-md border ${tone}`}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="font-bold text-xs sm:text-sm uppercase tracking-wider">{title}</div>
            <div className="text-xs sm:text-sm opacity-95 mt-0.5">{body}</div>
          </div>
          <div className="flex gap-2 shrink-0">
            {phase === 'failed' && (
              <button
                type="button"
                onClick={onRetry}
                className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold"
              >
                Thử lại
              </button>
            )}
            {phase !== 'done' && (
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs"
                title="Dừng hiệu chuẩn, giữ tư thế chuẩn cũ"
              >
                {phase === 'failed' ? 'Đóng' : 'Hủy'}
              </button>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
