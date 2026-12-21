import type { PostureThresholds } from '../types/posture.types.ts';
import { DEFAULT_LOCALE, type Locale } from '../../i18n/types.ts';

/**
 * Where every default threshold comes from. Full references with links:
 * docs/references/nguon-khoa-hoc.html
 *
 * - 'standard': taken from a published assessment method or guideline.
 * - 'engineering': chosen by the team (no medical standard exists); must be tuned by experiment.
 */
export interface ThresholdSource {
  basis: 'standard' | 'engineering';
  note: string;
}

export const DEFAULT_THRESHOLDS: PostureThresholds = {
  maxShoulderAngle: 8,
  maxHeadTiltDeg: 10,
  minHeadHeightPct: 85,
  maxNeckFlexionDeg: 20,
  maxTrunkFlexionDeg: 20,
  maxProximityRatio: 125,
};

export const THRESHOLD_SOURCES: Record<keyof PostureThresholds, ThresholdSource> = {
  maxNeckFlexionDeg: {
    basis: 'standard',
    note: 'RULA (McAtamney & Corlett, 1993): cổ cúi trên 20° là mức điểm cao nhất của tư thế cúi (3 điểm).',
  },
  maxTrunkFlexionDeg: {
    basis: 'standard',
    note: 'RULA/REBA: thân gập 0–20° và 20–60° là hai mức điểm khác nhau; mốc 20° lấy từ thang này.',
  },
  maxProximityRatio: {
    basis: 'engineering',
    note: 'Cúi sát vở: tỉ lệ cỡ mặt so với lúc hiệu chuẩn (theo mống mắt, hoặc cỡ vai khi chưa có). Theo mô hình camera lỗ kim, 125% nghĩa là còn 1/1,25 = 80% khoảng cách lúc ngồi thẳng. Camera đo khoảng cách tới điện thoại chứ không phải tới vở nên chỉ so sánh với lúc hiệu chuẩn. Các nghiên cứu cận thị học đường (Gajjar & Ostrin 2022, PMID 34622560; Ip và cs. 2008, PMID 18579757, số liệu bảng hỏi) chỉ nêu mối liên quan với đọc gần dưới 30 cm, không có chuẩn nào cho khoảng cách tương đối: nhóm tự chọn, cần thực nghiệm.',
  },
  maxShoulderAngle: {
    basis: 'engineering',
    note: 'Không có chuẩn y khoa về số độ lệch vai khi ngồi. RULA chỉ cộng điểm khi nghiêng người sang bên, không nêu số độ.',
  },
  maxHeadTiltDeg: {
    basis: 'engineering',
    note: 'RULA cộng 1 điểm khi đầu nghiêng sang bên nhưng không nêu số độ; 10° là mốc nhóm chọn để vượt nhiễu đo.',
  },
  minHeadHeightPct: {
    basis: 'engineering',
    note: 'Camera chính diện không đổi được sang độ cúi (thiếu chiều sâu). Mốc 85% cần hiệu chỉnh bằng thí nghiệm; muốn đo theo độ, đặt camera nghiêng.',
  },
};

export const THRESHOLD_SOURCE_NOTES_EN: Record<keyof PostureThresholds, string> = {
  maxNeckFlexionDeg:
    'RULA (McAtamney & Corlett, 1993): neck flexion above 20° is the highest flexion band (score 3).',
  maxTrunkFlexionDeg:
    'RULA/REBA: trunk flexion of 0–20° and 20–60° are separate score bands; 20° comes from that scale.',
  maxProximityRatio:
    'Too close to book: face size relative to calibration (iris ratio, or shoulder width if unavailable). Under the pinhole model, 125% equals 1/1.25 = 80% of the upright distance. The camera measures head-to-device distance rather than head-to-book, so only change from calibration counts. Myopia studies (Gajjar & Ostrin 2022, PMID 34622560; Ip et al. 2008, PMID 18579757) associate near work under 30 cm with risk, with no standard for relative ratio: group-chosen and requires testing.',
  maxShoulderAngle:
    'No medical degree threshold exists for seated shoulder tilt. RULA adds a point for side bending without specifying degrees.',
  maxHeadTiltDeg:
    'RULA adds 1 point for sideways head tilt without specifying degrees; 10° is a group-chosen margin above sensor noise.',
  minHeadHeightPct:
    'A front camera lacks depth so it cannot convert head drop to flexion degrees. 85% is experimental; use side view for angles.',
};

export function getThresholdSourceNote(key: keyof PostureThresholds, locale: Locale = DEFAULT_LOCALE): string {
  return locale === 'en' ? THRESHOLD_SOURCE_NOTES_EN[key] : THRESHOLD_SOURCES[key].note;
}

/**
 * Limits used by the guided calibration (values in DEFAULT_CALIBRATION_CONFIG,
 * calibration-guide.ts). None comes from a standard: all are group-chosen and must be
 * checked by experiment with real students and phones.
 */
export type CalibrationLimitKey = 'maxRollDeg' | 'maxUprightNeckDeg' | 'maxUprightTrunkDeg' | 'countdownSeconds';

export const CALIBRATION_SOURCES: Record<CalibrationLimitKey, ThresholdSource> = {
  maxRollDeg: {
    basis: 'engineering',
    note: 'Ngưỡng kỹ thuật (nhóm tự chọn, cần thực nghiệm): máy nghiêng 3° chỉ làm đường vai đo được lệch khoảng 3°, nhỏ hơn nhiều so với mốc 8° của lời khuyên lệch vai, và dễ đạt được khi dựa điện thoại vào sách hoặc hộp bút.',
  },
  maxUprightNeckDeg: {
    basis: 'engineering',
    note: 'Ngưỡng kỹ thuật (nhóm tự chọn, cần thực nghiệm): góc bên hông là đường vai → tai so với phương thẳng đứng trên ảnh 2D, đã gồm cả độ ngả của thân; KHÔNG phải góc cúi cổ so với thân của RULA nên không so trực tiếp với các mốc RULA. 30° là mức "rõ ràng đang cúi", chừa chỗ cho việc nhìn xuống vở khi vẫn ngồi thẳng; khi ghi vượt mức này thì không nhận làm tư thế chuẩn.',
  },
  maxUprightTrunkDeg: {
    basis: 'engineering',
    note: 'Ngưỡng kỹ thuật (nhóm tự chọn, cần thực nghiệm): đường hông → vai so với phương thẳng đứng trên ảnh 2D. 20° mượn biên của mức thân gập 0–20° trong RULA (McAtamney & Corlett, 1993) làm mức "rõ ràng đang gập lưng", không phải ngưỡng ngồi thẳng đã được kiểm chứng.',
  },
  countdownSeconds: {
    basis: 'engineering',
    note: 'Ngưỡng kỹ thuật (nhóm tự chọn, cần thực nghiệm): câu hướng dẫn calib-start.mp3 dài khoảng 5,4 giây; đếm ngược 7 giây để câu nói không bị cắt, tiếng bíp đếm chỉ bắt đầu từ giây thứ 5, và em có thời gian đặt máy, về chỗ, ngồi xuống.',
  },
};

/**
 * RULA neck posture score from flexion relative to the upright head (McAtamney & Corlett, 1993):
 * 0-10 deg = 1, 10-20 deg = 2, > 20 deg = 3, any extension = 4.
 * Extension is only counted beyond a small margin so measurement noise around 0 is not scored as 4.
 */
export const EXTENSION_NOISE_MARGIN_DEG = 5;

export function rulaNeckScore(flexionDeg: number): 1 | 2 | 3 | 4 {
  if (flexionDeg < -EXTENSION_NOISE_MARGIN_DEG) return 4;
  if (flexionDeg <= 10) return 1;
  if (flexionDeg <= 20) return 2;
  return 3;
}

export const RULA_NECK_LABELS: Record<1 | 2 | 3 | 4, string> = {
  1: 'Cúi 0–10° (RULA 1)',
  2: 'Cúi 10–20° (RULA 2)',
  3: 'Cúi trên 20° (RULA 3)',
  4: 'Ngửa cổ (RULA 4)',
};

export const RULA_NECK_LABELS_EN: Record<1 | 2 | 3 | 4, string> = {
  1: 'Flexion 0–10° (RULA 1)',
  2: 'Flexion 10–20° (RULA 2)',
  3: 'Flexion > 20° (RULA 3)',
  4: 'Neck extension (RULA 4)',
};

export function getRulaNeckLabel(score: 1 | 2 | 3 | 4, locale: Locale = DEFAULT_LOCALE): string {
  return locale === 'en' ? RULA_NECK_LABELS_EN[score] : RULA_NECK_LABELS[score];
}

/**
 * Hysteresis: once a flag is on, the value must come back past the threshold by `margin`
 * before it turns off, so a measurement hovering at the threshold does not flicker.
 */
export function exceedsAbove(value: number, threshold: number, wasOn: boolean, margin: number): boolean {
  return wasOn ? value > threshold - margin : value > threshold;
}

export function exceedsBelow(value: number, threshold: number, wasOn: boolean, margin: number): boolean {
  return wasOn ? value < threshold + margin : value < threshold;
}

export const HYSTERESIS = {
  angleDeg: 2,
  pct: 3,
  cm: 3,
};
