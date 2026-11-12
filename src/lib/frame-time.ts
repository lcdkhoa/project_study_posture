/**
 * Seconds between two frame timestamps, clamped to [0, maxGapSeconds].
 * A tab hidden for a minute must not add a minute to the session clock.
 */
export function elapsedForFrame(prevMs: number, nowMs: number, maxGapSeconds: number = 0.5): number {
  const seconds = (nowMs - prevMs) / 1000;
  return Math.min(maxGapSeconds, Math.max(0, seconds));
}
