import test from 'node:test';
import assert from 'node:assert/strict';
import { describeStatus } from '../src/components/live/status-text.ts';
import { EMPTY_EVALUATION } from '../src/modules/posture/services/posture-evaluator-core.ts';
import type { EvaluationResult } from '../src/modules/posture/types/posture.types.ts';
import type { AnnotatedPose } from '../src/modules/vision/types/vision.types.ts';

// The status text only checks whether someone is in frame, not the pose itself
const someone = [{} as AnnotatedPose];

const base = {
  mode: 'personal' as const,
  view: 'front' as const,
  isCalibrated: true,
  isPaused: false,
  isCalibrating: false,
};

function result(patch: Partial<EvaluationResult>): EvaluationResult {
  return { ...EMPTY_EVALUATION, annotatedPoses: someone, ...patch };
}

test('nobody in frame is idle and says so', () => {
  const s = describeStatus({ ...base, evalResult: EMPTY_EVALUATION });
  assert.equal(s.tone, 'idle');
  assert.match(s.title, /CHƯA THẤY/);

  const classroom = describeStatus({ ...base, mode: 'classroom', evalResult: EMPTY_EVALUATION });
  assert.equal(classroom.tone, 'idle');
  assert.match(classroom.title, /CHƯA THẤY/);
});

test('a confirmed personal violation is danger and names the reason', () => {
  const s = describeStatus({
    ...base,
    evalResult: result({ hasViolation: true, isConfirmedViolation: true, reasons: ['Cúi sát vở'] }),
  });
  assert.equal(s.tone, 'danger');
  assert.match(s.detail, /Cúi sát vở/);
});

test('a confirmed classroom violation counts the students', () => {
  const s = describeStatus({
    ...base,
    mode: 'classroom',
    evalResult: result({ hasViolation: true, isConfirmedViolation: true, violatingStudents: ['HS #1', 'HS #2'] }),
  });
  assert.equal(s.tone, 'danger');
  assert.match(s.title, /2 HỌC SINH/);
});

test('a deviation not yet confirmed is a warning', () => {
  const s = describeStatus({ ...base, evalResult: result({ hasViolation: true, reasons: ['Lệch vai'] }) });
  assert.equal(s.tone, 'warn');
  assert.match(s.detail, /Lệch vai/);
});

test('personal mode without calibration asks to calibrate', () => {
  const s = describeStatus({ ...base, isCalibrated: false, evalResult: result({}) });
  assert.equal(s.tone, 'setup');
  assert.match(s.title, /HIỆU CHUẨN/);

  // The classroom does not need a personal calibration
  const classroom = describeStatus({ ...base, mode: 'classroom', isCalibrated: false, evalResult: result({}) });
  assert.equal(classroom.tone, 'ok');
});

test('pausing wins over everything else', () => {
  const s = describeStatus({
    ...base,
    isPaused: true,
    evalResult: result({ hasViolation: true, isConfirmedViolation: true, reasons: ['Cúi sát vở'] }),
  });
  assert.equal(s.tone, 'idle');
  assert.equal(s.title, 'Đang tạm dừng');
});

test('a good posture is ok', () => {
  const s = describeStatus({ ...base, evalResult: result({}) });
  assert.equal(s.tone, 'ok');
  assert.match(s.title, /TƯ THẾ CHUẨN/);
});

test('a confirmed violation without reasons still says what to do', () => {
  const s = describeStatus({ ...base, evalResult: result({ hasViolation: true, isConfirmedViolation: true }) });
  assert.equal(s.tone, 'danger');
  assert.equal(s.detail, 'Hãy chỉnh lại tư thế ngồi!');
});

test('the side camera setup hint talks about neck and trunk angles', () => {
  const s = describeStatus({ ...base, view: 'side', isCalibrated: false, evalResult: result({}) });
  assert.equal(s.tone, 'setup');
  assert.match(s.detail, /góc cúi cổ và gập người/);
});

test('during calibration the status only points at the on-screen guidance', () => {
  // The evaluator returns an empty result while calibrating: no "not calibrated" or "nobody here" message
  for (const evalResult of [EMPTY_EVALUATION, result({})]) {
    for (const isCalibrated of [false, true]) {
      const s = describeStatus({ ...base, isCalibrating: true, isCalibrated, evalResult });
      assert.equal(s.tone, 'setup');
      assert.equal(s.title, 'ĐANG HIỆU CHUẨN');
      assert.equal(s.detail, 'Làm theo hướng dẫn trên màn hình');
    }
  }
});

test('English status descriptions match every state', () => {
  assert.equal(describeStatus({ ...base, isPaused: true, evalResult: EMPTY_EVALUATION }, 'en').title, 'Paused');
  assert.equal(
    describeStatus({ ...base, isCalibrating: true, evalResult: EMPTY_EVALUATION }, 'en').title,
    'CALIBRATING'
  );
  assert.equal(describeStatus({ ...base, evalResult: EMPTY_EVALUATION }, 'en').title, 'NO STUDENT DETECTED');
  assert.match(
    describeStatus(
      {
        ...base,
        mode: 'classroom',
        evalResult: result({ hasViolation: true, isConfirmedViolation: true, violatingStudents: ['HS #1', 'HS #2'] }),
      },
      'en'
    ).title,
    /2 STUDENTS/
  );
  assert.equal(describeStatus({ ...base, isCalibrated: false, evalResult: result({}) }, 'en').title, 'NOT CALIBRATED');
  assert.equal(describeStatus({ ...base, evalResult: result({}) }, 'en').title, 'GOOD POSTURE');
});
