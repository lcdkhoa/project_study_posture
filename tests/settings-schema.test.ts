import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SETTINGS,
  SETTINGS_STORAGE_KEY,
  parseStoredSettings,
  sanitizeSettingsPatch,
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

test('parseStoredSettings: a partial baseline is ignored, a complete one kept', () => {
  assert.equal(parseStoredSettings(JSON.stringify({ personalBaseline: { shoulderWidth: 0.5 } })).personalBaseline, undefined);
  assert.deepEqual(parseStoredSettings(JSON.stringify({ personalBaseline: baseline })).personalBaseline, baseline);
  // A side baseline without its angles is useless
  assert.equal(parseStoredSettings(JSON.stringify({ personalBaseline: { ...baseline, view: 'side' } })).personalBaseline, undefined);
  const side = { ...baseline, view: 'side', neckAngleDeg: 14, trunkAngleDeg: 3 };
  assert.deepEqual(parseStoredSettings(JSON.stringify({ personalBaseline: side })).personalBaseline, side);
});

test('sanitizeSettingsPatch: drops unknown keys and invalid values', () => {
  const patch = sanitizeSettingsPatch({ alertVolume: 7, hacked: true, cameraFacing: 'sideways', thresholds: { maxShoulderAngle: 'x' } });
  assert.equal(patch.alertVolume, 1);
  assert.ok(!('hacked' in patch));
  assert.ok(!('cameraFacing' in patch));
  assert.ok(!('maxShoulderAngle' in (patch.thresholds ?? {})));
});

test('sanitizeSettingsPatch: validates camera view, focal ratio and null baseline', () => {
  let patch = sanitizeSettingsPatch({ cameraView: 'side', cameraFocalRatio: 0.9 });
  assert.equal(patch.cameraView, 'side');
  assert.equal(patch.cameraFocalRatio, 0.9);
  patch = sanitizeSettingsPatch({ cameraView: 'top', cameraFocalRatio: null, personalBaseline: null });
  assert.ok(!('cameraView' in patch));
  assert.equal(patch.cameraFocalRatio, null);
  assert.equal(patch.personalBaseline, null);
});
