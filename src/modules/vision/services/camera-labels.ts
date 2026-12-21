import type { CameraFacing } from './camera-constraints.ts';
import { DEFAULT_LOCALE, type Locale } from '../../i18n/types.ts';

export type CameraKind = 'front' | 'back-main' | 'back-wide' | 'back-tele' | 'virtual' | 'other';

export interface CameraOption {
  deviceId: string;
  name: string;
  kind: CameraKind;
  facing?: CameraFacing;
  note?: string;
}

const ANDROID_LABEL = /camera2? (\d+), facing (front|back)/i;

/**
 * Turns raw device labels (Android "camera2 2, facing back", iOS "Back Ultra Wide Camera")
 * into names a student can pick from. Virtual multi-lens cameras are dropped.
 */
export function listCameraOptions(
  devices: { deviceId: string; label: string }[],
  locale: Locale = DEFAULT_LOCALE
): CameraOption[] {
  const en = locale === 'en';
  const wideNote = en
    ? 'Edge distortion — sit near the center of the frame'
    : 'Ảnh méo ở rìa — ngồi giữa khung hình';
  const options: CameraOption[] = [];
  const androidCount = { front: 0, back: 0 };

  devices.forEach((device, i) => {
    const label = device.label.trim();
    if (!label) {
      options.push({ deviceId: device.deviceId, name: `Camera ${i + 1}`, kind: 'other' });
      return;
    }

    const android = ANDROID_LABEL.exec(label);
    if (android) {
      const side = android[2].toLowerCase() as 'front' | 'back';
      const n = ++androidCount[side];
      options.push(
        side === 'front'
          ? {
              deviceId: device.deviceId,
              name: n === 1 ? (en ? 'Front camera' : 'Camera trước') : en ? `Front camera ${n}` : `Camera trước ${n}`,
              kind: 'front',
              facing: 'user',
            }
          : {
              deviceId: device.deviceId,
              name: en ? `Back camera ${n}` : `Camera sau ${n}`,
              kind: 'other',
              facing: 'environment',
            }
      );
      return;
    }

    const l = label.toLowerCase();
    if (/\b(dual|triple)\b|desk view/.test(l)) return;
    if (/ultra ?wide|siêu rộng/.test(l)) {
      options.push({
        deviceId: device.deviceId,
        name: en ? 'Back camera – ultra wide' : 'Camera sau – góc rộng',
        kind: 'back-wide',
        facing: 'environment',
        note: wideNote,
      });
    } else if (/telephoto|\btele\b/.test(l)) {
      options.push({
        deviceId: device.deviceId,
        name: en ? 'Back camera – tele' : 'Camera sau – tele',
        kind: 'back-tele',
        facing: 'environment',
      });
    } else if (/\bback\b|mặt sau/.test(l)) {
      options.push({
        deviceId: device.deviceId,
        name: en ? 'Back camera – main' : 'Camera sau – chính',
        kind: 'back-main',
        facing: 'environment',
      });
    } else if (/\bfront\b|trước/.test(l)) {
      options.push({
        deviceId: device.deviceId,
        name: en ? 'Front camera' : 'Camera trước',
        kind: 'front',
        facing: 'user',
      });
    } else {
      options.push({ deviceId: device.deviceId, name: label, kind: 'other' });
    }
  });
  return options;
}
