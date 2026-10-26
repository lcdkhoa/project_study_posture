import { sortStudentsLeftToRight } from '../../vision/services/pose-analyzer.ts';
import type { DetectedPose, AnnotatedPose } from '../../vision/types/vision.types.ts';
import type {
  PostureBaseline,
  PostureThresholds,
  EvaluationResult,
  ViolationKind,
  AlertEvent,
} from '../types/posture.types.ts';

export const EMPTY_EVALUATION: EvaluationResult = {
  annotatedPoses: [],
  hasViolation: false,
  isConfirmedViolation: false,
  violationDuration: 0,
  reasons: [],
  violatingStudents: [],
  violationKinds: [],
  newAlerts: [],
};

/**
 * True only on the frame where the violation timer crosses the delay threshold,
 * so each continuous violation episode counts as exactly one alert.
 */
export function isAlertRisingEdge(previousDuration: number, newDuration: number, delaySeconds: number): boolean {
  return newDuration >= delaySeconds && previousDuration < delaySeconds;
}

/**
 * Picks the closest (largest) person in frame.
 */
export function pickPrimaryPose(poseList: DetectedPose[]): DetectedPose | undefined {
  return [...poseList].sort((a, b) => b.metrics.shoulderWidth - a.metrics.shoulderWidth)[0];
}

/**
 * Pure function to evaluate single-student personal posture.
 */
export function evaluatePersonalPosture(
  poseList: DetectedPose[],
  dt: number,
  currentBadDuration: number,
  baseline: PostureBaseline,
  thresholds: PostureThresholds,
  delaySeconds: number
): EvaluationResult {
  const primary = pickPrimaryPose(poseList);
  if (!primary) {
    return { ...EMPTY_EVALUATION, reasons: ['Không thấy rõ học sinh trong khung hình'] };
  }

  const m = primary.metrics;

  const proximityPct = Math.round((m.shoulderWidth / baseline.shoulderWidth) * 100);
  const neckPct = Math.round((m.neckVerticalRatio / baseline.neckVerticalRatio) * 100);
  // Tilt relative to the calibrated sitting-straight angle cancels a laptop/camera that is not level
  const signedTilt = m.shoulderTiltSignedDeg ?? m.shoulderAngleDeg;
  const tiltDeg = Math.abs(signedTilt - (baseline.tiltOffsetDeg ?? 0));

  const isTilted = tiltDeg > thresholds.maxShoulderAngle;
  const isTooClose = proximityPct > thresholds.maxProximityRatio;
  const isSlouching = neckPct < thresholds.minNeckRatio;

  const hasViolation = isTilted || isTooClose || isSlouching;
  const reasons: string[] = [];
  const kinds: ViolationKind[] = [];
  if (isTooClose) {
    reasons.push('Ngồi quá gần');
    kinds.push('close');
  }
  if (isTilted) {
    reasons.push('Lệch vai');
    kinds.push('tilt');
  }
  if (isSlouching) {
    reasons.push('Cúi gục cổ');
    kinds.push('slouch');
  }

  const newDuration = hasViolation ? currentBadDuration + dt : 0;
  const isConfirmedViolation = hasViolation && newDuration >= delaySeconds;
  const newAlerts: AlertEvent[] = isAlertRisingEdge(currentBadDuration, newDuration, delaySeconds)
    ? [{ kinds }]
    : [];

  const annotated: AnnotatedPose = {
    ...primary,
    isViolating: isConfirmedViolation,
    isWarning: hasViolation && !isConfirmedViolation,
    label: isConfirmedViolation ? 'SAI TƯ THẾ!' : (hasViolation ? 'Đang lệch' : 'Chuẩn'),
    reasons,
  };

  return {
    annotatedPoses: [annotated],
    hasViolation,
    isConfirmedViolation,
    violationDuration: newDuration,
    reasons,
    violatingStudents: isConfirmedViolation ? ['Bạn'] : [],
    violationKinds: kinds,
    newAlerts,
    telemetry: {
      shoulderAngleDeg: tiltDeg,
      proximityPct,
      neckPct,
      isTilted,
      isTooClose,
      isSlouching,
    },
  };
}

/**
 * Pure function to evaluate multiple students in Classroom Mode.
 * Mutates studentTimers: updates timers of students in frame and drops the rest.
 */
export function evaluateClassroomPosture(
  poseList: DetectedPose[],
  dt: number,
  studentTimers: Record<string, number>,
  thresholds: PostureThresholds,
  delaySeconds: number,
  isMirrored: boolean,
  standardClassroomNeckRatio: number = 0.54
): EvaluationResult {
  if (poseList.length === 0) {
    for (const key of Object.keys(studentTimers)) delete studentTimers[key];
    return { ...EMPTY_EVALUATION, reasons: ['Không phát hiện học sinh trong khung hình'] };
  }

  // Sort students from left to right on screen
  const sorted = sortStudentsLeftToRight(poseList, isMirrored);

  let hasAnyViolation = false;
  let isAnyConfirmed = false;
  const violatingStudentNames: string[] = [];
  const annotatedPoses: AnnotatedPose[] = [];
  const presentKinds = new Set<ViolationKind>();
  const newAlerts: AlertEvent[] = [];
  const seenIds = new Set<string>();

  sorted.forEach((student, idx) => {
    const studentId = `HS #${idx + 1}`;
    seenIds.add(studentId);
    const m = student.metrics;

    const neckPct = Math.round((m.neckVerticalRatio / standardClassroomNeckRatio) * 100);
    const tiltDeg = m.shoulderAngleDeg;

    const isSlouching = neckPct < thresholds.minNeckRatio;
    const isTilted = tiltDeg > thresholds.maxShoulderAngle;
    const hasIssue = isSlouching || isTilted;

    const currentDuration = studentTimers[studentId] || 0;
    const newDuration = hasIssue ? currentDuration + dt : 0;
    studentTimers[studentId] = newDuration;

    const isConfirmed = hasIssue && newDuration >= delaySeconds;

    const issueReasons: string[] = [];
    const kinds: ViolationKind[] = [];
    if (isSlouching) {
      issueReasons.push('Gù/Cúi gục');
      kinds.push('slouch');
    }
    if (isTilted) {
      issueReasons.push('Vẹo vai');
      kinds.push('tilt');
    }
    kinds.forEach((k) => presentKinds.add(k));

    if (hasIssue) hasAnyViolation = true;
    if (isConfirmed) {
      isAnyConfirmed = true;
      violatingStudentNames.push(`${studentId} (${issueReasons.join(', ')})`);
    }
    if (isAlertRisingEdge(currentDuration, newDuration, delaySeconds)) {
      newAlerts.push({ studentId, kinds });
    }

    annotatedPoses.push({
      ...student,
      isViolating: isConfirmed,
      isWarning: hasIssue && !isConfirmed,
      label: isConfirmed
        ? `${studentId}: ${issueReasons.join(', ')}`
        : (hasIssue ? `${studentId}: Lệch (${newDuration.toFixed(1)}s)` : `${studentId}: OK`),
      studentId,
      reasons: issueReasons,
    });
  });

  // Students no longer in frame must not keep stale timers
  for (const key of Object.keys(studentTimers)) {
    if (!seenIds.has(key)) delete studentTimers[key];
  }

  return {
    annotatedPoses,
    hasViolation: hasAnyViolation,
    isConfirmedViolation: isAnyConfirmed,
    violationDuration: Math.max(0, ...Object.values(studentTimers)),
    reasons: violatingStudentNames,
    violatingStudents: violatingStudentNames,
    violationKinds: [...presentKinds],
    newAlerts,
  };
}
