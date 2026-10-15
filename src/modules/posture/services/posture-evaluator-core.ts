import { sortStudentsLeftToRight } from '../../vision/services/pose-analyzer.ts';
import type { DetectedPose, AnnotatedPose } from '../../vision/types/vision.types.ts';
import type {
  PostureBaseline,
  PostureThresholds,
  EvaluationResult,
} from '../types/posture.types.ts';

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
  if (poseList.length === 0) {
    return {
      annotatedPoses: [],
      hasViolation: false,
      isConfirmedViolation: false,
      violationDuration: 0,
      reasons: ['Không thấy rõ học sinh trong khung hình'],
      violatingStudents: [],
    };
  }

  // Primary person is the closest/largest in frame
  const sorted = [...poseList].sort((a, b) => b.metrics.shoulderWidth - a.metrics.shoulderWidth);
  const primary = sorted[0];
  const m = primary.metrics;

  const proximityPct = Math.round((m.shoulderWidth / baseline.shoulderWidth) * 100);
  const neckPct = Math.round((m.neckVerticalRatio / baseline.neckVerticalRatio) * 100);
  const tiltDeg = m.shoulderAngleDeg;

  const isTilted = tiltDeg > thresholds.maxShoulderAngle;
  const isTooClose = proximityPct > thresholds.maxProximityRatio;
  const isSlouching = neckPct < thresholds.minNeckRatio;

  const hasViolation = isTilted || isTooClose || isSlouching;
  const reasons: string[] = [];
  if (isTooClose) reasons.push('Ngồi quá gần');
  if (isTilted) reasons.push('Lệch vai');
  if (isSlouching) reasons.push('Cúi gục cổ');

  const newDuration = hasViolation ? currentBadDuration + dt : 0;
  const isConfirmedViolation = hasViolation && newDuration >= delaySeconds;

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
    return {
      annotatedPoses: [],
      hasViolation: false,
      isConfirmedViolation: false,
      violationDuration: 0,
      reasons: ['Không phát hiện học sinh trong khung hình'],
      violatingStudents: [],
    };
  }

  // Sort students from left to right on screen
  const sorted = sortStudentsLeftToRight(poseList, isMirrored);

  let hasAnyViolation = false;
  let isAnyConfirmed = false;
  const violatingStudentNames: string[] = [];
  const annotatedPoses: AnnotatedPose[] = [];

  sorted.forEach((student, idx) => {
    const studentId = `HS #${idx + 1}`;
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
    if (isSlouching) issueReasons.push('Gù/Cúi gục');
    if (isTilted) issueReasons.push('Vẹo vai');

    if (hasIssue) hasAnyViolation = true;
    if (isConfirmed) {
      isAnyConfirmed = true;
      violatingStudentNames.push(`${studentId} (${issueReasons.join(', ')})`);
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

  return {
    annotatedPoses,
    hasViolation: hasAnyViolation,
    isConfirmedViolation: isAnyConfirmed,
    violationDuration: Math.max(0, ...Object.values(studentTimers)),
    reasons: violatingStudentNames,
    violatingStudents: violatingStudentNames,
  };
}
