import type { ViolationKind } from '../types/posture.types.ts';

export type AlertClipKey =
  | ViolationKind
  | 'generic'
  | 'classroom'
  | 'good-job'
  | 'calib-start'
  | 'calib-done'
  | 'calib-retry'
  | 'calib-moving'
  | 'calib-too-close'
  | 'calib-too-far'
  | 'calib-center'
  | 'calib-level'
  | 'calib-hold'
  | 'calib-sit-up';

/**
 * Voice alert catalogue. Each key maps to an optional pre-recorded file
 * public/audio/<key>.mp3; the text is spoken by the browser when the file is missing.
 */
export const ALERT_PHRASES: Record<AlertClipKey, { label: string; text: string }> = {
  close: { label: 'Cúi sát vở', text: 'Cúi sát vở quá rồi, ngẩng đầu lên nhé' },
  tilt: { label: 'Lệch vai / nghiêng đầu', text: 'Ngồi cân hai vai lại nhé' },
  slouch: { label: 'Cúi đầu / gập người', text: 'Ngồi thẳng lưng lên nhé' },
  generic: { label: 'Nhắc chung', text: 'Ngồi thẳng lưng lên nhé' },
  classroom: { label: 'Nhắc cả lớp', text: 'Các em chú ý tư thế ngồi nhé' },
  'good-job': { label: 'Khen khi sửa đúng', text: 'Tốt lắm, giữ tư thế này nhé' },
  'calib-start': {
    label: 'Bắt đầu hiệu chuẩn',
    text: 'Về chỗ ngồi, ngồi thẳng lưng, nhìn vào vở. Bắt đầu sau năm giây',
  },
  'calib-done': { label: 'Hiệu chuẩn xong', text: 'Đã ghi nhớ tư thế chuẩn của em' },
  'calib-retry': { label: 'Hiệu chuẩn lại', text: 'Chưa thấy rõ em, hãy ngồi vào giữa khung hình rồi thử lại' },
  'calib-moving': { label: 'Hiệu chuẩn: cử động', text: 'Em cử động nhiều quá, ngồi yên rồi thử lại nhé' },
  'calib-too-close': { label: 'Hiệu chuẩn: quá gần', text: 'Em ngồi gần quá, lùi ra xa camera một chút' },
  'calib-too-far': { label: 'Hiệu chuẩn: quá xa', text: 'Em ngồi xa quá, nhích lại gần camera hơn' },
  'calib-center': { label: 'Hiệu chuẩn: vào giữa', text: 'Em dịch vào giữa khung hình nhé' },
  'calib-level': { label: 'Hiệu chuẩn: dựng máy thẳng', text: 'Hãy dựng điện thoại thẳng đứng' },
  'calib-hold': { label: 'Hiệu chuẩn: giữ yên', text: 'Giữ yên ba giây' },
  'calib-sit-up': { label: 'Hiệu chuẩn: đang cúi', text: 'Em đang cúi, ngồi thẳng lưng lên rồi thử lại nhé' },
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
  close: 'Cúi sát vở',
  tilt: 'Lệch vai / nghiêng đầu',
  slouch: 'Cúi đầu / gập người',
};
