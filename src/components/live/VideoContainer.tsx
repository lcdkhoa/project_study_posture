'use client';

import React from 'react';
import type { CalibrationState } from '@/modules/posture/services/calibration-guide.ts';
import { CalibrationGuide, CalibrationOverlay } from './CalibrationOverlay.tsx';

interface VideoContainerProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  isActive: boolean;
  isMirrored: boolean;
  isDanger: boolean;
  videoAspect?: { width: number; height: number } | null;
  calibration: CalibrationState;
  calibrationRollDeg?: number;
  isGuidanceMuted: boolean;
  onRetryCalibration: () => void;
  onCancelCalibration: () => void;
  onSkipCountdown: () => void;
}

/**
 * Live video with the skeleton canvas and the calibration guide on top, as large as the
 * space allows. The inner box keeps the camera's own shape, so the "sit here" guide lines
 * up with the picture whatever the screen shape (portrait phone, landscape webcam).
 * Note: container-type makes this frame its own stacking context, so the page's overlays
 * (status pill, bottom bar) always sit above everything drawn here.
 */
export function VideoContainer({
  videoRef,
  canvasRef,
  isActive,
  isMirrored,
  isDanger,
  videoAspect,
  calibration,
  calibrationRollDeg,
  isGuidanceMuted,
  onRetryCalibration,
  onCancelCalibration,
  onSkipCountdown,
}: VideoContainerProps) {
  const w = videoAspect?.width ?? 16;
  const h = videoAspect?.height ?? 9;

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-black" style={{ containerType: 'size' }}>
      <div
        className="relative"
        style={{ aspectRatio: `${w} / ${h}`, width: `min(100cqw, calc(100cqh * ${w} / ${h}))` }}
      >
        {/* Live video (mirrored by CSS) with a transparent skeleton canvas on top */}
        <video
          ref={videoRef}
          className="absolute inset-0 h-full w-full object-contain"
          style={{ transform: isMirrored ? 'scaleX(-1)' : undefined }}
          playsInline
          muted
        />
        <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full object-contain" />

        {isActive && <CalibrationGuide calibration={calibration} />}
      </div>

      {/* Instructions sit at the top of the screen, whatever the picture's shape */}
      {isActive && (
        <CalibrationOverlay
          calibration={calibration}
          rollDeg={calibrationRollDeg}
          isGuidanceMuted={isGuidanceMuted}
          onRetry={onRetryCalibration}
          onClose={onCancelCalibration}
          onSkipCountdown={onSkipCountdown}
        />
      )}

      {/* Red frame around the whole screen while an alert is confirmed */}
      {isDanger && <div className="pointer-events-none absolute inset-0 z-10 animate-pulse border-4 border-rose-500" />}
    </div>
  );
}
