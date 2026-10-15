import type { AnnotatedPose } from '../types/vision.types.ts';

export const UPPER_BODY_CONNECTIONS = [
  { start: 11, end: 12 }, // Shoulders
  { start: 11, end: 13 },
  { start: 13, end: 15 }, // Left Arm
  { start: 12, end: 14 },
  { start: 14, end: 16 }, // Right Arm
  { start: 11, end: 23 },
  { start: 12, end: 24 }, // Torso
  { start: 23, end: 24 },
  { start: 0, end: 11 },
  { start: 0, end: 12 }, // Head to Shoulders
];

export interface RenderOptions {
  isMirrored: boolean;
  showBoundingBoxes?: boolean;
}

export class CanvasRenderer {
  /**
   * Draws raw video and overlays skeleton landmarks and bounding boxes.
   */
  static renderFrame(
    ctx: CanvasRenderingContext2D,
    video: HTMLVideoElement,
    poses: AnnotatedPose[],
    options: RenderOptions
  ): void {
    const W = ctx.canvas.width;
    const H = ctx.canvas.height;

    ctx.save();
    ctx.clearRect(0, 0, W, H);

    // 1. Draw camera feed (mirrored if needed)
    if (options.isMirrored) {
      ctx.translate(W, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, W, H);
    ctx.restore();

    // 2. Coordinate conversion helper respecting mirror state
    const toX = (normX: number) => (options.isMirrored ? 1 - normX : normX) * W;
    const toY = (normY: number) => normY * H;

    // 3. Render each detected person
    for (const item of poses) {
      const color = item.isViolating ? '#f43f5e' : item.isWarning ? '#f59e0b' : '#10b981';
      const lm = item.landmarks;

      // Draw connections
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      for (const conn of UPPER_BODY_CONNECTIONS) {
        const p1 = lm[conn.start];
        const p2 = lm[conn.end];
        if (
          p1 &&
          p2 &&
          (p1.visibility === undefined || p1.visibility > 0.35) &&
          (p2.visibility === undefined || p2.visibility > 0.35)
        ) {
          ctx.beginPath();
          ctx.moveTo(toX(p1.x), toY(p1.y));
          ctx.lineTo(toX(p2.x), toY(p2.y));
          ctx.stroke();
        }
      }

      // Draw key landmark joints (Nose, Ears, Shoulders)
      for (const idx of [0, 7, 8, 11, 12]) {
        const pt = lm[idx];
        if (pt) {
          ctx.fillStyle = '#ffffff';
          ctx.strokeStyle = color;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(toX(pt.x), toY(pt.y), 4.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }

      // Draw bounding box & Vietnamese label tag
      if (options.showBoundingBoxes || item.isViolating) {
        const b = item.metrics.box;
        const x1 = toX(b.minX);
        const x2 = toX(b.maxX);
        const boxLeft = Math.min(x1, x2);
        const boxWidth = Math.abs(x2 - x1);
        const boxTop = toY(b.minY);
        const boxHeight = toY(b.maxY) - boxTop;

        ctx.strokeStyle = color;
        ctx.lineWidth = item.isViolating ? 3 : 2;
        ctx.strokeRect(boxLeft, boxTop, boxWidth, boxHeight);

        // Tag background
        ctx.font = 'bold 12px Inter, sans-serif';
        const labelText = item.label || 'Học sinh';
        const textWidth = ctx.measureText(labelText).width;
        const tagY = Math.max(22, boxTop);

        ctx.fillStyle = color;
        ctx.fillRect(boxLeft, tagY - 20, textWidth + 12, 20);

        // Tag text
        ctx.fillStyle = '#ffffff';
        ctx.fillText(labelText, boxLeft + 6, tagY - 5);
      }
    }
  }
}
