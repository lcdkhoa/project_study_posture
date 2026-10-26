import type { ViolationKind } from '../types/posture.types.ts';

export type AlertClipKey = ViolationKind | 'generic' | 'classroom';

/**
 * Voice alert catalogue. Each key maps to an optional pre-recorded file
 * public/audio/<key>.mp3; the text is spoken by the browser when the file is missing.
 */
export const ALERT_PHRASES: Record<AlertClipKey, { label: string; text: string }> = {
  close: { label: 'Ngồi quá gần', text: 'Em ngồi xa màn hình ra một chút nhé' },
  tilt: { label: 'Lệch vai', text: 'Em ngồi cân hai vai lại nhé' },
  slouch: { label: 'Cúi gục / gù', text: 'Em ngồi thẳng lưng lên nhé' },
  generic: { label: 'Nhắc chung', text: 'Vui lòng ngồi thẳng lưng lên' },
  classroom: { label: 'Nhắc cả lớp', text: 'Các em chú ý tư thế ngồi nhé' },
};

export const ALERT_CLIP_KEYS = Object.keys(ALERT_PHRASES) as AlertClipKey[];

export function alertClipUrl(key: AlertClipKey): string {
  return `/audio/${key}.mp3`;
}

/**
 * Chooses which clip to play for the current violation.
 * Personal mode speaks the first violation kind; classroom names the student when using TTS.
 */
export function pickAlertClip(
  mode: 'personal' | 'classroom',
  kinds: ViolationKind[],
  studentId?: string
): { clip: AlertClipKey; text: string } {
  if (mode === 'classroom') {
    return {
      clip: 'classroom',
      text: studentId ? `Chú ý tư thế ngồi của ${studentId}` : ALERT_PHRASES.classroom.text,
    };
  }
  const clip: AlertClipKey = kinds[0] ?? 'generic';
  return { clip, text: ALERT_PHRASES[clip].text };
}

export const VIOLATION_LABELS: Record<ViolationKind, string> = {
  close: 'Ngồi quá gần',
  tilt: 'Lệch vai',
  slouch: 'Gù/Cúi gục',
};
