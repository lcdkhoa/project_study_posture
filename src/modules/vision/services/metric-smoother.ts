import type { PoseMetrics, SideMetrics } from '../types/vision.types.ts';

/**
 * Exponential moving average with a time constant, so smoothing is the same at any frame rate:
 *   alpha = 1 - exp(-dt / tau)
 * Landmarks jitter from frame to frame; without this a value near a threshold flickers.
 */
export function emaAlpha(dt: number, tauSeconds: number): number {
  if (tauSeconds <= 0) return 1;
  return 1 - Math.exp(-Math.max(0, dt) / tauSeconds);
}

function mix(prev: number, next: number, a: number): number {
  return prev + (next - prev) * a;
}

function mixOptional(prev: number | undefined, next: number | undefined, a: number): number | undefined {
  if (next === undefined) return undefined;
  return prev === undefined ? next : mix(prev, next, a);
}

function mixSide(prev: SideMetrics | undefined, next: SideMetrics | undefined, a: number): SideMetrics | undefined {
  if (!next) return undefined;
  // Facing flip means a different person or a turn: start over
  if (!prev || prev.facing !== next.facing) return next;
  return {
    facing: next.facing,
    neckAngleDeg: mix(prev.neckAngleDeg, next.neckAngleDeg, a),
    trunkAngleDeg: mix(prev.trunkAngleDeg, next.trunkAngleDeg, a),
    bodyHeight: mix(prev.bodyHeight, next.bodyHeight, a),
  };
}

export function smoothMetrics(
  prev: PoseMetrics | undefined,
  next: PoseMetrics,
  dt: number,
  tauSeconds: number = 0.4
): PoseMetrics {
  if (!prev) return next;
  const a = emaAlpha(dt, tauSeconds);
  return {
    ...next,
    shoulderWidth: mix(prev.shoulderWidth, next.shoulderWidth, a),
    shoulderAngleDeg: mix(prev.shoulderAngleDeg, next.shoulderAngleDeg, a),
    shoulderTiltSignedDeg: mixOptional(prev.shoulderTiltSignedDeg, next.shoulderTiltSignedDeg, a),
    headTiltSignedDeg: mixOptional(prev.headTiltSignedDeg, next.headTiltSignedDeg, a),
    neckVerticalRatio: mix(prev.neckVerticalRatio, next.neckVerticalRatio, a),
    side: mixSide(prev.side, next.side, a),
  };
}

export function smoothScalar(prev: number | undefined, next: number | undefined, dt: number, tauSeconds: number = 0.4): number | undefined {
  if (next === undefined) return undefined;
  if (prev === undefined) return next;
  return mix(prev, next, emaAlpha(dt, tauSeconds));
}
