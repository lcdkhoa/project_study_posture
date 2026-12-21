import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SETTINGS,
  SETTINGS_STORAGE_KEY,
  parseStoredSettings,
  sanitizeSettingsPatch,
  mergeSettings,
} from '../src/modules/settings/settings-schema.ts';

const baseline = {
  view: 'front',
  shoulderWidth: 0.33,
  neckVerticalRatio: 0.58,
  tiltOffsetDeg: -2.5,
  eyeDistanceCm: 58,
  calibratedAt: '2026-10-26T08:00:00.000Z',
};

test('storage key is versioned', () => {
  assert.equal(SETTINGS_STORAGE_KEY, 'posture-guard.settings.v1');
});

test('parseStoredSettings: missing or corrupt storage gives defaults', () => {
  assert.deepEqual(parseStoredSettings(null), DEFAULT_SETTINGS);
  assert.deepEqual(parseStoredSettings('{not json'), DEFAULT_SETTINGS);
  // Returns a copy, never the shared defaults object
  assert.notEqual(parseStoredSettings(null), DEFAULT_SETTINGS);
  assert.notEqual(parseStoredSettings(null).thresholds, DEFAULT_SETTINGS.thresholds);
});

test('parseStoredSettings: clamps out-of-range values and drops unknown keys', () => {
  const s = parseStoredSettings(JSON.stringify({ thresholds: { maxShoulderAngle: 999, bogus: 1 }, alertVolume: 7, hacker: true }));
  assert.equal(s.thresholds.maxShoulderAngle, 45);
  assert.equal(s.alertVolume, 1);
  assert.ok(!('bogus' in s.thresholds));
  assert.ok(!('hacker' in s));
});

test('parseStoredSettings: thresholds merge key by key with defaults', () => {
  const s = parseStoredSettings(JSON.stringify({ thresholds: { maxNeckFlexionDeg: 99 } }));
  assert.equal(s.thresholds.maxNeckFlexionDeg, 60);
  assert.equal(s.thresholds.maxShoulderAngle, DEFAULT_SETTINGS.thresholds.maxShoulderAngle);
});

test('personalBaselines: a partial baseline is ignored, a complete one kept per view', () => {
  const parse = (v: unknown) => parseStoredSettings(JSON.stringify({ personalBaselines: v })).personalBaselines;
  assert.deepEqual(parse({ front: { shoulderWidth: 0.5 } }), { front: null, side: null });
  const full = { ...baseline, cameraDeviceId: 'cam-1', levelChecked: true };
  assert.deepEqual(parse({ front: full }).front, full);
  // A side baseline without its angles is useless
  assert.equal(parse({ side: { ...baseline, view: 'side' } }).side, null);
  const side = { ...baseline, view: 'side', neckAngleDeg: 14, trunkAngleDeg: 3, cameraDeviceId: 'cam-2', levelChecked: false };
  assert.deepEqual(parse({ front: full, side }), { front: full, side });
  // A baseline filed under the wrong view is refused
  assert.equal(parse({ front: side }).front, null);
  // An oversized camera id is dropped, the rest kept
  assert.equal(parse({ front: { ...baseline, cameraDeviceId: 'x'.repeat(300) } }).front?.cameraDeviceId, undefined);
});

test('sanitizeSettingsPatch: { side: null } clears only the side baseline', () => {
  const patch = sanitizeSettingsPatch({ personalBaselines: { side: null } });
  assert.deepEqual(patch.personalBaselines, { side: null });
  const both = sanitizeSettingsPatch({ personalBaselines: { front: baseline } });
  assert.deepEqual(both.personalBaselines, { front: baseline });
});

test('parseStoredSettings: the old minEyeDistanceCm key is dropped', () => {
  const s = parseStoredSettings(JSON.stringify({ thresholds: { minEyeDistanceCm: 50, maxProximityRatio: 130 } }));
  assert.ok(!('minEyeDistanceCm' in s.thresholds));
  assert.equal(s.thresholds.maxProximityRatio, 130);
});

test('parseStoredSettings: the old largeView key is dropped', () => {
  const s = parseStoredSettings(JSON.stringify({ largeView: true, mirrorCamera: false }));
  assert.ok(!('largeView' in s));
  assert.equal(s.mirrorCamera, false);
});

test('sanitizeSettingsPatch: drops unknown keys and invalid values', () => {
  const patch = sanitizeSettingsPatch({ alertVolume: 7, hacked: true, cameraFacing: 'sideways', thresholds: { maxShoulderAngle: 'x' } });
  assert.equal(patch.alertVolume, 1);
  assert.ok(!('hacked' in patch));
  assert.ok(!('cameraFacing' in patch));
  assert.ok(!('maxShoulderAngle' in (patch.thresholds ?? {})));
});

test('sanitizeSettingsPatch: validates camera view, focal ratio and null baseline', () => {
  let patch = sanitizeSettingsPatch({ cameraView: 'side', cameraFocalRatios: { cam: 0.9 } });
  assert.equal(patch.cameraView, 'side');
  assert.deepEqual(patch.cameraFocalRatios, { cam: 0.9 });
  patch = sanitizeSettingsPatch({ cameraView: 'top', personalBaselines: { front: null } });
  assert.ok(!('cameraView' in patch));
  assert.deepEqual(patch.personalBaselines, { front: null });
});

test('mergeSettings: { side: null } keeps the front baseline and thresholds merge per key', () => {
  const sideBaseline = { ...baseline, view: 'side', neckAngleDeg: 1, trunkAngleDeg: 2 };
  const current = {
    ...DEFAULT_SETTINGS,
    personalBaselines: { front: baseline, side: sideBaseline },
  } as unknown as typeof DEFAULT_SETTINGS;
  const next = mergeSettings(current, {
    personalBaselines: { side: null },
    thresholds: { maxHeadTiltDeg: 12 } as typeof DEFAULT_SETTINGS.thresholds,
  });
  assert.deepEqual(next.personalBaselines.front, baseline);
  assert.equal(next.personalBaselines.side, null);
  assert.equal(next.thresholds.maxHeadTiltDeg, 12);
  assert.equal(next.thresholds.maxShoulderAngle, DEFAULT_SETTINGS.thresholds.maxShoulderAngle);
  // The input is not mutated
  assert.deepEqual(current.personalBaselines.side, sideBaseline);
});

test('sanitizeSettingsPatch: cameraFocalRatios clamps values, drops long keys, keeps at most 20 entries', () => {
  const many: Record<string, number> = {};
  for (let i = 0; i < 30; i++) many[`cam${i}`] = 1;
  const patch = sanitizeSettingsPatch({
    cameraFocalRatios: { a: 9, b: 'x', ['k'.repeat(257)]: 1, ...many },
    cameraFocalRatio: 0.9,
  });
  assert.equal(patch.cameraFocalRatios?.a, 5);
  assert.ok(!('b' in (patch.cameraFocalRatios ?? {})));
  assert.ok(!('k'.repeat(257) in (patch.cameraFocalRatios ?? {})));
  assert.equal(Object.keys(patch.cameraFocalRatios ?? {}).length, 20);
  assert.ok(!('cameraFocalRatio' in patch));
});

test('mergeSettings: a cameraFocalRatios patch replaces the whole map', () => {
  const current = { ...DEFAULT_SETTINGS, cameraFocalRatios: { a: 1 } };
  assert.deepEqual(mergeSettings(current, { cameraFocalRatios: { b: 2 } }).cameraFocalRatios, { b: 2 });
});

test('language setting defaults to vi, accepts en, and rejects invalid values', () => {
  assert.equal(DEFAULT_SETTINGS.language, 'vi');
  assert.equal(sanitizeSettingsPatch({ language: 'en' }).language, 'en');
  assert.equal(sanitizeSettingsPatch({ language: 'vi' }).language, 'vi');
  assert.ok(!('language' in sanitizeSettingsPatch({ language: 'fr' })));
  assert.ok(!('language' in sanitizeSettingsPatch({ language: 123 })));
  assert.equal(parseStoredSettings(JSON.stringify({ language: 'en' })).language, 'en');
  assert.equal(parseStoredSettings(JSON.stringify({ language: 'jp' })).language, 'vi');
  assert.equal(parseStoredSettings(null).language, 'vi');
});
