'use client';

import React from 'react';
import {
  advisoryMessage,
  calibrationCountdown,
  getFailureMessage,
  getFramingHint,
  type CalibrationState,
} from '@/modules/posture/services/calibration-guide.ts';
import { useLocale } from '@/modules/i18n/LocaleContext.tsx';

interface CalibrationOverlayProps {
  calibration: CalibrationState;
  // Live phone roll (degrees), sampled a few times a second; undefined when there is no reading
  rollDeg?: number;
  // Volume at 0 or voice off: the spoken step-by-step instructions cannot be heard
  isGuidanceMuted: boolean;
  onRetry: () => void;
  onClose: () => void;
  onSkipCountdown: () => void;
}

const buttonClass = 'min-h-[44px] px-4 rounded-lg text-base font-semibold';

/**
 * Guided calibration instructions at the top of the screen, over the live video, so the
 * student can see themselves while getting into position. Every step is also spoken, so
 * the text is large enough to read from the seat.
 */
export function CalibrationOverlay({
  calibration,
  rollDeg,
  isGuidanceMuted,
  onRetry,
  onClose,
  onSkipCountdown,
}: CalibrationOverlayProps) {
  const { locale, messages } = useLocale();
  const c = messages.calibration;
  const { phase, issue, failure, restarts, view, advisory, levelChecked, levelSkipped } = calibration;
  if (phase === 'idle') return null;

  let tone = 'bg-indigo-950/90 border-indigo-500/60 text-indigo-100';
  let title = '';
  let body = '';

  if (phase === 'leveling') {
    title = c.levelingTitle;
    body = rollDeg !== undefined ? c.levelingRoll(Math.abs(rollDeg).toFixed(0)) : c.levelingWaiting;
    tone = 'bg-amber-950/90 border-amber-500/60 text-amber-100';
  } else if (phase === 'countdown') {
    title = c.countdownTitle;
    body = restarts > 0 ? c.countdownRestartBody : c.countdownBody;
  } else if (phase === 'positioning') {
    title = c.positioningTitle;
    body = issue ? getFramingHint(view, issue, locale) : view === 'side' ? c.positioningSideOk : c.positioningFrontOk;
    if (issue) tone = 'bg-amber-950/90 border-amber-500/60 text-amber-100';
  } else if (phase === 'sampling') {
    title = c.samplingTitle;
    body = restarts > 0 ? c.samplingRestartBody : c.samplingBody;
  } else if (phase === 'done') {
    tone = 'bg-emerald-950/90 border-emerald-500/60 text-emerald-100';
    title = c.doneTitle;
    body = advisory ? advisoryMessage(advisory, levelChecked, locale) : c.doneBody;
  } else if (phase === 'failed') {
    tone = 'bg-rose-950/90 border-rose-500/60 text-rose-100';
    title = c.failedTitle;
    body = failure ? getFailureMessage(failure, locale) : c.failedFallback;
  }

  return (
    <div className={`absolute top-[max(1rem,env(safe-area-inset-top))] left-3 right-3 z-30 px-4 py-3 rounded-xl backdrop-blur-md border ${tone}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-[12rem] flex-1">
          <div className="font-bold text-lg uppercase tracking-wider">{title}</div>
          <div className="text-base opacity-95 mt-0.5">{body}</div>
          {levelSkipped && (phase === 'countdown' || phase === 'positioning' || phase === 'sampling') && (
            <div className="text-base mt-1 text-amber-200">{c.levelSkippedWarning}</div>
          )}
          {isGuidanceMuted && phase !== 'done' && (
            <div className="text-base font-semibold mt-1 text-amber-200">{c.mutedWarning}</div>
          )}
        </div>
        <div className="flex gap-2 shrink-0">
          {phase === 'countdown' && (
            <button type="button" onClick={onSkipCountdown} className={`${buttonClass} bg-white/20 hover:bg-white/30`}>
              {c.skipCountdown}
            </button>
          )}
          {phase === 'failed' && (
            <button type="button" onClick={onRetry} className={`${buttonClass} bg-white/15 hover:bg-white/25`}>
              {messages.common.retry}
            </button>
          )}
          {phase !== 'done' && (
            <button
              type="button"
              onClick={onClose}
              className={`${buttonClass} font-normal bg-white/10 hover:bg-white/20`}
              title={c.closeTitle}
            >
              {phase === 'failed' ? messages.common.close : messages.common.cancel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Where to sit and the big countdown. Drawn inside the box that has the camera's own
 * shape, so the guide lines up with the picture.
 */
export function CalibrationGuide({ calibration }: { calibration: CalibrationState }) {
  const { phase, issue, view } = calibration;
  const showGuide = phase === 'positioning' || phase === 'sampling';
  const showCount = phase === 'countdown' || phase === 'sampling';
  const guideColor =
    phase === 'sampling' ? 'border-emerald-400' : issue ? 'border-amber-400' : 'border-emerald-400/80';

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

      {showCount && (
        <div className="absolute inset-0 flex items-center justify-center z-20 pointer-events-none">
          <div className="text-8xl font-extrabold text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.8)]">
            {calibrationCountdown(calibration)}
          </div>
        </div>
      )}
    </>
  );
}
