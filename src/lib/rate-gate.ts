/**
 * Returns a gate that opens on the first call, then at most once per `intervalMs`.
 * Used to throttle pose detection and React updates (phones overheat when both run every frame).
 */
export function createRateGate(intervalMs: number): (nowMs: number) => boolean {
  let lastOpenMs = -Infinity;
  return (nowMs: number) => {
    if (nowMs - lastOpenMs < intervalMs) return false;
    lastOpenMs = nowMs;
    return true;
  };
}

// engineering: about 15 detections per second is plenty for sitting posture and halves phone CPU/GPU load
export const DETECTION_INTERVAL_MS = 66;
// engineering: about 5 React commits per second keeps the page responsive; the video is not drawn by React
export const UI_INTERVAL_MS = 200;
