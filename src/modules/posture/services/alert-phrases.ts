import type { ViolationKind } from '../types/posture.types.ts';
import { DEFAULT_LOCALE, formatStudentId, intlLocale, type Locale } from '../../i18n/index.ts';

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

export interface AlertPhrase {
  label: string;
  text: string;
}

/**
 * Voice alert catalogue. Each key maps to an optional pre-recorded file
 * public/audio/<key>.mp3 (vi) or public/audio/en/<key>.mp3 (en); the text
 * is spoken by the browser when the file is missing.
 */
export const ALERT_PHRASES_BY_LOCALE: Record<Locale, Record<AlertClipKey, AlertPhrase>> = {
  vi: {
    close: { label: 'Cúi sát vở', text: 'Cúi sát vở quá rồi, ngẩng đầu lên nhé' },
    tilt: { label: 'Lệch vai / nghiêng đầu', text: 'Ngồi cân hai vai lại nhé' },
    slouch: { label: 'Cúi đầu / gập người', text: 'Ngồi thẳng lưng lên nhé' },
    generic: { label: 'Nhắc chung', text: 'Ngồi thẳng lưng lên nhé' },
    classroom: { label: 'Nhắc cả lớp', text: 'Các em chú ý tư thế ngồi nhé' },
    'good-job': { label: 'Khen khi sửa đúng', text: 'Tốt lắm, giữ tư thế này nhé' },
    'calib-start': {
      label: 'Bắt đầu hiệu chuẩn',
      text: 'Về chỗ ngồi, ngồi thẳng lưng, nhìn vào vở. Bắt đầu sau bảy giây',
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
  },
  en: {
    close: { label: 'Too close', text: "You're too close to your book. Please lift your head up." },
    tilt: { label: 'Uneven shoulders', text: 'Please keep your shoulders level.' },
    slouch: { label: 'Slouching / leaning', text: 'Please sit up straight.' },
    generic: { label: 'General reminder', text: 'Please adjust your sitting posture.' },
    classroom: { label: 'Class reminder', text: 'Class, please check your sitting posture.' },
    'good-job': { label: 'Praise on correction', text: 'Great job! Keep this posture.' },
    'calib-start': {
      label: 'Start calibration',
      text: 'Sit up straight and look at your notebook. Starting in seven seconds.',
    },
    'calib-done': { label: 'Calibration done', text: 'Your upright posture has been saved.' },
    'calib-retry': {
      label: 'Retry calibration',
      text: "I can't see you clearly. Please sit in the center and try again.",
    },
    'calib-moving': { label: 'Calibration: moving', text: 'You moved too much. Sit still and try again.' },
    'calib-too-close': { label: 'Calibration: too close', text: "You're too close. Please move back a little." },
    'calib-too-far': { label: 'Calibration: too far', text: "You're too far. Please move a little closer." },
    'calib-center': { label: 'Calibration: center', text: 'Please move to the center of the frame.' },
    'calib-level': { label: 'Calibration: level phone', text: 'Please stand your phone upright.' },
    'calib-hold': { label: 'Calibration: hold still', text: 'Hold still for three seconds.' },
    'calib-sit-up': {
      label: 'Calibration: sit up',
      text: "You're leaning forward. Sit up straight and try again.",
    },
  },
};

export const ALERT_PHRASES = ALERT_PHRASES_BY_LOCALE.vi;

export function getAlertPhrases(locale: Locale = DEFAULT_LOCALE): Record<AlertClipKey, AlertPhrase> {
  return ALERT_PHRASES_BY_LOCALE[locale];
}

export const ALERT_CLIP_KEYS = Object.keys(ALERT_PHRASES) as AlertClipKey[];

export function alertClipUrl(key: AlertClipKey, locale: Locale = DEFAULT_LOCALE): string {
  return locale === 'en' ? `/audio/en/${key}.mp3` : `/audio/${key}.mp3`;
}

/**
 * Chooses which clip to play for the current violation.
 * Personal mode speaks the first violation kind; classroom names the student when using TTS.
 */
export function pickAlertClip(
  mode: 'personal' | 'classroom',
  kinds: ViolationKind[],
  studentId?: string,
  locale: Locale = DEFAULT_LOCALE
): { clip: AlertClipKey; text: string } {
  const phrases = getAlertPhrases(locale);
  if (mode === 'classroom') {
    const displayId = studentId ? formatStudentId(studentId, locale) : undefined;
    return {
      clip: 'classroom',
      text: displayId
        ? locale === 'en'
          ? `Please check ${displayId}'s sitting posture.`
          : `Chú ý tư thế ngồi của ${displayId}`
        : phrases.classroom.text,
    };
  }
  const clip: AlertClipKey = kinds[0] ?? 'generic';
  return { clip, text: phrases[clip].text };
}

export const VIOLATION_LABELS_BY_LOCALE: Record<Locale, Record<ViolationKind, string>> = {
  vi: {
    close: 'Cúi sát vở',
    tilt: 'Lệch vai / nghiêng đầu',
    slouch: 'Cúi đầu / gập người',
  },
  en: {
    close: 'Too close',
    tilt: 'Uneven shoulders / head tilt',
    slouch: 'Slouching / leaning forward',
  },
};

export const VIOLATION_LABELS = VIOLATION_LABELS_BY_LOCALE.vi;

export function getViolationLabel(kind: ViolationKind, locale: Locale = DEFAULT_LOCALE): string {
  return VIOLATION_LABELS_BY_LOCALE[locale][kind];
}

export { intlLocale };
